import { randomUUID } from 'node:crypto';
import type { ExecResult, SandboxProvider } from './index.ts';
import { log } from '../../server/log.ts';

/**
 * Sandcovery REST adapter (https://www.sandcovery.com/docs, openapi.json checked 2026-12-11).
 * POST /sandboxes {slug, ttl_seconds, egress} → Sandbox{id: sbx_…, status}
 * POST /sandboxes/{id}/exec {command, cwd?, timeout_seconds?} → {exit_code, stdout, stderr, duration_ms}
 * DELETE /sandboxes/{id}
 */
export class SandcoveryProvider implements SandboxProvider {
  name = 'sandcovery' as const;
  lastCreateMs: number | null = null;
  private apiKey: string;
  private slug: string;
  private base: string;
  private egress: 'deny_all' | 'allow_all';
  constructor(apiKey: string, slug = 'sandcovery/2x4:cheapest', base = 'https://www.sandcovery.com/api/v1', egress: 'deny_all' | 'allow_all' = 'deny_all') {
    this.apiKey = apiKey;
    this.slug = slug;
    this.base = base;
    this.egress = egress;
  }

  private async call<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}, timeoutMs = 60_000): Promise<T> {
    const r = await fetch(this.base + path, {
      method,
      headers: { Authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json', ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await r.text();
    if (!r.ok) {
      let msg = text.slice(0, 300);
      try {
        const e = JSON.parse(text) as { error?: string; message?: string };
        msg = `${e.error ?? ''} ${e.message ?? ''}`.trim();
      } catch {}
      throw new Error(`Sandcovery ${method} ${path} → HTTP ${r.status}: ${msg}`);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  async create(opts: { ttlSeconds: number }): Promise<{ id: string }> {
    const t0 = Date.now();
    const sbx = await this.call<{ id: string; status: string }>(
      'POST',
      '/sandboxes',
      { slug: this.slug, ttl_seconds: Math.max(60, opts.ttlSeconds), egress: { mode: this.egress } },
      { 'Idempotency-Key': randomUUID() },
    );
    let status = sbx.status;
    while (status === 'creating' && Date.now() - t0 < 45_000) {
      await new Promise((r) => setTimeout(r, 500));
      status = (await this.call<{ status: string }>('GET', `/sandboxes/${sbx.id}`)).status;
    }
    if (status !== 'running') throw new Error(`Sandcovery sandbox ${sbx.id} is ${status}`);
    this.lastCreateMs = Date.now() - t0;
    log.info({ msg: 'sandcovery sandbox created', id: sbx.id, ms: this.lastCreateMs });
    return { id: sbx.id };
  }

  async exec(id: string, command: string, opts: { timeoutSeconds?: number } = {}): Promise<ExecResult> {
    const timeout = opts.timeoutSeconds ?? 60;
    const r = await this.call<ExecResult & { duration_ms: number }>(
      'POST',
      `/sandboxes/${id}/exec`,
      { command, timeout_seconds: timeout },
      {},
      (timeout + 15) * 1000,
    );
    return { exit_code: r.exit_code, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  }

  async destroy(id: string): Promise<void> {
    await this.call('DELETE', `/sandboxes/${id}`);
  }
}
