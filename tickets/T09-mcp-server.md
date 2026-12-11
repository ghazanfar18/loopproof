# T09 · MCP server

- **Priority:** P0
- **Time box:** 90 min
- **Phase:** Phase 1 — Core engine (H+1 → H+10)
- **Status:** done

## Scope
Streamable HTTP at `/mcp`, the 4 tools + `approval_etiquette` prompt, Bearer token → session, long-poll `wait_for_decision`.

## Acceptance criteria
- [ ] MCP Inspector lists the tools and can request → (decide via REST) → get the decision. `claude mcp add --transport http …` works locally. An integration test uses the SDK client.

## Notes / log
