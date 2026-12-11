import { createHash } from 'node:crypto';
import type { DB } from '../db/db.ts';

export const GENESIS = '0'.repeat(64);

export interface AuditEvent {
  seq: number;
  session_id: string;
  ts: string;
  type: string;
  data_json: string;
  prev_hash: string;
  hash: string;
}

/** Deterministic JSON: object keys sorted recursively. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const o = v as Record<string, unknown>;
  return (
    '{' +
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonicalJson(o[k]))
      .join(',') +
    '}'
  );
}

export function hashEvent(prevHash: string, e: { seq: number; session_id: string; ts: string; type: string; data: unknown }): string {
  return createHash('sha256')
    .update(prevHash + canonicalJson({ seq: e.seq, session_id: e.session_id, ts: e.ts, type: e.type, data: e.data }))
    .digest('hex');
}

export function appendEvent(db: DB, sessionId: string, type: string, data: unknown, ts = new Date().toISOString()): AuditEvent {
  const last = db
    .prepare('SELECT seq, hash FROM events WHERE session_id = ? ORDER BY seq DESC LIMIT 1')
    .get(sessionId) as { seq: number; hash: string } | undefined;
  const seq = last ? last.seq + 1 : 0;
  const prev = last ? last.hash : GENESIS;
  const hash = hashEvent(prev, { seq, session_id: sessionId, ts, type, data });
  const data_json = canonicalJson(data);
  db.prepare('INSERT INTO events (seq, session_id, ts, type, data_json, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    seq, sessionId, ts, type, data_json, prev, hash,
  );
  return { seq, session_id: sessionId, ts, type, data_json, prev_hash: prev, hash };
}

export function listEvents(db: DB, sessionId: string): AuditEvent[] {
  return db.prepare('SELECT * FROM events WHERE session_id = ? ORDER BY seq ASC').all(sessionId) as unknown as AuditEvent[];
}

export interface VerifyResult {
  ok: boolean;
  count: number;
  head: string;
  failedAt?: number;
  reason?: string;
}

/** Verifies a list of events (works on DB rows and on exported reports alike). */
export function verifyEvents(events: AuditEvent[]): VerifyResult {
  let prev = GENESIS;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.seq !== i) return { ok: false, count: events.length, head: prev, failedAt: e.seq, reason: 'sequence gap' };
    if (e.prev_hash !== prev) return { ok: false, count: events.length, head: prev, failedAt: e.seq, reason: 'prev_hash mismatch' };
    let data: unknown;
    try {
      data = JSON.parse(e.data_json);
    } catch {
      return { ok: false, count: events.length, head: prev, failedAt: e.seq, reason: 'unparseable data' };
    }
    const h = hashEvent(prev, { seq: e.seq, session_id: e.session_id, ts: e.ts, type: e.type, data });
    if (h !== e.hash) return { ok: false, count: events.length, head: prev, failedAt: e.seq, reason: 'hash mismatch' };
    prev = e.hash;
  }
  return { ok: true, count: events.length, head: prev };
}

export function verifySession(db: DB, sessionId: string): VerifyResult {
  return verifyEvents(listEvents(db, sessionId));
}
