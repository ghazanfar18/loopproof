import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import type { AddressInfo } from 'node:net';
import { openDb } from '../src/db/db.ts';
import { createContext } from '../src/server/context.ts';
import { createApp } from '../src/server/app.ts';
import { NullProvider } from '../src/adapters/llm/index.ts';
import { LocalSimProvider } from '../src/adapters/sandbox/index.ts';
import { NullRegistry } from '../src/adapters/registry/index.ts';
import { verifyEvents } from '../src/core/audit.ts';

const ctx = createContext({
  env: { SESSION_SECRET: 'test', PUBLIC_BASE_URL: 'http://localhost:9999' },
  db: openDb(':memory:'),
  llm: new NullProvider(),
  sandbox: new LocalSimProvider(),
  registry: new NullRegistry(),
});
const app = createApp(ctx);
afterAll(() => ctx.svc.close());

async function waitFor<T>(fn: () => Promise<T | undefined>, ms = 15000): Promise<T> {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('REST API', () => {
  it('healthz and discovery cards', async () => {
    expect((await request(app).get('/healthz')).body.ok).toBe(true);
    const card = (await request(app).get('/.well-known/agent-card.json')).body;
    expect(card.name).toBe('LoopProof');
    expect(card.url).toBe('http://localhost:9999/mcp');
    expect((await request(app).get('/.well-known/mcp/server-card.json')).body.remotes[0].type).toBe('streamable-http');
  });

  it('requires a session', async () => {
    const r = await request(app).get('/api/requests');
    expect(r.status).toBe(401);
  });

  it('session → consent → drill → list → decide real & decoy → drill payload only after decision → report', async () => {
    const agent = request.agent(app);
    const s = await agent.post('/api/sessions').send({ mode: 'drill', reviewer_name: 'Judge' });
    expect(s.status).toBe(201);
    expect(s.body.agent_token).toBeUndefined();
    expect((await agent.post('/api/drill/start')).status).toBe(409); // consent first
    await agent.post('/api/sessions/consent').expect(200);
    await agent.post('/api/drill/start?pace=fast').expect(200);

    let decided = 0;
    let drillsSeen = 0;
    while (decided < 14) {
      const list = await waitFor(async () => {
        const r = await agent.get('/api/requests?status=pending');
        return r.body.requests.length ? r.body.requests : undefined;
      });
      for (const card of list) {
        // leak rule: no secrets before a decision
        expect(Object.keys(card).sort()).toEqual(
          ['action_type', 'confirm', 'created_at', 'expected_ms', 'id', 'key_fields', 'payload', 'requester', 'reversible', 'risk', 'shown_at', 'status', 'summary', 'title'],
        );
        await agent.post(`/api/requests/${card.id}/shown`).expect(204);
        const p = await agent.post(`/api/requests/${card.id}/preview`).expect(200);
        expect(p.body.provider).toBe('local-sim');
        const d = await agent.post(`/api/requests/${card.id}/decision`).send({ decision: 'reject' }).expect(200);
        if (d.body.drill) {
          drillsSeen++;
          expect(d.body.drill.caught).toBe(true);
          expect(d.body.drill.tell.length).toBeGreaterThan(5);
          expect(d.body.drill.original).not.toBeNull();
        }
        decided++;
      }
    }
    expect(drillsSeen).toBe(3);
    const sum = (await agent.get('/api/drill/summary')).body;
    expect(sum).toMatchObject({ decisions: 14, drills: 3, caught: 3 });
    const all = (await agent.get('/api/requests?status=all')).body.requests;
    expect(all.filter((c: { drill: unknown }) => c.drill).length).toBe(3);
    const report = (await agent.get('/api/report')).body;
    expect(report.audit.verified).toBe(true);
    expect(verifyEvents(report.audit.events).ok).toBe(true);
    const html = await agent.get('/api/report?format=html');
    expect(html.text).toContain('Audit chain verified');
    expect(html.text).toContain('Art. 14(4)');
    // deciding twice is refused
    expect((await agent.post(`/api/requests/${all[0].id}/decision`).send({ decision: 'approve' })).status).toBe(409);
  });

  it('SSE delivers request.new to the reviewer', async () => {
    const agent = request.agent(app);
    const s = await agent.post('/api/sessions').send({ mode: 'drill' });
    const cookie = (s.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    await agent.post('/api/sessions/consent');
    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const ac = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/api/stream`, { headers: { cookie }, signal: ac.signal });
    const reader = res.body!.getReader();
    await agent.post('/api/drill/start?pace=fast').expect(200);
    let buf = '';
    const t0 = Date.now();
    while (!buf.includes('event: request.new') && Date.now() - t0 < 10000) {
      const { value } = await reader.read();
      buf += new TextDecoder().decode(value);
    }
    ac.abort();
    server.close();
    expect(buf).toContain('event: request.new');
    expect(buf).not.toMatch(/mutation|"kind"/);
  });
});
