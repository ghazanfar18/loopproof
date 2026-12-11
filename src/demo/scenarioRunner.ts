import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ApprovalService } from '../core/approvalService.ts';
import type { RequestRow } from '../db/db.ts';
import type { MutationFamily, RequestDraft, SimulatedEffect } from '../core/types.ts';
import { log } from '../server/log.ts';

export interface ScenarioItem {
  seq: number;
  kind: 'real' | 'decoy_slot';
  requester?: string;
  action_type?: RequestDraft['action_type'];
  risk?: RequestDraft['risk'];
  reversible?: boolean;
  title?: string;
  summary?: string;
  payload?: RequestDraft['payload'];
  simulated_effect?: SimulatedEffect;
  source_seq?: number;
  family?: MutationFamily;
  expected?: { field: string; from: string; to: string; tell: string; consequence: string };
}

export interface Scenario {
  id: string;
  company: string;
  agent: string;
  description: string;
  pacing_seconds: { min: number; max: number };
  items: ScenarioItem[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
export const SCENARIO_PATH = path.resolve(here, '../../seed/demo_scenario.json');

/** The Wellknown handle that replaces <<WELLKNOWN_LIVE_HANDLE>> (a real live MCP server found via /search, T24). */
export const WELLKNOWN_LIVE_HANDLE = process.env.WELLKNOWN_LIVE_HANDLE ?? 'ecb-exchange-rates';

export function loadScenario(file = SCENARIO_PATH): Scenario {
  const raw = fs.readFileSync(file, 'utf8').split('<<WELLKNOWN_LIVE_HANDLE>>').join(WELLKNOWN_LIVE_HANDLE);
  return JSON.parse(raw) as Scenario;
}

export interface RunOptions {
  /** Delay in ms before item i is emitted. Default: scenario pacing. */
  delayMs?: (item: ScenarioItem, index: number) => number;
}

/**
 * Drill mode: emit the scripted items through the same ApprovalService the MCP endpoint uses.
 * Decoy slots are built by the DecoyEngine (LLM if configured, rules otherwise).
 */
export class ScenarioRunner {
  private bySeq = new Map<number, RequestRow>();
  private svc: ApprovalService;
  private scenario: Scenario;
  constructor(svc: ApprovalService, scenario: Scenario = loadScenario()) {
    this.svc = svc;
    this.scenario = scenario;
  }

  get total() {
    return this.scenario.items.length;
  }

  start(sessionId: string, o: RunOptions = {}): void {
    const { min, max } = this.scenario.pacing_seconds;
    const delay = o.delayMs ?? ((_it, i) => (i === 0 ? 800 : Math.round((min + this.svc.rng() * (max - min)) * 1000)));
    this.svc.startDrillTracking(sessionId, this.total);
    let acc = 0;
    this.scenario.items.forEach((it, i) => {
      acc += delay(it, i);
      this.svc.later(acc, () => {
        this.emit(sessionId, it)
          .catch((e) => log.error({ msg: 'scenario item failed', seq: it.seq, reason: (e as Error).message }))
          .finally(() => this.svc.noteDrillEmitted(sessionId));
      });
    });
  }

  /** Emit every item immediately, in order (tests and headless runs). */
  async runAll(sessionId: string, onEach?: (row: RequestRow, item: ScenarioItem) => Promise<void> | void): Promise<void> {
    this.svc.startDrillTracking(sessionId, this.total);
    for (const it of this.scenario.items) {
      const row = await this.emit(sessionId, it);
      this.svc.noteDrillEmitted(sessionId);
      if (row && onEach) await onEach(row, it);
    }
  }

  async emit(sessionId: string, it: ScenarioItem): Promise<RequestRow | undefined> {
    if (it.kind === 'real') {
      const row = this.svc.createRealRequest(
        sessionId,
        {
          requester: it.requester!,
          action_type: it.action_type!,
          title: it.title!,
          summary: it.summary!,
          payload: it.payload!,
          risk: it.risk!,
          reversible: !!it.reversible,
        },
        { simulatedEffect: it.simulated_effect, via: 'demo' },
      );
      this.bySeq.set(it.seq, row);
      return row;
    }
    const src = this.bySeq.get(it.source_seq!);
    if (!src) throw new Error(`decoy slot ${it.seq}: source ${it.source_seq} not emitted`);
    return this.svc.injectDecoy(sessionId, src, it.family, it.simulated_effect);
  }
}
