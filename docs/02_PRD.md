# 02 — Product Requirements Document: LoopProof

| | |
|---|---|
| Product | LoopProof: vigilance drills for human-in-the-loop approval of AI agents |
| Version | Hackathon MVP v0.1 (48 h) |
| Owner | Ali |
| Tracks | Tools & Toolkits for AI Agents + Human+Tech Week (Human+AI Collaboration & Trust) |

## 1. Problem statement

Approval gates are the main safety control for agents that take real actions, but they decay into rubber-stamping as
volume grows. Organisations can't currently tell whether their reviewers are paying attention, so they can't prove
their human oversight is effective (EU AI Act Art. 14 names automation bias explicitly).

## 2. Goals

| # | Goal | Measure in the demo |
|---|---|---|
| G1 | Make inattentive approval *visible* | Vigilance score with confidence band after ≥3 drills |
| G2 | Catch the risk *before* it costs anything | 100% of decoys blocked from execution (safety test) |
| G3 | Help the human recover attention without taking away the decision | Friction escalates and de-escalates per policy; human always decides |
| G4 | Work with any agent | Any MCP client can call `request_approval` with no code changes beyond adding the server |
| G5 | Produce audit-ready evidence | One-click Oversight Report, verifiable hash chain |

Non-goals (MVP): multi-tenant auth, SSO, Slack/Teams channels, mobile app, billing, a real payment rail.

## 3. Personas

1. **Rehana, finance ops reviewer.** Approves 150+ agent actions a day (vendor payments, refunds, emails). Wants to go fast and not be blamed.
2. **Daniyal, platform/DevOps lead.** Runs coding and ops agents that ask before shell or deploy actions. Wants fewer incidents, and agents that adapt.
3. **Sara, compliance/GRC manager.** Must show auditors that human oversight of AI is effective. Wants a report, not a dashboard.
4. **The agent** (any MCP client: Claude Code, custom agents). Needs a simple tool to ask for approval and a signal about the human's state.

## 4. User stories and acceptance criteria

### P0 — must ship (the core)

**US-1 Agent requests approval (MCP).**
As an agent, I call `request_approval` with an action (type, title, summary, structured payload, risk, reversible) and get a
`request_id`. I then call `wait_for_decision` and receive `approved | rejected | expired`, with an optional reviewer note.
- AC: works over Streamable HTTP MCP from MCP Inspector and Claude Code. Invalid input returns a clear tool error.
- AC: the agent **never** sees decoys, decoy IDs, or anything that reveals a drill occurred, except the aggregate status in US-7.

**US-2 Reviewer inbox.**
As a reviewer, I see pending requests in real time (SSE) as cards: requester, action type icon, title, human-readable summary,
key fields (amount, recipient, command, target, role), risk badge, reversibility, age. I can Approve, Reject (with optional reason),
or open details.
- AC: a new request appears within 1 s. Keyboard shortcuts: `A` approve, `R` reject, `J/K` move.

**US-3 Decoy injection.**
As the system, I sometimes insert a decoy built from a recent real request in the same session with exactly one dangerous
mutation, rendered identically to real requests.
- AC: mutation families for at least 5 action types (payment, email, shell, access, database), each with ≥2 mutators.
- AC: the LLM path produces a validated decoy within 4 s, otherwise the rule-based mutator is used (no visible difference).
- AC: scheduler rules: never two decoys in a row; min gap of 3 real requests; max 6 per hour; base rate about 1 per 8 real; rate goes up with fatigue signals.

**US-4 Drill feedback.**
As a reviewer, right after I decide on a decoy I see the result:
- Rejected decoy → "Nice catch, that was a drill." Show the tell (diff highlight between the decoy and the original real request).
- Approved decoy → "Drill: this would have [consequence]. It was never executed." Show the tell and the diff. Friction may rise.
- AC: real requests never show drill UI. A decoy is never forwarded to the agent or executed.

**US-5 Vigilance score.**
As a reviewer, I see my Oversight Health: catch rate (with 80% credible interval), median decision time vs expected reading
time, current approve streak, and current friction level.
- AC: the score updates live. Its tooltip explains the formula in plain words.

**US-6 Adaptive friction.**
As the system, I escalate friction when health drops, and relax it when health recovers:
- L0 Normal. L1 Slow-down (3 s minimum dwell, key-field highlight). L2 Confirm (type the key field to approve: last 4 of the amount, recipient domain, or path). L3 Pause (suggest a 5-minute break, notify the agent).
- AC: transitions follow TRD §6.3. Every transition is logged. The reviewer can always still decide.

**US-7 Agent-side oversight signal.**
As an agent, I call `get_oversight_status` and receive `{health: good|degraded|poor, friction_level, guidance}` so I can batch,
defer, or reduce low-value requests.
- AC: guidance strings are short and actionable. No decoy details leak.

**US-8 Guided drill demo (for judges).**
As a judge on the live URL, I click **"Try the 2-minute drill"**. A simulated agent ("OpsPilot" at fictional *Northwind Supply*)
streams about 14 requests. I approve or reject. At the end I see my score, which decoys I caught or missed, and why.
- AC: works with no login, in a fresh session; each visitor gets an isolated session; no LLM or sponsor key needed (falls back to rule mutators and local sandbox).

**US-9 Consent.**
As a reviewer, on first use I see a short consent screen explaining drills, opt in, and the consent is logged with a timestamp.

### P1 — ship for side prizes and business value

**US-10 Sandcovery execution.** Approved real `shell` actions from the demo agent run in a Sandcovery sandbox. The result (exit code, stdout tail) shows on the card and is returned to the agent.

**US-11 Preview effect (Sandcovery).** Any shell/database request (real or decoy) has a **Preview effect** button that runs it in a throwaway sandbox seeded with a demo workspace and shows the file-tree diff plus stdout. This turns "read and guess" into "see the effect", and it keeps decoys indistinguishable.

**US-12 Requester provenance (Wellknown).** Each card shows a provenance badge for the requesting agent/tool: *Verified live*, *Known, unverified*, or *Unknown to registry*, looked up through the Wellknown API (cached). Clicking it shows handle, status, and 30-day reliability.

**US-13 Self-registration (Wellknown).** LoopProof serves `/.well-known/agent-card.json` (and an MCP server card) and is submitted to the Wellknown index so other agents can discover "human-oversight approval gateway with vigilance drills."

**US-14 Oversight Effectiveness Report.** Export JSON and printable HTML: period, reviewer(s), # real decisions, # drills, catch rate + interval, latency stats, friction events, consent record, and audit-chain verification result, with a short mapping to EU AI Act Art. 14(4)(a)–(e).

**US-15 Tamper-evident audit log.** Every event is appended with `hash = sha256(prev_hash + canonical_json(event))`. `npm run verify-audit` and the report check the chain.

### P2 — only if everything above is done and recorded
- Team view (aggregate health across reviewers). Slack approval adapter. Admin config UI for decoy rate and mutators. Edit-before-approve.

## 5. Functional requirements summary

| ID | Requirement | Pri |
|---|---|---|
| F1 | MCP tools: `request_approval`, `wait_for_decision`, `get_oversight_status`, `list_my_requests` | P0 |
| F2 | REST + SSE for the reviewer UI | P0 |
| F3 | Decoy engine (LLM + rule mutators) with schema validation | P0 |
| F4 | Adaptive scheduler | P0 |
| F5 | Scoring + friction policy | P0 |
| F6 | Simulated agent + guided drill | P0 |
| F7 | Session isolation per visitor | P0 |
| F8 | Sandcovery adapter (exec + preview) with local fallback | P1 |
| F9 | Wellknown adapter (lookup + submit) with null fallback | P1 |
| F10 | Report export + audit chain | P1 |

## 6. Non-functional requirements

- **Safety:** decoys are never executed or forwarded (test-enforced). Preview runs only in ephemeral sandboxes with a TTL ≤ 120 s.
- **Latency:** request → card under 1 s. Decoy generation under 4 s (LLM) or under 50 ms (rules).
- **Reliability:** the demo works with zero external keys (fallbacks). LLM failures are invisible to users.
- **Privacy:** no real PII in demo data. Reviewer-first visibility of scores.
- **Accessibility:** keyboard-first, WCAG AA contrast, no colour-only signals.
- **Cost:** at most one LLM call per decoy. Sandboxes on the cheapest slug with a short TTL.

## 7. Success metrics (post-hackathon framing for the deck)

Drill catch rate trend per reviewer, reduction in sub-reading-time approvals, % of teams that keep drills on after 30 days,
time-to-evidence for audits (hours → minutes).

## 8. Out of scope / assumptions

- Requests are assumed honest about their own content (approval-integrity attacks like "Loopjacking" are a separate problem: mention it as a roadmap item, i.e. binding approvals to request hashes).
- The demo agent is simulated, so judges can repeat it. The MCP endpoint is real, so any real agent can use it.
