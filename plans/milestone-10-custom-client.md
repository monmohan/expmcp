# Milestone 10: Build Your Own MCP Client (Bonus)

**Goal**: Understand the client side by building a minimal MCP client.

## Steps

1. Create `src/client.ts` using `Client` from the SDK
2. Connect to your bookmark server via stdio transport
3. Programmatically walk through the full lifecycle:
   - Initialize and negotiate capabilities
   - `listTools()` → `callTool("add_bookmark", ...)`
   - `listResources()` → `readResource("bookmark://all")`
   - `listPrompts()` → `getPrompt("summarize-bookmarks")`
4. Print the full JSON-RPC messages to understand the wire protocol

## Key Concepts to Observe

- The client-side SDK: `Client` class and `StdioClientTransport`
- Capability negotiation from the client's perspective
- The raw JSON-RPC message format on the wire
- How client capabilities (roots, sampling) are declared

## Verification

- Run `npx tsx src/client.ts` and see the full request/response cycle printed
- Compare the wire format to what you see in the MCP spec
