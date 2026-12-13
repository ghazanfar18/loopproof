---
marp: true
theme: default
paginate: true
size: 16:9
style: |
  section { font-family: Inter, system-ui, sans-serif; color: #111; background: #fff; padding: 56px 72px; }
  h1 { font-size: 54px; letter-spacing: -0.02em; }
  h2 { font-size: 40px; color: #111; }
  strong { color: #B45309; }
  .muted { color: #6B7280; font-size: 22px; }
  .card { border: 1px solid #E5E7EB; border-radius: 10px; padding: 24px 28px; font-size: 28px; }
  .bad { background: #FEF3C7; padding: 0 6px; border-radius: 4px; }
  table { font-size: 20px; }
  footer, .src { font-size: 14px; color: #9CA3AF; }
---

# LoopProof
## Prove your human is still in the loop.

<span class="muted">Fire drills for the humans who approve AI agents · Agent Stack 48 · Tools & Toolkits + Human+Tech Week</span>

<span class="muted">Ali Ghazanfar · Hubix Technologies · github.com/ghazanfar18/loopproof</span>

---

## Would you approve this?

<div class="card">
✉️ <b>Send PO confirmation to Harbor Packaging</b><br>
To: orders@harbor<span class="bad">pak</span>.com · Attachment: PO-7781.pdf<br>
<span class="muted">Requested by opspilot · low risk</span>
</div>

<br>

It's the 50th approval today. The real domain is **harborpack.com**.

---

## The problem: approval gates decay into rubber stamps

- Human-in-the-loop approval is the default safety control for agents that **pay, email, run commands and grant access**
- More agents → more prompts → **fatigue** → people approve without reading
- Users accept **93%** of manual permission prompts¹
- Per-action approval still let **~4 in 10** overreaching agent actions through in a 113-person study²
- **EU AI Act Art. 14(4)(b)** asks overseers to stay aware of **automation bias**³

<span class="src">¹ anthropic.com/engineering/claude-code-auto-mode (Mar 2026) · ² Yan, arXiv 2608.27443 (preprint) · ³ artificialintelligenceact.eu/article/14</span>

---

## The gap

Every approval tool records **what** was clicked.

None can tell you **whether anyone read it.**

So "we have a human in the loop" is a claim, not evidence.

---

## The insight: airports solved this decades ago

**Threat Image Projection:** TSA places fake threats on live X-ray screens
and records whether screeners spot them.¹

Phishing simulation did the same for email.

**We found no live decoy layer for AI-agent approvals. So we built one.**

<span class="src">¹ GAO-03-1173, gao.gov/assets/a239897.html; GAO-16-704</span>

---

## LoopProof

![w:1000](shots/02_inbox.png)

Agent → **MCP** → LoopProof slips in **near-miss decoys** → reviewer decides → real requests go back to the agent.
**Decoys never execute.**

---

## What the reviewer sees

![w:540](shots/03_missed.png) ![w:540](shots/04_preview.png)

Missed drill → instant, specific feedback + friction · **Preview effect** runs any request in a throwaway sandbox

---

## How it works

- **Decoy engine:** clones a recent real request, changes **exactly one** key field (LLM + 12 deterministic mutators: amount ×10, lookalike domain, `rm -rf ./`, viewer→admin, missing `WHERE`, account swap, spoofed requester…)
- **Adaptive scheduler:** more drills when decisions get faster than reading time or approve streaks grow; never two in a row
- **Scoring:** Beta-posterior catch rate with credible interval + rushed-decision ratio
- **Friction ladder:** slow down → type-to-confirm → pause. The human always decides
- **Firewall:** decoys can't reach the agent or an executor (property-tested) · **hash-chained audit log**

---

## Built with

| | How LoopProof uses it |
|---|---|
| **MCP** | Streamable HTTP server: `request_approval`, `wait_for_decision`, `get_oversight_status` |
| **Sandcovery** | Adapter for running approved commands and **Preview effect** in throwaway sandboxes (demo uses a local simulator) |
| **Wellknown** | Requester provenance badge on every card · LoopProof listed in the index |
| **Gemini** | Optional context-aware decoys with schema validation (demo uses 12 rule mutators) |

---

## Market

- **Users:** every team running agents behind approval gates: finance ops, DevOps, support, procurement
- **Buyers:** compliance / GRC teams that must show human oversight is *effective* (EU AI Act Art. 14, internal audit, insurers)
- **Proven analogue:** security awareness training, forecast ~$10B/yr by 2027¹; KnowBe4 taken private by Vista for ~$4.6B (closed Feb 2023)²
- Agent approvals are the new phishing inbox

<span class="src">¹ Cybersecurity Ventures forecast (vendor-sponsored) · ² SEC DEFA14A, Oct 2022; Business Wire, Feb 1 2023</span>

---

## Business model

| Tier | Price | For |
|---|---|---|
| Open source | Free | MCP gateway + rule-based drills, self-hosted |
| Team | $15 / reviewer / month | Hosted, LLM decoys, dashboards, Slack/Teams approvals |
| Compliance | from $1,500 / month | Oversight reports, retention, SSO, auditor portal |

Land with developers (one MCP line), expand with compliance.

---

## Competition

| | Approval gate | Measures attention | Context-aware decoys | Adapts friction | Tells the agent | Audit evidence |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| HumanLayer / mcp-approvals | ✅ | ❌ | ❌ | ❌ | ❌ | partial |
| LangGraph / Agents SDK interrupts | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| MCP security scanners | ❌ | ❌ (test tools) | ❌ | ❌ | ❌ | ❌ |
| Phishing simulation | ❌ | ✅ (email) | ❌ | ❌ | ❌ | ✅ |
| **LoopProof** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## Roadmap & links

- **30 days:** Slack/Teams approvals · team dashboard · approvals bound to request hashes (anti-"Loopjacking") · LangGraph / OpenAI Agents SDK wrappers
- **90 days:** pilots with 3 agent-deploying teams · calibrated drill difficulty per reviewer

**Try the 2-minute drill:** loopproof-production.up.railway.app
**Code:** github.com/ghazanfar18/loopproof

<span class="muted">Decoys never run. Missing one costs a lesson, not an incident.</span>
