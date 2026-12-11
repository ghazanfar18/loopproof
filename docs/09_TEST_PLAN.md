# 09 — Test plan

## 1. Automated (Vitest, `npm test`, must be green before every deploy)

| Suite | What it proves |
|---|---|
| `audit.test.ts` | The chain verifies, and any edit is detected at the right seq |
| `firewall.test.ts` | **200 random sessions: zero decoys reach forwardDecision, Executor.run, or any MCP output. Browser projections of undecided real and decoy requests have identical keys and ID formats.** |
| `mutators.test.ts` | Every family changes exactly one key field, has a tell and consequence, and uses only allowlisted hosts. Ref IDs regenerated. |
| `llmDecoy.test.ts` | Mocked LLM: valid → used; invalid / timeout → rules fallback; no exception reaches the caller |
| `scheduler.test.ts` | Property: no consecutive decoys, gap ≥3, ≤6/hour, nothing before consent; drill mode slots are deterministic |
| `scoring.test.ts` | Beta mean/interval, rushed detection, health bands, every friction transition, hysteresis |
| `api.test.ts` (supertest) | Session → consent → list → decide (real & decoy) → drill payload only after decision; SSE event emitted |
| `mcp.test.ts` | SDK client over Streamable HTTP: list tools; request → REST decide → wait_for_decision returns it; bad token rejected; decoy IDs return "not found" |
| `sandcovery.int.test.ts` | (skipped without key) create → exec → destroy |
| `wellknown.int.test.ts` | (skipped without network) lookup returns one of the three provenance states |

## 2. E2E (Playwright, `npm run e2e`)
- `drill.spec.ts`: landing → drill → decide all 14 (approve all) → the finished screen reports 0/3 caught, and friction reached ≥L2 at some point. Rerun rejecting the drills → 3/3.
- No console errors. Screenshots saved to `submission/shots/` (reused in the deck/README).

## 3. Judge-path QA (manual, on PROD, incognito, ~10 min)
1. Open the demo URL cold. Note the wake time. The landing page renders correctly at 1440 px and 390 px widths.
2. Run the drill, rushing the first drill → the miss panel shows the diff + consequence and friction L1 is visible.
3. On the `rm -rf ./` drill, click Preview effect → see the result (Sandcovery or local-sim label). Reject → caught.
4. On the 3rd drill, try L2 type-to-confirm if active.
5. The finished screen renders. Download the report (JSON + HTML). The HTML says "Audit chain verified".
6. `/connect` → copy the command → run it in a local Claude Code → ask it to "use loopproof to request approval to delete ./tmp" → the card appears → approve → Claude gets "approved".
7. A provenance badge shows on the third-party tool request.
8. View the page source / network tab during a pending decoy: no `kind`, `mutation`, or `source_request_id` fields.
9. README links (demo, video, deck) all open.
Any failure in steps 1–6 is a blocker. Fix it before submitting.
