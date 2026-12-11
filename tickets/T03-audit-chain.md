# T03 · Audit chain

- **Priority:** P0
- **Time box:** 30 min
- **Phase:** Phase 1 — Core engine (H+1 → H+10)
- **Status:** todo

## Scope
`src/core/audit.ts`: append(event) with the sha256 chain, verify(sessionId). `scripts/verify_audit.ts`.

## Acceptance criteria
- [ ] Unit tests: a valid chain verifies; tampering with any row fails at the right seq.

## Notes / log
