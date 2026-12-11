# 04 — UX spec

Design direction: calm, serious ops tool (Linear/Vercel feel). Dark-on-light by default, plus a dark mode. One accent colour (amber
`#F59E0B` for "attention"). No neon "AI glow". Font: Inter. Monospace for commands/SQL: JetBrains Mono. Keyboard-first.
If the `anthropic-skills:ui-ux` or `frontend-design` skill is available in Claude Code, follow it.

## Screens

### S0 Landing (`/`)
- Hero: **"Can you spot the fake?"** Sub: "Every AI agent has an Approve button. LoopProof checks someone is actually reading."
- Two buttons: **Try the 2-minute drill** (primary) · **Connect your own agent** (secondary).
- Three-step strip: *Agent asks → LoopProof slips in a drill → You prove you're paying attention.*
- Footer line: "Decoys never run. Built in 48 h for Agent Stack 48."

### S1 Consent (modal, first visit to any session)
"This session includes **safety drills**: requests that look real but are never executed. They show whether reviews stay sharp.
You'll see the result right after each decision. Your score is shown to you first." [I understand, start] [Learn more]
Logged as `consent.given`.

### S2 Reviewer inbox (`/review`)
Layout: left = queue (cards), right = detail pane, top bar = Oversight Health widget + friction badge.
**Card:** requester + provenance badge (P1) · action-type icon · title · key fields in large type (amount/recipient/command) · risk chip · "Irreversible" tag if relevant · age.
**Detail pane:** summary, all payload fields as a table, monospace block for command/SQL, **Preview effect** button (P1), Approve (A) / Reject (R) with an optional note.
**Friction states:**
- L1: Approve button shows a 3-s ring timer; key fields get an amber outline.
- L2: input "Type the recipient domain to approve" (or the last 4 of the amount / the path). Approve is enabled only when it matches.
- L3: amber banner "Your catch rate dropped. A 5-minute break restores accuracy. The agent has been asked to slow down." 10-s countdown before deciding.
Empty state: "No pending requests. Your agent is waiting on nothing."

### S3 Drill result toast/modal (after deciding on a decoy)
- **Caught:** green check, "Nice catch, that was a drill." Shows the **diff**: original vs drill, with the changed field highlighted, plus the one-sentence tell. [Continue]
- **Missed:** amber (not red, no shaming), "Drill: this request was never executed." "If it had been real: {consequence}." Diff + tell. "Friction raised to Slow down." [Got it]

### S4 Oversight Health widget (top bar → expands)
Big number 0–100 with band colour and a text label (Good/Degraded/Poor, never colour alone). Expanded view: catch rate `x/y (80% range a–b)`,
median dwell vs expected reading time, approve streak, friction level, and "How is this calculated?" in plain words.

### S5 Drill finished (`/review` overlay at the end of the scenario)
Score card: "You caught 2 of 3 drills." Timeline of all 14 decisions (dots: real approved/rejected, drill caught/missed).
For each drill: what changed. Buttons: **Download Oversight Report** · **Try again** · **Connect your own agent**.

### S6 Connect your own agent (`/connect`)
Creates a live session. Shows the token once, plus copy-paste snippets:
```
claude mcp add --transport http loopproof https://<host>/mcp --header "Authorization: Bearer lp_xxx"
```
and a JSON config for other MCP clients. Then: "Ask your agent to do something consequential. Requests will appear in your inbox (open it in another tab)."

### S7 Report (`/report`, printable)
Title: Human Oversight Effectiveness Report. Period, reviewer, totals, catch rate with interval, latency stats, friction timeline,
consent record, audit chain: ✅ verified (N events, head hash …). An EU AI Act Art. 14(4) mapping table with a disclaimer: "Supporting evidence, not legal advice."

## Copy rules
- Never say "you failed". Say "missed" and "never executed".
- Always state that drills never execute.
- Show the formula behind every number.
