import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { createTokenVerifier } from "../token-verifier.js";
import "../auth-server/index.js";

// The import of auth-server/index.js starts the server on port 9000 as a side-effect.
// The token verifier hardcodes JWKS_URL to localhost:9000, so we use that same server.
const base = "http://127.0.0.1:9000";

const CODE_VERIFIER = "test-verifier-string-that-is-at-least-43-characters-long!!!";
const CODE_CHALLENGE = createHash("sha256")
  .update(CODE_VERIFIER)
  .digest("base64url");

async function getAccessToken(): Promise<string> {
  // Register a dynamic client
  const regRes = await fetch(`${base}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      redirect_uris: ["http://127.0.0.1:9999/callback"],
      client_name: "Verifier Test Client",
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const client = (await regRes.json()) as { client_id: string };

  // Login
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

  // GET authorize (consent page)
  const authorizeParams = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: "http://127.0.0.1:9999/callback",
    scope: "bookmarks:read bookmarks:write",
    state: "test123",
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: "S256",
  });
  const consentRes = await fetch(`${base}/authorize?${authorizeParams}`, {
    redirect: "manual",
    headers: { Cookie: cookie },
  });
  expect(consentRes.status).toBe(200);
  const html = await consentRes.text();
  const paramsMatch = html.match(/name="params" value="([^"]+)"/);
  expect(paramsMatch).not.toBeNull();

  // POST approve
  const approveRes = await fetch(`${base}/authorize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookie,
    },
    body: `decision=approve&params=${paramsMatch![1]}`,
    redirect: "manual",
  });
  const location = approveRes.headers.get("location")!;
  const code = new URL(location).searchParams.get("code")!;

  // Exchange code for token
  const tokenRes = await fetch(`${base}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: "http://127.0.0.1:9999/callback",
      client_id: client.client_id,
      code_verifier: CODE_VERIFIER,
    }).toString(),
  });
  expect(tokenRes.status).toBe(200);
  const tokenData = (await tokenRes.json()) as { access_token: string };
  return tokenData.access_token;
}

describe("Token Verifier", () => {
  it("verifies a valid access token from the auth server", async () => {
    const token = await getAccessToken();
    expect(token).toBeTruthy();

    const verifier = createTokenVerifier();
    const authInfo = await verifier.verifyAccessToken(token);

    expect(authInfo.token).toBe(token);
    expect(authInfo.clientId).toBeTruthy();
    expect(authInfo.scopes).toContain("bookmarks:read");
    expect(authInfo.scopes).toContain("bookmarks:write");
    expect(authInfo.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("rejects a tampered token", async () => {
    const token = await getAccessToken();
    // Tamper with the payload (alter the middle segment)
    const parts = token.split(".");
    const tampered = parts[0] + "." + parts[1] + "x" + "." + parts[2];

    const verifier = createTokenVerifier();
    await expect(verifier.verifyAccessToken(tampered)).rejects.toThrow();
  });

  it("rejects a non-JWT string", async () => {
    const verifier = createTokenVerifier();
    await expect(verifier.verifyAccessToken("not-a-jwt")).rejects.toThrow(
      "Invalid JWT format",
    );
  });
});
