# T04 · ApprovalService + DecoyFirewall

- **Priority:** P0
- **Time box:** 60 min
- **Phase:** Phase 1 — Core engine (H+1 → H+10)
- **Status:** done

## Scope
create a real request, list pending (browser-safe projection), decide,
forwardDecision (real only), events. Implement TRD §7.

## Acceptance criteria
- [ ] `test/firewall.test.ts` (TRD §7.4) passes. The browser projection has identical keys for real and decoy.

## Notes / log
