# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

An MCP (Model Context Protocol) server built in TypeScript as a learning project. The server implements a bookmark/knowledge-base manager and is developed iteratively, milestone by milestone, to explore MCP protocol features. See `plans/PLAN.md` for the milestone roadmap.

## Tech Stack

- TypeScript with `tsx` for development (no compile step needed during dev)
- `@modelcontextprotocol/sdk` — official MCP TypeScript SDK
- `zod` — schema definitions for tool inputs
- Transport: stdio and Streamable HTTP (both supported)
- `express` — HTTP server for Streamable HTTP transport
- Client: Claude Code CLI

## Commands

```bash
# Run the MCP server (stdio transport)
npm run start:stdio

# Run the MCP server (HTTP transport on port 3001)
npm run start:http

# Register stdio transport with Claude Code
claude mcp add --scope local --transport stdio bookmark-server -- npx tsx src/stdio-server.ts

# Register HTTP transport with Claude Code
claude mcp add --scope local --transport http bookmark-server http://localhost:3001/mcp

# Check registration
claude mcp list

# TypeScript check
npx tsc --noEmit
```

## Architecture

- `src/server.ts` — shared McpServer instance and debug-logging helper (used by both transports)
- `src/stdio-server.ts` — stdio transport entry point
- `src/http-server.ts` — Streamable HTTP transport entry point (Express, port 3001)
- `src/store.ts` — JSON-file-backed bookmark persistence (`data/bookmarks.json`)
- `src/tools.ts` — MCP tool definitions (add/list/search/delete bookmarks)
- `src/resources.ts` — MCP resource definitions (bookmark URIs and templates)
- `src/prompts.ts` — MCP prompt templates
- `plans/` — per-milestone implementation plans; `plans/PLAN.md` tracks overall progress

## MCP Server Registration

The server is registered with Claude Code as `bookmark-server` at local scope. Use `console.error()` for debug logging (stderr doesn't interfere with the stdio MCP transport).
