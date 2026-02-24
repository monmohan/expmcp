# Milestone 1: Tools (Basics)

**Goal**: Add your first tools — the core MCP primitive that lets the LLM call functions.

## Steps

1. Create `src/store.ts` — a simple JSON-file-backed bookmark store with add/list/search operations
2. Create `src/tools.ts` — define and register these tools:
   - `add_bookmark` — saves a bookmark (url, title, tags) to `data/bookmarks.json`
   - `list_bookmarks` — returns all saved bookmarks
   - `search_bookmarks` — search by tag or keyword
3. Wire tools into `src/index.ts`

## Key Concepts to Observe

- `inputSchema` via Zod — how the schema appears to the LLM
- Tool result format: `content: [{ type: "text", text: "..." }]`
- Error handling: returning `isError: true` vs throwing protocol errors
- How Claude Code presents tool calls for user approval

## Verification

- Ask Claude Code: "save a bookmark for the MCP spec at modelcontextprotocol.io"
- Ask Claude Code: "show me all my bookmarks"
- Ask Claude Code: "search bookmarks tagged with mcp"
- Verify `data/bookmarks.json` contains the saved data
