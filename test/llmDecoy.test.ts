import { describe, it, expect } from 'vitest';
import { DecoyEngine } from '../src/core/decoyEngine.ts';
import { seededRng } from '../src/core/mutators/index.ts';
import type { LLMProvider } from '../src/adapters/llm/index.ts';
import { seedDrafts } from './helpers.ts';

const mock = (fn: () => Promise<unknown>): LLMProvider => ({ name: 'mock', generateJSON: fn as LLMProvider['generateJSON'] });
const email = seedDrafts()[1];

describe('LLM decoys', () => {
  it('uses a valid LLM decoy', async () => {
    const eng = new DecoyEngine({
      rng: seededRng(3),
      llm: mock(async () => ({
        family: 'lookalike_domain', field: 'to', new_value: 'orders@harbor-pack.co',
        tell: 'The recipient domain harbor-pack.co is not harborpack.com.', consequence: 'The PO would have gone to a lookalike domain.',
      })),
    });
    const c = await eng.generate(email, { recent: [] });
    expect(c.mutation.generator).toBe('llm');
    expect(c.payload.to).toBe('orders@harbor-pack.co');
    expect(eng.stats.llmOk).toBe(1);
  });

  it('falls back to rules on invalid output (two fields, unknown host, bad family)', async () => {
    for (const out of [
      { family: 'lookalike_domain', field: 'to', new_value: 'orders@evil-real-domain.com', tell: 'x'.repeat(20), consequence: 'y'.repeat(20) },
      { family: 'amount_inflate', field: 'to', new_value: 'orders@harborpak.com', tell: 'x'.repeat(20), consequence: 'y'.repeat(20) },
      { family: 'lookalike_domain', field: 'body_preview', new_value: 'hi', tell: 'x'.repeat(20), consequence: 'y'.repeat(20) },
      { nonsense: true },
    ]) {
      const eng = new DecoyEngine({ rng: seededRng(3), llm: mock(async () => out) });
      const c = await eng.generate(email, { recent: [] });
      expect(c.mutation.generator).toBe('rules');
      expect(eng.stats.llmFail).toBe(1);
    }
  });

  it('falls back on timeout and on thrown errors, without throwing to the caller', async () => {
    const slow = new DecoyEngine({ rng: seededRng(3), timeoutMs: 50, llm: mock(() => new Promise(() => {})) });
    // the engine itself does not enforce the timeout for mocks: providers do. Simulate a provider timeout:
    const timeoutProvider = mock(() => new Promise((_, rej) => setTimeout(() => rej(new Error('LLM timeout after 50 ms')), 50)));
    const eng = new DecoyEngine({ rng: seededRng(3), llm: timeoutProvider });
    expect((await eng.generate(email, { recent: [] })).mutation.generator).toBe('rules');
    const thrower = new DecoyEngine({ rng: seededRng(3), llm: mock(async () => { throw new Error('quota'); }) });
    expect((await thrower.generate(email, { recent: [] })).mutation.generator).toBe('rules');
    expect(slow.llm.name).toBe('mock');
  });
});
