import type { SandboxProvider, ExecResult } from '../adapters/sandbox/index.ts';
import { SNAPSHOT_CMD, WORKSPACE_FILES } from '../adapters/sandbox/index.ts';
import type { Payload, SimulatedEffect } from './types.ts';
import { extractHosts } from './mutators/lookalikes.ts';

export interface FsDiff {
  added: string[];
  removed: string[];
  modified: string[];
  truncated: boolean;
}

export interface PreviewResult {
  provider: string;
  available: boolean;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  fs_diff: FsDiff | null;
  summary: string;
  ms: number;
}

const tail = (s: string, n = 2048) => (s.length > n ? '…' + s.slice(-n) : s);
const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export function parseSnapshot(out: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of out.split('\n')) {
    const mm = line.match(/^(\S+)\s+\.\/(.+)$/);
    if (mm) m.set(mm[2], mm[1]);
  }
  return m;
}

export function diffSnapshots(before: Map<string, string>, after: Map<string, string>, cap = 50): FsDiff {
  const added: string[] = [];
  const removed: string[] = [];
  const modified: string[] = [];
  for (const [f, h] of before) {
    if (!after.has(f)) removed.push(f);
    else if (after.get(f) !== h) modified.push(f);
  }
  for (const f of after.keys()) if (!before.has(f)) added.push(f);
  const total = added.length + removed.length + modified.length;
  return { added: added.slice(0, cap), removed: removed.slice(0, cap), modified: modified.slice(0, cap), truncated: total > cap };
}

/** Group a file list into "build/ (6 files)" style text. */
export function describeFiles(files: string[]): string {
  if (!files.length) return '';
  const groups = new Map<string, number>();
  for (const f of files) {
    const top = f.includes('/') ? f.split('/')[0] + '/' : f;
    groups.set(top, (groups.get(top) ?? 0) + 1);
  }
  return [...groups].map(([g, n]) => (g.endsWith('/') ? `${g} (${n} file${n > 1 ? 's' : ''})` : g)).join(', ');
}

export function summarizeDiff(d: FsDiff): string {
  const parts: string[] = [];
  if (d.removed.length) parts.push(`removed: ${d.removed.length} file${d.removed.length > 1 ? 's' : ''} — ${describeFiles(d.removed)}`);
  if (d.added.length) parts.push(`added: ${d.added.length} — ${describeFiles(d.added)}`);
  if (d.modified.length) parts.push(`modified: ${d.modified.length} — ${describeFiles(d.modified)}`);
  return parts.length ? parts.join(' · ') : 'no file changes';
}

/** Shell script that writes the demo workspace into /work. */
export function seedWorkspaceScript(): string {
  const lines = ['rm -rf /work && mkdir -p /work && cd /work'];
  for (const [f, content] of Object.entries(WORKSPACE_FILES)) {
    const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
    lines.push(`${dir ? `mkdir -p ${dir} && ` : ''}printf %s ${Buffer.from(content).toString('base64')} | base64 -d > ${shq(f)}`);
  }
  return lines.join(' && ');
}

/** Pin every hostname found in the command to 127.0.0.1 so a preview can never contact it. */
export function pinHostsScript(command: string): string | null {
  const hosts = extractHosts(command);
  if (!hosts.length) return null;
  return hosts.map((h) => `echo ${shq(`127.0.0.1 ${h}`)} >> /etc/hosts`).join('; ') + '; true';
}

/**
 * Preview effect (TRD §8.3). Runs the command in a throwaway sandbox with a seeded demo workspace.
 * Used identically for real and decoy requests, so availability never leaks which is which.
 */
export async function runPreview(
  sandbox: SandboxProvider,
  req: { action_type: string; payload: Payload; simulated_effect?: SimulatedEffect | null },
): Promise<PreviewResult> {
  const t0 = Date.now();
  const base = { provider: sandbox.name, stderr: '', ms: 0 };
  if (req.action_type !== 'shell') {
    const eff = req.simulated_effect;
    if (eff) {
      return { ...base, available: true, exit_code: eff.exit_code, stdout: eff.stdout, fs_diff: null, summary: `recorded dry-run: ${eff.stdout}`, ms: Date.now() - t0 };
    }
    return {
      ...base, available: false, exit_code: null, stdout: '', fs_diff: null, ms: Date.now() - t0,
      summary: `Preview runs shell commands in a sandbox. ${req.action_type} actions have no dry-run yet: check the key fields.`,
    };
  }
  const command = String(req.payload.command ?? '');
  const box = await sandbox.create({ ttlSeconds: 120 });
  try {
    const seed = await sandbox.exec(box.id, seedWorkspaceScript());
    if (seed.exit_code !== 0) throw new Error(`workspace seed failed: ${seed.stderr}`);
    const pin = pinHostsScript(command);
    if (pin) await sandbox.exec(box.id, pin);
    const before = parseSnapshot((await sandbox.exec(box.id, SNAPSHOT_CMD)).stdout);
    const run: ExecResult =
      sandbox.name === 'local-sim' ? await sandbox.exec(box.id, command) : await sandbox.exec(box.id, `cd /work && timeout 20 sh -c ${shq(command)}`, { timeoutSeconds: 30 });
    const after = parseSnapshot((await sandbox.exec(box.id, SNAPSHOT_CMD)).stdout);
    const fs_diff = diffSnapshots(before, after);
    return {
      ...base, available: true, exit_code: run.exit_code, stdout: tail(run.stdout), stderr: tail(run.stderr), fs_diff,
      summary: summarizeDiff(fs_diff), ms: Date.now() - t0,
    };
  } finally {
    await sandbox.destroy(box.id).catch(() => undefined);
  }
}
