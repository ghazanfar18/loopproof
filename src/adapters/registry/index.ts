import type { DB } from '../../db/db.ts';
import { log } from '../../server/log.ts';

export type ProvenanceState = 'verified_live' | 'known_unverified' | 'unknown';

export interface Provenance {
  requester: string;
  state: ProvenanceState;
  label: string;
  source: 'wellknown' | 'none';
  agent_id?: string;
  name?: string;
  endpoint?: string;
  status?: string;
  last_ok_at?: string | null;
  reason?: string;
  checked_at: string;
}

export interface SubmitResult {
  ok: boolean;
  status: number;
  body: unknown;
}

export interface RegistryProvider {
  name: string;
  lookup(requester: string): Promise<Provenance>;
  submitSelf(manifest: object): Promise<SubmitResult>;
}

const LABELS: Record<ProvenanceState, string> = {
  verified_live: 'Verified live',
  known_unverified: 'Known, not verified',
  unknown: 'Unknown to registry',
};

export class NullRegistry implements RegistryProvider {
  name = 'none';
  async lookup(requester: string): Promise<Provenance> {
    return { requester, state: 'unknown', label: LABELS.unknown, source: 'none', reason: 'registry not configured', checked_at: new Date().toISOString() };
  }
  async submitSelf(): Promise<SubmitResult> {
    return { ok: false, status: 0, body: 'registry not configured' };
  }
}

/**
 * Wellknown (https://wellknown.network/docs/api). Anonymous reads work (30 req/min); a key raises limits.
 * GET /agents/{handle}/status → {id, handle, status: live|recently_observed|unavailable|unknown, lastOkAt, …}
 */
export class WellknownRegistry implements RegistryProvider {
  name = 'wellknown';
  private db: DB | null;
  private apiKey?: string;
  private base: string;
  private ttlMs: number;
  constructor(db: DB | null, apiKey?: string, base = 'https://wellknown.network/api/v1', ttlMs = 3600_000) {
    this.db = db;
    this.apiKey = apiKey;
    this.base = base;
    this.ttlMs = ttlMs;
  }

  private headers(): Record<string, string> {
    return { accept: 'application/json', ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) };
  }

  async lookup(requester: string): Promise<Provenance> {
    const cached = this.db?.prepare('SELECT data_json, fetched_at FROM provenance_cache WHERE requester = ?').get(requester) as
      | { data_json: string; fetched_at: string }
      | undefined;
    if (cached && Date.now() - Date.parse(cached.fetched_at) < this.ttlMs) return JSON.parse(cached.data_json);
    const p = await this.fetchProvenance(requester);
    this.db
      ?.prepare('INSERT INTO provenance_cache (requester, data_json, fetched_at) VALUES (?, ?, ?) ON CONFLICT(requester) DO UPDATE SET data_json = excluded.data_json, fetched_at = excluded.fetched_at')
      .run(requester, JSON.stringify(p), p.checked_at);
    return p;
  }

  private async fetchProvenance(requester: string): Promise<Provenance> {
    const checked_at = new Date().toISOString();
    const base: Provenance = { requester, state: 'unknown', label: LABELS.unknown, source: 'wellknown', checked_at };
    if (!/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(requester)) return { ...base, reason: 'not a registry handle' };
    try {
      const r = await fetch(`${this.base}/agents/${encodeURIComponent(requester)}/status`, { headers: this.headers(), signal: AbortSignal.timeout(8000) });
      if (r.status === 404) return { ...base, reason: 'no record in the Wellknown index' };
      if (!r.ok) return { ...base, reason: `registry HTTP ${r.status}` };
      const s = (await r.json()) as { id?: string; handle?: string; status?: string; lastOkAt?: string | null };
      let name: string | undefined;
      let endpoint: string | undefined;
      try {
        const a = await fetch(`${this.base}/agents/${encodeURIComponent(requester)}`, { headers: this.headers(), signal: AbortSignal.timeout(8000) });
        if (a.ok) {
          const rec = (await a.json()) as { url?: string; declared?: { name?: string } };
          name = rec.declared?.name;
          endpoint = rec.url;
        }
      } catch {}
      const state: ProvenanceState = s.status === 'live' && s.lastOkAt ? 'verified_live' : 'known_unverified';
      return {
        ...base,
        state,
        label: LABELS[state],
        agent_id: s.id,
        name,
        endpoint,
        status: s.status,
        last_ok_at: s.lastOkAt ?? null,
        reason: state === 'verified_live' ? 'Wellknown observed it live' : `registry status: ${s.status ?? 'unknown'}`,
      };
    } catch (e) {
      log.warn({ msg: 'wellknown lookup failed', requester, reason: (e as Error).message });
      return { ...base, reason: 'registry unreachable' };
    }
  }

  async submitSelf(manifest: object): Promise<SubmitResult> {
    const r = await fetch(`${this.base}/submit`, {
      method: 'POST',
      headers: { ...this.headers(), 'content-type': 'application/json' },
      body: JSON.stringify(manifest),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await r.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { ok: r.ok, status: r.status, body };
  }
}
