# LoopProof — Agent Stack 48 Hackathon Kit (read this first, Ali)

This folder holds everything Claude Code needs to build **LoopProof** and prepare the full lablab submission for
**AGENT STACK 48 – AI Agents & Tools Hackathon** (lablab.build / NativelyAI).

> **LoopProof: fire drills for the humans who approve AI agents.**
> An MCP approval gateway that now and then slips a harmless *near-miss decoy* into an agent's approval queue.
> Decoys never run. If the reviewer approves one, LoopProof catches it, adds friction and logs evidence
> that human oversight is still real.

---

## 1. Timeline (Pakistan time, PKT = UTC+5)

| When (PKT) | What |
|---|---|
| **Fri Dec 11, 21:00** | Official kickoff. **No product code before this.** (Rule: "All project building must take place during the official 48-hour build window.") |
| Fri Dec 11, 22:00 | Live Q&A on Discord (https://discord.gg/9BFw6Gvn55). Worth 10 minutes to confirm prize details. |
| Sat Dec 12, 21:00 | Internal target: P0 (core product) deployed live. |
| Sun Dec 13, 12:00 | Internal target: P1 (Sandcovery + Wellknown) done, feature freeze. |
| Sun Dec 13, 16:00 | Video, deck PDF, cover image, README all final. |
| **Sun Dec 13, 18:00** | **Submit on lablab (your safe target).** |
| Sun Dec 13, 20:00 | Hard cutoff we plan around. The page says 17:00 CET = 21:00 PKT, but the calendar file says 20:00 PKT, so we trust the earlier one. |

## 2. Things only YOU can do (Claude Code cannot)

Do these before or right at kickoff. Claude Code will stop and ask for anything missing.

1. **Enroll** at https://lablab.build/ai-hackathons/agent-stack-48-ai-agents-hackathon/signup and wait for approval. Create a team (solo is fine).
2. **Sandcovery credits** (team leader only, once per team): https://lablab.build/redeem-coupon/sandcovery-credits-coupon-agent-stack, then redeem at https://www.sandcovery.com/app/billing/redeem. Create an API key (starts with `ak_`). Skip the Pro month, because it needs a card and we don't need it.
3. **Wellknown API key** (free): https://wellknown.network/dashboard/keys (starts with `wk_live_`). Ask for the `read` and `submit` scopes.
4. **Gemini API key** (free): https://aistudio.google.com/ → Get API key. (Or an Anthropic API key. Note that your Claude subscription is not an API key.)
5. **GitHub**: make sure `gh auth status` works in the terminal where Claude Code runs. The repo must be **public**.
6. **Hosting account**: Render (https://render.com) is the default. Sign in with GitHub. Claude Code will prepare `render.yaml`. You click "New → Blueprint" once.
7. **Video voice-over**: Claude Code writes the script and can auto-record the screen. Your own voice reading the script scores better than TTS. A 3–5 min video is the goal. **Under 3 min loses points.**
8. **Submitting the lablab form is manual.** Copy and paste from `docs/08_SUBMISSION_KIT.md`. Do NOT let any bot fill the form: lablab rules list "unauthorized automation" as grounds for disqualification.

Put the keys in a `.env` file at the repo root (copy `.env.example`). Never commit `.env`.

## 3. How to hand this to Claude Code

1. Unzip this folder into an empty directory, e.g. `~/hack/loopproof`.
2. `cd` into it and run `claude`.
3. Paste the contents of `prompts/START_PROMPT.md`.
4. Claude Code reads `CLAUDE.md`, checks the build window, and works through `docs/05_BUILD_TICKETS.md` in order.
   It checkpoints with you only for secrets, deploy clicks, and the voice-over.

## 4. What's in the box

```
README_FIRST.md                 ← you are here
CLAUDE.md                       ← master instructions Claude Code follows
prompts/START_PROMPT.md         ← paste this into Claude Code
prompts/RESUME_PROMPT.md        ← paste this if a session dies mid-way
docs/00_HACKATHON_BRIEF.md      ← every requirement, deadline, criterion, prize, form field
docs/01_IDEA_AND_STRATEGY.md    ← problem, uniqueness check, competitors, how we score on each criterion
docs/02_PRD.md                  ← product requirements
docs/03_TRD.md                  ← technical design (architecture, APIs, MCP tools, algorithms, data model)
docs/04_UX_SPEC.md              ← screens, states, copy
docs/05_BUILD_TICKETS.md        ← ordered tickets with acceptance criteria and time boxes
docs/06_DEMO_AND_VIDEO_SCRIPT.md← demo scenario, video script with timings, recording pipeline
docs/07_PITCH_DECK.md           ← slide-by-slide content (Claude Code renders it to PDF with Marp)
docs/08_SUBMISSION_KIT.md       ← every lablab field pre-written, plus the final checklist
docs/09_TEST_PLAN.md            ← automated tests and the judge-path QA run
docs/10_RISKS_AND_FALLBACKS.md  ← what can break and plan B for each
seed/demo_scenario.json         ← realistic demo actions for the simulated agent
.env.example                    ← keys needed
scripts/check_build_window.sh   ← refuses to start coding before kickoff
```

## 5. Things to double-check yourself (blind spots)

- **Uniqueness:** I searched GitHub, arXiv and blogs (Dec 11, 2026). Approval-gate MCP servers exist, and guides recommend
  "seeded test cases" as a metric. I found **no tool that injects live, context-aware near-miss decoys into an agent's
  approval stream**. That isn't proof nobody has done it. Spend 5 minutes on the lablab "Teams" page and Discord
  to make sure no other team is pitching the same thing.
- **Prize pool:** the main prizes said "coming next" when I read the page. Check again after kickoff.
- **Deadline:** confirm 17:00 CET on the live page after kickoff, and submit early anyway.
- **Stats in the deck** (e.g. "93% of permission prompts approved") must be checked against their original source.
  Claude Code is told to verify each one or drop it.
