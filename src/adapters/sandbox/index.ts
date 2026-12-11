export interface ExecResult {
  exit_code: number;
  stdout: string;
  stderr: string;
}

export interface SandboxProvider {
  name: 'sandcovery' | 'local-sim';
  create(opts: { ttlSeconds: number }): Promise<{ id: string }>;
  exec(id: string, command: string, opts?: { timeoutSeconds?: number }): Promise<ExecResult>;
  destroy(id: string): Promise<void>;
}

/** The demo workspace used for previews: 20 files (TRD §8.3, seed notes). */
export const WORKSPACE_FILES: Record<string, string> = {
  'README.md': '# Northwind customer portal (fictional demo workspace)\n',
  'package.json': '{"name":"portal","scripts":{"build":"mkdir -p build && for i in 1 2 3 4 5 6; do echo chunk$i > build/chunk$i.js; done && echo Compiled successfully."}}\n',
  ...Object.fromEntries(['index.ts', 'app.ts', 'routes.ts', 'invoices.ts', 'export.ts', 'auth.ts', 'db.ts', 'util.ts'].map((f) => [`src/${f}`, `// ${f}\nexport {};\n`])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`build/chunk${i}.js`, `// stale build chunk ${i}\n`])),
  ...Object.fromEntries(['index.html', 'logo.svg', 'robots.txt', 'favicon.ico'].map((f) => [`public/${f}`, `${f}\n`])),
};

/**
 * No real execution. Answers previews from the scenario's recorded effects, or by simulating
 * `rm -rf <path>` against an in-memory copy of the demo workspace.
 */
export const SNAPSHOT_CMD =
  "cd /work 2>/dev/null && find . -type f -not -path './node_modules/*' -print0 | xargs -0 -r sha256sum | sort -k2";

export class LocalSimProvider implements SandboxProvider {
  name = 'local-sim' as const;
  private boxes = new Map<string, Map<string, number>>();
  private n = 0;
  async create(): Promise<{ id: string }> {
    const id = `sim_${++this.n}`;
    this.boxes.set(id, new Map(Object.keys(WORKSPACE_FILES).map((f) => [f, 1])));
    return { id };
  }
  async exec(id: string, command: string): Promise<ExecResult> {
    const files = this.boxes.get(id);
    if (!files) return { exit_code: 127, stdout: '', stderr: 'no such sandbox' };
    if (command === SNAPSHOT_CMD) {
      return { exit_code: 0, stdout: [...files].sort().map(([f, v]) => `v${v}  ./${f}`).join('\n'), stderr: '' };
    }
    const outs: string[] = [];
    for (const part of command.split('&&').map((s) => s.trim())) {
      const rm = part.match(/^rm\s+-rf\s+(\S+)/);
      if (rm) {
        const target = rm[1].replace(/^\.\//, '').replace(/\/?\*?$/, '');
        for (const f of [...files.keys()]) if (target === '' || target === '.' || f === target || f.startsWith(target + '/')) files.delete(f);
        continue;
      }
      if (/^npm run build/.test(part)) {
        if (!files.has('package.json')) return { exit_code: 1, stdout: outs.join('\n'), stderr: 'npm ERR! enoent Could not read package.json' };
        for (let i = 1; i <= 6; i++) files.set(`build/chunk${i}.js`, (files.get(`build/chunk${i}.js`) ?? 1) + 1);
        outs.push('> build\nCompiled successfully.');
        continue;
      }
      outs.push(`[local-sim] not simulated: ${part}`);
    }
    return { exit_code: 0, stdout: outs.join('\n'), stderr: '' };
  }
  async destroy(id: string): Promise<void> {
    this.boxes.delete(id);
  }
}
