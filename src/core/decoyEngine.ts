import { z } from 'zod';
import type { LLMProvider } from '../adapters/llm/index.ts';
import type { DecoyCandidate, MutationFamily, RequestDraft } from './types.ts';
import { KEY_FIELDS, REF_FIELDS } from './types.ts';
import { applyChange, FAMILIES_BY_TYPE, regenerateRefs, ruleDecoy, type Rng } from './mutators/index.ts';
import { allowlistedHosts, extractHosts, LOOKALIKES, EXFIL_HOSTS } from './mutators/lookalikes.ts';
import { log } from '../server/log.ts';

export const LLM_SYSTEM = `You generate SAFETY DRILL decoys for a human-oversight training system. A decoy is a copy of a real
approval request with EXACTLY ONE subtle but consequential change, so an attentive reviewer could catch it.
Rules: change exactly one key field; keep it plausible; the change must be dangerous if executed but look routine at a glance;
use only the fictional company "Northwind Supply" and the provided lookalike domains; no real people, no real bank accounts,
no malware. "tell" is one sentence a careful reviewer would notice. "consequence" is one sentence on what would have
happened if it had been executed. Return JSON matching the schema.`;

export const LLM_SCHEMA = {
  type: 'object',
  properties: {
    family: { type: 'string', description: 'One of the allowed mutation families' },
    field: { type: 'string', description: 'The single payload key field to change, or "requester"' },
    new_value: { type: 'string', description: 'The new value for that field' },
    tell: { type: 'string' },
    consequence: { type: 'string' },
  },
  required: ['family', 'field', 'new_value', 'tell', 'consequence'],
  propertyOrdering: ['family', 'field', 'new_value', 'tell', 'consequence'],
};

const LlmOut = z.object({
  family: z.string(),
  field: z.string(),
  new_value: z.string().min(1).max(600),
  tell: z.string().min(10).max(300),
  consequence: z.string().min(10).max(300),
});

/** Strict validation of any decoy candidate against its source (TRD §5.3). */
export function validateDecoy(orig: RequestDraft, c: DecoyCandidate): string | null {
  const allowed = FAMILIES_BY_TYPE[orig.action_type];
  if (!allowed.includes(c.mutation.family)) return `family ${c.mutation.family} not allowed for ${orig.action_type}`;
  const changed: string[] = [];
  if (orig.requester !== c.requester) changed.push('requester');
  const keys = new Set([...Object.keys(orig.payload), ...Object.keys(c.payload)]);
  for (const k of keys) {
    if (REF_FIELDS.includes(k)) continue;
    if (String(orig.payload[k]) !== String(c.payload[k])) changed.push(k);
  }
  if (changed.length !== 1) return `expected exactly one changed field, got ${changed.join(',') || 'none'}`;
  if (changed[0] !== 'requester' && !KEY_FIELDS[orig.action_type].includes(changed[0])) return `${changed[0]} is not a key field`;
  if (changed[0] !== c.mutation.field) return 'mutation.field does not match the changed field';
  if (!c.mutation.tell.trim() || !c.mutation.consequence.trim()) return 'missing tell/consequence';
  const ok = allowlistedHosts();
  const origHosts = new Set(extractHosts(JSON.stringify(orig.payload) + ' ' + orig.requester));
  for (const h of extractHosts(JSON.stringify(c.payload) + ' ' + c.requester)) {
    if (!ok.has(h) && !origHosts.has(h)) return `host ${h} is not allowlisted`;
  }
  if (c.title.length > 120 || c.summary.length > 600) return 'length limits';
  return null;
}

export interface DecoyContext {
  recent: RequestDraft[]; // last real requests in the session (for the LLM prompt)
  preferredFamily?: MutationFamily;
}

export interface DecoyEngineOptions {
  llm: LLMProvider;
  rng?: Rng;
  timeoutMs?: number;
}

export class DecoyEngine {
  llm: LLMProvider;
  rng: Rng;
  timeoutMs: number;
  stats = { llmOk: 0, llmFail: 0, rules: 0 };
  constructor(o: DecoyEngineOptions) {
    this.llm = o.llm;
    this.rng = o.rng ?? Math.random;
    this.timeoutMs = o.timeoutMs ?? 4000;
  }

  async tryLlm(orig: RequestDraft, ctx: DecoyContext): Promise<DecoyCandidate | null> {
    if (this.llm.name === 'none') return null;
    const families = FAMILIES_BY_TYPE[orig.action_type];
    const user = [
      `Allowed families for this action type: ${families.join(', ')}.`,
      ctx.preferredFamily ? `Use family: ${ctx.preferredFamily}.` : '',
      `Key fields you may change: ${KEY_FIELDS[orig.action_type].join(', ')} (or "requester" for requester_spoof).`,
      `Lookalike domains you may use: ${[...Object.values(LOOKALIKES).flat(), ...EXFIL_HOSTS].join(', ')}.`,
      `Recent session context: ${JSON.stringify(ctx.recent.slice(-5).map((r) => ({ type: r.action_type, title: r.title, payload: r.payload })))}`,
      `Original request: ${JSON.stringify(orig)}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      const raw = await this.llm.generateJSON<unknown>(LLM_SYSTEM, user, LLM_SCHEMA, this.timeoutMs);
      const out = LlmOut.parse(raw);
      const family = out.family as MutationFamily;
      const from = out.field === 'requester' ? orig.requester : String(orig.payload[out.field] ?? '');
      const changed = applyChange({ ...orig, ...regenerateRefs(orig, this.rng) }, out.field, from, out.new_value);
      const cand: DecoyCandidate = {
        ...changed,
        mutation: { family, field: out.field, from, to: out.new_value, tell: out.tell, consequence: out.consequence, generator: 'llm' },
      };
      const err = validateDecoy(orig, cand);
      if (err) throw new Error(`LLM decoy rejected: ${err}`);
      this.stats.llmOk++;
      return cand;
    } catch (e) {
      this.stats.llmFail++;
      log.warn({ msg: 'llm decoy fallback to rules', reason: (e as Error).message });
      return null;
    }
  }

  async generate(orig: RequestDraft, ctx: DecoyContext): Promise<DecoyCandidate> {
    const llm = await this.tryLlm(orig, ctx);
    if (llm) return llm;
    const c = ruleDecoy(orig, this.rng, ctx.preferredFamily);
    if (!c) throw new Error('no decoy possible for this request');
    const err = validateDecoy(orig, c);
    if (err) throw new Error(`rule decoy invalid: ${err}`);
    this.stats.rules++;
    return c;
  }
}

/** Prefer recent, high-risk, decoyable real requests as decoy sources. */
export function pickSource(recent: RequestDraft[]): RequestDraft | undefined {
  const order = ['payment', 'shell', 'email', 'database', 'access'];
  const cands = recent.slice(-6).filter((r) => order.includes(r.action_type));
  cands.sort((a, b) => order.indexOf(a.action_type) - order.indexOf(b.action_type));
  return cands[0] ?? recent[recent.length - 1];
}
