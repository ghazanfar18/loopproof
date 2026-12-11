# 10 — Risks and fallbacks

| Risk | Likelihood | Impact | Mitigation / Plan B |
|---|---|---|---|
| Sandcovery API differs from the docs summary, or is slow | Med | Side prize + preview feature | Adapter + LocalSim. Measure create latency. `PREVIEW_MODE=copy` reuses one sandbox. If it's totally broken, ship LocalSim and say so in the README. |
| Sandcovery sandbox can't edit `/etc/hosts` or lacks `timeout` | Med | Preview safety | Only preview commands whose hosts are lookalikes from our list, wrapped in `env -i http_proxy=http://127.0.0.1:9`. Otherwise strip network segments from the preview and label it "network calls disabled in preview". |
| Wellknown has no live handle that fits the scenario | Low | Badge demo | Use any live read-only MCP server handle. Otherwise show "known_unverified" and explain. |
| Wellknown submit needs a reachable MCP card / ownership claim | Med | Self-registration | Serve the cards from prod first. If ownership needs DNS, document the attempt and keep the badge feature. |
| LLM decoys invalid or slow | Med | Decoy quality | Rules fallback always ready. Drill mode works without an LLM. |
| MCP client timeouts on long-poll | Med | Agent integration | `wait_for_decision` returns `pending` at 45 s, and the tool description tells the agent to call again. |
| Render free tier cold start (~50 s) | High | First impression | Judge note in Additional Info. Keep-warm GitHub Action. Optionally Railway or a paid starter instance ($7) during judging. |
| SQLite on an ephemeral disk loses data | High | Only demo sessions | Acceptable. Seed on boot. Reports are generated live. |
| Reviewer can spot decoys via devtools | Med | Credibility | Strict browser projection + test (TRD §4.3, §7.4). |
| Video under 3 min or over-long | Med | Presentation score | Script is timed at 4:30. `ffprobe` check. |
| Unverifiable stats in the deck | Med | Credibility | T28 verification. Drop anything not confirmed. |
| Someone else builds the same idea | Low | Originality | Check the Teams page and Discord early. Our differentiators: context-aware near-miss decoys, adaptive friction, agent feedback, Sandcovery previews, compliance report. |
| Building before kickoff violates rules | — | Disqualification | `check_build_window.sh` gate. Commit history starts after 16:00 UTC Dec 11. |
| Deadline confusion (CET vs calendar) | Med | Missed submission | Submit by 18:00 PKT. Hard stop 20:00 PKT. |
| Claude Code session dies mid-way | Med | Lost time | `PROGRESS.md` + frequent commits + `prompts/RESUME_PROMPT.md`. |
| Ali unavailable at a checkpoint (sleep) | High | Blocks deploy/video | Do C1 at kickoff. Schedule C2 for Sat afternoon PKT and C3 for Sun morning PKT. Claude keeps working on unblocked tickets meanwhile. |
