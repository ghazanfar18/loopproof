# 05 — Build tickets (execute in order)

Window: **2026-12-11 16:00 UTC → 2026-12-13 15:00 UTC** (21:00 PKT Fri → 20:00 PKT Sun).
"H+n" = hours after kickoff. Each ticket has a time box. If a ticket overruns its box by 50%, cut scope to its acceptance
criteria minimum, note it in `PROGRESS.md`, and move on.

Legend: **P0** core · **P1** sponsor/business · **P2** optional. ✅ = acceptance criteria.

---

## Phase 0 — Setup (H+0 → H+1)

**T00 · Pre-flight (P0, 10 min)**
Run `scripts/check_build_window.sh`. Read all docs. Check `.env` (checkpoint C1). Run `gh auth status`. Create `PROGRESS.md`.
✅ Window open. Keys present or missing ones listed for Ali. Plan logged.

**T01 · Repo scaffold (P0, 30 min)**
`git init`, public GitHub repo `loopproof` (`gh repo create loopproof --public --source . --push`). TypeScript + ESM, Express 5, Vite React app in `web/`,
Vitest, ESLint/Prettier (minimal), MIT LICENSE, `.gitignore` (`.env`, `data/`, `node_modules`, `dist`). Scripts: `dev`, `build`, `start`, `test`, `verify-audit`.
Copy the planning `docs/` and `seed/` into the repo.
✅ `npm run dev` serves "Hello LoopProof" on :8080 with the web app proxied. CI-free is fine.

**T02 · DB + migrations (P0, 20 min)**
SQLite schema from TRD §3, a tiny migration runner, typed query helpers.
✅ `npm test` covers create session/request/event round-trip.

## Phase 1 — Core engine (H+1 → H+10)

**T03 · Audit chain (P0, 30 min)** — `src/core/audit.ts`: append(event) with the sha256 chain, verify(sessionId). `scripts/verify_audit.ts`.
✅ Unit tests: a valid chain verifies; tampering with any row fails at the right seq.

**T04 · ApprovalService + DecoyFirewall (P0, 60 min)** — create a real request, list pending (browser-safe projection), decide,
forwardDecision (real only), events. Implement TRD §7.
✅ `test/firewall.test.ts` (TRD §7.4) passes. The browser projection has identical keys for real and decoy.

**T05 · Rule mutators (P0, 90 min)** — all families in TRD §5.2, plus a lookalike list, ID regeneration, and title/summary regeneration.
✅ For every family, a test shows exactly one key field changed, with a non-empty tell and consequence, and no non-allowlisted hosts.

**T06 · LLM adapter + LLM decoys (P0, 60 min)** — Gemini provider (confirm the model ID), JSON-schema output, 4-s timeout, zod validation, fallback to rules.
✅ With a key: ≥8/10 LLM decoys validate on the seed requests (log the rate). Without a key: falls back silently. Test with a mocked provider.

**T07 · Scheduler (P0, 45 min)** — TRD §6.1 live mode, plus drill mode from scripted slots.
✅ Property test: never 2 decoys in a row, gap ≥3, ≤6/hour, no injection before consent.

**T08 · Scoring + friction policy (P0, 60 min)** — TRD §6.2–6.3. Beta quantiles (use `jstat`).
✅ Unit tests for health bands, rushed detection, every friction transition up/down, and hysteresis.

**T09 · MCP server (P0, 90 min)** — Streamable HTTP at `/mcp`, the 4 tools + `approval_etiquette` prompt, Bearer token → session, long-poll `wait_for_decision`.
✅ MCP Inspector lists the tools and can request → (decide via REST) → get the decision. `claude mcp add --transport http …` works locally. An integration test uses the SDK client.

**T10 · REST + SSE API (P0, 60 min)** — TRD §4.3 (except the P1 endpoints). Cookie sessions. Rate limit.
✅ supertest suite: create session, consent, list, decide (real/decoy), drill payload only after decision, SSE event received.

**T11 · Demo scenario runner (P0, 45 min)** — load `seed/demo_scenario.json`, emit on schedule, scripted decoy slots, `drill.finished` with a summary.
✅ A headless test runs a whole drill with auto-decisions and produces a summary of 14 decisions / 3 drills.

## Phase 2 — Reviewer UI (H+10 → H+18)

**T12 · App shell + landing + consent (P0, 60 min)** — S0, S1 per UX spec. Tailwind theme, dark mode.
**T13 · Inbox + detail pane + keyboard (P0, 120 min)** — S2, SSE live updates, `shown` acks, A/R/J/K.
**T14 · Drill result + diff view (P0, 60 min)** — S3, field-level diff highlight.
**T15 · Health widget + friction UI (P0, 75 min)** — S4, L1 timer, L2 type-to-confirm, L3 banner/countdown. Friction applies to all cards.
**T16 · Drill finished screen (P0, 45 min)** — S5 with timeline.
**T17 · Connect page (P0, 30 min)** — S6 with the snippets and the token shown once.
✅ (Phase 2) Playwright smoke: landing → drill → 14 decisions → finished screen, with no console errors. Lighthouse accessibility ≥90 on /review.

## Phase 3 — Ship P0 (H+18 → H+22) · target: live by 2026-12-12 14:00 UTC (19:00 PKT)

**T18 · Dockerfile + render.yaml (P0, 30 min)** — TRD §12.
**T19 · Deploy (P0, 45 min)** — checkpoint **C2**: Ali clicks Render Blueprint and sets the env vars. Set `PUBLIC_BASE_URL`.
✅ Live URL: the drill works in incognito. `/mcp` works from local Claude Code against the live URL.

**T20 · README v1 + screenshots (P0, 45 min)** — what/why, a GIF of the drill (Playwright → ffmpeg), quickstart, MCP snippet, architecture (Mermaid), "Judge guide: 3 ways to test."
✅ Repo public, README renders, no secrets in history.

## Phase 4 — P1: sponsors + business value (H+22 → H+34) · feature freeze 2026-12-13 07:00 UTC

**T21 · Sandcovery adapter (P1, 60 min)** — read the live docs first. REST or the `sandcovery` SDK. Measure create latency and log it. `LocalSimProvider` fallback.
✅ Integration test (skipped without a key): create → exec `uname -a` → destroy.

**T22 · Real execution of approved shell actions (P1, 45 min)** — per-session execution sandbox (lazy, TTL 30 min), `exec_result` back to the card and the agent.
**T23 · Preview effect (P1, 90 min)** — TRD §8.3 incl. the workspace tarball, `/etc/hosts` pinning and the fs diff. UI button + result panel. Available identically for decoys.
✅ Previewing the `path_widen` decoy shows "removed: 20 files", and the original shows "removed: build/ (6 files)". No external network contact.

**T24 · Wellknown provenance (P1, 60 min)** — lookup + cache + badge + popover. Pick 1–2 real live MCP server handles via `/search` and add them to the scenario as requesters. Add the `requester_spoof` decoy to the scenario.
✅ The badge shows *Verified live* for the real handle and *Unknown to registry* for OpsPilot / the spoof. Works anonymously if no key.

**T25 · Wellknown self-registration (P1, 30 min)** — serve `/.well-known/agent-card.json` and the MCP server card. Run `scripts/wellknown_submit.ts` against prod.
✅ The submit response is recorded in PROGRESS.md and the README (or the error plus what was tried).

**T26 · Oversight report (P1, 60 min)** — JSON + printable HTML (S7) with chain verification and the Art. 14 mapping table.
✅ Downloads from the finished screen. `npm run verify-audit` passes on an exported session.

**T27 · Real-MCP demo agent script (P1, 30 min)** — `scripts/demo_agent_mcp.ts` against the live URL (for the video).

## Phase 5 — Presentation assets (H+34 → H+44)

**T28 · Verify facts (P0, 30 min)** — open every source in `docs/01` §9, fix or drop each stat, and write `docs/SOURCES_VERIFIED.md`.
**T29 · Pitch deck (P0, 75 min)** — fill `submission/deck.md` from `docs/07_PITCH_DECK.md`. Render with Marp: `npx @marp-team/marp-cli submission/deck.md --pdf --allow-local-files -o submission/deck.pdf`. Insert real screenshots.
✅ 12–14 slides, readable at 50% zoom, PDF < 15 MB.
**T30 · Cover image (P0, 20 min)** — `scripts/make_cover.ts`: an HTML template → Playwright screenshot at 1920×1080 → `submission/cover.png`. Title, tagline, a mini card showing a highlighted "northwlnd.com" diff.
**T31 · Video recording (P0, 90 min)** — follow `docs/06` §4: a Playwright-scripted screen capture of each segment → checkpoint **C3** (Ali records the voice-over, or approves the TTS fallback) → ffmpeg merge, captions burned in, → `submission/video.mp4` (1080p, 3:30–5:00).
✅ Duration check with `ffprobe`. Every P0/P1 feature visible. Audio is clear.
**T32 · Upload video (P0, 10 min)** — Ali uploads to YouTube (unlisted) or the lablab uploader accepts MP4 directly. Note the URL.
**T33 · README v2 (P0, 30 min)** — final: embed the video link, deck link, live URL, sponsor integration sections ("How we use Sandcovery", "How we use Wellknown"), roadmap, honest limitations.

## Phase 6 — QA + hand-off (H+44 → H+47)

**T34 · Judge-path QA on prod (P0, 30 min)** — `docs/09` §3, in incognito, desktop + mobile width. Fix blockers only.
**T35 · Submission fields (P0, 20 min)** — fill `submission/SUBMISSION_FIELDS.md` from `docs/08` with the final URLs. Check character counts.
**T36 · Hand-off (P0)** — checkpoint **C4**: tell Ali "ready to submit", list the files and their paths, and remind him to submit by **18:00 PKT**.
**T37 · Keep-warm during judging (P2)** — GitHub Action pinging `/healthz` every 10 min until Dec 20.

## Cut list (in this order, if behind schedule)
P2 items → T27 → T25 (keep the badge, drop submit) → T26 HTML (keep JSON) → T23 fresh-sandbox mode (use copy mode) → T22.
**Never cut:** T04 firewall test, T09 MCP, T13–T15 UI, T19 deploy, T29–T31 assets.
