# Milestone 2: Resources

**Goal**: Expose bookmarks as readable resources so the LLM can pull them into context without calling a tool.

## Steps

1. Create `src/resources.ts` — define and register:
   - `bookmark://all` — returns the full bookmark list as a resource
   - `bookmark://tags/{tag}` — a resource template (RFC 6570) filtered by tag
2. Add `annotations` with `audience: ["assistant"]` and `priority`
3. Set appropriate `mimeType` (e.g., `application/json`)
4. Wire into `src/index.ts`

## Key Concepts to Observe

- Difference between tools (LLM-invoked actions) and resources (application-controlled context)
- Resource URIs and custom URI schemes (`bookmark://`)
- Resource templates with parameters
- `resources/list` and `resources/read` protocol messages
- `mimeType` on resource contents

## Verification

- In Claude Code, observe how resources appear differently from tools
- Ask Claude to "read my bookmarks resource" and use the data in a response
- Test the template: ask about bookmarks with a specific tag
