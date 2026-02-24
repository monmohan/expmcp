import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest, ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import {
  mcpAuthMetadataRouter,
  getOAuthProtectedResourceMetadataUrl,
} from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthTokens, OAuthClientMetadata } from "@modelcontextprotocol/sdk/shared/auth.js";
import { createServer } from "../server.js";
import { createTokenVerifier } from "../token-verifier.js";
import { TOOL_SCOPES, requireToolScopes } from "../tool-scopes.js";

// Side-effect import: starts the auth server on port 9000
// (needed because token verifier hardcodes JWKS_URL = "http://localhost:9000/jwks")
import "../auth-server/index.js";

let authBase: string;
let mcpPort: number;
let mcpServer: Server;
let client: Client;
let accessToken: string;
let cookie: string;

const CODE_VERIFIER = "a]random-verifier-string-that-is-at-least-43-chars-long!!";
const CODE_CHALLENGE = createHash("sha256")
  .update(CODE_VERIFIER)
  .digest("base64url");

/**
 * Programmatically run the OAuth authorize → approve flow and return the auth code.
 */
async function getAuthCode(authBaseUrl: string, scope: string, sessionCookie: string): Promise<string> {
  const authorizeParams = new URLSearchParams({
    response_type: "code",
    client_id: "claude-code-cli",
    redirect_uri: "http://127.0.0.1:8900/callback",
    scope,
    state: `e2e-${randomUUID()}`,
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: "S256",
  });
  const consentRes = await fetch(
    `${authBaseUrl}/authorize?${authorizeParams}`,
    { redirect: "manual", headers: { Cookie: sessionCookie } },
  );
  const consentHtml = await consentRes.text();
  if (consentRes.status !== 200) {
    throw new Error(`Authorize GET failed: status=${consentRes.status}, body=${consentHtml}`);
  }
  const paramsMatch = consentHtml.match(/name="params" value="([^"]+)"/);
  if (!paramsMatch) {
    throw new Error(`Could not find params in consent HTML: ${consentHtml.slice(0, 500)}`);
  }
  const encodedParams = paramsMatch[1];

  const approveRes = await fetch(`${authBaseUrl}/authorize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: sessionCookie,
    },
    body: `decision=approve&params=${encodedParams}`,
    redirect: "manual",
  });
  const redirectLocation = approveRes.headers.get("location") ?? "";
  const redirectUrl = new URL(redirectLocation);
  return redirectUrl.searchParams.get("code")!;
}

/**
 * Run the full OAuth authorization-code flow and return an access token.
 */
async function getAccessToken(authBaseUrl: string, scope: string, sessionCookie: string): Promise<string> {
  const authCode = await getAuthCode(authBaseUrl, scope, sessionCookie);

  const tokenRes = await fetch(`${authBaseUrl}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: authCode,
      redirect_uri: "http://127.0.0.1:8900/callback",
      client_id: "claude-code-cli",
      code_verifier: CODE_VERIFIER,
    }).toString(),
  });
  const tokens = await tokenRes.json();
  return tokens.access_token;
}

/**
 * Non-interactive OAuthClientProvider for testing step-up auth.
 *
 * Uses `prepareTokenRequest` to programmatically do the full OAuth dance.
 * On the 1st auth call (initial connect): requests narrow scopes.
 * On the 2nd auth call (step-up after 403): requests expanded scopes with bookmarks:delete.
 */
class StepUpAuthProvider implements OAuthClientProvider {
  private _tokens: OAuthTokens | undefined;
  private _codeVerifier = CODE_VERIFIER;
  private _authCallCount = 0;
  private _sessionCookie: string;

  constructor(sessionCookie: string) {
    this._sessionCookie = sessionCookie;
  }

  get authCallCount(): number {
    return this._authCallCount;
  }

  get redirectUrl(): undefined {
    return undefined; // non-interactive flow
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      redirect_uris: ["http://127.0.0.1:8900/callback"],
      client_name: "step-up-test",
      scope: "openid profile bookmarks:read bookmarks:write",
    };
  }

  async tokens(): Promise<OAuthTokens | undefined> {
    return this._tokens;
  }

  async saveTokens(tokens: OAuthTokens): Promise<void> {
    this._tokens = tokens;
  }

  async clientInformation(): Promise<{ client_id: string }> {
    return { client_id: "claude-code-cli" };
  }

  async saveClientInformation(): Promise<void> {}
  async redirectToAuthorization(): Promise<void> {}

  async saveCodeVerifier(v: string): Promise<void> {
    this._codeVerifier = v;
  }

  async codeVerifier(): Promise<string> {
    return this._codeVerifier;
  }

  async validateResourceURL(serverUrl: string | URL): Promise<URL | undefined> {
    // In tests, the server runs on a random port so the resource URL in metadata
    // (http://localhost:3001/mcp) won't match. Accept the actual server URL.
    return new URL(String(serverUrl));
  }

  async prepareTokenRequest(_scope?: string): Promise<URLSearchParams> {
    this._authCallCount++;
    // 1st call: initial auth (narrow scope)
    // 2nd call: step-up after 403 (expanded scope with bookmarks:delete)
    const scope = this._authCallCount === 1
      ? "openid profile bookmarks:read bookmarks:write"
      : "openid profile bookmarks:read bookmarks:write bookmarks:delete";

    const authCode = await getAuthCode(authBase, scope, this._sessionCookie);
    return new URLSearchParams({
      grant_type: "authorization_code",
      code: authCode,
      redirect_uri: "http://127.0.0.1:8900/callback",
      code_verifier: CODE_VERIFIER,
    });
  }
}

beforeAll(async () => {
  authBase = "http://127.0.0.1:9000";

  // Build the MCP Express app (mirrors src/http-server.ts)
  const app = createMcpExpressApp();

  // Serve OAuth metadata — bookmarks:delete intentionally NOT advertised
  // so clients don't request it upfront (step-up auth reveals it via 403)
  app.use(
    mcpAuthMetadataRouter({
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
    }),
  );

  // Bearer auth middleware
  const verifier = createTokenVerifier();
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(
    new URL("http://localhost:3001/mcp"),
  );
  const bearerAuth = requireBearerAuth({ verifier, resourceMetadataUrl });
  const toolScopeCheck = requireToolScopes(TOOL_SCOPES, resourceMetadataUrl);

  // Active transports keyed by session ID
  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.post("/mcp", bearerAuth, toolScopeCheck, async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    if (sessionId && transports.has(sessionId)) {
      await transports.get(sessionId)!.handleRequest(req, res, req.body);
      return;
    }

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

      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
      return;
    }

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

  // Listen on random port
  mcpServer = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = mcpServer.address();
  if (addr && typeof addr !== "string") {
    mcpPort = addr.port;
  }

  // === Login (shared session for all token acquisitions) ===
  const loginRes = await fetch(`${authBase}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "username=bob&password=password456",
    redirect: "manual",
  });
  const setCookie = loginRes.headers.get("set-cookie") ?? "";
  const sidMatch = setCookie.match(/sid=([^;]+)/);
  cookie = `sid=${sidMatch![1]}`;

  // === Get default token (no bookmarks:delete) ===
  accessToken = await getAccessToken(
    authBase,
    "openid profile bookmarks:read bookmarks:write",
    cookie,
  );

  // === MCP client setup ===
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://127.0.0.1:${mcpPort}/mcp`),
    { requestInit: { headers: { Authorization: `Bearer ${accessToken}` } } },
  );
  client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(transport);
});

afterAll(async () => {
  await client?.close();
  mcpServer?.close();
});

describe("MCP HTTP end-to-end with auth", () => {
  it("POST /mcp without token returns 401", async () => {
    const res = await fetch(`http://127.0.0.1:${mcpPort}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0.0" },
        },
        id: 1,
      }),
    });
    expect(res.status).toBe(401);
  });

  it("client.connect() succeeds (initialize handshake)", () => {
    // If we got here, beforeAll already connected successfully
    expect(client).toBeDefined();
  });

  it("client.listTools() returns expected tools", async () => {
    const result = await client.listTools();
    const toolNames = result.tools.map((t) => t.name).sort();
    expect(toolNames).toEqual([
      "add_bookmark",
      "add_bookmark_interactive",
      "delete_bookmark",
      "list_bookmarks",
      "search_bookmarks",
    ]);
  });

  it("client.callTool('list_bookmarks') works", async () => {
    const result = await client.callTool({ name: "list_bookmarks" });
    expect(result).toBeDefined();
    expect(result.content).toBeDefined();
  });

  it("add_bookmark_interactive returns error for non-elicitation client", async () => {
    const result = await client.callTool({ name: "add_bookmark_interactive" }) as any;
    expect(result.isError).toBe(true);
    const text = (result.content as Array<{ type: string; text: string }>)[0]!.text;
    expect(text).toContain("does not support elicitation");
  });
});

describe("MCP step-up authorization for delete_bookmark", () => {
  it("delete_bookmark without bookmarks:delete scope returns 403 with insufficient_scope", async () => {
    // Raw HTTP request to verify the middleware's 403 response format
    const initRes = await fetch(`http://127.0.0.1:${mcpPort}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "scope-test", version: "1.0.0" },
        },
        id: 1,
      }),
    });
    expect(initRes.status).toBe(200);
    const sessionId = initRes.headers.get("mcp-session-id");
    expect(sessionId).toBeTruthy();

    // Call delete_bookmark — should get 403
    const deleteRes = await fetch(`http://127.0.0.1:${mcpPort}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${accessToken}`,
        "mcp-session-id": sessionId!,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "tools/call",
        params: { name: "delete_bookmark", arguments: { id: "00000000-0000-0000-0000-000000000000" } },
        id: 2,
      }),
    });

    expect(deleteRes.status).toBe(403);
    const wwwAuth = deleteRes.headers.get("www-authenticate") ?? "";
    expect(wwwAuth).toContain('error="insufficient_scope"');
    expect(wwwAuth).toContain("bookmarks:delete");
  });

  it("step-up: SDK re-auths and retries after 403 insufficient_scope", async () => {
    // Create a client with an authProvider that handles step-up non-interactively.
    // Flow: connect (401 → auth with narrow scope) → delete (403 → auth with expanded scope) → retry → success
    const provider = new StepUpAuthProvider(cookie);
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${mcpPort}/mcp`),
      { authProvider: provider },
    );
    const stepUpClient = new Client({ name: "step-up-client", version: "1.0.0" });
    await stepUpClient.connect(transport);

    try {
      // Add a bookmark (narrow-scope token is fine for this)
      const addResult = await stepUpClient.callTool({
        name: "add_bookmark",
        arguments: { url: "https://example.com/step-up-test", title: "Step-Up Test" },
      });
      const bookmark = JSON.parse(
        (addResult.content as Array<{ type: string; text: string }>)[0]!.text,
      );

      // Delete it — triggers: 403 → re-auth with bookmarks:delete → retry → success
      const result = await stepUpClient.callTool({
        name: "delete_bookmark",
        arguments: { id: bookmark.id },
      });
      expect(result).toBeDefined();
      expect((result as any).isError).toBeFalsy();

      // Verify the provider went through 2 auth rounds (initial + step-up)
      expect(provider.authCallCount).toBe(2);
    } finally {
      await stepUpClient.close();
    }
  });
});

describe("MCP elicitation", () => {
  let elicitClient: Client;
  // The next response the elicitation handler should return
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let nextElicitResponse: any = null;

  beforeAll(async () => {
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${mcpPort}/mcp`),
      { requestInit: { headers: { Authorization: `Bearer ${accessToken}` } } },
    );

    elicitClient = new Client(
      { name: "elicit-test-client", version: "1.0.0" },
      { capabilities: { elicitation: { form: {} } } },
    );

    elicitClient.setRequestHandler(ElicitRequestSchema, async () => {
      return nextElicitResponse;
    });

    await elicitClient.connect(transport);
  });

  afterAll(async () => {
    await elicitClient?.close();
  });

  it("collects URL/title/tags via form and creates bookmark", async () => {
    nextElicitResponse = {
      action: "accept",
      content: {
        url: "https://example.com/elicit",
        title: "Elicited Bookmark",
        tags: "test, elicitation",
      },
    };

    const result = await elicitClient.callTool({ name: "add_bookmark_interactive" }) as any;
    const text = (result.content as Array<{ type: string; text: string }>)[0]!.text;
    const bookmark = JSON.parse(text);
    expect(bookmark.url).toBe("https://example.com/elicit");
    expect(bookmark.title).toBe("Elicited Bookmark");
    expect(bookmark.tags).toEqual(["test", "elicitation"]);
  });

  it("returns cancellation message when user cancels", async () => {
    nextElicitResponse = { action: "cancel" };

    const result = await elicitClient.callTool({ name: "add_bookmark_interactive" }) as any;
    const text = (result.content as Array<{ type: string; text: string }>)[0]!.text;
    expect(text).toContain("cancelled");
  });
});
