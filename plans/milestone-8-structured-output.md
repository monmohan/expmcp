# Milestone 7: Structured Output & Tool Annotations

**Goal**: Add structured, machine-readable output alongside human-readable text.

## Steps

1. Add `outputSchema` to `search_bookmarks` — returns structured JSON (array of bookmark objects) validated against a schema
2. Return both `structuredContent` (machine-readable) and `content` (human-readable) from tool results
3. Add tool annotations:
   - `list_bookmarks`: `readOnlyHint: true`
   - `add_bookmark`: `destructiveHint: false, idempotentHint: false`
   - `search_bookmarks`: `readOnlyHint: true, openWorldHint: false`

## Key Concepts to Observe

- `structuredContent` field in tool results alongside `content`
- How `outputSchema` changes the LLM's interaction with the tool
- Tool annotations as behavioral hints (advisory, not enforced)
- How Claude Code uses annotations for auto-approval decisions

## Verification

- Call `search_bookmarks` and inspect both the structured and text content
- Observe whether Claude Code auto-approves read-only annotated tools
