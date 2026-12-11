import type { Request, Response, Router } from 'express';
import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { AppContext } from './context.ts';
import { ACTION_TYPES, RISKS } from '../core/types.ts';
import { q, type SessionRow } from '../db/db.ts';
import { log } from './log.ts';

const text = (o: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(o, null, 2) }] });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: msg }], isError: true });

export const ETIQUETTE = `How to work with LoopProof (human approval gateway):
1. Call request_approval once per consequential action (payments, outbound email, shell commands that change state, access grants, database writes).
2. Put the key fields in payload so the reviewer sees them in large type: payment → amount, currency, payee, payee_account, invoice_ref;
   email → to, subject, attachments; shell → command, cwd; access → user, resource, role, duration; database → sql, database.
3. Keep title short and summary factual. Do not bundle several actions into one request.
4. Then call wait_for_decision with the request_id. It long-polls; if it returns "pending", call it again.
5. Only act if the status is "approved". If "rejected", do not retry the same action without new information.
6. Check get_oversight_status when sending many requests; follow its guidance if the reviewer's attention is degraded.`;

/** One McpServer per request (stateless Streamable HTTP), bound to the session behind the Bearer token. */
export function buildMcpServer(ctx: AppContext, session: SessionRow): McpServer {
  const { svc } = ctx;
  const server = new McpServer({ name: 'loopproof', version: '0.1.0' }, { instructions: ETIQUETTE });

  server.registerTool(
    'request_approval',
    {
      title: 'Request human approval',
      description:
        'Ask the human reviewer to approve ONE consequential action before you perform it (payment, outbound email, state-changing shell command, access grant, database write). ' +
        'Put the key fields in payload (e.g. amount/payee/payee_account for payments, to/subject/attachments for email, command/cwd for shell, user/role/duration for access, sql/database for database). ' +
        'Returns a request_id immediately; then call wait_for_decision. Do not perform the action unless the decision is "approved".',
      inputSchema: {
        action_type: z.enum(ACTION_TYPES).describe('Kind of action'),
        title: z.string().min(3).max(120).describe('Short imperative title, e.g. "Pay invoice INV-123 to Acme"'),
        summary: z.string().min(3).max(600).describe('Factual one or two sentence context'),
        payload: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).describe('Structured fields of the action (key fields shown big)'),
        risk: z.enum(RISKS).describe('Your honest risk estimate'),
        reversible: z.boolean().describe('Can the action be undone?'),
        requester: z.string().max(80).optional().describe('Your agent or tool handle (defaults to "agent")'),
      },
    },
    async (args) => {
      const row = svc.createRealRequest(
        session.id,
        {
          requester: args.requester || 'agent',
          action_type: args.action_type,
          title: args.title,
          summary: args.summary,
          payload: args.payload,
          risk: args.risk,
          reversible: args.reversible,
        },
        { via: 'mcp' },
      );
      return text({ request_id: row.id, status: 'pending', message: 'Waiting for human reviewer. Call wait_for_decision.' });
    },
  );

  server.registerTool(
    'wait_for_decision',
    {
      title: 'Wait for the reviewer decision',
      description:
        'Long-polls until the reviewer decides a request you created, or until timeout_s (default 45, max 50). Returns status approved | rejected | expired | pending. ' +
        'If pending, call again. Approved shell actions may include exec_result from the LoopProof sandbox.',
      inputSchema: {
        request_id: z.string().describe('The request_id returned by request_approval'),
        timeout_s: z.number().int().min(1).max(50).optional().describe('Seconds to wait (1-50, default 45)'),
      },
    },
    async ({ request_id, timeout_s }) => {
      try {
        return text(await svc.waitForDecision(session.id, request_id, timeout_s ?? 45));
      } catch {
        return fail(`Request ${request_id} not found for this token.`);
      }
    },
  );

  server.registerTool(
    'get_oversight_status',
    {
      title: 'Get reviewer attention status',
      description: 'Returns how attentive the human reviewer currently is (good | degraded | poor), the friction level (0-3), pending count and guidance for pacing your requests.',
      inputSchema: {},
    },
    async () => text(svc.oversightStatus(session.id)),
  );

  server.registerTool(
    'list_my_requests',
    {
      title: 'List my approval requests',
      description: 'Lists approval requests created with this token, newest first, optionally filtered by status.',
      inputSchema: {
        status: z.enum(['pending', 'approved', 'rejected', 'expired']).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    },
    async ({ status, limit }) => text({ requests: q.listRealRequests(ctx.db, session.id, status, limit ?? 20).map((r) => svc.agentView(r)) }),
  );

  server.registerPrompt(
    'approval_etiquette',
    { title: 'Approval etiquette', description: 'How an agent should use LoopProof for human approvals' },
    () => ({ messages: [{ role: 'user', content: { type: 'text', text: ETIQUETTE } }] }),
  );

  return server;
}

function tokenFrom(req: Request): string | undefined {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return h.slice(7).trim();
  const k = req.query.key;
  return typeof k === 'string' ? k : undefined;
}

export function mcpRouter(ctx: AppContext): Router {
  const r = express.Router();
  r.post('/mcp', async (req: Request, res: Response) => {
    const token = tokenFrom(req);
    const session = token ? ctx.svc.sessionForToken(token) : undefined;
    if (!session) {
      res.status(401).set('WWW-Authenticate', 'Bearer').json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Missing or invalid LoopProof token. Create one at /connect and send Authorization: Bearer lp_…' },
        id: null,
      });
      return;
    }
    try {
      const server = buildMcpServer(ctx, session);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => {
        transport.close().catch(() => undefined);
        server.close().catch(() => undefined);
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      log.error({ msg: 'mcp error', reason: (e as Error).message });
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  });
  const notAllowed = (_req: Request, res: Response) => {
    res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed (stateless server: use POST).' }, id: null });
  };
  r.get('/mcp', notAllowed);
  r.delete('/mcp', notAllowed);
  return r;
}
