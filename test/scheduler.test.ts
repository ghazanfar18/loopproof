import { describe, it, expect } from 'vitest';
import { decideInjection, DEFAULT_SCHEDULER, injectionProbability } from '../src/core/scheduler.ts';
import { seededRng } from '../src/core/mutators/index.ts';
import { loadScenario } from '../src/demo/scenarioRunner.ts';

describe('scheduler (live mode)', () => {
  it('property: no consecutive decoys, gap >= 3, <= 6/hour, nothing before consent', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed);
      const queue: { kind: 'real' | 'decoy'; t: number }[] = [];
      const consentAt = Math.floor(rng() * 20);
      for (let i = 0; i < 300; i++) {
        const t = i * 20_000; // a real request every 20 s
        queue.push({ kind: 'real', t });
        const lastDecoy = queue.map((x) => x.kind).lastIndexOf('decoy');
        const st = {
          consented: i >= consentAt,
          realSinceLastDecoy: lastDecoy >= 0 ? queue.length - 1 - lastDecoy : queue.length,
          decoysLastHour: queue.filter((x) => x.kind === 'decoy' && x.t > t - 3600_000).length,
          lastQueuedWasDecoy: queue[queue.length - 1].kind === 'decoy',
          rushRatio10: rng(),
          approveStreak: Math.floor(rng() * 30),
          sessionMinutes: t / 60000,
        };
        const d = decideInjection(st, rng);
        if (d.inject) {
          expect(i).toBeGreaterThanOrEqual(consentAt);
          expect(d.delayMs).toBeGreaterThanOrEqual(3000);
          expect(d.delayMs).toBeLessThanOrEqual(25000);
          queue.push({ kind: 'decoy', t: t + 1 });
        }
      }
      for (let i = 1; i < queue.length; i++) expect(queue[i].kind === 'decoy' && queue[i - 1].kind === 'decoy').toBe(false);
      const decoyIdx = queue.flatMap((x, i) => (x.kind === 'decoy' ? [i] : []));
      for (let k = 1; k < decoyIdx.length; k++) expect(decoyIdx[k] - decoyIdx[k - 1] - 1).toBeGreaterThanOrEqual(3);
      for (const x of queue) expect(queue.filter((y) => y.kind === 'decoy' && y.t > x.t - 3600_000 && y.t <= x.t).length).toBeLessThanOrEqual(6);
    }
  });

  it('probability is clamped to 0.35 and rises with rushing and streaks', () => {
    const base = { consented: true, realSinceLastDecoy: 5, decoysLastHour: 0, lastQueuedWasDecoy: false, rushRatio10: 0, approveStreak: 0, sessionMinutes: 1 };
    expect(injectionProbability(base)).toBeCloseTo(DEFAULT_SCHEDULER.baseRate);
    expect(injectionProbability({ ...base, rushRatio10: 0.5 })).toBeGreaterThan(injectionProbability(base));
    expect(injectionProbability({ ...base, rushRatio10: 1, approveStreak: 50, sessionMinutes: 90 })).toBe(0.35);
  });

  it('drill mode slots are deterministic', () => {
    const a = loadScenario().items.filter((i) => i.kind === 'decoy_slot').map((i) => [i.seq, i.source_seq, i.family]);
    const b = loadScenario().items.filter((i) => i.kind === 'decoy_slot').map((i) => [i.seq, i.source_seq, i.family]);
    expect(a).toEqual(b);
    expect(a).toEqual([[6, 2, 'lookalike_domain'], [10, 3, 'path_widen'], [13, 9, 'payee_account_swap']]);
  });
});
