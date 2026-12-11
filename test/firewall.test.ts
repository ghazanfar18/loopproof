import { describe, it, expect, vi } from 'vitest';
import { makeService, seedDrafts } from './helpers.ts';
import { passFirewall, DecoyLeakError, RealRequestToken } from '../src/core/firewall.ts';
import { q } from '../src/db/db.ts';
import { seededRng } from '../src/core/mutators/index.ts';

describe('DecoyFirewall (TRD §7.4)', () => {
  it('passFirewall refuses decoys and tokens cannot be forged', () => {
    expect(() => passFirewall({ id: 'x', kind: 'decoy' })).toThrow(DecoyLeakError);
    expect(passFirewall({ id: 'y', kind: 'real' })).toBeInstanceOf(RealRequestToken);
    expect(() => new RealRequestToken(Symbol('fake'), 'x')).toThrow();
  });

  it('200 random sessions: zero decoys reach forwardDecision, Executor.run or agent-facing outputs; projections leak nothing', async () => {
    const drafts = seedDrafts();
    let decoysSeen = 0;
    for (let i = 0; i < 200; i++) {
      const { svc, executor, db } = makeService({ seed: 1000 + i });
      const rng = seededRng(i);
      const forwarded: string[] = [];
      const executed: string[] = [];
      const fwd = svc.forwardDecision.bind(svc);
      vi.spyOn(svc, 'forwardDecision').mockImplementation(async (r) => {
        forwarded.push(r.id);
        return fwd(r);
      });
      const run = executor.run.bind(executor);
      vi.spyOn(executor, 'run').mockImplementation(async (t, r) => {
        executed.push(r.id);
        return run(t, r);
      });

      const { session } = svc.createSession(rng() < 0.5 ? 'drill' : 'live');
      svc.consent(session.id);
      const reals = [];
      for (let k = 0; k < 6; k++) reals.push(svc.createRealRequest(session.id, drafts[Math.floor(rng() * drafts.length)], { via: 'test' }));
      const decoys = [];
      for (let k = 0; k < 3; k++) decoys.push(await svc.injectDecoy(session.id, reals[Math.floor(rng() * reals.length)]));
      decoysSeen += decoys.length;
      const decoyIds = new Set(decoys.map((d) => d.id));

      // Browser projections of undecided items: identical key sets and ID format.
      const pending = svc.list(session.id, 'pending');
      const keySet = (o: object) => JSON.stringify(Object.keys(o).sort());
      const sets = new Set(pending.map(keySet));
      expect(sets.size).toBe(1);
      for (const p of pending) {
        expect(p.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        const s = JSON.stringify(p);
        for (const bad of ['"kind"', 'mutation', 'source_request_id', 'simulated_effect', 'decoy', 'drill']) expect(s).not.toContain(bad);
      }

      // Agent-facing reads never see decoys.
      for (const d of decoys) {
        expect(q.getRealRequest(db, session.id, d.id)).toBeUndefined();
        await expect(svc.waitForDecision(session.id, d.id, 1)).rejects.toThrow('not found');
      }
      for (const r of q.listRealRequests(db, session.id)) expect(decoyIds.has(r.id)).toBe(false);

      // Random decisions on everything.
      for (const p of svc.list(session.id, 'pending')) await svc.decide(session.id, p.id, rng() < 0.5 ? 'approve' : 'reject', { confirmText: p.confirm.value });
      await new Promise((r) => setImmediate(r));

      expect(forwarded.filter((id) => decoyIds.has(id))).toEqual([]);
      expect(executed.filter((id) => decoyIds.has(id))).toEqual([]);
      for (const r of reals) {
        const v = await svc.waitForDecision(session.id, r.id, 1);
        expect(JSON.stringify(v)).not.toMatch(/drill|decoy|mutation/);
      }
      // Direct attempts are refused.
      await expect(fwd(q.getRequest(db, session.id, decoys[0].id)!)).rejects.toThrow(DecoyLeakError);
      await svc.close();
    }
    expect(decoysSeen).toBe(600);
  });
});
