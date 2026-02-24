# expmcp

An MCP (Model Context Protocol) server built in TypeScript as a learning project. Implements a bookmark/knowledge-base manager, developed milestone by milestone to explore every aspect of the MCP protocol.

## What's Implemented

- **MCP Server** with stdio and Streamable HTTP transports
- **Bookmark tools** — add, list, search, delete (with JSON file persistence)
- **OAuth 2.0 + OpenID Connect auth server** — authorization code flow with PKCE, JWT access tokens (RS256), refresh token rotation, per-tool scope enforcement
- **Scope-based access control** — fine-grained tool permissions (`bookmarks:read`, `bookmarks:write`, `bookmarks:delete`)

## Quick Start

```bash
npm install

# Run the MCP server (stdio)
npm run start:stdio

# Run the MCP server (HTTP, port 3001)
npm run start:http

# Run the OAuth/OIDC auth server (port 9000)
npm run start:auth

# Run tests
npm test

# Type check
npx tsc --noEmit
```

## Register with Claude Code

```bash
# Stdio transport
claude mcp add --scope local --transport stdio bookmark-server -- npx tsx src/stdio-server.ts

# HTTP transport (requires auth server running)
claude mcp add --scope local --transport http bookmark-server http://localhost:3001/mcp
```

## Architecture

```
src/
├── server.ts              # Shared McpServer instance + logging
├── stdio-server.ts        # Stdio transport entry point
├── http-server.ts         # HTTP transport (Express, port 3001)
├── store.ts               # JSON-file bookmark persistence
├── tools.ts               # MCP tool definitions
├── token-verifier.ts      # JWT validation for resource server
├── tool-scopes.ts         # Per-tool scope enforcement
└── auth-server/           # OAuth 2.0 + OIDC provider (port 9000)
    ├── index.ts           # Express app
    ├── jwt.ts             # Token minting (RS256)
    ├── keys.ts            # RSA keypair generation
    ├── codes.ts           # Authorization code store
    ├── refresh-tokens.ts  # Refresh token store (rotation)
    ├── clients.ts         # Client registry
    ├── users.ts           # User lookup
    ├── sessions.ts        # Login session management
    └── routes/
        ├── authorize.ts   # /authorize (consent screen)
        ├── token.ts       # /token (code exchange + refresh)
        ├── login.ts       # /login
        ├── register.ts    # /register (dynamic client registration)
        ├── discovery.ts   # .well-known endpoints
        └── jwks.ts        # /jwks (public keys)
```

## Milestone Roadmap

See [plans/PLAN.md](plans/PLAN.md) for the full roadmap. Completed so far: Project Setup, Streamable HTTP Transport, Tools.

## Tech Stack

- TypeScript + `tsx` (no compile step)
- `@modelcontextprotocol/sdk` — official MCP TypeScript SDK
- `express` — HTTP server
- `zod` — schema validation
- `vitest` — testing
