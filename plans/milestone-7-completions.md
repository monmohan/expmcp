# Milestone 6: Completions

**Goal**: Add argument auto-completion support.

## Steps

1. Implement `completion/complete` handler
2. Provide completions for the `tag` argument in `search_bookmarks` — suggest existing tags from the store
3. Provide completions for resource template parameters (e.g., tag values for `bookmark://tags/{tag}`)

## Key Concepts to Observe

- `completion/complete` request/response format
- The `ref` field: prompt argument ref vs resource template ref
- `hasMore` and `total` for large completion sets
- How completions improve the UX for tool argument filling

## Verification

- See if Claude Code uses completions when filling in tool arguments
- Test with many tags to observe pagination behavior
