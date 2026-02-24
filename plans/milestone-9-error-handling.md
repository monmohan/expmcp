# Milestone 8: Error Handling & Edge Cases

**Goal**: Understand the full error model.

## Steps

1. Implement proper JSON-RPC error codes for invalid requests (parse error, invalid params, etc.)
2. Return tool execution errors with `isError: true` and helpful messages
3. Handle cancellation: listen for `notifications/cancelled` and abort long-running operations (e.g., import)
4. Implement ping/pong keepalive responses

## Key Concepts to Observe

- Protocol-level errors (JSON-RPC `-32600` series) vs tool-level errors (`isError: true`)
- Cancellation flow: client sends `notifications/cancelled` with `requestId` and optional `reason`
- How the LLM self-corrects based on tool error messages
- Ping/pong as a keepalive mechanism

## Verification

- Deliberately trigger errors: invalid args, missing bookmarks, bad URIs
- Start a long import, cancel it mid-way, observe cancellation
- Observe how Claude adjusts its behavior after receiving error responses
