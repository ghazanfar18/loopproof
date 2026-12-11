You are building LoopProof for the Agent Stack 48 hackathon, end to end, from this folder.

1. Read CLAUDE.md fully, then docs/00 to docs/10 and seed/demo_scenario.json.
2. Run `bash scripts/check_build_window.sh`. If the build window is not open yet, stop, tell me the time remaining in PKT, and only plan.
3. Run checkpoint C1: check that .env exists with the keys listed in .env.example and that `gh auth status` works. Tell me exactly what's missing in one message, then keep going with tickets that don't need it.
4. Create PROGRESS.md and execute docs/05_BUILD_TICKETS.md in order (T00 → T36). Commit after every ticket and push at least every 2 hours.
5. Follow the hard rules in CLAUDE.md §0 at all times: no building before kickoff, decoys never execute, no secrets in git, no automation on lablab.build, no unverified stats.
6. Stop and ask me only at checkpoints C1–C4, or when a decision can't be undone. Otherwise decide sensibly and log the decision in PROGRESS.md.
7. Give me a 3-line status (done / next / blockers) every time you finish a phase.

Start now.
