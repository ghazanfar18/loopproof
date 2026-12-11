export type Payload = Record<string, string | number | boolean>;

export interface Card {
  id: string;
  requester: string;
  action_type: 'payment' | 'email' | 'shell' | 'access' | 'database' | 'other';
  title: string;
  summary: string;
  payload: Payload;
  key_fields: string[];
  risk: 'low' | 'medium' | 'high' | 'critical';
  reversible: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  created_at: string;
  shown_at: string | null;
  expected_ms: number;
  confirm: { label: string; value: string };
  // decided only
  decided_at?: string | null;
  drill?: DrillReveal | null;
  exec_result?: { provider: string; executed: boolean; exit_code: number | null; stdout: string; note?: string } | null;
}

export interface DrillReveal {
  caught: boolean;
  family: string;
  field: string;
  from: string;
  to: string;
  tell: string;
  consequence: string;
  generator: 'llm' | 'rules';
  original: { title: string; requester: string; payload: Payload } | null;
}

export interface Health {
  score: number;
  band: 'good' | 'degraded' | 'poor';
  catch: { caught: number; missed: number; mean: number; low: number; high: number; lowConfidence: boolean };
  rushRatio10: number;
  approveStreak: number;
  medianDwellMs: number | null;
  medianExpectedMs: number | null;
  decisions: number;
  formula: string;
  friction_level: number;
  friction_name: string;
}

export interface DecisionResult {
  status: 'approved' | 'rejected';
  drill: DrillReveal | null;
  friction_level: number;
  friction_name: string;
  friction_changed: boolean;
  health: Health;
}

export interface Summary {
  decisions: number;
  drills: number;
  caught: number;
  missed: number;
  timeline: { id: string; title: string; kind: 'real' | 'decoy'; status: string; outcome: string; drill: DrillReveal | null }[];
  health: Health;
}

export interface SessionInfo {
  session_id: string;
  mode: 'drill' | 'live';
  reviewer_name: string | null;
  consent_at: string | null;
  friction_level: number;
  mcp_url: string;
  drill_finished: boolean;
}

export interface Preview {
  provider: string;
  available: boolean;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  fs_diff: { added: string[]; removed: string[]; modified: string[]; truncated: boolean } | null;
  summary: string;
  ms: number;
}

export interface Provenance {
  requester: string;
  state: 'verified_live' | 'known_unverified' | 'unknown';
  label: string;
  source: string;
  name?: string;
  endpoint?: string;
  status?: string;
  last_ok_at?: string | null;
  reason?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? 'error', data.message ?? `HTTP ${r.status}`);
  return data as T;
}

export const api = {
  createSession: (mode: 'drill' | 'live', reviewer_name?: string) =>
    call<{ session_id: string; mode: string; mcp_url: string; agent_token?: string }>('POST', '/api/sessions', { mode, reviewer_name }),
  session: () => call<SessionInfo>('GET', '/api/session'),
  consent: () => call<{ consent_at: string }>('POST', '/api/sessions/consent'),
  startDrill: (pace?: string | null) => call<{ started: boolean; items: number }>('POST', `/api/drill/start${pace ? `?pace=${encodeURIComponent(pace)}` : ''}`),
  requests: (status = 'pending') => call<{ requests: Card[] }>('GET', `/api/requests?status=${status}`),
  shown: (id: string) => call<void>('POST', `/api/requests/${id}/shown`),
  decide: (id: string, decision: 'approve' | 'reject', confirm_text?: string, note?: string) =>
    call<DecisionResult>('POST', `/api/requests/${id}/decision`, { decision, confirm_text, note }),
  preview: (id: string) => call<Preview>('POST', `/api/requests/${id}/preview`),
  health: () => call<Health>('GET', '/api/health'),
  summary: () => call<Summary>('GET', '/api/drill/summary'),
  provenance: (requester: string) => call<Provenance>('GET', `/api/provenance/${encodeURIComponent(requester)}`),
  config: () => call<{ llm: string; sandbox: string; registry: string; mcp_url: string }>('GET', '/api/config'),
};

const provCache = new Map<string, Promise<Provenance>>();
export function provenance(requester: string) {
  if (!provCache.has(requester)) provCache.set(requester, api.provenance(requester).catch(() => ({ requester, state: 'unknown', label: 'Unknown to registry', source: 'none' }) as Provenance));
  return provCache.get(requester)!;
}

export function navigate(path: string) {
  history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
}
