# T06 · LLM adapter + LLM decoys

- **Priority:** P0
- **Time box:** 60 min
- **Phase:** Phase 1 — Core engine (H+1 → H+10)
- **Status:** todo

## Scope
Gemini provider (confirm the model ID), JSON-schema output, 4-s timeout, zod validation, fallback to rules.

## Acceptance criteria
- [ ] With a key: ≥8/10 LLM decoys validate on the seed requests (log the rate). Without a key: falls back silently. Test with a mocked provider.

## Notes / log
