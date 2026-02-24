# MCP Protocol Deep-Dive: Learn by Building

A bookmark/knowledge-base manager MCP server, built iteratively to learn every aspect of the protocol. TypeScript + Claude Code CLI.

## Milestones

| # | Feature | Status |
|---|---------|--------|
| 0 | [Project Setup](./milestone-0-setup.md) | Done |
| 1 | [Streamable HTTP Transport](./milestone-1-http-transport.md) | Done |
| 2 | [Tools](./milestone-2-tools.md) | Done |
| 3 | [Resources](./milestone-3-resources.md) | Pending |
| 4 | [Prompts](./milestone-4-prompts.md) | Pending |
| 5 | [Dynamic Updates & Subscriptions](./milestone-5-dynamic-updates.md) | Pending |
| 6 | [Logging & Progress](./milestone-6-logging-progress.md) | Pending |
| 7 | [Completions](./milestone-7-completions.md) | Pending |
| 8 | [Structured Output & Annotations](./milestone-8-structured-output.md) | Pending |
| 9 | [Error Handling & Edge Cases](./milestone-9-error-handling.md) | Pending |
| 10 | [Build Your Own MCP Client](./milestone-10-custom-client.md) | Pending |

## File Structure (Final)

```
expmcp/
├── src/
│   ├── server.ts         # Shared McpServer instance
│   ├── stdio-server.ts   # Stdio transport entry point
│   ├── tools.ts          # Tool definitions
│   ├── resources.ts      # Resource definitions
│   ├── prompts.ts        # Prompt definitions
│   ├── store.ts          # Bookmark storage (JSON file)
│   ├── client.ts         # Custom MCP client (Milestone 10)
│   └── http-server.ts    # HTTP transport entry point (Milestone 1)
├── data/
│   └── bookmarks.json    # Persistent storage
├── package.json
└── tsconfig.json
```

## Key SDK References

- `McpServer`: `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"`
- `StdioServerTransport`: `import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"`
- `z` (Zod): `import { z } from "zod"`
- Register with Claude Code: `claude mcp add --scope local --transport stdio <name> -- <cmd>`
