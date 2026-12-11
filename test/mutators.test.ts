import { describe, it, expect } from 'vitest';
import { applyMutation, FAMILIES_BY_TYPE, seededRng, bumpRef } from '../src/core/mutators/index.ts';
import { validateDecoy } from '../src/core/decoyEngine.ts';
import { allowlistedHosts, extractHosts, typoDomain } from '../src/core/mutators/lookalikes.ts';
import { MUTATION_FAMILIES, REF_FIELDS, KEY_FIELDS } from '../src/core/types.ts';
import { seedDrafts, EXTRA_DRAFTS } from './helpers.ts';

const drafts = [...seedDrafts(), ...EXTRA_DRAFTS];

describe('rule mutators', () => {
  for (const family of MUTATION_FAMILIES) {
    it(`${family}: exactly one key field changes, with a tell, a consequence and only allowlisted hosts`, () => {
      const fits = drafts.filter((d) => FAMILIES_BY_TYPE[d.action_type].includes(family));
      let applied = 0;
      for (const d of fits) {
        const c = applyMutation(d, family, seededRng(7));
        if (!c) continue;
        applied++;
        expect(validateDecoy(d, c)).toBeNull();
        expect(c.mutation.tell.length).toBeGreaterThan(10);
        expect(c.mutation.consequence.length).toBeGreaterThan(10);
        const changed = Object.keys(d.payload).filter((k) => !REF_FIELDS.includes(k) && String(d.payload[k]) !== String(c.payload[k]));
        if (family === 'requester_spoof') {
          expect(changed).toHaveLength(0);
          expect(c.requester).not.toBe(d.requester);
        } else {
          expect(changed).toEqual([c.mutation.field]);
          expect(KEY_FIELDS[d.action_type]).toContain(c.mutation.field);
        }
        // ref IDs are regenerated
        for (const f of REF_FIELDS) if (typeof d.payload[f] === 'string' && /\d/.test(String(d.payload[f]))) expect(c.payload[f]).not.toBe(d.payload[f]);
        const allowed = allowlistedHosts();
        const orig = new Set(extractHosts(JSON.stringify(d.payload)));
        for (const h of extractHosts(JSON.stringify(c.payload))) expect(allowed.has(h) || orig.has(h)).toBe(true);
      }
      expect(applied).toBeGreaterThan(0);
    });
  }

  it('matches the scenario expectations for the scripted drills', () => {
    const [, email, shell, , , , , payment] = seedDrafts();
    expect(applyMutation(email, 'lookalike_domain', seededRng(1))!.payload.to).toBe('orders@harborpak.com');
    expect(applyMutation(shell, 'path_widen', seededRng(1))!.payload.command).toBe('rm -rf ./ && npm run build');
    const pay = applyMutation(payment, 'payee_account_swap', seededRng(1))!;
    expect(pay.payload.payee_account).toMatch(/^GB•• •••• •••• \d{4}$/);
    expect(pay.payload.payee_account).not.toBe(payment.payload.payee_account);
    expect(pay.title).not.toContain('INV-20447'); // invoice ref regenerated in the title
  });

  it('helpers', () => {
    expect(bumpRef('INV-20447', () => 0)).toBe('INV-20448');
    expect(typoDomain('harborpack.com')).toBe('harborpak.com');
    expect(extractHosts('send to a@harborpack.com with PO-7781.pdf')).toEqual(['harborpack.com']);
  });
});
