import { computeHealth, isCaught, isMissed, isRushed, type DecisionRecord } from './scoring.ts';
import type { Payload } from './types.ts';

export const FRICTION_NAMES = ['Normal', 'Slow down', 'Confirm', 'Pause'] as const;
export const PAUSE_MS = 5 * 60 * 1000;

export interface FrictionState {
  level: number;
  changedAt: string | null; // ISO time of the last level change
}

/**
 * Friction policy (TRD §6.3) with hysteresis:
 * - Escalation is only evaluated on new evidence of inattention (the latest decision was a miss or was rushed).
 * - De-escalation is one level at a time and only from evidence gathered since the last level change.
 */
export function nextFriction(cur: FrictionState, ds: DecisionRecord[], nowMs: number): FrictionState {
  if (!ds.length) return cur;
  const last = ds[ds.length - 1];
  const misses = (n: number) => ds.slice(-n).filter(isMissed).length;
  const health = computeHealth(ds);

  let target = 0;
  if (misses(15) >= 3) target = 3;
  else if (health.band === 'poor' || misses(10) >= 2) target = 2;
  else if (health.band === 'degraded' || misses(5) >= 1) target = 1;

  const newEvidence = isMissed(last) || isRushed(last);
  if (newEvidence && target > cur.level) return { level: target, changedAt: last.decidedAt };
  if (cur.level === 0) return cur;

  const since = cur.changedAt ? ds.filter((d) => d.decidedAt > cur.changedAt!) : ds;
  if (since.some(isMissed)) return cur;
  const drills = since.filter((d) => d.isDecoy);
  const twoCatchesInARow = drills.length >= 2 && drills.slice(-2).every(isCaught);
  let calmRun = 0;
  for (let i = since.length - 1; i >= 0 && !isRushed(since[i]); i--) calmRun++;

  let down = false;
  if (cur.level === 3) {
    const elapsed = cur.changedAt ? nowMs - Date.parse(cur.changedAt) : Infinity;
    down = elapsed >= PAUSE_MS && drills.some(isCaught);
  } else {
    down = twoCatchesInARow || calmRun >= 8;
  }
  return down ? { level: cur.level - 1, changedAt: last.decidedAt } : cur;
}

/** What the reviewer must type at friction level 2 (derived from visible fields only; identical for real and decoy). */
export function confirmTarget(actionType: string, payload: Payload, requester: string): { label: string; value: string } {
  const s = (k: string) => (payload[k] === undefined ? '' : String(payload[k]));
  switch (actionType) {
    case 'payment': {
      const digits = s('payee_account').replace(/\D/g, '');
      return { label: 'Type the last 4 digits of the bank account to approve', value: digits.slice(-4) };
    }
    case 'email':
      return { label: 'Type the recipient domain to approve', value: s('to').split('@')[1] ?? s('to') };
    case 'shell': {
      const first = s('command').split(/&&|\|\||\||;/)[0].trim().split(/\s+/);
      return { label: 'Type the target of the command to approve', value: first[first.length - 1] ?? '' };
    }
    case 'access':
      return { label: 'Type the role being granted to approve', value: s('role') };
    case 'database':
      return { label: 'Type the database name to approve', value: s('database') };
    default:
      return { label: 'Type the requester name to approve', value: requester };
  }
}

export const FRICTION_UI = {
  1: { approveDelayMs: 3000 },
  2: { approveDelayMs: 0, typeToConfirm: true },
  3: { countdownMs: 10000, typeToConfirm: true },
} as const;
