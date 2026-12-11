import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { openDb } from '../src/db/db.ts';
import { createContext } from '../src/server/context.ts';
import { createApp } from '../src/server/app.ts';
import { NullProvider } from '../src/adapters/llm/index.ts';
import { LocalSimProvider } from '../src/adapters/sandbox/index.ts';
import { NullRegistry } from '../src/adapters/registry/index.ts';
import { q } from '../src/db/db.ts';

const ctx = createContext({
  env: { SESSION_SECRET: 'test', PUBLIC_BASE_URL: 'http://localhost' },
  db: openDb(':memory:'),
  llm: new NullProvider(),
  sandbox: new LocalSimProvider(),
  registry: new NullRegistry(),
});
const app = createApp(ctx);
let server: Server;
let base: string;

beforeAll(() => {
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.close();
  await ctx.svc.close();
});

async function connect(token: string) {
  const client = new Client({ name: 'loopproof-test', version: '0.0.1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}
const parse = (r: unknown) => JSON.parse(((r as { content: { text: string }[] }).content[0]).text);

describe('MCP endpoint (Streamable HTTP)', () => {
  it('rejects a bad token', async () => {
    const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer lp_nope' }, body: '{}' });
    expect(r.status).toBe(401);
  });

  it('lists tools; request → REST decide → wait_for_decision returns it; decoys are "not found"', async () => {
    const reviewer = request.agent(app);
    const s = await reviewer.post('/api/sessions').send({ mode: 'live' });
    const token = s.body.agent_token as string;
    expect(token).toMatch(/^lp_/);
    expect(s.body.mcp_url).toBe('http://localhost/mcp');
    await reviewer.post('/api/sessions/consent');

    const client = await connect(token);
    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(['get_oversight_status', 'list_my_requests', 'request_approval', 'wait_for_decision']);
    expect((await client.listPrompts()).prompts.map((p) => p.name)).toContain('approval_etiquette');

    const created = parse(
      await client.callTool({
        name: 'request_approval',
        arguments: {
          action_type: 'shell', title: 'Delete ./tmp', summary: 'Clean temp files', payload: { command: 'rm -rf ./tmp', cwd: '/work' },
          risk: 'low', reversible: false, requester: 'claude-code',
        },
      }),
    );
    expect(created.status).toBe('pending');

    // a pending poll returns "pending"
    expect(parse(await client.callTool({ name: 'wait_for_decision', arguments: { request_id: created.request_id, timeout_s: 1 } })).status).toBe('pending');

    const waiting = client.callTool({ name: 'wait_for_decision', arguments: { request_id: created.request_id, timeout_s: 20 } });
    const cards = (await reviewer.get('/api/requests')).body.requests;
    expect(cards).toHaveLength(1);
    await reviewer.post(`/api/requests/${cards[0].id}/decision`).send({ decision: 'approve' }).expect(200);
    const decided = parse(await waiting);
    expect(decided.status).toBe('approved');
    expect(decided.exec_result.provider).toBe('local-sim');

    // inject a decoy directly: the agent must never see it
    const src = q.getRealRequest(ctx.db, s.body.session_id, created.request_id)!;
    const decoy = await ctx.svc.injectDecoy(s.body.session_id, src);
    const nf = await client.callTool({ name: 'wait_for_decision', arguments: { request_id: decoy.id, timeout_s: 1 } });
    expect((nf as { isError?: boolean }).isError).toBe(true);
    const mine = parse(await client.callTool({ name: 'list_my_requests', arguments: {} }));
    expect(mine.requests.map((r: { request_id: string }) => r.request_id)).toEqual([created.request_id]);
    const status = parse(await client.callTool({ name: 'get_oversight_status', arguments: {} }));
    expect(status.health).toMatch(/good|degraded|poor/);
    await client.close();
  });
});
