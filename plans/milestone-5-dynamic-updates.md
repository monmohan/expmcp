# Milestone 4: Dynamic Updates & Subscriptions

**Goal**: Make the server reactive — notify the client when data changes.

## Steps

1. After `add_bookmark` or a new `delete_bookmark` tool, emit `notifications/resources/updated` for affected resources
2. Emit `notifications/tools/list_changed` when dynamically adding/removing a tool
3. Implement resource subscriptions so the client can subscribe to `bookmark://all`
4. Declare `listChanged` capability flags for tools and resources

## Key Concepts to Observe

- The notification system (one-way, no response expected)
- `listChanged` capability flag in server capabilities
- How Claude Code reacts to dynamic updates
- The subscribe/unsubscribe lifecycle
- Difference between `list_changed` (new/removed resources) and `updated` (content changed)

## Verification

- Add a bookmark via one tool call, then observe whether Claude Code picks up the updated resource
- Add a `delete_bookmark` tool dynamically and see if Claude discovers it
