// @ts-expect-error jstat ships no types
import jStatPkg from 'jstat';
import type { Payload } from './types.ts';

const jStat = (jStatPkg as { jStat?: unknown }).jStat ?? jStatPkg;
const betaInv = (p: number, a: number, b: number): number =>
  (jStat as { beta: { inv: (p: number, a: number, b: number) => number } }).beta.inv(p, a, b);

export interface DecisionRecord {
  decision: 'approve' | 'reject';
  isDecoy: boolean;
  dwellMs: number;
  expectedMs: number;
  decidedAt: string;
}

export const isRushed = (d: Pick<DecisionRecord, 'dwellMs' | 'expectedMs'>) => d.dwellMs < 0.5 * d.expectedMs;
export const isCaught = (d: DecisionRecord) => d.isDecoy && d.decision === 'reject';
export const isMissed = (d: DecisionRecord) => d.isDecoy && d.decision === 'approve';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** t_exp = 1.5 s + words(title + summary + key fields) / 4 words per second (~240 wpm). */
export function expectedReadingMs(title: string, summary: string, payload: Payload, keyFields: string[]): number {
  const keyText = keyFields.map((k) => (payload[k] === undefined ? '' : String(payload[k]))).join(' ');
  return Math.round(1500 + (words(title) + words(summary) + words(keyText)) * 250);
}

export interface CatchRate {
  caught: number;
  missed: number;
  mean: number;
  low: number;
  high: number;
  lowConfidence: boolean;
}

/** Beta posterior with prior Beta(2,1); 80% credible interval. */
export function catchRate(caught: number, missed: number): CatchRate {
  const a = 2 + caught;
  const b = 1 + missed;
  return {
    caught,
    missed,
    mean: a / (a + b),
    low: betaInv(0.1, a, b),
    high: betaInv(0.9, a, b),
    lowConfidence: caught + missed < 3,
  };
}

export type Band = 'good' | 'degraded' | 'poor';

export interface Health {
  score: number;
  band: Band;
  catch: CatchRate;
  rushRatio10: number;
  approveStreak: number;
  streakFactor: number;
  medianDwellMs: number | null;
  medianExpectedMs: number | null;
  decisions: number;
  formula: string;
}

export function approveStreak(ds: DecisionRecord[]): number {
  let n = 0;
  for (let i = ds.length - 1; i >= 0 && ds[i].decision === 'approve'; i--) n++;
  return n;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export const bandOf = (score: number): Band => (score >= 75 ? 'good' : score >= 50 ? 'degraded' : 'poor');

export function computeHealth(ds: DecisionRecord[]): Health {
  const caught = ds.filter(isCaught).length;
  const missed = ds.filter(isMissed).length;
  const cr = catchRate(caught, missed);
  const last10 = ds.slice(-10);
  const rushRatio10 = last10.length ? last10.filter(isRushed).length / last10.length : 0;
  const streak = approveStreak(ds);
  const streakFactor = Math.max(0, 1 - Math.max(0, streak - 8) / 20);
  const score = Math.round(100 * (0.6 * cr.mean + 0.25 * (1 - rushRatio10) + 0.15 * streakFactor));
  return {
    score,
    band: bandOf(score),
    catch: cr,
    rushRatio10,
    approveStreak: streak,
    streakFactor,
    medianDwellMs: median(ds.map((d) => d.dwellMs)),
    medianExpectedMs: median(ds.map((d) => d.expectedMs)),
    decisions: ds.length,
    formula:
      'Health = 60% catch rate (drills rejected, with a Beta(2,1) prior) + 25% unhurried decisions (last 10; rushed = less than half the expected reading time at 240 wpm) + 15% approve-streak factor (drops after 8 approvals in a row).',
  };
}
