# CLAUDE.md — Master instructions for building LoopProof

You are building **LoopProof** for the **AGENT STACK 48 – AI Agents & Tools Hackathon** (lablab.build), solo for Ali.
Your job: go from an empty repo to a **deployed, working product plus every submission asset**, with minimal hand-holding.

Read these first, in this order: `docs/00_HACKATHON_BRIEF.md` → `docs/01_IDEA_AND_STRATEGY.md` → `docs/02_PRD.md` →
`docs/03_TRD.md` → `docs/04_UX_SPEC.md` → `docs/05_BUILD_TICKETS.md`. Then execute the tickets in order.

---

## 0. Hard rules (break any of these and the entry can be disqualified or lose)

1. **Build window.** Run `bash scripts/check_build_window.sh` before writing any product code. If it says the window has
   not opened (before **2026-12-11 16:00 UTC**), stop and tell Ali. You may only read docs and plan until then.
2. **Deadline.** Treat **2026-12-13 15:00 UTC (20:00 PKT)** as the hard cutoff. Feature freeze at 2026-12-13 07:00 UTC.
   Run `date -u` at the start of each work block and log it in `PROGRESS.md`.
3. **Never fill or submit the lablab form**, and never automate anything on lablab.build (the rules ban "unauthorized
   automation"). You prepare the text and files. Ali submits by hand.
4. **Repo must be public on GitHub** before submission, with a clear README. No secrets in git, ever. Check with
   `git log -p | grep -iE "ak_|wk_live_|AIza|sk-ant"` before every push.
5. **Decoys must never execute.** No code path may hand a decoy to an agent, a sandbox `exec` that changes real state,
   or any external API. Enforce this with a unit test (see TRD §7.4). A decoy may only run as a *preview* inside a throwaway
   sandbox, exactly like real requests do, so the two stay indistinguishable.
6. **Honesty.** Don't invent stats, users, testimonials or benchmarks. Every number in the deck or README needs a
   source URL you opened, or it gets cut. Demo data is labelled as a simulated company ("Northwind Supply, fictional").
7. **Small scope wins.** P0 must be fully working, deployed and recorded before you touch P1. Cut P2 without asking.

## 1. Working style

- Keep `PROGRESS.md` at the repo root: a running log of the UTC timestamp, ticket ID, status and blockers. Update it after every ticket.
  If a session dies, the next session resumes from it (`prompts/RESUME_PROMPT.md`).
- Commit after every ticket with a message like `T07: decoy mutators for payments/email/shell`. Push at least every 2 hours.
- Before you use any library API, check current docs (Context7 MCP if available, otherwise the official docs). Versions in
  the TRD are minimums. Confirm the current **Gemini model ID** in https://ai.google.dev/gemini-api/docs/models and set it in
  `.env` (`LLM_MODEL`). Don't hardcode model names.
- For Sandcovery and Wellknown, read the live docs before coding the adapters:
  - Sandcovery: https://www.sandcovery.com/docs, https://www.sandcovery.com/docs/quickstart (REST base `https://www.sandcovery.com/api/v1`)
  - Wellknown: https://wellknown.network/docs/api, https://wellknown.network/docs/submit, https://wellknown.network/docs/mcp
  Everything sponsor-specific sits behind an adapter interface with a **local fallback**, so the demo never breaks.
- When blocked on a secret or a click only Ali can make, **ask once, clearly, then keep working on something else**.
- Prefer boring, reliable tech. No new frameworks mid-build.

## 2. Checkpoints where you must stop and ask Ali

| Checkpoint | What you need from Ali |
|---|---|
| C1, start | `.env` filled: `SANDCOVERY_API_KEY`, `WELLKNOWN_API_KEY`, `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`). `gh auth status` OK. |
| C2, first deploy | Ali clicks "New → Blueprint" on Render (or approves the Railway/Fly alternative) and pastes the live URL. |
| C3, video | Ali records the voice-over from `docs/06_DEMO_AND_VIDEO_SCRIPT.md` (or approves the TTS fallback). |
| C4, submit | You hand over `submission/` with everything ready. Ali submits on lablab by hand. |

## 3. Definition of done (all must be true before C4)

- [ ] Live demo URL loads in under 5 s (warm), and "Start drill" runs a full 2-minute guided scenario with 2–3 decoys.
- [ ] Public MCP endpoint `https://<live>/mcp` works from a real MCP client (test with MCP Inspector, and Claude Code via `claude mcp add --transport http`).
- [ ] Sandcovery: real approved shell actions run in a Sandcovery sandbox, and the "Preview effect" button works (with local fallback).
- [ ] Wellknown: requester-provenance badge on approval cards, and LoopProof submitted to the Wellknown index (or the attempt documented).
- [ ] Oversight report export (JSON and printable HTML) with a hash-chained audit log that verifies.
- [ ] `npm test` passes, including the "decoys never execute" test.
- [ ] Public GitHub repo: README with GIF/screenshot, architecture diagram, quickstart, MCP config snippet, judge guide.
- [ ] `submission/` contains `deck.pdf`, `cover.png` (1920×1080, 16:9), `video.mp4` (3:30–5:00), and `SUBMISSION_FIELDS.md` filled with live URLs.
- [ ] Judge-path QA from `docs/09_TEST_PLAN.md` §3 passed on the deployed URL, in an incognito window.

## 4. Repo layout to create

```
loopproof/
  CLAUDE.md, README.md, PROGRESS.md, LICENSE (MIT), .env.example, .gitignore
  package.json            (single package, npm workspaces NOT used — keep it flat)
  tsconfig.json
  src/
    server/               Hono app: REST, SSE, MCP endpoint, static web
    core/                 decoy engine, scheduler, scoring, policy, audit chain (pure TS, unit-tested)
    adapters/             llm/, sandbox/ (sandcovery + local), registry/ (wellknown + null)
    db/                   SQLite schema + queries
    demo/                 simulated agent "OpsPilot" + scenario runner
  web/                    Vite + React + Tailwind reviewer UI
  test/                   vitest unit + integration tests
  seed/demo_scenario.json
  scripts/                check_build_window.sh, record_demo.ts, make_cover.ts, verify_audit.ts
  submission/             deck.md → deck.pdf, cover.png, video.mp4, SUBMISSION_FIELDS.md
  docs/                   (these planning docs; keep them in the repo, judges like seeing the process)
  Dockerfile, render.yaml
```

## 5. Priority order if time runs short

1. Decoy injection + decision handling + reviewer UI + score (the product IS this).
2. MCP endpoint usable by a real agent.
3. Deploy + guided drill demo for judges.
4. Video + deck + README (Presentation is 25% of the score).
5. Sandcovery integration (side prize + Application of technology).
6. Oversight report + audit chain (Business value).
7. Wellknown integration (side prize).
8. Anything else.
