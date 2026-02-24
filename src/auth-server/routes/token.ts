import { Router } from "express";
import { createHash } from "node:crypto";
import { getClient } from "../clients.js";
import { consumeAuthCode } from "../codes.js";
import { mintAccessToken, mintIdToken } from "../jwt.js";
import {
  createRefreshToken,
  consumeRefreshToken,
} from "../refresh-tokens.js";

const router = Router();

router.post("/token", (req, res) => {
  const { grant_type, client_id } = req.body;

  // Validate client (shared across grant types)
  if (!client_id) {
    res.status(400).json({ error: "invalid_request", error_description: "Missing client_id" });
    return;
  }
  const client = getClient(client_id);
  if (!client) {
    res.status(400).json({ error: "invalid_client" });
    return;
  }

  if (grant_type === "authorization_code") {
    handleAuthorizationCodeGrant(req, res, client_id);
  } else if (grant_type === "refresh_token") {
    handleRefreshTokenGrant(req, res, client_id);
  } else {
    res.status(400).json({ error: "unsupported_grant_type" });
  }
});

function handleAuthorizationCodeGrant(
  req: Parameters<Parameters<ReturnType<typeof Router>["post"]>[1]>[0],
  res: Parameters<Parameters<ReturnType<typeof Router>["post"]>[1]>[1],
  clientId: string,
) {
  const { code, redirect_uri, code_verifier } = req.body;

  // Validate and consume auth code (single-use)
  if (!code) {
    res.status(400).json({ error: "invalid_request", error_description: "Missing code" });
    return;
  }
  const authCode = consumeAuthCode(code);
  if (!authCode) {
    res.status(400).json({ error: "invalid_grant", error_description: "Invalid or expired code" });
    return;
  }

  // Validate code belongs to this client
  if (authCode.clientId !== clientId) {
    res.status(400).json({ error: "invalid_grant", error_description: "Code was not issued to this client" });
    return;
  }

  // Validate redirect_uri matches
  if (redirect_uri !== authCode.redirectUri) {
    res.status(400).json({ error: "invalid_grant", error_description: "redirect_uri mismatch" });
    return;
  }

  // PKCE validation
  if (!code_verifier) {
    res.status(400).json({ error: "invalid_request", error_description: "Missing code_verifier" });
    return;
  }
  const expectedChallenge = createHash("sha256")
    .update(code_verifier)
    .digest("base64url");
  if (expectedChallenge !== authCode.codeChallenge) {
    res.status(400).json({ error: "invalid_grant", error_description: "PKCE verification failed" });
    return;
  }

  // Mint tokens
  const accessToken = mintAccessToken({
    sub: authCode.user.sub,
    clientId,
    scopes: authCode.scopes,
  });

  const refreshToken = createRefreshToken({
    sub: authCode.user.sub,
    clientId,
    scopes: authCode.scopes,
  });

  const response: Record<string, unknown> = {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    refresh_token: refreshToken,
    scope: authCode.scopes.join(" "),
  };

  // Only include ID token if openid scope was requested
  if (authCode.scopes.includes("openid")) {
    response.id_token = mintIdToken({
      sub: authCode.user.sub,
      clientId,
      name: authCode.user.name,
      email: authCode.user.email,
    });
  }

  res.json(response);
}

function handleRefreshTokenGrant(
  req: Parameters<Parameters<ReturnType<typeof Router>["post"]>[1]>[0],
  res: Parameters<Parameters<ReturnType<typeof Router>["post"]>[1]>[1],
  clientId: string,
) {
  const { refresh_token, scope } = req.body;

  // Validate refresh token param
  if (!refresh_token) {
    res.status(400).json({ error: "invalid_request", error_description: "Missing refresh_token" });
    return;
  }

  // Consume refresh token (rotation: old token is now invalid)
  const tokenData = consumeRefreshToken(refresh_token);
  if (!tokenData) {
    res.status(400).json({ error: "invalid_grant", error_description: "Invalid or expired refresh token" });
    return;
  }

  // Validate client matches
  if (tokenData.clientId !== clientId) {
    res.status(400).json({ error: "invalid_grant", error_description: "Refresh token was not issued to this client" });
    return;
  }

  // Resolve scopes: support downscoping
  let resolvedScopes = tokenData.scopes;
  if (scope) {
    const requestedScopes = (scope as string).split(" ");
    const isSubset = requestedScopes.every((s: string) =>
      tokenData.scopes.includes(s),
    );
    if (!isSubset) {
      res.status(400).json({ error: "invalid_scope", error_description: "Requested scopes exceed originally granted scopes" });
      return;
    }
    resolvedScopes = requestedScopes;
  }

  // Mint new access token with resolved scopes
  const accessToken = mintAccessToken({
    sub: tokenData.sub,
    clientId,
    scopes: resolvedScopes,
  });

  // Issue new refresh token with ORIGINAL scopes (not downscoped)
  const newRefreshToken = createRefreshToken({
    sub: tokenData.sub,
    clientId,
    scopes: tokenData.scopes,
  });

  const response: Record<string, unknown> = {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    refresh_token: newRefreshToken,
    scope: resolvedScopes.join(" "),
  };

  // Note: ID token is not reissued on refresh. Per OIDC Core 12.2,
  // returning an ID token from the refresh grant is optional.
  // We omit it since refresh tokens don't carry user profile claims.

  res.json(response);
}

export default router;
