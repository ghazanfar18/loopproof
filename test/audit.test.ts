import { describe, it, expect } from 'vitest';
import { openDb, q } from '../src/db/db.ts';
import { appendEvent, listEvents, verifyEvents, verifySession, canonicalJson } from '../src/core/audit.ts';

function freshSession() {
  const db = openDb(':memory:');
  q.insertSession(db, {
    id: 's1', mode: 'drill', reviewer_name: null, agent_token_hash: 'x', consent_at: null,
    friction_level: 0, friction_changed_at: null, created_at: new Date().toISOString(),
  });
  return db;
}

describe('db', () => {
  it('round-trips session, request and event', () => {
    const db = freshSession();
    expect(q.getSession(db, 's1')?.mode).toBe('drill');
    q.insertRequest(db, {
      id: 'r1', session_id: 's1', kind: 'real', source_request_id: null, requester: 'opspilot', action_type: 'email',
      title: 't', summary: 's', payload_json: '{}', risk: 'low', reversible: 0, status: 'pending',
      created_at: new Date().toISOString(), shown_at: null, decided_at: null, decision_note: null, mutation_json: null,
      exec_result_json: null, simulated_effect_json: null,
    });
    expect(q.getRequest(db, 's1', 'r1')?.title).toBe('t');
    appendEvent(db, 's1', 'request.created', { id: 'r1' });
    expect(listEvents(db, 's1')).toHaveLength(1);
  });
});

describe('audit chain', () => {
  it('canonical JSON sorts keys', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 1, e: 0 }] } })).toBe('{"a":{"c":[3,{"e":0,"f":1}],"d":2},"b":1}');
  });

  it('a valid chain verifies', () => {
    const db = freshSession();
    for (let i = 0; i < 10; i++) appendEvent(db, 's1', 'request.created', { i, nested: { x: i } });
    const r = verifySession(db, 's1');
    expect(r).toMatchObject({ ok: true, count: 10 });
  });

  it('tampering with any row fails at the right seq', () => {
    const db = freshSession();
    for (let i = 0; i < 10; i++) appendEvent(db, 's1', 'request.decided', { i });
    for (const target of [0, 4, 9]) {
      const events = listEvents(db, 's1').map((e) => ({ ...e }));
      events[target].data_json = JSON.stringify({ i: 999 });
      const r = verifyEvents(events);
      expect(r.ok).toBe(false);
      expect(r.failedAt).toBe(target);
    }
    // deleting a row breaks the sequence
    const events = listEvents(db, 's1');
    events.splice(3, 1);
    expect(verifyEvents(events)).toMatchObject({ ok: false, failedAt: 4 });
  });
});
