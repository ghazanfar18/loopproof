import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import { z } from 'zod';
import type { AppContext } from './context.ts';
import { ApprovalError, type StreamEvent } from '../core/approvalService.ts';
import { ScenarioRunner } from '../demo/scenarioRunner.ts';
import { runPreview } from '../core/preview.ts';
import { appendEvent } from '../core/audit.ts';
import { q, type SessionRow } from '../db/db.ts';
import { buildReport, reportHtml } from './report.ts';
import type { SimulatedEffect } from '../core/types.ts';

const COOKIE = 'lp_sid';

type Handler = (req: Request, res: Response) => Promise<unknown> | unknown;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req, res)).catch(next);
};

export function apiRouter(ctx: AppContext): Router {
  const { svc } = ctx;
  const r = express.Router();
  const secure = ctx.publicBaseUrl.startsWith('https://');

  const currentSession = (req: Request): SessionRow => {
    const id = req.signedCookies?.[COOKIE] as string | undefined;
    const s = id ? q.getSession(ctx.db, id) : undefined;
    if (!s) throw new ApprovalError('no_session', 'No session. Start a drill or connect an agent first.', 401);
    return s;
  };

  r.post(
    '/sessions',
    wrap((req, res) => {
      const body = z.object({ mode: z.enum(['drill', 'live']), reviewer_name: z.string().max(60).optional() }).parse(req.body ?? {});
      const { session, agentToken } = svc.createSession(body.mode, body.reviewer_name);
      res.cookie(COOKIE, session.id, { signed: true, httpOnly: true, sameSite: 'lax', secure, maxAge: 24 * 3600_000 });
      res.status(201).json({
        session_id: session.id,
        mode: session.mode,
        mcp_url: `${ctx.publicBaseUrl}/mcp`,
        ...(body.mode === 'live' ? { agent_token: agentToken } : {}),
      });
    }),
  );

  r.get(
    '/session',
    wrap((req, res) => {
      const s = currentSession(req);
      res.json({
        session_id: s.id,
        mode: s.mode,
        reviewer_name: s.reviewer_name,
        consent_at: s.consent_at,
        friction_level: s.friction_level,
        mcp_url: `${ctx.publicBaseUrl}/mcp`,
        drill_finished: svc.isDrillFinished(s.id),
      });
    }),
  );

  r.post(
    '/sessions/consent',
    wrap((req, res) => {
      const s = svc.consent(currentSession(req).id);
      res.json({ consent_at: s.consent_at });
    }),
  );

  r.get(
    '/requests',
    wrap((req, res) => {
      const s = currentSession(req);
      const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
      res.json({ requests: svc.list(s.id, status) });
    }),
  );

  r.post(
    '/requests/:id/shown',
    wrap((req, res) => {
      svc.markShown(currentSession(req).id, String(req.params.id));
      res.status(204).end();
    }),
  );

  r.post(
    '/requests/:id/decision',
    wrap(async (req, res) => {
      const s = currentSession(req);
      const body = z
        .object({ decision: z.enum(['approve', 'reject']), note: z.string().max(500).optional(), confirm_text: z.string().max(200).optional() })
        .parse(req.body ?? {});
      const out = await svc.decide(s.id, String(req.params.id), body.decision, { note: body.note, confirmText: body.confirm_text });
      res.json(out);
    }),
  );

  r.post(
    '/requests/:id/preview',
    wrap(async (req, res) => {
      const s = currentSession(req);
      const row = q.getRequest(ctx.db, s.id, String(req.params.id));
      if (!row) throw new ApprovalError('not_found', 'Request not found', 404);
      const result = await runPreview(ctx.sandbox, {
        action_type: row.action_type,
        payload: JSON.parse(row.payload_json),
        simulated_effect: row.simulated_effect_json ? (JSON.parse(row.simulated_effect_json) as SimulatedEffect) : null,
      });
      appendEvent(ctx.db, s.id, 'preview.completed', { id: row.id, provider: result.provider, available: result.available, exit_code: result.exit_code, ms: result.ms });
      res.json(result);
    }),
  );

  r.get(
    '/health',
    wrap((req, res) => {
      res.json(svc.health(currentSession(req).id));
    }),
  );

  r.get(
    '/provenance/:requester',
    wrap(async (req, res) => {
      res.json(await ctx.registry.lookup(String(req.params.requester)));
    }),
  );

  r.post(
    '/drill/start',
    wrap((req, res) => {
      const s = currentSession(req);
      if (s.mode !== 'drill') throw new ApprovalError('wrong_mode', 'Drill scenarios run in drill sessions only', 409);
      if (!s.consent_at) throw new ApprovalError('no_consent', 'Consent first', 409);
      if (q.listRequests(ctx.db, s.id).length) throw new ApprovalError('already_started', 'This drill already started', 409);
      const runner = new ScenarioRunner(svc);
      const fast = req.query.pace === 'fast';
      runner.start(s.id, fast ? { delayMs: (_it, i) => (i === 0 ? 300 : 700) } : {});
      res.json({ started: true, items: runner.total });
    }),
  );

  r.get(
    '/drill/summary',
    wrap((req, res) => {
      res.json(svc.drillSummary(currentSession(req).id));
    }),
  );

  r.get(
    '/report',
    wrap((req, res) => {
      const s = currentSession(req);
      const report = buildReport(ctx, s.id);
      const stamp = new Date().toISOString().slice(0, 10);
      if (req.query.format === 'html') {
        res.type('html').send(reportHtml(report));
      } else {
        if (req.query.download) res.attachment(`loopproof-oversight-report-${stamp}.json`);
        res.json(report);
      }
    }),
  );

  r.get('/stream', (req, res) => {
    let s: SessionRow;
    try {
      s = currentSession(req);
    } catch {
      res.status(401).end();
      return;
    }
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(`event: hello\ndata: ${JSON.stringify({ session_id: s.id })}\n\n`);
    const on = (e: StreamEvent) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e.data)}\n\n`);
    svc.bus.on(`s:${s.id}`, on);
    const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
    req.on('close', () => {
      clearInterval(ping);
      svc.bus.off(`s:${s.id}`, on);
    });
  });

  r.get('/config', (_req, res) => {
    res.json({ llm: ctx.llm.name, sandbox: ctx.sandbox.name, registry: ctx.registry.name, mcp_url: `${ctx.publicBaseUrl}/mcp` });
  });

  r.get('/debug/status', (req, res) => {
    const token = ctx.env.DEBUG_TOKEN;
    if (!token || req.headers['x-debug-token'] !== token) {
      res.status(404).end();
      return;
    }
    res.json({ llm: ctx.llm.name, sandbox: ctx.sandbox.name, registry: ctx.registry.name, engine: svc.engine.stats });
  });

  // errors
  r.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApprovalError) {
      res.status(err.http).json({ error: err.code, message: err.message });
    } else if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'invalid_request', message: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    } else {
      res.status(500).json({ error: 'internal', message: (err as Error).message });
    }
  });
  return r;
}
