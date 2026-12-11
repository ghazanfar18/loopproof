# 00 — Hackathon brief (source of truth)

Read from the live event page and the lablab rule book on **2026-12-11**. Re-check the live page after kickoff for changes,
especially prizes and deadline.

- Event page: https://lablab.build/ai-hackathons/agent-stack-48-ai-agents-hackathon
- Rule book: https://lablab.build/hackathon-rules
- Guidelines: https://lablab.build/ai-articles/hackathon-guidelines
- Discord (Q&A, support): https://discord.gg/9BFw6Gvn55

## 1. Basics

| Item | Value |
|---|---|
| Name | AGENT STACK 48 – AI Agents & Tools Hackathon |
| Organisers | NativelyAI × lablab × Wellknown × Sandcovery × Human+Tech Week |
| Format | Online, 48 hours, free, open worldwide |
| Kickoff | Dec 11, 17:00 CET = **16:00 UTC = 21:00 PKT** |
| Live Q&A | Dec 11, 18:00 CET (Discord) = 22:00 PKT |
| Deadline | Dec 13, 17:00 CET = 16:00 UTC = 21:00 PKT per page text. **The calendar link says 15:00 UTC (20:00 PKT). Plan for 20:00 PKT.** 5-minute grace period per rule book. Report technical problems to organisers *before* the deadline. |
| Stack | Open. No mandatory provider. All partner tech optional. |
| Building rule | "All project building must take place during the official 48-hour build window." |

## 2. Tracks (all compete for the same main prize pool)

- **Track 01 – Specialized AI Agents**: an agent for a specific problem in a defined industry, profession or workflow. Depth, reliability and practical results over general-purpose.
- **Track 02 – Tools & Toolkits for AI Agents**: tools that extend what agents can access, understand or do: APIs, MCP servers, SDKs, connectors, integrations, reusable toolkits. A full agent is not required, *but you must "demonstrate how your solution can be used by an AI agent or integrated into an agentic workflow."*
- **Special Track – Human+Tech Week**: AI that expands human potential. Areas: (01) Future of Work & Human Agency, (02) Healthspan & Well-Being, (03) Flourishing Cities & Communities, (04) **Human+AI Collaboration & Trust**: "effective human-agent collaboration through transparency, contextual understanding, accountability, consent, and meaningful human oversight."
  Requirements: a clearly defined human or institutional need; a functional agent or agent-enabling tech; preserves or enhances human agency and decision-making; a tangible improvement over existing approaches; a realistic path to adoption.

**LoopProof enters Track 02 + Special Track Human+Tech Week (area 04).** (The "Event Tracks" field is optional. Select both if the form allows multi-select, otherwise pick Tools & Toolkits and mention Human+Tech in the description.)

## 3. Judging

Event config on the page: four criteria, **each weighted 0.25**:

| Criterion | What the rule-book rubric rewards (1–5) |
|---|---|
| **Application of technology** | The demo video shows *all* features. The demo link works. GitHub code is available and well organised. The top score needs flawless implementation that goes beyond expectations. No video/demo/GitHub = 1. |
| **Presentation** (PDF + video) | Problem, solution and value clearly communicated. **Video under 3 min is marked down** (5 min is the reference). High scores need market analysis, revenue explanation, future plans, and a competitive analysis showing strengths. |
| **Business value** | Market need, revenue potential, feasibility, scalability, sustainable long-term revenue. Niche or unclear markets score low. |
| **Originality** | 1 = near copy of existing solutions. Mid = distinct approach, especially beating non-AI alternatives on cost or time. 5 = transformative idea that could disrupt an industry. |

Page text also says: "All tracks are evaluated on **technical execution, innovation, practical utility, and demonstrated functionality**."

## 4. Prizes (as of Dec 11; main pool "coming next")

| Prize | Value | Our angle |
|---|---|---|
| Main pool (TBA) | TBA | All four criteria |
| **Best use of Wellknown** | Free year of Wellknown Build ($588) per team member | Requester provenance on every approval card, and LoopProof published to the index |
| **Best use of Sandcovery** | $500 Sandcovery credits | Real actions execute in Sandcovery. "Preview effect" dry-runs any request (real or decoy) in a throwaway sandbox. |
| **Human+Tech Week** | $399 summit ticket per member | Area 04: meaningful human oversight, consent, accountability |

## 5. Partner tech (all optional)

| Partner | What | Access |
|---|---|---|
| Sandcovery | Isolated, ephemeral sandboxes: run code and commands | 1,500 free vCPU-hours per team (until Jan 13, 2027). Team leader claims once: https://lablab.build/redeem-coupon/sandcovery-credits-coupon-agent-stack → redeem at https://www.sandcovery.com/app/billing/redeem. Docs: https://www.sandcovery.com/docs. REST base `https://www.sandcovery.com/api/v1`, auth `Authorization: Bearer $SANDCOVERY_API_KEY` (`ak_…`). `POST /sandboxes {slug:"sandcovery/2x4:cheapest", ttl_seconds}` → `sbx_…`. `POST /sandboxes/{id}/exec {command}` → `{exit_code, stdout, stderr}`. `DELETE /sandboxes/{id}`. npm/pypi package `sandcovery`. Sponsored hours exclude snapshot-based sandboxes and own-provider keys. |
| Wellknown | Live index of agents, MCP servers and tools, with liveness verification | Free. Key at https://wellknown.network/dashboard/keys. API base `https://wellknown.network/api/v1`. `GET /search?q=…&kind=mcp_server&status=live`, `POST /resolve`, `GET /agents/{id}`, `GET /agents/{id}/status`, `POST /submit` (needs `submit` scope; anonymous 5/hour). Auth `Authorization: Bearer wk_live_…`. Anonymous 30 req/min, keyed 120 req/min. MCP: https://wellknown.network/mcp |
| BoxLite | Isolated workspace / cloud previews | https://docs.boxlite.ai/cloud/quickstart (optional alternative host) |
| Native.Builder | AI app builder, 50 free credits | Not used |
| Google AI (Gemini) | Models via AI Studio | https://aistudio.google.com, docs https://ai.google.dev/gemini-api/docs |

## 6. Submission form (exact fields from the event config)

**Basic information**
- Submission Title *(required)*
- Short Description *(required)*
- Long Description *(required)*
- Categories *(required)*
- Event Tracks *(optional)*
- Technologies Used *(required)*

**Media**
- Cover Image *(optional, but do it: 16:9)*
- Video Presentation *(required: MP4/MOV, target 3:30–5:00)*
- Slide Presentation *(required: PDF)*

**Application**
- GitHub Repository *(required: public)*
- Demo Application Platform *(required: e.g. "Render")*
- Demo Application URL *(required: must work for judges)*
- Additional Information *(optional: judge guide, MCP endpoint, test token)*

The page's "make the work easy to verify" list: title and clear description; working agent/tool; track selection; tech and category tags;
**technical architecture and explanation of how it works, including intended use case and integrations**; public GitHub;
demo URL; recorded demo video; cover image and presentation materials.

## 7. Disqualification risks

Plagiarism, gaming votes, cheating, tampering, **unauthorized automation**, fraud. Ignoring submission guidelines can lower
the score or exclude the entry. Building outside the 48 h window is against the event rules.
