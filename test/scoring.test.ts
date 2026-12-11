import { describe, it, expect } from 'vitest';
import { catchRate, computeHealth, isRushed, expectedReadingMs, bandOf, type DecisionRecord } from '../src/core/scoring.ts';
import { nextFriction, confirmTarget, PAUSE_MS } from '../src/core/friction.ts';

let clock = Date.parse('2026-12-12T10:00:00Z');
const d = (o: Partial<DecisionRecord> = {}): DecisionRecord => {
  clock += 10_000;
  return { decision: 'approve', isDecoy: false, dwellMs: 6000, expectedMs: 6000, decidedAt: new Date(clock).toISOString(), ...o };
};
const miss = () => d({ isDecoy: true, decision: 'approve', dwellMs: 1000 });
const caught = () => d({ isDecoy: true, decision: 'reject' });
const calm = () => d();
const rushed = () => d({ dwellMs: 500 });

describe('scoring', () => {
  it('beta posterior mean and 80% interval', () => {
    const c = catchRate(0, 0);
    expect(c.mean).toBeCloseTo(2 / 3);
    expect(c.low).toBeLessThan(c.mean);
    expect(c.high).toBeGreaterThan(c.mean);
    expect(c.lowConfidence).toBe(true);
    const c2 = catchRate(8, 1);
    expect(c2.mean).toBeCloseTo(10 / 12);
    expect(c2.lowConfidence).toBe(false);
    expect(c2.high - c2.low).toBeLessThan(c.high - c.low);
  });

  it('rushed detection and expected reading time', () => {
    expect(expectedReadingMs('a b c d', 'e f g h', { to: 'x' }, ['to'])).toBe(1500 + 9 * 250);
    expect(isRushed({ dwellMs: 1000, expectedMs: 4000 })).toBe(true);
    expect(isRushed({ dwellMs: 2000, expectedMs: 4000 })).toBe(false);
  });

  it('health bands', () => {
    expect(bandOf(80)).toBe('good');
    expect(bandOf(60)).toBe('degraded');
    expect(bandOf(40)).toBe('poor');
    expect(computeHealth([]).band).toBe('good'); // 100*(0.6*0.667+0.25+0.15) = 80
    const bad = [rushed(), miss(), rushed(), miss(), rushed(), miss(), rushed(), rushed(), miss(), rushed()];
    expect(computeHealth(bad).band).toBe('poor');
  });
});

describe('friction policy', () => {
  const at0 = { level: 0, changedAt: null };

  it('L0 → L1 on one miss', () => {
    expect(nextFriction(at0, [calm(), calm(), miss()], clock).level).toBe(1);
  });

  it('→ L2 on two misses in the last 10', () => {
    expect(nextFriction({ level: 1, changedAt: null }, [calm(), miss(), calm(), calm(), miss()], clock).level).toBe(2);
  });

  it('→ L3 on three misses in the last 15', () => {
    expect(nextFriction({ level: 2, changedAt: null }, [miss(), calm(), miss(), calm(), miss()], clock).level).toBe(3);
  });

  it('no escalation without new evidence (hysteresis)', () => {
    const ds = [miss(), calm()];
    expect(nextFriction(at0, ds, clock).level).toBe(0);
  });

  it('down one level after 2 catches in a row, and after 8 calm decisions', () => {
    const ds = [calm(), miss()];
    const s1 = nextFriction(at0, ds, clock);
    expect(s1.level).toBe(1);
    const more = [...ds, caught(), caught()];
    expect(nextFriction(s1, more, clock).level).toBe(0);

    const s2 = { level: 2, changedAt: ds[1].decidedAt };
    const calmRun = [...ds, ...Array.from({ length: 8 }, calm)];
    const after = nextFriction(s2, calmRun, clock);
    expect(after.level).toBe(1);
    // it does not drop two levels at once, and the run restarts from the change
    expect(nextFriction(after, [...calmRun, calm()], clock).level).toBe(1);
  });

  it('L3 leaves only after 5 minutes plus a catch', () => {
    const ds = [miss(), miss(), miss()];
    const s3 = nextFriction({ level: 2, changedAt: null }, ds, clock);
    expect(s3.level).toBe(3);
    const withCatch = [...ds, caught()];
    expect(nextFriction(s3, withCatch, Date.parse(s3.changedAt!) + 60_000).level).toBe(3);
    expect(nextFriction(s3, withCatch, Date.parse(s3.changedAt!) + PAUSE_MS + 1).level).toBe(2);
  });

  it('stays up while misses keep happening', () => {
    const s = { level: 1, changedAt: new Date(clock).toISOString() };
    expect(nextFriction(s, [caught(), miss(), caught()], clock).level).toBeGreaterThanOrEqual(1);
  });

  it('confirm targets derive from visible fields', () => {
    expect(confirmTarget('email', { to: 'a@harborpak.com' }, 'x').value).toBe('harborpak.com');
    expect(confirmTarget('shell', { command: 'rm -rf ./ && npm run build' }, 'x').value).toBe('./');
    expect(confirmTarget('payment', { payee_account: 'GB•• •••• •••• 9037' }, 'x').value).toBe('9037');
    expect(confirmTarget('access', { role: 'admin' }, 'x').value).toBe('admin');
  });
});
