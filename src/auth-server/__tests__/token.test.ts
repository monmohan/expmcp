import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import { createHash, createPublicKey } from "node:crypto";
import { app } from "../index.js";
import { getPublicJwk } from "../keys.js";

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

// PKCE: code_verifier → code_challenge
const CODE_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CODE_CHALLENGE = createHash("sha256")
  .update(CODE_VERIFIER)
  .digest("base64url");

async function loginAndGetCookie(): Promise<string> {
  const res = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "username=alice&password=password123",
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = setCookie.match(/sid=([^;]+)/);
  return match ? `sid=${match[1]}` : "";
}

async function getAuthCode(cookie: string): Promise<string> {
  // GET /authorize to get consent page params
  const params = new URLSearchParams({
    response_type: "code",
    client_id: "claude-code-cli",
    redirect_uri: "http://127.0.0.1:8900/callback",
    scope: "openid profile bookmarks:read bookmarks:write",
    state: "test-state",
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: "S256",
  });
  const consentRes = await fetch(`${base}/authorize?${params}`, {
    redirect: "manual",
    headers: { Cookie: cookie },
  });
  const body = await consentRes.text();
  const match = body.match(/name="params" value="([^"]+)"/);
  const encodedParams = match ? match[1] : "";

  // POST /authorize to approve
  const approveRes = await fetch(`${base}/authorize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookie,
    },
    body: `decision=approve&params=${encodedParams}`,
    redirect: "manual",
  });
  const location = approveRes.headers.get("location") ?? "";
  const url = new URL(location);
  return url.searchParams.get("code") ?? "";
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split(".");
  return JSON.parse(Buffer.from(parts[1]!, "base64url").toString());
}

function verifyJwtSignature(jwt: string): boolean {
  const parts = jwt.split(".");
  const signingInput = `${parts[0]}.${parts[1]}`;
  const signature = Buffer.from(parts[2]!, "base64url");

  const jwk = getPublicJwk();
  const publicKey = createPublicKey({ format: "jwk", key: jwk });

  const { createVerify } = require("node:crypto");
  const verify = createVerify("RSA-SHA256");
  verify.update(signingInput);
  return verify.verify(publicKey, signature);
}

describe("POST /token", () => {
  it("exchanges auth code for access token and id token", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.token_type).toBe("Bearer");
    expect(body.expires_in).toBe(3600);
    expect(body.scope).toContain("openid");
    expect(typeof body.access_token).toBe("string");
    expect(typeof body.id_token).toBe("string");
  });

  it("access token has correct claims", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });

    const body = await res.json();
    const claims = decodeJwtPayload(body.access_token);

    expect(claims.iss).toBe("http://localhost:9000");
    expect(claims.sub).toBe("alice");
    expect(claims.aud).toBe("http://localhost:3001");
    expect(claims.client_id).toBe("claude-code-cli");
    expect(claims.scope).toContain("bookmarks:read");
    expect(typeof claims.exp).toBe("number");
    expect(typeof claims.iat).toBe("number");
  });

  it("id token has correct claims with user info", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });

    const body = await res.json();
    const claims = decodeJwtPayload(body.id_token);

    expect(claims.iss).toBe("http://localhost:9000");
    expect(claims.sub).toBe("alice");
    expect(claims.aud).toBe("claude-code-cli");
    expect(claims.name).toBe("Alice Smith");
    expect(claims.email).toBe("alice@example.com");
  });

  it("JWT signature is valid", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });

    const body = await res.json();
    expect(verifyJwtSignature(body.access_token)).toBe(true);
    expect(verifyJwtSignature(body.id_token)).toBe(true);
  });

  it("rejects reused auth code (single-use)", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const params = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: "http://127.0.0.1:8900/callback",
      client_id: "claude-code-cli",
      code_verifier: CODE_VERIFIER,
    }).toString();

    // First use — should succeed
    const res1 = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    expect(res1.status).toBe(200);

    // Second use — should fail
    const res2 = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    expect(res2.status).toBe(400);
    const body = await res2.json();
    expect(body.error).toBe("invalid_grant");
  });

  it("rejects wrong code_verifier (PKCE)", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "claude-code-cli",
        code_verifier: "wrong-verifier-value",
      }).toString(),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("invalid_grant");
    expect(body.error_description).toContain("PKCE");
  });

  it("rejects wrong client_id", async () => {
    const cookie = await loginAndGetCookie();
    const code = await getAuthCode(cookie);

    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:8900/callback",
        client_id: "wrong-client",
        code_verifier: CODE_VERIFIER,
      }).toString(),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("invalid_client");
  });

  it("rejects unsupported grant_type", async () => {
    const res = await fetch(`${base}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials&client_id=claude-code-cli",
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("unsupported_grant_type");
  });
});
