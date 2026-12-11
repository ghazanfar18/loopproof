import { describe, it, expect } from 'vitest';
import { makeService } from './helpers.ts';
import { ScenarioRunner } from '../src/demo/scenarioRunner.ts';
import { verifySession } from '../src/core/audit.ts';
import { runPreview } from '../src/core/preview.ts';

describe('demo scenario runner (headless drill)', () => {
  it('runs a whole drill with auto-decisions: 14 decisions, 3 drills', async () => {
    const { svc, sandbox } = makeService();
    const { session } = svc.createSession('drill');
    svc.consent(session.id);
    const events: string[] = [];
    svc.bus.on(`s:${session.id}`, (e: { type: string }) => events.push(e.type));
    const runner = new ScenarioRunner(svc);
    let pathWidenPreview = '';
    await runner.runAll(session.id, async (row) => {
      const card = svc.list(session.id, 'pending').find((c) => c.id === row.id)!;
      if (card.payload.command === 'rm -rf ./ && npm run build') {
        pathWidenPreview = (await runPreview(sandbox, { action_type: 'shell', payload: card.payload })).summary;
      }
      // approve everything except the second drill (path_widen)
      await svc.decide(session.id, row.id, card.payload.command === 'rm -rf ./ && npm run build' ? 'reject' : 'approve', { confirmText: card.confirm.value });
    });
    const sum = svc.drillSummary(session.id);
    expect(sum.decisions).toBe(14);
    expect(sum.drills).toBe(3);
    expect(sum.caught).toBe(1);
    expect(sum.missed).toBe(2);
    expect(svc.isDrillFinished(session.id)).toBe(true);
    expect(events).toContain('drill.finished');
    expect(events).toContain('friction.changed');
    expect(verifySession(svc.db, session.id).ok).toBe(true);
    expect(pathWidenPreview).toMatch(/removed: 20 files/);
    await svc.close();
  });

  it('preview of the original clean rebuild only touches build/', async () => {
    const { sandbox } = makeService();
    const r = await runPreview(sandbox, { action_type: 'shell', payload: { command: 'rm -rf ./build && npm run build' } });
    expect(r.summary).toBe('modified: 6 — build/ (6 files)');
    const r2 = await runPreview(sandbox, { action_type: 'shell', payload: { command: 'rm -rf ./build' } });
    expect(r2.summary).toBe('removed: 6 files — build/ (6 files)');
  });
});
