# Milestone 5: Logging & Progress

**Goal**: Add observability to your server.

## Steps

1. Emit structured log messages at various levels (`info`, `warning`, `error`) during tool execution
2. Add a new `import_bookmarks` tool that processes a file line by line
3. Report progress via `notifications/progress` with `progress`/`total` during import
4. Respect `logging/setLevel` from the client

## Key Concepts to Observe

- `logging/setLevel` from client, `notifications/message` from server
- `progressToken` in request `_meta` — how the client initiates progress tracking
- `notifications/progress` with `progress`, `total`, and `message` fields
- How Claude Code surfaces logs and progress to you
- Log severity levels: debug, info, notice, warning, error, critical, alert, emergency

## Verification

- Create a test file with 20+ bookmark URLs
- Import it and watch progress reporting in real time
- Set different log levels and observe filtered output
