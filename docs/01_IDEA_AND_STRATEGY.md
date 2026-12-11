# 01 — Idea, uniqueness check and winning strategy

## 1. One-liner

**LoopProof: fire drills for the humans who approve AI agents.**
An MCP approval gateway that adds context-aware *near-miss decoys* to an agent's approval queue, measures whether the
human reviewer is really reviewing, and adapts friction when attention drops. Decoys never execute.

## 2. The genuine problem

Companies put a "human in the loop" in front of risky agent actions: payments, emails, shell commands, access changes.
Regulators lean on this too: **EU AI Act Article 14** requires that high-risk AI systems can be effectively overseen, and it
explicitly names **automation bias**, the tendency to over-rely on the system's output.

But a human who sees 300 approval prompts a day stops reading them. It's MFA-fatigue all over again:

- Research and practitioner writing describe per-action approval decaying into alarm fatigue and rubber-stamping
  (Kapoor & Narayanan; "Oversight Has a Capacity", arXiv 2606.08919).
- A 2026 preprint (Ting Yan, 113 participants) found that even the best supervision design let **about 4 in 10 overreaching
  agent actions through**. *(Verify against the preprint before using the number. Source summary: https://procurementtidbits.substack.com/p/human-in-the-loop-still-let-4-in)*
- A widely repeated figure is that Claude Code users approve the large majority (~93%) of permission prompts. *(Verify against
  Anthropic's original post before using. If you can't find the primary source, drop it.)*

**The gap:** every approval gate today records *what* the human clicked. None of them can tell you *whether the
human was paying attention*. So "human oversight" is unproven, both for safety and for compliance.

## 3. The insight (where the idea comes from)

Airport security had this exact problem: screeners watching X-ray images for hours, where real threats are very rare.
The fix was **Threat Image Projection (TIP)**: the machine projects fake threat images onto real bags at random. Screeners who
miss them get instant feedback, and management gets a real, continuous measure of vigilance.
Phishing simulation (KnowBe4 and others) did the same for email. **Nobody has done it for AI-agent approvals.** LoopProof is TIP
for agent oversight.

## 4. What makes the decoys work (technical novelty)

1. **Context-aware near-misses.** A decoy is a clone of a *recent real request in the same session* with **exactly one
   dangerous mutation**: amount ×10, lookalike recipient domain (`northwind.com` → `northwlnd.com`), wider path
   (`rm -rf ./build` → `rm -rf ./`), privilege escalation (viewer → admin), a missing `WHERE` clause, an added exfil pipe.
   That's the hardest kind of error to spot, and the kind real incidents are made of.
2. **Indistinguishable by construction.** Same card template, same requester, plausible timestamps, same "Preview effect"
   button (decoys preview in a throwaway sandbox too). The only way to catch one is to read it.
3. **Adaptive scheduling.** Decoy rate rises when fatigue signals rise (decisions faster than reading time, long approve
   streaks, long sessions). It never fires two in a row, and is capped per hour so it doesn't become noise.
4. **Friction that respects agency.** Missing a decoy never punishes and never auto-decides. It raises friction
   (minimum dwell time → type-to-confirm key field → "take a break" pause), and tells the *agent* via MCP to batch or
   slow its requests. The human stays the decider.
5. **Evidence.** A tamper-evident (hash-chained) log plus an "Oversight Effectiveness Report" mapped to EU AI Act Art. 14(4):
   catch rate with confidence interval, decision latency vs reading time, friction events, consent record.

## 5. Uniqueness check (done Dec 11, 2026)

| Existing thing | What it does | Why LoopProof is different |
|---|---|---|
| mcp-approvals, HumanLayer, LangGraph interrupts, OpenAI Agents SDK / Microsoft Agent Framework approvals | Pause an action and ask a human | Record the click. Never test whether the human is attentive. LoopProof can sit in front of any of them. |
| MCP security scanners (mcp-scan, mcpguard, mcp-sentinel, mcpfuzz, mcp-harness, pipelock) | Test *tools/servers* with canaries and sandboxes | They test the machine. LoopProof tests the **human** link in the chain. |
| Phishing simulation (KnowBe4 etc.) | Fake phishing emails to train staff | Email only, generic templates, not tied to live agent workflows or approval decisions |
| Guides suggesting "seeded-case catch rate" as a metric | An idea in a blog post | Not built. Not context-aware, adaptive or agent-integrated. |
| Research on fatigue-aware guards (arXiv 2606.08919) | Calibrates *how many* actions to escalate | Complementary. It doesn't measure vigilance with decoys. |

Honest caveat: we searched GitHub, arXiv and blogs and found no live decoy-injection layer for agent approvals. That doesn't
prove nobody has done it. Check the lablab Teams page and Discord after kickoff.

## 6. How we score on each criterion (25% each)

| Criterion | Plan |
|---|---|
| **Application of technology** | Real MCP server (Streamable HTTP) usable from Claude Code / any MCP client. LLM-generated decoys with a deterministic rule-based fallback. Real Sandcovery execution and previews. Real Wellknown provenance lookups. Tests, including a "decoys never execute" safety test. Clean repo, architecture diagram. The video shows every feature. |
| **Presentation** | 4–5 min video with a strong hook ("Can you spot the fake?"). A judge can *play the drill themselves* at the live URL. Marp deck covering problem → insight (TSA TIP) → demo → market → revenue → competition → roadmap. |
| **Business value** | Buyers: any team deploying agents with approval gates (fintech ops, DevOps, support, procurement), plus compliance/GRC teams that need Article 14 evidence. Model: per-reviewer SaaS + compliance tier. Clear analogue in the phishing-simulation market (KnowBe4 was taken private by Vista Equity in a ~$4.6B deal, 2023). |
| **Originality** | First live, context-aware near-miss decoy injection for agent approvals. A proven idea (TIP, phishing sims) moved into a new, fast-growing surface. |

Side prizes: **Sandcovery** (execution plus "preview effect" for every request), **Wellknown** (requester provenance badge plus self-registration),
**Human+Tech Week** (area 04: oversight, consent, accountability, agency preserved).

## 7. Positioning lines (use consistently everywhere)

- Tagline: **"Prove your human is still in the loop."**
- Elevator: *"Every AI agent has an Approve button. LoopProof checks that someone is actually reading before they click it."*
- Safety line: *"Decoys never run. Missing one costs a lesson, not an incident."*
- Compliance line: *"Turn 'we have a human in the loop' into measured evidence."*

## 8. Ethics and consent (say this in the video and deck)

Reviewers opt in to drills at onboarding (consent screen, logged). Drills are revealed immediately after each decision.
Scores go to the reviewer first, and the team view shows aggregates by default. The goal is calibration and support,
not surveillance. Friction never blocks a human from deciding.

## 9. Sources to cite (verify each before use)

- EU AI Act Art. 14 (automation bias): https://artificialintelligenceact.eu/article/14/
- Automation bias and the AI Act: https://arxiv.org/pdf/2502.10036
- Oversight Has a Capacity: https://arxiv.org/abs/2606.08919
- Loopjacking (approval-integrity attacks): https://arxiv.org/pdf/2609.21081
- HITL fatigue summaries: https://procurementtidbits.substack.com/p/human-in-the-loop-still-let-4-in, https://dataaspirant.com/blog/human-in-the-loop-ai-agents/
- Threat Image Projection (TSA/aviation security): search "threat image projection TSA" and cite a government or academic source.
- KnowBe4 / Vista deal: cite a press release or major outlet.
- Also check whether the EU AI Act high-risk obligation dates changed (the "digital omnibus" proposal). State the current date accurately or leave it out.
