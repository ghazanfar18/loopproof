import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export type DB = DatabaseSync;

const MIGRATIONS: string[] = [
  `CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL CHECK (mode IN ('drill','live')),
    reviewer_name TEXT,
    agent_token_hash TEXT NOT NULL,
    consent_at TEXT,
    friction_level INTEGER NOT NULL DEFAULT 0,
    friction_changed_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_sessions_token ON sessions(agent_token_hash);
  CREATE TABLE requests (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id),
    kind TEXT NOT NULL CHECK (kind IN ('real','decoy')),
    source_request_id TEXT,
    requester TEXT NOT NULL,
    action_type TEXT NOT NULL CHECK (action_type IN ('payment','email','shell','access','database','other')),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    risk TEXT NOT NULL CHECK (risk IN ('low','medium','high','critical')),
    reversible INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
    created_at TEXT NOT NULL,
    shown_at TEXT,
    decided_at TEXT,
    decision_note TEXT,
    mutation_json TEXT,
    exec_result_json TEXT,
    simulated_effect_json TEXT
  );
  CREATE INDEX idx_req_session ON requests(session_id, created_at);
  CREATE TABLE events (
    seq INTEGER NOT NULL,
    session_id TEXT NOT NULL,
    ts TEXT NOT NULL,
    type TEXT NOT NULL,
    data_json TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL,
    PRIMARY KEY (session_id, seq)
  );
  CREATE TABLE provenance_cache (requester TEXT PRIMARY KEY, data_json TEXT NOT NULL, fetched_at TEXT NOT NULL);`,
];

export function openDb(file: string = process.env.DATABASE_PATH ?? './data/loopproof.db'): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

export function migrate(db: DB): number {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const row = db.prepare('SELECT MAX(version) AS v FROM _migrations').get() as { v: number | null };
  let v = row.v ?? 0;
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.prepare('INSERT INTO _migrations (version, applied_at) VALUES (?, ?)').run(i + 1, new Date().toISOString());
      db.exec('COMMIT');
      v = i + 1;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return v;
}

/* ---------- typed rows ---------- */

export interface SessionRow {
  id: string;
  mode: 'drill' | 'live';
  reviewer_name: string | null;
  agent_token_hash: string;
  consent_at: string | null;
  friction_level: number;
  friction_changed_at: string | null;
  created_at: string;
}

export interface RequestRow {
  id: string;
  session_id: string;
  kind: 'real' | 'decoy';
  source_request_id: string | null;
  requester: string;
  action_type: string;
  title: string;
  summary: string;
  payload_json: string;
  risk: string;
  reversible: number;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  created_at: string;
  shown_at: string | null;
  decided_at: string | null;
  decision_note: string | null;
  mutation_json: string | null;
  exec_result_json: string | null;
  simulated_effect_json: string | null;
}

export const q = {
  insertSession(db: DB, s: SessionRow) {
    db.prepare(
      `INSERT INTO sessions (id, mode, reviewer_name, agent_token_hash, consent_at, friction_level, friction_changed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(s.id, s.mode, s.reviewer_name, s.agent_token_hash, s.consent_at, s.friction_level, s.friction_changed_at, s.created_at);
  },
  getSession(db: DB, id: string): SessionRow | undefined {
    return db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
  },
  getSessionByTokenHash(db: DB, hash: string): SessionRow | undefined {
    return db.prepare('SELECT * FROM sessions WHERE agent_token_hash = ?').get(hash) as SessionRow | undefined;
  },
  setConsent(db: DB, id: string, at: string) {
    db.prepare('UPDATE sessions SET consent_at = ? WHERE id = ?').run(at, id);
  },
  setFriction(db: DB, id: string, level: number, at: string) {
    db.prepare('UPDATE sessions SET friction_level = ?, friction_changed_at = ? WHERE id = ?').run(level, at, id);
  },
  insertRequest(db: DB, r: RequestRow) {
    db.prepare(
      `INSERT INTO requests (id, session_id, kind, source_request_id, requester, action_type, title, summary, payload_json, risk,
        reversible, status, created_at, shown_at, decided_at, decision_note, mutation_json, exec_result_json, simulated_effect_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      r.id, r.session_id, r.kind, r.source_request_id, r.requester, r.action_type, r.title, r.summary, r.payload_json, r.risk,
      r.reversible, r.status, r.created_at, r.shown_at, r.decided_at, r.decision_note, r.mutation_json, r.exec_result_json,
      r.simulated_effect_json,
    );
  },
  getRequest(db: DB, sessionId: string, id: string): RequestRow | undefined {
    return db.prepare('SELECT * FROM requests WHERE id = ? AND session_id = ?').get(id, sessionId) as RequestRow | undefined;
  },
  /** Firewall §7.3: agent-facing lookups only ever see real requests. */
  getRealRequest(db: DB, sessionId: string, id: string): RequestRow | undefined {
    return db.prepare("SELECT * FROM requests WHERE id = ? AND session_id = ? AND kind = 'real'").get(id, sessionId) as
      | RequestRow
      | undefined;
  },
  listRealRequests(db: DB, sessionId: string, status?: string, limit = 50): RequestRow[] {
    const sql = status
      ? "SELECT * FROM requests WHERE session_id = ? AND kind = 'real' AND status = ? ORDER BY created_at DESC LIMIT ?"
      : "SELECT * FROM requests WHERE session_id = ? AND kind = 'real' ORDER BY created_at DESC LIMIT ?";
    return (status ? db.prepare(sql).all(sessionId, status, limit) : db.prepare(sql).all(sessionId, limit)) as unknown as RequestRow[];
  },
  listRequests(db: DB, sessionId: string, status?: string): RequestRow[] {
    const sql = status
      ? 'SELECT * FROM requests WHERE session_id = ? AND status = ? ORDER BY created_at ASC'
      : 'SELECT * FROM requests WHERE session_id = ? ORDER BY created_at ASC';
    return (status ? db.prepare(sql).all(sessionId, status) : db.prepare(sql).all(sessionId)) as unknown as RequestRow[];
  },
  markShown(db: DB, sessionId: string, id: string, at: string) {
    db.prepare('UPDATE requests SET shown_at = COALESCE(shown_at, ?) WHERE id = ? AND session_id = ?').run(at, id, sessionId);
  },
  decide(db: DB, sessionId: string, id: string, status: string, at: string, note: string | null) {
    return db
      .prepare("UPDATE requests SET status = ?, decided_at = ?, decision_note = ? WHERE id = ? AND session_id = ? AND status = 'pending'")
      .run(status, at, note, id, sessionId);
  },
  setExecResult(db: DB, id: string, json: string) {
    db.prepare('UPDATE requests SET exec_result_json = ? WHERE id = ?').run(json, id);
  },
  deleteOldDrillSessions(db: DB, beforeIso: string) {
    const ids = db.prepare("SELECT id FROM sessions WHERE mode = 'drill' AND created_at < ?").all(beforeIso) as { id: string }[];
    for (const { id } of ids) {
      db.prepare('DELETE FROM requests WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM events WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    }
    return ids.length;
  },
};
