import type { RequestHandler } from "express";

/** Tool name → required scopes */
export const TOOL_SCOPES: Record<string, string[]> = {
  delete_bookmark: ["bookmarks:delete"],
};

/**
 * Express middleware that enforces per-tool scope requirements.
 *
 * Inspects JSON-RPC `tools/call` requests and checks that the bearer token
 * (already validated by `requireBearerAuth`) contains all scopes required
 * for the requested tool. Returns HTTP 403 with a `WWW-Authenticate` header
 * so the client can trigger OAuth step-up re-authorization (RFC 9470).
 */
export function requireToolScopes(
  toolScopes: Record<string, string[]>,
  resourceMetadataUrl: string,
): RequestHandler {
  return (req, res, next) => {
    const body = req.body;

    // Only intercept tools/call JSON-RPC requests
    if (body?.method !== "tools/call") {
      next();
      return;
    }

    const toolName: string | undefined = body.params?.name;
    if (!toolName || !toolScopes[toolName]) {
      next();
      return;
    }

    const requiredScopes = toolScopes[toolName];
    const tokenScopes: string[] = (req as any).auth?.scopes ?? [];
    const missingScopes = requiredScopes.filter((s) => !tokenScopes.includes(s));

    if (missingScopes.length === 0) {
      next();
      return;
    }

    // Build the expanded scope set: current token scopes + missing ones
    const allScopes = [...new Set([...tokenScopes, ...missingScopes])];

    const wwwAuth =
      `Bearer error="insufficient_scope", ` +
      `error_description="Token missing required scope(s): ${missingScopes.join(" ")}", ` +
      `scope="${allScopes.join(" ")}", ` +
      `resource_metadata="${resourceMetadataUrl}"`;

    res
      .status(403)
      .set("WWW-Authenticate", wwwAuth)
      .json({
        jsonrpc: "2.0",
        error: { code: -32001, message: "Insufficient scope" },
        id: body.id ?? null,
      });
  };
}
