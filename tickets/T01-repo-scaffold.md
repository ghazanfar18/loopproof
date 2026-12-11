# T01 · Repo scaffold

- **Priority:** P0
- **Time box:** 30 min
- **Phase:** Phase 0 — Setup (H+0 → H+1)
- **Status:** done

## Scope
`git init`, public GitHub repo `loopproof` (`gh repo create loopproof --public --source . --push`). TypeScript + ESM, Express 5, Vite React app in `web/`,
Vitest, ESLint/Prettier (minimal), MIT LICENSE, `.gitignore` (`.env`, `data/`, `node_modules`, `dist`). Scripts: `dev`, `build`, `start`, `test`, `verify-audit`.
Copy the planning `docs/` and `seed/` into the repo.

## Acceptance criteria
- [ ] `npm run dev` serves "Hello LoopProof" on :8080 with the web app proxied. CI-free is fine.

## Notes / log
