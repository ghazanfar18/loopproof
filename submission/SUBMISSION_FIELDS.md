# LoopProof: lablab submission fields (Ali pastes these by hand)

Still to fill: `<video URL>`, only if the form wants a link instead of a file.
Check character counts against the live form; if a field is shorter, trim from the end of each paragraph.
**Ali submits by hand.** Never automate the form.

---

### Submission Title
`LoopProof: Fire Drills for Humans Who Approve AI Agents`

### Short Description (≈190 chars)
`An MCP approval gateway that slips harmless near-miss decoys into an AI agent's approval queue to prove reviewers are really reading. Decoys never run; misses add friction and audit evidence.`

### Long Description
```
Every AI agent that moves money, sends email or runs commands has an Approve button, and after the fiftieth prompt people stop reading. Approval gates are the main safety control for agents, and the EU AI Act (Art. 14) explicitly names automation bias, yet we found no approval tool that can tell whether the human is actually paying attention.

LoopProof is Threat Image Projection for AI agents. Airports project fake threats onto real X-ray bags to keep screeners alert; LoopProof does the same for agent approvals. It is an MCP server any agent can use (request_approval, wait_for_decision, get_oversight_status). Now and then it inserts a near-miss decoy: a copy of a recent real request with exactly one dangerous change, such as a lookalike email domain, an amount ×10, rm -rf ./ instead of ./build, viewer→admin, a missing WHERE clause, a swapped bank account or a spoofed requester. Decoys look identical to real requests and are never executed or forwarded to the agent (enforced in code and property-tested).

When a reviewer catches a drill they get instant confirmation. When they miss one they see exactly what changed and what would have happened, and LoopProof raises friction (minimum dwell → type-to-confirm → pause) while telling the agent to batch or slow down. The human always decides. A live Oversight Health score (Beta-posterior catch rate with credible interval, rushed-decision ratio, approve streaks) and a tamper-evident hash-chained log produce a one-click Oversight Effectiveness Report mapped to EU AI Act Art. 14(4).

Partner tech: Wellknown supplies a live provenance badge for every requester (verified live vs unknown), and LoopProof is listed in its index. "Preview effect" dry-runs shell requests, real or decoy, so reviewers see the effect instead of guessing. The repo includes adapters for Sandcovery sandboxes and Gemini-written decoys; both need API keys, and the public demo runs without them, using the built-in simulator and 12 rule-based mutators.

Try it: open the live demo, click "Try the 2-minute drill", and see if you catch all three fakes. Or connect your own agent (Claude Code, any MCP client) with one command.

Business: open-source core; Team plan per reviewer; Compliance plan for oversight evidence. Approval tools record the click and scanners test the tools; LoopProof tests the human.
```

### Categories
Choose the closest available options, e.g.: `AI Agents`, `Developer Tools`, `Security`, `Productivity`, `Enterprise`.

### Event Tracks
`Tools & Toolkits for AI Agents` + `Human+Tech Week` (if multi-select; otherwise Tools & Toolkits).

### Technologies Used
`Model Context Protocol (MCP)`, `Wellknown`, `TypeScript`, `Node.js`, `Express`, `React`, `Vite`, `Tailwind CSS`, `SQLite`, `Playwright`, `Docker`, `Railway`
(Sandcovery and Gemini adapters are in the code but not active in the demo; only tag them if you add the keys.)
(Pick from the form's list. Add custom tags where allowed.)

### Cover Image
`submission/cover.png` (1920×1080, 16:9)

### Video Presentation
`submission/video.mp4` (3:30–5:00), or a YouTube unlisted link if the form wants a URL: `<video URL>`

### Slide Presentation
`submission/deck.pdf`

### GitHub Repository
`https://github.com/ghazanfar18/loopproof` (public)

### Demo Application Platform
`Railway` (web app + public MCP endpoint)

### Demo Application URL
`https://loopproof-production.up.railway.app`

### Additional Information
```
Judge guide (3 ways to test):
1) 2-minute drill: open the demo URL → "Try the 2-minute drill". 14 requests from a simulated ops agent, 3 are drills. No login.
2) Real agent: on /connect get a token, then run:
   claude mcp add --transport http loopproof https://loopproof-production.up.railway.app/mcp --header "Authorization: Bearer <token>"
   Ask the agent to do something consequential; approve/reject it in the inbox tab.
3) Code: npm test runs 45 tests, including the safety test proving decoys never reach agents or executors.
Note: free hosting may take a moment to wake on first load.
Wellknown: live provenance badges, and LoopProof is listed at https://wellknown.network/agents/loopproof (self-submitted). Sandcovery and Gemini adapters are included but not active in the demo (no keys); it uses a local simulator and rule-based decoys.
All demo data is fictional (Northwind Supply). Full commit history is public.
```

---

## Final checklist (tick all before Ali submits)

**Product**
- [ ] Demo URL works in incognito, desktop and phone width
- [ ] The drill completes with 3 drills, and the finished screen and report download work
- [ ] `/connect` token + MCP command works against prod (tested today)
- [ ] Sandcovery preview works on prod (or local-sim fallback works and is described honestly)
- [ ] Wellknown badge shows on prod

**Repo**
- [ ] Public, MIT license, README with: GIF, live URL, video link, deck link, architecture diagram, quickstart, MCP snippet, judge guide, sponsor sections, limitations
- [ ] No secrets in history (`git log -p | grep -iE "ak_|wk_live_|AIza|sk-ant"` returns nothing)
- [ ] `npm test` green, test count in the README

**Media**
- [ ] `video.mp4` 3:30–5:00, 1080p, clear audio, captions, shows every feature
- [ ] `deck.pdf` 13 slides, all [VERIFY] resolved, sources footnoted
- [ ] `cover.png` 1920×1080

**Form**
- [ ] Every required field filled: title, short, long, categories, technologies, video, slides, GitHub, platform, URL
- [ ] Track(s) selected
- [ ] Submitted by **18:00 PKT Sun Dec 13** (hard stop 20:00 PKT)
- [ ] Screenshot of the confirmation page saved
- [ ] Optional: share the post on X/LinkedIn tagging @lablabai (not required by this event, but harmless)
