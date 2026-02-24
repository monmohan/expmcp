import { Router } from "express";
import { getClient } from "../clients.js";
import { getSession, SESSION_COOKIE } from "../sessions.js";
import { createAuthCode } from "../codes.js";

const router = Router();

const ALLOWED_SCOPES = new Set([
  "openid",
  "profile",
  "bookmarks:read",
  "bookmarks:write",
  "bookmarks:delete",
]);

function errorPage(message: string): string {
  return `<!DOCTYPE html>
<html>
<head><title>Authorization Error</title></head>
<body>
  <h1>Authorization Error</h1>
  <p style="color:red">${message}</p>
</body>
</html>`;
}

function consentPage(clientName: string, scopes: string[], params: string): string {
  const scopeList = scopes.map((s) => `<li>${s}</li>`).join("");
  return `<!DOCTYPE html>
<html>
<head><title>Authorize</title></head>
<body>
  <h1>Authorization Request</h1>
  <p><strong>${clientName}</strong> is requesting access to:</p>
  <ul>${scopeList}</ul>
  <form method="POST" action="/authorize">
    <input type="hidden" name="params" value="${encodeURIComponent(params)}" />
    <button type="submit" name="decision" value="approve">Approve</button>
    <button type="submit" name="decision" value="deny">Deny</button>
  </form>
</body>
</html>`;
}

router.get("/authorize", (req, res) => {
  const {
    response_type,
    client_id,
    redirect_uri,
    scope,
    state,
    code_challenge,
    code_challenge_method,
  } = req.query as Record<string, string>;

  // Validate client before anything else
  if (!client_id) {
    res.status(400).type("html").send(errorPage("Missing client_id"));
    return;
  }
  const client = getClient(client_id);
  if (!client) {
    res.status(400).type("html").send(errorPage("Unknown client_id"));
    return;
  }

  if (response_type !== "code") {
    res.status(400).type("html").send(errorPage("Unsupported response_type (must be 'code')"));
    return;
  }

  if (!redirect_uri || !client.redirect_uris.includes(redirect_uri)) {
    res.status(400).type("html").send(errorPage("Invalid redirect_uri"));
    return;
  }

  if (!code_challenge || code_challenge_method !== "S256") {
    res.status(400).type("html").send(errorPage("PKCE required (code_challenge with S256)"));
    return;
  }

  // Validate scopes
  const requestedScopes = scope ? scope.split(" ") : [];
  const invalidScopes = requestedScopes.filter((s) => !ALLOWED_SCOPES.has(s));
  if (invalidScopes.length > 0) {
    res.status(400).type("html").send(errorPage(`Invalid scopes: ${invalidScopes.join(", ")}`));
    return;
  }

  // Check login session
  const sessionId = req.cookies?.[SESSION_COOKIE];
  const user = sessionId ? getSession(sessionId) : null;
  if (!user) {
    // Redirect to login, preserving the full authorize URL to come back to
    const authorizeUrl = req.originalUrl;
    res.redirect(`/login?redirect_to=${encodeURIComponent(authorizeUrl)}`);
    return;
  }

  // Show consent screen — pass all params so POST can use them
  const params = JSON.stringify({
    client_id,
    redirect_uri,
    scope,
    state,
    code_challenge,
  });
  res.type("html").send(consentPage(client.client_name, requestedScopes, params));
});

router.post("/authorize", (req, res) => {
  const { decision, params: encodedParams } = req.body;

  let params: {
    client_id: string;
    redirect_uri: string;
    scope: string;
    state?: string;
    code_challenge: string;
  };
  try {
    params = JSON.parse(decodeURIComponent(encodedParams));
  } catch {
    res.status(400).type("html").send(errorPage("Invalid request"));
    return;
  }

  const redirectUrl = new URL(params.redirect_uri);

  if (decision !== "approve") {
    redirectUrl.searchParams.set("error", "access_denied");
    if (params.state) redirectUrl.searchParams.set("state", params.state);
    res.redirect(redirectUrl.toString());
    return;
  }

  // Verify user is still logged in
  const sessionId = req.cookies?.[SESSION_COOKIE];
  const user = sessionId ? getSession(sessionId) : null;
  if (!user) {
    res.status(401).type("html").send(errorPage("Session expired, please log in again"));
    return;
  }

  const scopes = params.scope ? params.scope.split(" ") : [];

  const code = createAuthCode({
    clientId: params.client_id,
    user,
    scopes,
    codeChallenge: params.code_challenge,
    redirectUri: params.redirect_uri,
  });

  redirectUrl.searchParams.set("code", code);
  if (params.state) redirectUrl.searchParams.set("state", params.state);
  res.redirect(redirectUrl.toString());
});

export default router;
