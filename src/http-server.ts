import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { mcpAuthMetadataRouter, getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { createServer, withLogging, DEBUG } from "./server.js";
import { createTokenVerifier } from "./token-verifier.js";
import { TOOL_SCOPES, requireToolScopes } from "./tool-scopes.js";

const PORT = Number(process.env.PORT) || 3001;

const app = createMcpExpressApp();

// Serve OAuth metadata (protected resource metadata + proxied AS metadata)
app.use(mcpAuthMetadataRouter({
  oauthMetadata: {
    issuer: "http://localhost:9000",
    authorization_endpoint: "http://localhost:9000/authorize",
    token_endpoint: "http://localhost:9000/token",
    registration_endpoint: "http://localhost:9000/register",
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  },
  resourceServerUrl: new URL("http://localhost:3001/mcp"),
  scopesSupported: ["bookmarks:read", "bookmarks:write"],
  resourceName: "Bookmark MCP Server",
}));

// Bearer auth middleware for /mcp routes
const verifier = createTokenVerifier();
const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(new URL("http://localhost:3001/mcp"));
const bearerAuth = requireBearerAuth({ verifier, resourceMetadataUrl });
const toolScopeCheck = requireToolScopes(TOOL_SCOPES, resourceMetadataUrl);

// Log all HTTP error responses (4xx/5xx) with full headers.
app.use((req: Request, res: Response, next: NextFunction) => {
  const originalWriteHead = res.writeHead;
  res.writeHead = function (this: Response, statusCode: number, ...args: any[]) {
    if (statusCode >= 400) {
      const rpcMethod = req.body?.method ?? "";
      const toolName = req.body?.params?.name ?? "";
      const rpcId = req.body?.id ?? "null";
      const target = [rpcMethod, toolName].filter(Boolean).join(" ") || req.method;

      // Collect all response headers
      const headers = res.getHeaders();
      const headerLines = Object.entries(headers)
        .filter(([, v]) => v != null)
        .map(([k, v]) => `  ${k}: ${v}`)
        .join("\n");

      console.error(
        `\n[HTTP → CLIENT] ${statusCode} ${target} (id: ${rpcId})` +
        (headerLines ? `\n${headerLines}` : ""),
      );
    }
    return originalWriteHead.call(this, statusCode, ...args);
  } as typeof res.writeHead;
  next();
});

// Map of active transports keyed by session ID
const transports = new Map<string, StreamableHTTPServerTransport>();

app.post("/mcp", bearerAuth, toolScopeCheck, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;

  // Reuse existing transport for established sessions
  if (sessionId && transports.has(sessionId)) {
    await transports.get(sessionId)!.handleRequest(req, res, req.body);
    return;
  }

  // Only allow new transports for initialize requests
  if (!sessionId && isInitializeRequest(req.body)) {
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        transports.set(id, transport);
      },
    });

    transport.onclose = () => {
      const sid = transport.sessionId;
      if (sid) transports.delete(sid);
    };

    await server.connect(withLogging(transport));
    await transport.handleRequest(req, res, req.body);
    return;
  }

  // Anything else is invalid
  res.status(400).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Bad Request: No valid session ID provided" },
    id: null,
  });
});

app.get("/mcp", bearerAuth, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  const transport = sessionId ? transports.get(sessionId) : undefined;

  if (!transport) {
    res.status(400).json({ error: "Invalid or missing session ID" });
    return;
  }

  await transport.handleRequest(req, res);
});

app.delete("/mcp", bearerAuth, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  const transport = sessionId ? transports.get(sessionId) : undefined;

  if (!transport) {
    res.status(400).json({ error: "Invalid or missing session ID" });
    return;
  }

  await transport.handleRequest(req, res);
});

app.listen(PORT, "127.0.0.1", () => {
  console.error(`Bookmark MCP server running on http://127.0.0.1:${PORT}/mcp`);
  if (DEBUG) console.error("(debug logging enabled — set MCP_DEBUG=0 to disable)");
});
