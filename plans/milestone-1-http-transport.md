# Milestone 1: Streamable HTTP Transport

**Status**: Done

**Goal**: Run your server over HTTP instead of stdio — implemented early so all subsequent milestones can be tested over HTTP.

## What Was Done

1. Installed `express` + `@types/express`
2. Extracted shared server setup into `src/server.ts` (exports `server`, `withLogging`, `DEBUG`)
3. Refactored `src/index.ts` to import from `server.ts` (stdio still works)
4. Created `src/http-server.ts` — Express app with `StreamableHTTPServerTransport` on `/mcp`
5. Added `npm run start:stdio` and `npm run start:http` scripts
6. Uses `createMcpExpressApp()` for DNS rebinding protection

## Key Concepts

- Streamable HTTP vs stdio trade-offs (multi-client, network-accessible, stateless restarts)
- Session lifecycle and stateful connections via `MCP-Session-Id` header
- SSE streaming for server-initiated messages (notifications, progress)
- Same `McpServer` instance works across both transports

## Verification

```bash
# Start the server
npm run start:http

# Send initialize request
curl -X POST http://localhost:3001/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"initialize","id":1,"params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"0.1.0"}}}'

# TypeScript check
npx tsc --noEmit
```
