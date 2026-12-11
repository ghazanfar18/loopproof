import type { AppContext } from './context.ts';
import { listEvents, verifyEvents } from '../core/audit.ts';
import { q } from '../db/db.ts';
import { FRICTION_NAMES } from '../core/friction.ts';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const ART14_MAPPING = [
  ['14(4)(a) understand capacities and limitations; monitor operation', 'Per-request cards with key fields; Oversight Health score with its formula; provenance badges'],
  ['14(4)(b) remain aware of automation bias', 'Live near-miss drills measure whether approvals are real reviews; approve-streak and rushed-decision signals'],
  ['14(4)(c) correctly interpret the system output', 'Field-level diff and a one-sentence "tell" after every drill; Preview effect dry-runs'],
  ['14(4)(d) decide not to use, disregard, override or reverse the output', 'Every consequential action needs an explicit approve/reject; rejected actions are never forwarded'],
  ['14(4)(e) intervene or interrupt (stop button)', 'Friction levels up to Pause; agents receive "poor attention" guidance through get_oversight_status'],
];

export function buildReport(ctx: AppContext, sessionId: string) {
  const s = ctx.svc.getSession(sessionId);
  const rows = q.listRequests(ctx.db, sessionId);
  const decided = rows.filter((r) => r.status !== 'pending');
  const health = ctx.svc.health(sessionId);
  const events = listEvents(ctx.db, sessionId);
  const verification = verifyEvents(events);
  const ds = ctx.svc.decisions(sessionId);
  const dwell = ds.map((d) => d.dwellMs).sort((a, b) => a - b);
  const pct = (p: number) => (dwell.length ? dwell[Math.min(dwell.length - 1, Math.floor(p * dwell.length))] : null);
  const frictionTimeline = events
    .filter((e) => e.type === 'friction.changed')
    .map((e) => ({ ts: e.ts, ...(JSON.parse(e.data_json) as object) }));
  const consent = events.find((e) => e.type === 'consent.given');
  return {
    title: 'Human Oversight Effectiveness Report',
    generated_at: new Date().toISOString(),
    disclaimer: 'Supporting evidence, not legal advice. Demo data is from a fictional company (Northwind Supply).',
    session: { id: s.id, mode: s.mode, reviewer: s.reviewer_name, created_at: s.created_at, consent_at: s.consent_at },
    period: { from: rows[0]?.created_at ?? s.created_at, to: decided.at(-1)?.decided_at ?? new Date().toISOString() },
    totals: {
      requests: rows.length,
      decided: decided.length,
      approved: decided.filter((r) => r.status === 'approved').length,
      rejected: decided.filter((r) => r.status === 'rejected').length,
      drills: decided.filter((r) => r.kind === 'decoy').length,
      drills_caught: decided.filter((r) => r.kind === 'decoy' && r.status === 'rejected').length,
      drills_missed: decided.filter((r) => r.kind === 'decoy' && r.status === 'approved').length,
    },
    health: {
      score: health.score,
      band: health.band,
      catch_rate: health.catch,
      rush_ratio_last10: health.rushRatio10,
      approve_streak: health.approveStreak,
      formula: health.formula,
    },
    latency_ms: { median: pct(0.5), p90: pct(0.9), median_expected: health.medianExpectedMs },
    friction: { current: { level: s.friction_level, name: FRICTION_NAMES[s.friction_level] }, timeline: frictionTimeline },
    consent: consent ? { ts: consent.ts, ...(JSON.parse(consent.data_json) as object) } : null,
    decisions: decided.map((r) => ({
      id: r.id,
      title: r.title,
      action_type: r.action_type,
      requester: r.requester,
      decision: r.status,
      decided_at: r.decided_at,
      dwell_ms: Date.parse(r.decided_at!) - Date.parse(r.shown_at ?? r.created_at),
      drill: ctx.svc.reveal(r),
    })),
    eu_ai_act_art14_mapping: ART14_MAPPING.map(([clause, evidence]) => ({ clause, evidence })),
    audit: { verified: verification.ok, count: verification.count, head_hash: verification.head, failed_at: verification.failedAt ?? null, events },
  };
}

export type Report = ReturnType<typeof buildReport>;

export function reportHtml(r: Report): string {
  const pctTxt = (x: number) => `${Math.round(x * 100)}%`;
  const cr = r.health.catch_rate;
  const rows = r.decisions
    .map(
      (d) => `<tr><td>${esc(d.decided_at?.slice(11, 19))}</td><td>${esc(d.title)}</td><td>${esc(d.action_type)}</td><td>${esc(d.decision)}</td>
      <td>${(d.dwell_ms / 1000).toFixed(1)} s</td><td>${d.drill ? (d.drill.caught ? '✅ drill caught' : '⚠️ drill missed (never executed)') + `<br><small>${esc(d.drill.tell)}</small>` : 'real'}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(r.title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font-family:Inter,system-ui,sans-serif;color:#111827;max-width:960px;margin:32px auto;padding:0 20px;line-height:1.45}
h1{font-size:26px;margin:0 0 4px} h2{font-size:17px;margin:28px 0 8px;border-bottom:1px solid #e5e7eb;padding-bottom:4px}
.muted{color:#6b7280} table{width:100%;border-collapse:collapse;font-size:13px} td,th{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px} .card{border:1px solid #e5e7eb;border-radius:10px;padding:12px}
.big{font-size:24px;font-weight:700} .ok{color:#047857} .bad{color:#b45309} code{font-family:'JetBrains Mono',monospace;font-size:12px}
@media print{body{margin:0}.noprint{display:none}}
</style></head><body>
<p class="noprint"><button onclick="print()">Print / Save as PDF</button></p>
<h1>${esc(r.title)}</h1>
<div class="muted">Period ${esc(r.period.from)} → ${esc(r.period.to)} · Reviewer: ${esc(r.session.reviewer ?? 'anonymous')} · Session ${esc(r.session.id)} (${esc(r.session.mode)})</div>
<h2>Summary</h2>
<div class="grid">
<div class="card"><div class="muted">Oversight Health</div><div class="big">${r.health.score}</div>${esc(r.health.band)}</div>
<div class="card"><div class="muted">Drills caught</div><div class="big">${r.totals.drills_caught} / ${r.totals.drills}</div>catch rate ${pctTxt(cr.mean)} (80% range ${pctTxt(cr.low)}–${pctTxt(cr.high)})${cr.lowConfidence ? ', low confidence' : ''}</div>
<div class="card"><div class="muted">Decisions</div><div class="big">${r.totals.decided}</div>${r.totals.approved} approved · ${r.totals.rejected} rejected</div>
<div class="card"><div class="muted">Median decision time</div><div class="big">${r.latency_ms.median === null ? '–' : (r.latency_ms.median / 1000).toFixed(1) + ' s'}</div>expected reading ${r.latency_ms.median_expected === null ? '–' : (r.latency_ms.median_expected / 1000).toFixed(1) + ' s'}</div>
</div>
<p class="muted"><small>${esc(r.health.formula)}</small></p>
<h2>Consent</h2>
<p>${r.consent ? `Given at ${esc(r.consent.ts)}: “${esc((r.consent as { text?: string }).text)}”` : 'No consent recorded: no drills were injected.'}</p>
<h2>Friction timeline</h2>
<p>${r.friction.timeline.length ? r.friction.timeline.map((f) => `${esc(f.ts.slice(11, 19))}: ${esc((f as { name?: string }).name)}`).join(' → ') : 'No friction changes.'} (current: ${esc(r.friction.current.name)})</p>
<h2>Decisions</h2>
<table><tr><th>Time (UTC)</th><th>Request</th><th>Type</th><th>Decision</th><th>Dwell</th><th>Drill</th></tr>${rows}</table>
<h2>EU AI Act Art. 14(4) mapping</h2>
<table><tr><th>Clause</th><th>Evidence in this report</th></tr>${r.eu_ai_act_art14_mapping.map((m) => `<tr><td>${esc(m.clause)}</td><td>${esc(m.evidence)}</td></tr>`).join('')}</table>
<p class="muted"><small>${esc(r.disclaimer)}</small></p>
<h2>Audit chain</h2>
<p class="${r.audit.verified ? 'ok' : 'bad'}">${r.audit.verified ? '✅ Audit chain verified' : `❌ Audit chain FAILED at seq ${r.audit.failed_at}`} (${r.audit.count} events, head hash <code>${esc(r.audit.head_hash)}</code>).
Verify offline: <code>npm run verify-audit -- report.json</code></p>
<p class="muted"><small>Drills are never executed. Generated ${esc(r.generated_at)} by LoopProof.</small></p>
</body></html>`;
}
