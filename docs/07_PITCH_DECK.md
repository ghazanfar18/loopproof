# 07 — Pitch deck plan

The source is `submission/deck.md` (Marp). Render to `submission/deck.pdf`. 13 slides. One idea per slide, big type, real screenshots.
Anything marked **[VERIFY]** must be confirmed in T28. Replace it with the verified number and a source footnote, or delete it.

The rubric wants: problem, solution, value, **market analysis, revenue model, future plans, competitive analysis showing strengths**.
Every one of those has a slide.

| # | Slide | Content |
|---|---|---|
| 1 | Title | LoopProof · "Prove your human is still in the loop." · Agent Stack 48 · Tools & Toolkits + Human+Tech Week · Ali (Hubix Technologies) |
| 2 | Hook | The harborpak.com card. "Would you approve this?" |
| 3 | Problem | Approval gates are the #1 agent safety control → volume → fatigue → rubber-stamping. 2–3 verified stats. EU AI Act Art. 14 names automation bias. |
| 4 | The gap | Today's tools record *what* was clicked, never *whether anyone read it*. "Human oversight" is unproven. |
| 5 | Insight | Airport Threat Image Projection and phishing simulation → apply it to agent approvals. |
| 6 | Solution | LoopProof flow diagram: agent → MCP → LoopProof (near-miss decoys, scoring, friction) → reviewer; decoys never execute. |
| 7 | Demo screenshots | Missed drill with diff · Preview effect (Sandcovery) · provenance badge (Wellknown) · health widget. |
| 8 | How it works (tech) | Architecture diagram. Decoy engine (LLM + 12 rule mutators). Adaptive scheduler. Beta-posterior catch rate. Friction state machine. Hash-chained audit. Firewall test. |
| 9 | Partner tech | Sandcovery: real execution + throwaway preview sandboxes. Wellknown: requester provenance + self-registration. Gemini: context-aware decoys. |
| 10 | Market | Who: teams running agents with approval gates (finance ops, DevOps, support, procurement) + compliance/GRC teams that need Art. 14 evidence. Proxy market: security awareness / phishing simulation **[VERIFY market size + source]**, KnowBe4 taken private by Vista (~$4.6B, 2023) **[VERIFY]**. |
| 11 | Business model | Open-source core (MCP gateway, rule decoys) → **Team** $15/reviewer/mo (hosted, LLM decoys, dashboards, Slack/Teams) → **Compliance** from $1,500/mo (reports, retention, SSO, auditor portal). Land via devs (MCP), expand via GRC. |
| 12 | Competition | Table: rows HumanLayer / mcp-approvals / framework interrupts (LangGraph, OpenAI Agents SDK, MS Agent Framework) / MCP security scanners / phishing sims. Columns: approval gate · measures attention · context-aware decoys · adapts friction · agent feedback · compliance evidence. LoopProof ✅ across the row. |
| 13 | Roadmap + ask | Next 30 days: Slack/Teams approvals, team dashboard, request-hash binding (anti-Loopjacking), SDK wrappers for LangGraph/OpenAI Agents. 90 days: pilots with 3 agent-deploying teams. Links: live demo, GitHub, video. |

Design: white background, near-black text, one amber accent, Inter. Screenshots with a 1-px border and 8-px radius. Every number has a footnote.
