# Milestone 0: Project Setup

**Goal**: Scaffold the TypeScript project and verify a bare MCP server connects to Claude Code.

## Steps

1. Initialize the project in `/Users/singhmo/code/expmcp`
   ```
   npm init -y
   npm install @modelcontextprotocol/sdk zod
   npm install -D typescript @types/node tsx
   npx tsc --init  (target: ES2022, module: Node16, outDir: dist)
   ```
2. Create `src/index.ts` with a minimal MCP server that connects via stdio and does nothing yet
3. Register with Claude Code:
   ```
   claude mcp add --scope local --transport stdio bookmark-server -- npx tsx src/index.ts
   ```
4. Verify: run `claude mcp list` and start a Claude Code session — the server should connect without errors

## What You'll Learn

- MCP lifecycle: initialize → capabilities negotiation → ready
- stdio transport: messages over stdin/stdout, logs on stderr
- `McpServer` class basics and `StdioServerTransport`

## Verification

- `claude mcp list` shows `bookmark-server` as connected
- Starting a Claude Code session doesn't produce MCP errors
