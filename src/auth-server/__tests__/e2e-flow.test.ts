import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import { createHash, createPublicKey, createVerify } from "node:crypto";
import { app } from "../index.js";

let server: Server;
let base: string;

beforeAll(async () => {
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  if (addr && typeof addr !== "string") {
    base = `http://127.0.0.1:${addr.port}`;
  }
});

afterAll(() => {
  server?.close();
});

describe("End-to-end OAuth + OIDC flow", () => {
  const CODE_VERIFIER = "a]random-verifier-string-that-is-at-least-43-chars-long!!";
  const CODE_CHALLENGE = createHash("sha256")
    .update(CODE_VERIFIER)
    .digest("base64url");

  it("complete flow: discovery → login → authorize → token → verify", async () => {
    // Step 1: Discovery — client learns the endpoints
    const discoveryRes = await fetch(
      `${base}/.well-known/openid-configuration`,
    );
    expect(discoveryRes.status).toBe(200);
    const metadata = await discoveryRes.json();
    expect(metadata.issuer).toBe("http://localhost:9000");

    // Step 2: JWKS — client fetches signing keys for later verification
    const jwksRes = await fetch(`${base}/jwks`);
    expect(jwksRes.status).toBe(200);
    const jwks = await jwksRes.json();
    expect(jwks.keys).toHaveLength(1);
    const signingKey = jwks.keys[0];

    // Step 3: Login — user authenticates
    const loginRes = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "username=bob&password=password456",
      redirect: "manual",
    });
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const sidMatch = setCookie.match(/sid=([^;]+)/);
    expect(sidMatch).not.toBeNull();
    const cookie = `sid=${sidMatch![1]}`;

    // Step 4: Authorize — client redirects user to consent screen
    const authorizeParams = new URLSearchParams({
      response_type: "code",
      client_id: "claude-code-cli",
      redirect_uri: "http://127.0.0.1:8900/callback",
      scope: "openid profile bookmarks:read bookmarks:write",
      state: "e2e-state-xyz",
      code_challenge: CODE_CHALLENGE,
      code_challenge_method: "S256",
    });
    const consentRes = await fetch(
      `${base}/authorize?${authorizeParams}`,
      { redirect: "manual", headers: { Cookie: cookie } },
    );
    expect(consentRes.status).toBe(200);
    const consentHtml = await consentRes.text();
    expect(consentHtml).toContain("Claude Code CLI");
    expect(consentHtml).toContain("bookmarks:write");

    // Extract hidden params from consent form
    const paramsMatch = consentHtml.match(/name="params" value="([^"]+)"/);
    expect(paramsMatch).not.toBeNull();
    const encodedParams = paramsMatch![1];

    // Step 5: Approve consent — user clicks Approve
    const approveRes = await fetch(`${base}/authorize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: cookie,
      },
      body: `decision=approve&params=${encodedParams}`,
      redirect: "manual",
    });
    expect(approveRes.status).toBeGreaterThanOrEqual(300);
    expect(approveRes.status).toBeLessThan(400);

    const redirectLocation = approveRes.headers.get("location") ?? "";
    const redirectUrl = new URL(redirectLocation);
    expect(redirectUrl.searchParams.get("state")).toBe("e2e-state-xyz");
    const authCode = redirectUrl.searchParams.get("code");
    expect(authCode).toBeTruthy();

    // Step 6: Token exchange — client exchanges code + PKCE for tokens
    const tokenRes = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode!,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });
    expect(tokenRes.status).toBe(200);

    const tokens = await tokenRes.json();

    console.log("\n=== ACCESS TOKEN ===");
    console.log(tokens.access_token);
    console.log("\n=== ID TOKEN ===");
    console.log(tokens.id_token);
    console.log();

    expect(tokens.token_type).toBe("Bearer");
    expect(tokens.expires_in).toBe(3600);
    expect(tokens.scope).toContain("bookmarks:read");
    expect(tokens.scope).toContain("bookmarks:write");

    // Step 7: Verify JWS Compact Serialization structure (RFC 7515)
    for (const [label, jwt] of [
      ["access_token", tokens.access_token],
      ["id_token", tokens.id_token],
    ] as const) {
      const parts = jwt.split(".");
      expect(parts, `${label} must have exactly 3 dot-separated segments`).toHaveLength(3);
      for (const [i, part] of parts.entries()) {
        expect(part.length, `${label} segment ${i} must not be empty`).toBeGreaterThan(0);
        expect(part, `${label} segment ${i} must be valid base64url`).toMatch(/^[A-Za-z0-9_-]+$/);
      }
      expect(jwt, `${label} must not contain base64 padding`).not.toContain("=");

      // Header must be valid JSON with required JWS fields
      const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
      expect(header.alg, `${label} header must have alg`).toBe("RS256");
      expect(header.typ, `${label} header must have typ`).toBe("JWT");
      expect(header.kid, `${label} header kid must match JWKS`).toBe(signingKey.kid);
    }

    // Step 8: Verify access token claims
    const [atHeader, atPayload, atSig] = tokens.access_token.split(".");
    const atClaims = JSON.parse(
      Buffer.from(atPayload, "base64url").toString(),
    );
    expect(atClaims.iss).toBe("http://localhost:9000");
    expect(atClaims.sub).toBe("bob");
    expect(atClaims.aud).toBe("http://localhost:3001");
    expect(atClaims.client_id).toBe("claude-code-cli");
    expect(atClaims.scope).toContain("bookmarks:read");
    expect(atClaims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));

    // Step 9: Verify ID token
    const [idHeader, idPayload, idSig] = tokens.id_token.split(".");
    const idClaims = JSON.parse(
      Buffer.from(idPayload, "base64url").toString(),
    );
    expect(idClaims.iss).toBe("http://localhost:9000");
    expect(idClaims.sub).toBe("bob");
    expect(idClaims.aud).toBe("claude-code-cli"); // ID token audience is the client
    expect(idClaims.name).toBe("Bob Jones");
    expect(idClaims.email).toBe("bob@example.com");

    // Step 10: Verify JWT signatures using the JWKS public key
    const publicKey = createPublicKey({ format: "jwk", key: signingKey });

    const verifyAt = createVerify("RSA-SHA256");
    verifyAt.update(`${atHeader}.${atPayload}`);
    expect(verifyAt.verify(publicKey, Buffer.from(atSig, "base64url"))).toBe(
      true,
    );

    const verifyId = createVerify("RSA-SHA256");
    verifyId.update(`${idHeader}.${idPayload}`);
    expect(verifyId.verify(publicKey, Buffer.from(idSig, "base64url"))).toBe(
      true,
    );

    // Step 11: Verify auth code is single-use
    const replayRes = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode!,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });
    expect(replayRes.status).toBe(400);
    const replayBody = await replayRes.json();
    expect(replayBody.error).toBe("invalid_grant");
  });
});
