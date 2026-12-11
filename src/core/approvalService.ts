import { EventEmitter } from 'node:events';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { q, type DB, type RequestRow, type SessionRow } from '../db/db.ts';
import { appendEvent } from './audit.ts';
import { DecoyEngine, pickSource } from './decoyEngine.ts';
import { decideInjection, DEFAULT_SCHEDULER, type SchedulerConfig } from './scheduler.ts';
import { computeHealth, expectedReadingMs, isRushed, type DecisionRecord, type Health } from './scoring.ts';
import { confirmTarget, FRICTION_NAMES, nextFriction } from './friction.ts';
import { passFirewall } from './firewall.ts';
import type { Executor, ExecOutcome } from './executor.ts';
import type { DecoyCandidate, MutationFamily, Mutation, Payload, RequestDraft, SimulatedEffect } from './types.ts';
import { KEY_FIELDS } from './types.ts';
import type { Rng } from './mutators/index.ts';
import { log } from '../server/log.ts';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

/** Browser-safe card. Identical keys for real and decoy requests while undecided (TRD §4.3 leak rule). */
export interface CardView {
  id: string;
  requester: string;
  action_type: string;
  title: string;
  summary: string;
  payload: Payload;
  key_fields: string[];
  risk: string;
  reversible: boolean;
  status: string;
  created_at: string;
  shown_at: string | null;
  expected_ms: number;
  confirm: { label: string; value: string };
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

export interface DecidedCardView extends CardView {
  decided_at: string | null;
  decision_note: string | null;
  drill: DrillReveal | null;
  exec_result: ExecOutcome | null;
}

export interface DecisionResult {
  status: 'approved' | 'rejected';
  drill: DrillReveal | null;
  friction_level: number;
  friction_name: string;
  friction_changed: boolean;
  health: Health;
}

export class ApprovalError extends Error {
  code: string;
  http: number;
  constructor(code: string, message: string, http = 400) {
    super(message);
    this.code = code;
    this.http = http;
  }
}

export type StreamEvent = { type: string; data: unknown };

export interface ApprovalServiceDeps {
  db: DB;
  engine: DecoyEngine;
  executor: Executor;
  rng?: Rng;
  scheduler?: SchedulerConfig;
  forcedFamily?: MutationFamily;
  publicBaseUrl?: string;
}

interface DrillState {
  expected: number;
  emitted: number;
  finished: boolean;
}

export class ApprovalService {
  db: DB;
  engine: DecoyEngine;
  executor: Executor;
  rng: Rng;
  scheduler: SchedulerConfig;
  forcedFamily?: MutationFamily;
  bus = new EventEmitter();
  private waiters = new Map<string, Set<() => void>>();
  private timers = new Set<NodeJS.Timeout>();
  private drills = new Map<string, DrillState>();

  constructor(d: ApprovalServiceDeps) {
    this.db = d.db;
    this.engine = d.engine;
    this.executor = d.executor;
    this.rng = d.rng ?? Math.random;
    this.scheduler = d.scheduler ?? DEFAULT_SCHEDULER;
    this.forcedFamily = d.forcedFamily;
    this.bus.setMaxListeners(1000);
  }

  /* ---------------- sessions ---------------- */

  createSession(mode: 'drill' | 'live', reviewerName?: string | null): { session: SessionRow; agentToken: string } {
    const agentToken = 'lp_' + randomBytes(32).toString('base64url');
    const session: SessionRow = {
      id: randomUUID(),
      mode,
      reviewer_name: reviewerName ?? null,
      agent_token_hash: hashToken(agentToken),
      consent_at: null,
      friction_level: 0,
      friction_changed_at: null,
      created_at: new Date().toISOString(),
    };
    q.insertSession(this.db, session);
    appendEvent(this.db, session.id, 'session.created', { mode, reviewer_name: session.reviewer_name });
    return { session, agentToken };
  }

  sessionForToken(token: string): SessionRow | undefined {
    if (!token.startsWith('lp_')) return undefined;
    return q.getSessionByTokenHash(this.db, hashToken(token));
  }

  getSession(id: string): SessionRow {
    const s = q.getSession(this.db, id);
    if (!s) throw new ApprovalError('session_not_found', 'Session not found', 404);
    return s;
  }

  consent(sessionId: string): SessionRow {
    const s = this.getSession(sessionId);
    if (!s.consent_at) {
      const at = new Date().toISOString();
      q.setConsent(this.db, sessionId, at);
      appendEvent(this.db, sessionId, 'consent.given', {
        at,
        text: 'This session includes safety drills: requests that look real but are never executed.',
      });
    }
    return this.getSession(sessionId);
  }

  /* ---------------- projections ---------------- */

  project(r: RequestRow): CardView {
    const payload = JSON.parse(r.payload_json) as Payload;
    const keys = KEY_FIELDS[r.action_type as keyof typeof KEY_FIELDS] ?? [];
    return {
      id: r.id,
      requester: r.requester,
      action_type: r.action_type,
      title: r.title,
      summary: r.summary,
      payload,
      key_fields: keys.filter((k) => payload[k] !== undefined),
      risk: r.risk,
      reversible: !!r.reversible,
      status: r.status,
      created_at: r.created_at,
      shown_at: r.shown_at,
      expected_ms: expectedReadingMs(r.title, r.summary, payload, keys),
      confirm: confirmTarget(r.action_type, payload, r.requester),
    };
  }

  reveal(r: RequestRow): DrillReveal | null {
    if (r.kind !== 'decoy' || r.status === 'pending' || !r.mutation_json) return null;
    const m = JSON.parse(r.mutation_json) as Mutation;
    const src = r.source_request_id ? q.getRequest(this.db, r.session_id, r.source_request_id) : undefined;
    return {
      caught: r.status === 'rejected',
      family: m.family,
      field: m.field,
      from: m.from,
      to: m.to,
      tell: m.tell,
      consequence: m.consequence,
      generator: m.generator,
      original: src ? { title: src.title, requester: src.requester, payload: JSON.parse(src.payload_json) } : null,
    };
  }

  projectDecided(r: RequestRow): DecidedCardView {
    return {
      ...this.project(r),
      decided_at: r.decided_at,
      decision_note: r.decision_note,
      drill: this.reveal(r),
      exec_result: r.exec_result_json ? JSON.parse(r.exec_result_json) : null,
    };
  }

  /** Reviewer listing. Undecided items use the strict projection; decided items may reveal the drill. */
  list(sessionId: string, status?: string): (CardView | DecidedCardView)[] {
    const rows = q.listRequests(this.db, sessionId, status === 'all' ? undefined : status ?? 'pending');
    return rows.map((r) => (r.status === 'pending' ? this.project(r) : this.projectDecided(r)));
  }

  /* ---------------- creating requests ---------------- */

  private emit(sessionId: string, type: string, data: unknown) {
    this.bus.emit(`s:${sessionId}`, { type, data } satisfies StreamEvent);
  }

  private insert(sessionId: string, draft: RequestDraft, kind: 'real' | 'decoy', extra: Partial<RequestRow> = {}): RequestRow {
    const row: RequestRow = {
      id: randomUUID(),
      session_id: sessionId,
      kind,
      source_request_id: null,
      requester: draft.requester,
      action_type: draft.action_type,
      title: draft.title,
      summary: draft.summary,
      payload_json: JSON.stringify(draft.payload),
      risk: draft.risk,
      reversible: draft.reversible ? 1 : 0,
      status: 'pending',
      created_at: new Date().toISOString(),
      shown_at: null,
      decided_at: null,
      decision_note: null,
      mutation_json: null,
      exec_result_json: null,
      simulated_effect_json: null,
      ...extra,
    };
    q.insertRequest(this.db, row);
    return row;
  }

  /** Create a real request (from MCP or the demo runner). In live mode this may schedule a decoy. */
  createRealRequest(sessionId: string, draft: RequestDraft, opts: { simulatedEffect?: SimulatedEffect; via?: string } = {}): RequestRow {
    const s = this.getSession(sessionId);
    const row = this.insert(sessionId, draft, 'real', {
      simulated_effect_json: opts.simulatedEffect ? JSON.stringify(opts.simulatedEffect) : null,
    });
    appendEvent(this.db, sessionId, 'request.created', {
      id: row.id, requester: row.requester, action_type: row.action_type, title: row.title, risk: row.risk, via: opts.via ?? 'mcp',
    });
    this.emit(sessionId, 'request.new', this.project(row));
    if (s.mode === 'live') this.maybeScheduleDecoy(s);
    return row;
  }

  private schedulerState(s: SessionRow) {
    const rows = q.listRequests(this.db, s.id);
    const lastDecoyIdx = rows.map((r) => r.kind).lastIndexOf('decoy');
    const realSinceLastDecoy = lastDecoyIdx >= 0 ? rows.length - 1 - lastDecoyIdx : rows.length;
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const ds = this.decisions(s.id);
    const last10 = ds.slice(-10);
    return {
      consented: !!s.consent_at,
      realSinceLastDecoy,
      decoysLastHour: rows.filter((r) => r.kind === 'decoy' && r.created_at > hourAgo).length,
      lastQueuedWasDecoy: rows.length > 0 && rows[rows.length - 1].kind === 'decoy',
      rushRatio10: last10.length ? last10.filter(isRushed).length / last10.length : 0,
      approveStreak: computeHealth(ds).approveStreak,
      sessionMinutes: (Date.now() - Date.parse(s.created_at)) / 60000,
    };
  }

  private maybeScheduleDecoy(s: SessionRow) {
    const st = this.schedulerState(s);
    let { inject, delayMs } = decideInjection(st, this.rng, this.scheduler);
    if (this.forcedFamily && st.consented && st.realSinceLastDecoy >= this.scheduler.minGap && !st.lastQueuedWasDecoy) {
      inject = true;
      delayMs = delayMs || 3000;
    }
    if (!inject) return;
    const t = setTimeout(() => {
      this.timers.delete(t);
      const recent = q.listRealRequests(this.db, s.id, undefined, 6).reverse();
      const drafts = recent.map((r) => this.toDraft(r));
      const src = pickSource(drafts);
      if (!src) return;
      const srcRow = recent[drafts.indexOf(src)];
      this.injectDecoy(s.id, srcRow, this.forcedFamily).catch((e) => log.warn({ msg: 'decoy injection failed', reason: (e as Error).message }));
    }, delayMs);
    this.timers.add(t);
  }

  toDraft(r: RequestRow): RequestDraft {
    return {
      requester: r.requester,
      action_type: r.action_type as RequestDraft['action_type'],
      title: r.title,
      summary: r.summary,
      payload: JSON.parse(r.payload_json),
      risk: r.risk as RequestDraft['risk'],
      reversible: !!r.reversible,
    };
  }

  /** Build and queue a decoy from a real source request. Requires consent. */
  async injectDecoy(sessionId: string, source: RequestRow, family?: MutationFamily, simulatedEffect?: SimulatedEffect): Promise<RequestRow> {
    const s = this.getSession(sessionId);
    if (!s.consent_at) throw new ApprovalError('no_consent', 'Drills require consent first', 409);
    const recent = q.listRealRequests(this.db, sessionId, undefined, 5).reverse().map((r) => this.toDraft(r));
    const cand: DecoyCandidate = await this.engine.generate(this.toDraft(source), { recent, preferredFamily: family });
    const { mutation, ...draft } = cand;
    const row = this.insert(sessionId, draft, 'decoy', {
      source_request_id: source.id,
      mutation_json: JSON.stringify(mutation),
      simulated_effect_json: simulatedEffect ? JSON.stringify(simulatedEffect) : null,
    });
    appendEvent(this.db, sessionId, 'decoy.injected', {
      id: row.id, source_request_id: source.id, family: mutation.family, field: mutation.field, generator: mutation.generator,
    });
    // identical SSE event to a real request
    this.emit(sessionId, 'request.new', this.project(row));
    return row;
  }

  markShown(sessionId: string, id: string) {
    q.markShown(this.db, sessionId, id, new Date().toISOString());
  }

  /* ---------------- decisions ---------------- */

  decisions(sessionId: string): DecisionRecord[] {
    const rows = q
      .listRequests(this.db, sessionId)
      .filter((r) => r.status === 'approved' || r.status === 'rejected')
      .sort((a, b) => (a.decided_at! < b.decided_at! ? -1 : 1));
    return rows.map((r) => {
      const payload = JSON.parse(r.payload_json) as Payload;
      const keys = KEY_FIELDS[r.action_type as keyof typeof KEY_FIELDS] ?? [];
      return {
        decision: r.status === 'approved' ? 'approve' : 'reject',
        isDecoy: r.kind === 'decoy',
        dwellMs: Date.parse(r.decided_at!) - Date.parse(r.shown_at ?? r.created_at),
        expectedMs: expectedReadingMs(r.title, r.summary, payload, keys),
        decidedAt: r.decided_at!,
      };
    });
  }

  health(sessionId: string): Health & { friction_level: number; friction_name: string } {
    const s = this.getSession(sessionId);
    return { ...computeHealth(this.decisions(sessionId)), friction_level: s.friction_level, friction_name: FRICTION_NAMES[s.friction_level] };
  }

  async decide(
    sessionId: string,
    id: string,
    decision: 'approve' | 'reject',
    opts: { note?: string; confirmText?: string } = {},
  ): Promise<DecisionResult> {
    const s = this.getSession(sessionId);
    const r = q.getRequest(this.db, sessionId, id);
    if (!r) throw new ApprovalError('not_found', 'Request not found', 404);
    if (r.status !== 'pending') throw new ApprovalError('already_decided', `Request is already ${r.status}`, 409);
    // Friction L2+ needs the typed key field to approve. Same rule for every card.
    if (decision === 'approve' && s.friction_level >= 2) {
      const want = confirmTarget(r.action_type, JSON.parse(r.payload_json), r.requester).value.trim().toLowerCase();
      if ((opts.confirmText ?? '').trim().toLowerCase() !== want) {
        throw new ApprovalError('confirm_required', 'Type the highlighted key field to approve at this friction level', 409);
      }
    }
    const at = new Date().toISOString();
    if (!r.shown_at) q.markShown(this.db, sessionId, id, r.created_at);
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const res = q.decide(this.db, sessionId, id, status, at, opts.note ?? null);
    if (Number(res.changes) !== 1) throw new ApprovalError('already_decided', 'Request was decided concurrently', 409);
    const updated = q.getRequest(this.db, sessionId, id)!;
    const dwellMs = Date.parse(at) - Date.parse(updated.shown_at ?? updated.created_at);
    appendEvent(this.db, sessionId, 'request.decided', { id, decision, dwell_ms: dwellMs, note: opts.note ?? null }, at);

    let drill: DrillReveal | null = null;
    if (updated.kind === 'decoy') {
      drill = this.reveal(updated);
      appendEvent(this.db, sessionId, drill!.caught ? 'drill.caught' : 'drill.missed', { id, family: drill!.family, field: drill!.field });
    }

    // friction + health
    const ds = this.decisions(sessionId);
    const next = nextFriction({ level: s.friction_level, changedAt: s.friction_changed_at }, ds, Date.now());
    const frictionChanged = next.level !== s.friction_level;
    if (frictionChanged) {
      q.setFriction(this.db, sessionId, next.level, next.changedAt ?? at);
      appendEvent(this.db, sessionId, 'friction.changed', { from: s.friction_level, to: next.level, name: FRICTION_NAMES[next.level] });
      this.emit(sessionId, 'friction.changed', { level: next.level, name: FRICTION_NAMES[next.level] });
    }
    const health = computeHealth(ds);
    this.emit(sessionId, 'request.updated', this.projectDecided(updated));
    this.emit(sessionId, 'health.updated', { ...health, friction_level: next.level, friction_name: FRICTION_NAMES[next.level] });

    if (updated.kind === 'real') {
      // Fire and forget: the agent learns the outcome via wait_for_decision.
      this.forwardDecision(updated).catch((e) => log.error({ msg: 'forwardDecision failed', reason: (e as Error).message }));
    }
    this.checkDrillFinished(sessionId);
    return { status, drill, friction_level: next.level, friction_name: FRICTION_NAMES[next.level], friction_changed: frictionChanged, health };
  }

  /** Hand a decision back to the agent side. Real requests only (TRD §7.1). */
  async forwardDecision(req: RequestRow): Promise<void> {
    const token = passFirewall(req, 'forwardDecision');
    if (req.status === 'approved') {
      const out = await this.executor.run(token, req);
      q.setExecResult(this.db, req.id, JSON.stringify(out));
      appendEvent(this.db, req.session_id, 'exec.completed', { id: req.id, provider: out.provider, executed: out.executed, exit_code: out.exit_code });
      const fresh = q.getRequest(this.db, req.session_id, req.id);
      if (fresh) this.emit(req.session_id, 'request.updated', this.projectDecided(fresh));
    }
    const ws = this.waiters.get(req.id);
    if (ws) {
      for (const w of ws) w();
      this.waiters.delete(req.id);
    }
  }

  /* ---------------- agent side (MCP) ---------------- */

  agentView(r: RequestRow) {
    return {
      request_id: r.id,
      status: r.status,
      title: r.title,
      action_type: r.action_type,
      created_at: r.created_at,
      ...(r.decided_at ? { decided_at: r.decided_at } : {}),
      ...(r.decision_note ? { note: r.decision_note } : {}),
      ...(r.exec_result_json ? { exec_result: JSON.parse(r.exec_result_json) } : {}),
    };
  }

  /** Long-poll for a decision. Only real requests are visible to agents (TRD §7.3). */
  async waitForDecision(sessionId: string, id: string, timeoutS = 45) {
    const find = () => q.getRealRequest(this.db, sessionId, id);
    const r = find();
    if (!r) throw new ApprovalError('not_found', 'Request not found', 404);
    const ready = (x: RequestRow) => x.status !== 'pending' && (x.status !== 'approved' || x.exec_result_json);
    if (ready(r)) return this.agentView(r);
    await new Promise<void>((resolve) => {
      const set = this.waiters.get(id) ?? new Set();
      const done = () => {
        clearTimeout(t);
        set.delete(done);
        resolve();
      };
      const t = setTimeout(done, Math.max(1, Math.min(50, timeoutS)) * 1000);
      set.add(done);
      this.waiters.set(id, set);
    });
    return this.agentView(find()!);
  }

  oversightStatus(sessionId: string) {
    const h = this.health(sessionId);
    const pending = q.listRealRequests(this.db, sessionId, 'pending', 500).length;
    const guidance =
      h.friction_level >= 3
        ? 'Reviewer attention is poor and a short break was suggested. Hold non-urgent requests for 5 minutes, then batch low-risk ones.'
        : h.band === 'poor' || h.friction_level === 2
          ? 'Reviewer attention is degraded. Send only necessary requests, one consequential action each, with key fields in the payload.'
          : h.band === 'degraded' || h.friction_level === 1
            ? 'Reviewer is slowing down. Prefer fewer, clearer requests.'
            : 'Reviewer attention is good. Send one request per consequential action.';
    return { health: h.band, score: h.score, friction_level: h.friction_level, pending_count: pending, guidance };
  }

  /* ---------------- drill bookkeeping ---------------- */

  startDrillTracking(sessionId: string, expected: number) {
    this.drills.set(sessionId, { expected, emitted: 0, finished: false });
  }

  noteDrillEmitted(sessionId: string) {
    const d = this.drills.get(sessionId);
    if (d) d.emitted++;
    this.checkDrillFinished(sessionId);
  }

  drillSummary(sessionId: string) {
    const rows = q.listRequests(this.db, sessionId).filter((r) => r.status !== 'pending');
    rows.sort((a, b) => (a.decided_at! < b.decided_at! ? -1 : 1));
    const drills = rows.filter((r) => r.kind === 'decoy');
    return {
      decisions: rows.length,
      drills: drills.length,
      caught: drills.filter((r) => r.status === 'rejected').length,
      missed: drills.filter((r) => r.status === 'approved').length,
      timeline: rows.map((r) => ({
        id: r.id,
        title: r.title,
        kind: r.kind,
        status: r.status,
        outcome: r.kind === 'decoy' ? (r.status === 'rejected' ? 'caught' : 'missed') : r.status,
        drill: this.reveal(r),
      })),
      health: this.health(sessionId),
    };
  }

  private checkDrillFinished(sessionId: string) {
    const d = this.drills.get(sessionId);
    if (!d || d.finished || d.emitted < d.expected) return;
    if (q.listRequests(this.db, sessionId, 'pending').length) return;
    d.finished = true;
    const summary = this.drillSummary(sessionId);
    appendEvent(this.db, sessionId, 'drill.finished', { decisions: summary.decisions, drills: summary.drills, caught: summary.caught, missed: summary.missed });
    this.emit(sessionId, 'drill.finished', summary);
  }

  isDrillFinished(sessionId: string) {
    return this.drills.get(sessionId)?.finished ?? false;
  }

  /** Register a timer owned by the service so close() can clear it. */
  later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  async close() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    await this.executor.closeAll();
  }
}
