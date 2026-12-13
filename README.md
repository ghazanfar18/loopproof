# LoopProof

**Fire drills for the humans who approve AI agents.** Prove your human is still in the loop.

LoopProof is an MCP approval gateway. Your agent asks LoopProof before it pays an invoice, sends an email, runs a shell command or grants access. Now and then LoopProof slips a harmless **near-miss drill** into the reviewer's queue: a copy of a recent real request with exactly one dangerous change. Drills never execute. If the reviewer approves one, LoopProof shows what changed, adds a little friction, tells the agent to slow down, and records it on a tamper-evident audit log.

![Missed drill: the lookalike domain](submission/shots/03_missed.png)

- **Live demo:** https://loopproof-production.up.railway.app (free hosting, may take a moment to wake)
- **Wellknown listing:** https://wellknown.network/agents/loopproof (self-submitted)
- **Video:** [submission/video.mp4](submission/video.mp4) · **Deck:** [submission/deck.pdf](submission/deck.pdf)
- Built for **AGENT STACK 48** (lablab.build), tracks: Tools & Toolkits for AI Agents, Human+Tech Week.

## Why

Human approval is the default safety control for agents, and people stop reading prompts after a while:

- Users accept **93%** of manual permission prompts ([Anthropic, Mar 2026](https://www.anthropic.com/engineering/claude-code-auto-mode)).
- In a 113-person study, per-action human approval still let about **4 in 10** overreaching agent actions through ([Yan, arXiv 2608.27443](https://arxiv.org/abs/2608.27443), preprint).
- The EU AI Act asks that people overseeing high-risk AI stay aware of **automation bias** ([Art. 14(4)(b)](https://artificialintelligenceact.eu/article/14/)).

Approval tools record *what* was clicked. None of them tell you *whether anyone read it*. Airports solved the same problem with **Threat Image Projection**: fake threats are projected onto live X-ray images and screener hits are recorded ([GAO-03-1173](https://www.gao.gov/assets/a239897.html)). LoopProof does that for agent approvals. All sources: [docs/SOURCES_VERIFIED.md](docs/SOURCES_VERIFIED.md).

## Judge guide (3 ways to test)

1. **2-minute drill.** Open the live URL → **Try the 2-minute drill**. A fictional ops agent ("OpsPilot" at Northwind Supply) sends 14 requests; 3 are drills. No login. At the end you get your score, what each drill changed, and a downloadable Oversight Report.
2. **Your own agent.** Open `/connect`, create a session, then:
   ```bash
   claude mcp add --transport http loopproof https://loopproof-production.up.railway.app/mcp --header "Authorization: Bearer <token>"
   ```
   Ask the agent to do something consequential and decide it in the inbox tab. Or run the bundled MCP client: `MCP_URL=https://loopproof-production.up.railway.app/mcp LP_TOKEN=<token> npm run demo-agent`.
3. **Code.** `npm test` runs 45 tests, including the property test that 200 random sessions never hand a drill to the agent or the executor.

## What it does

| | |
|---|---|
| **Near-miss drills** | 12 mutation families: lookalike domain, amount ×10, payee account swap, `rm -rf ./build` → `./`, viewer → admin, dropped `WHERE`, exfil pipe, wider scope, requester spoof, and more. With a key, Gemini can propose context-aware drills; the engine validates them (exactly one changed key field, allowlisted hosts) and falls back to deterministic rules. |
| **Indistinguishable** | Same card, same requester, same Preview button. The browser never gets a field that tells drills apart until after the decision. |
| **Adaptive scheduling** | Drill rate rises with fatigue signals (rushed decisions, long approve streaks), never two in a row, capped per hour, opt-in consent first. |
| **Friction that respects agency** | Miss a drill → L1 minimum dwell → L2 type the key field to confirm → L3 short pause. Never auto-decides. Steps back down as catches come in. |
| **Agent feedback** | `get_oversight_status` tells the agent when the reviewer is degraded so it can batch or slow down. |
| **Preview effect** | Dry-runs a shell request in a throwaway **Sandcovery** sandbox (network denied) and shows the file diff. Works on drills too, so previewing never gives a drill away. Without a key it uses a local simulator, which is what the live demo runs. |
| **Provenance** | Every requester is looked up in the **Wellknown** agent index: "Verified live" vs "Unknown to registry". LoopProof publishes its own agent card and can submit itself to the index. |
| **Evidence** | Hash-chained audit log (`npm run verify-audit`) and an Oversight Effectiveness Report (JSON + printable HTML): catch rate with an 80% credible interval, decision time vs reading time, friction timeline, consent record, mapped to EU AI Act Art. 14(4). |

## Architecture

```mermaid
flowchart LR
  A[Agent<br/>Claude Code / any MCP client] -- request_approval<br/>wait_for_decision --> M[/mcp<br/>Streamable HTTP/]
  M --> S[ApprovalService]
  S --> E[Decoy engine<br/>Gemini + 12 rule mutators]
  S --> Sch[Scheduler<br/>fatigue-aware]
  S --> Sc[Scoring + friction]
  S --> Au[(SQLite<br/>hash-chained events)]
  S -- SSE --> UI[Reviewer UI<br/>React]
  UI -- decide / preview --> S
  S -- real requests only --> F{DecoyFirewall}
  F --> X[Executor<br/>Sandcovery sandbox]
  UI -. provenance .-> W[Wellknown index]
  S -. preview, network denied .-> P[Throwaway Sandcovery box]
```

`passFirewall()` is the only place a `RealRequestToken` can be minted, and the executor refuses anything without one. MCP queries only ever read `kind='real'` rows.

## Quickstart

Needs Node 24+.

```bash
git clone https://github.com/ghazanfar18/loopproof && cd loopproof
npm install          # also installs web/
npm run build        # builds the React app
npm start            # http://localhost:8080
```

Works with no keys (rule-based drills, local sandbox simulator, anonymous Wellknown lookups). Copy `.env.example` to `.env` to add `GEMINI_API_KEY` + `LLM_MODEL`, `SANDCOVERY_API_KEY`, `WELLKNOWN_API_KEY`. Dev mode with hot reload: `npm run dev`.

Deploy: the live demo runs on Railway from the `Dockerfile`. A Render Blueprint (`render.yaml`) is included too.

### MCP tools

| Tool | What it does |
|---|---|
| `request_approval` | Submit an action (`payment`, `email`, `shell`, `access`, `database`, `tool_call`) and get a `request_id` |
| `wait_for_decision` | Long-poll until approved / rejected (returns the reviewer's note and, for shell, the sandbox result) |
| `get_oversight_status` | Reviewer health, friction level and guidance for the agent |
| `list_my_requests` | Your recent requests and their status |

Plus the `approval_etiquette` prompt.

## Ethics

Reviewers opt in before any drill (logged). Drills are revealed right after each decision. The score goes to the reviewer first. Friction never blocks a human from deciding. All demo data is fictional (Northwind Supply).

## Limitations

- The live demo runs without API keys: drills come from the rule mutators and previews from the local simulator. The Sandcovery and Gemini adapters are written from the vendors' docs but have not been run against the live services yet.
- Single-reviewer sessions; no team dashboard yet.
- Preview runs real commands only for shell requests; other types show the recorded or "not available" effect.
- The catch-rate interval is wide with only a few drills, and the report says so.

## Roadmap

Slack/Teams approvals, team dashboard, approvals bound to request hashes (against approval hijacking, see [arXiv 2609.21081](https://arxiv.org/abs/2609.21081)), SDK wrappers for LangGraph and the OpenAI Agents SDK.

## Process

The planning docs, build tickets (`tickets/`) and `PROGRESS.md` are in the repo. MIT licensed.
