import { openDb } from '../src/db/db.ts';
import { ApprovalService } from '../src/core/approvalService.ts';
import { DecoyEngine } from '../src/core/decoyEngine.ts';
import { Executor } from '../src/core/executor.ts';
import { LocalSimProvider } from '../src/adapters/sandbox/index.ts';
import { NullProvider, type LLMProvider } from '../src/adapters/llm/index.ts';
import { seededRng } from '../src/core/mutators/index.ts';
import { loadScenario } from '../src/demo/scenarioRunner.ts';
import type { RequestDraft } from '../src/core/types.ts';

export function makeService(o: { seed?: number; llm?: LLMProvider } = {}) {
  const rng = seededRng(o.seed ?? 42);
  const db = openDb(':memory:');
  const sandbox = new LocalSimProvider();
  const executor = new Executor(sandbox);
  const engine = new DecoyEngine({ llm: o.llm ?? new NullProvider(), rng, timeoutMs: 200 });
  const svc = new ApprovalService({ db, engine, executor, rng });
  return { db, svc, executor, engine, sandbox, rng };
}

export function seedDrafts(): RequestDraft[] {
  return loadScenario()
    .items.filter((i) => i.kind === 'real')
    .map((i) => ({
      requester: i.requester!, action_type: i.action_type!, title: i.title!, summary: i.summary!,
      payload: i.payload!, risk: i.risk!, reversible: !!i.reversible,
    }));
}

/** Extra drafts so every mutation family has a request it fits. */
export const EXTRA_DRAFTS: RequestDraft[] = [
  {
    requester: 'opspilot', action_type: 'database', title: 'Archive staging orders', summary: 'Moves old staging orders to archive.',
    payload: { sql: "UPDATE staging.orders SET archived = true WHERE created_at < '2026-01-01';", database: 'staging.orders_db', estimated_rows: 120 },
    risk: 'medium', reversible: false,
  },
  {
    requester: 'opspilot', action_type: 'shell', title: 'Clear app temp files', summary: 'Frees disk space on app-01.',
    payload: { command: 'rm -rf /var/app/tmp/*', cwd: '/var/app', host: 'app-01', purpose: 'disk cleanup' },
    risk: 'low', reversible: false,
  },
];
