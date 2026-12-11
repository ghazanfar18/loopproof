# 06 — Demo and video script

Target length **4:30** (the rubric marks down anything under 3:00, and 5:00 is the reference). 1080p, 30 fps, MP4 (H.264 + AAC).
Tone: calm, confident, concrete. Ali's own voice preferred. Burn in captions (many judges watch muted).

## 1. Video script (voice-over + what's on screen)

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Black → a single approval card: "Send PO confirmation to orders@harborpak.com". A cursor hovers over Approve. | "Would you approve this? Your AI agent wants to email a purchase order to your supplier. You've approved fifty of these today." |
| 0:15–0:35 | Zoom on the domain: harbor**pak** vs harbor**pack**. Title: *LoopProof*. Tagline. | "Look again. That's not your supplier's domain. Every AI agent has an Approve button, and after the fiftieth prompt, people stop reading. LoopProof checks that someone is still reading." |
| 0:35–1:05 | Slide-style: three facts with sources on screen (only verified stats, see `docs/SOURCES_VERIFIED.md`). EU AI Act Art. 14 quote snippet about automation bias. | "Human-in-the-loop is the main safety control for agents that move money, send email and run commands. But research shows approvals decay into rubber-stamping, and the EU AI Act explicitly calls out automation bias. Today, no approval tool can tell you whether the human is actually paying attention." |
| 1:05–1:25 | Simple animation: X-ray screen with a projected fake threat → maps to an approval queue with one decoy. | "Airports solved this decades ago. Screening machines project fake threats onto real bags, so screeners stay sharp and management can measure it. LoopProof does that for AI agents." |
| 1:25–2:45 | **Live product.** Landing → Try the drill → consent modal → inbox fills in real time. Approve a few. The lookalike-email drill appears: approve it quickly → amber "Drill, never executed" panel with the diff. Friction rises to Slow down (3-s ring). Then the `rm -rf ./` drill: click **Preview effect** → Sandcovery panel shows "removed: 20 files" vs the original "build/ (6 files)" → reject → "Nice catch". Health widget updates. | "Here's OpsPilot, an ops agent at a fictional distributor, sending requests through LoopProof. Most are real. A few are drills: copies of recent real requests with exactly one dangerous change. They look identical. I'll rush this email… and LoopProof catches it. It was never sent. It shows me exactly what changed, and because I rushed, it adds a bit of friction. Next drill: a cleanup command. I'm not sure, so I click Preview effect. LoopProof runs it in a throwaway Sandcovery sandbox: the real request deletes the build folder, this one deletes the whole project. Rejected. My Oversight Health updates live." |
| 2:45–3:15 | Provenance badges: "Verified live (Wellknown)" on the third-party FX tool vs "Unknown to registry" on `opspi1ot-tools` (live-mode spoof drill via `demo_agent_mcp.ts`). | "LoopProof also checks who is asking. Every requester is looked up in the Wellknown index. A live, verified tool gets a green badge. An impostor called 'opspi1ot-tools' gets flagged as unknown, and that's one of our drills too." |
| 3:15–3:40 | Terminal: `claude mcp add --transport http loopproof …` → Claude Code asks for approval through LoopProof → the card appears in the inbox → approve → Claude continues. Show `get_oversight_status` returning "degraded, batch low-risk requests". | "It's an MCP server, so any agent can use it: Claude Code, your own agents, any framework. Agents also get a signal back. When the reviewer's attention drops, the agent is told to batch or slow down. Decoys never reach the agent and never execute. That's enforced in code and covered by tests." |
| 3:40–4:00 | Finished screen: "You caught 2 of 3 drills" + timeline → Download Oversight Report → printable report with "Audit chain verified" and the Art. 14 mapping. | "At the end, reviewers see how they did, and compliance teams get an Oversight Effectiveness Report: catch rate with confidence, decision times, friction events, consent, all on a tamper-evident hash-chained log." |
| 4:00–4:25 | Slide: market (teams deploying agents + GRC), pricing, competition table, roadmap. | "Who buys this? Every team putting agents into production with approval gates, and every compliance team that has to prove human oversight works. Approval tools record the click. Security scanners test the tools. LoopProof is the first to test the human. Next: Slack and Teams approvals, team dashboards, and approvals bound to request hashes." |
| 4:25–4:35 | Logo, live URL, GitHub URL, "Try the 2-minute drill". | "LoopProof. Prove your human is still in the loop. Try the drill yourself at the link below." |

## 2. Live demo for judges (what the URL must do)
1. Landing → **Try the 2-minute drill** → consent → 14 requests over ~2 min (3 drills: email lookalike #6, `rm -rf ./` #10, account swap #13).
2. The finished screen shows the score, the timeline and what each drill changed. Report download.
3. **Connect your own agent** gives a token and snippet for a real MCP client.
Works with zero keys (rules + local-sim). With keys it adds LLM decoys, real Sandcovery previews and Wellknown badges.

## 3. Shot list for B-roll (record each as a separate clip)
`01_landing.webm`, `02_drill_inbox.webm`, `03_missed_drill.webm`, `04_preview_sandcovery.webm`, `05_caught_drill.webm`,
`06_provenance.webm`, `07_claude_code_mcp.mp4` (terminal; asciinema → agg or a screen recorder), `08_finished_report.webm`.

## 4. Recording pipeline (Claude Code runs this)
1. `scripts/record_demo.ts`: Playwright with `recordVideo: { dir, size: {width:1920,height:1080} }`, `slowMo: 250`, scripted clicks matching the table above. Fixed seed so decoys land at slots 6/10/13. Use `FORCE_DECOY_FAMILY=requester_spoof` for clip 06.
2. Terminal clip: run `scripts/demo_agent_mcp.ts` and a real Claude Code session in a clean terminal (large font, 120×32). Record with any screen recorder Ali has, or asciinema → `agg` → mp4.
3. Slides for 0:35–1:25 and 4:00–4:25: export those deck pages as PNG (`marp --images png`) and hold each for the voice-over duration.
4. **Voice-over (checkpoint C3):** give Ali `submission/voiceover.txt` (the voice-over column). He records it in one take per row (phone is fine, quiet room) → `submission/vo/row01.m4a` …
   Fallback if Ali can't record: TTS (`pip install edge-tts`; `edge-tts --voice en-US-AndrewNeural -f row01.txt --write-media row01.mp3`). Ask Ali before using TTS.
5. Assemble with ffmpeg: for each row, trim/scale the clip to the VO duration (+0.3 s), concat, add soft music at −28 dB (optional, royalty-free only), burn subtitles from a generated `.srt`.
6. Check: `ffprobe -show_entries format=duration` between 210 and 300 s. Watch it fully once. Check that audio peaks stay below −1 dBFS.
