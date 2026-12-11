import type { SandboxProvider } from '../adapters/sandbox/index.ts';
import type { RequestRow } from '../db/db.ts';
import { assertToken, type RealRequestToken } from './firewall.ts';
import { seedWorkspaceScript } from './preview.ts';
import { log } from '../server/log.ts';

export interface ExecOutcome {
  provider: string;
  executed: boolean;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  note?: string;
}

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Runs approved real shell actions in a per-session Sandcovery sandbox (lazy, TTL 30 min).
 * Requires a RealRequestToken, which only the DecoyFirewall can mint (TRD §7.2).
 */
export class Executor {
  private boxes = new Map<string, { id: string; createdAt: number }>();
  private sandbox: SandboxProvider;
  constructor(sandbox: SandboxProvider) {
    this.sandbox = sandbox;
  }

  async run(token: RealRequestToken, req: RequestRow): Promise<ExecOutcome> {
    assertToken(token, req, 'Executor.run');
    const payload = JSON.parse(req.payload_json) as Record<string, unknown>;
    if (req.action_type !== 'shell' && !req.simulated_effect_json) {
      return { provider: this.sandbox.name, executed: false, exit_code: null, stdout: '', stderr: '', note: 'Approved. The agent performs this action itself.' };
    }
    if (req.simulated_effect_json || this.sandbox.name === 'local-sim') {
      const eff = req.simulated_effect_json ? (JSON.parse(req.simulated_effect_json) as { exit_code: number; stdout: string }) : null;
      return {
        provider: 'local-sim',
        executed: false,
        exit_code: eff?.exit_code ?? null,
        stdout: eff?.stdout ?? '',
        stderr: '',
        note: eff ? 'Demo scenario: recorded result, nothing was executed.' : 'Approved. No sandbox configured, so nothing was executed.',
      };
    }
    if (req.action_type !== 'shell') {
      return { provider: this.sandbox.name, executed: false, exit_code: null, stdout: '', stderr: '', note: 'Approved. The agent performs this action itself.' };
    }
    try {
      const box = await this.boxFor(req.session_id);
      const r = await this.sandbox.exec(box, `cd /work && timeout 30 sh -c ${shq(String(payload.command ?? ''))}`, { timeoutSeconds: 40 });
      return { provider: this.sandbox.name, executed: true, ...r, stdout: r.stdout.slice(-4000), stderr: r.stderr.slice(-2000) };
    } catch (e) {
      log.warn({ msg: 'executor failed', reason: (e as Error).message });
      return { provider: this.sandbox.name, executed: false, exit_code: null, stdout: '', stderr: (e as Error).message, note: 'Sandbox execution failed.' };
    }
  }

  private async boxFor(sessionId: string): Promise<string> {
    const cur = this.boxes.get(sessionId);
    if (cur && Date.now() - cur.createdAt < 25 * 60 * 1000) return cur.id;
    const t0 = Date.now();
    const { id } = await this.sandbox.create({ ttlSeconds: 1800 });
    await this.sandbox.exec(id, seedWorkspaceScript());
    log.info({ msg: 'execution sandbox ready', provider: this.sandbox.name, ms: Date.now() - t0 });
    this.boxes.set(sessionId, { id, createdAt: Date.now() });
    return id;
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.boxes.values()].map((b) => this.sandbox.destroy(b.id).catch(() => undefined)));
    this.boxes.clear();
  }
}
