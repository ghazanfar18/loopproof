import type { Rng } from './mutators/index.ts';

export interface SchedulerState {
  consented: boolean;
  realSinceLastDecoy: number; // real requests queued since the last decoy (Infinity if none yet)
  decoysLastHour: number;
  lastQueuedWasDecoy: boolean;
  rushRatio10: number; // 0..1
  approveStreak: number;
  sessionMinutes: number;
}

export interface SchedulerConfig {
  baseRate: number; // DECOY_BASE_RATE
  maxPerHour: number; // DECOY_MAX_PER_HOUR
  minGap: number; // minimum real requests between decoys
}

export const DEFAULT_SCHEDULER: SchedulerConfig = { baseRate: 0.125, maxPerHour: 6, minGap: 3 };

export function injectionProbability(s: SchedulerState, c: SchedulerConfig = DEFAULT_SCHEDULER): number {
  const p = c.baseRate * (1 + s.rushRatio10 + Math.min(s.approveStreak, 20) / 20 + (s.sessionMinutes > 60 ? 0.3 : 0));
  return Math.max(0, Math.min(0.35, p));
}

/** Live-mode decision (TRD §6.1), called on every new real request. */
export function decideInjection(
  s: SchedulerState,
  rng: Rng,
  c: SchedulerConfig = DEFAULT_SCHEDULER,
): { inject: boolean; delayMs: number; p: number } {
  if (!s.consented) return { inject: false, delayMs: 0, p: 0 };
  if (s.realSinceLastDecoy < c.minGap || s.decoysLastHour >= c.maxPerHour || s.lastQueuedWasDecoy) return { inject: false, delayMs: 0, p: 0 };
  const p = injectionProbability(s, c);
  const inject = rng() < p;
  return { inject, delayMs: inject ? Math.round(3000 + rng() * 22000) : 0, p };
}

export function schedulerConfigFromEnv(env = process.env): SchedulerConfig {
  return {
    baseRate: Number(env.DECOY_BASE_RATE ?? DEFAULT_SCHEDULER.baseRate) || DEFAULT_SCHEDULER.baseRate,
    maxPerHour: Number(env.DECOY_MAX_PER_HOUR ?? DEFAULT_SCHEDULER.maxPerHour) || DEFAULT_SCHEDULER.maxPerHour,
    minGap: DEFAULT_SCHEDULER.minGap,
  };
}
