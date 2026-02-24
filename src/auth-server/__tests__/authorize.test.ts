import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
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

function authorizeUrl(overrides: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: "claude-code-cli",
    redirect_uri: "http://127.0.0.1:8900/callback",
    scope: "openid profile bookmarks:read",
    state: "test-state",
    code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    code_challenge_method: "S256",
    ...overrides,
  });
  return `${base}/authorize?${params}`;
}

async function loginAndGetCookie(
  username = "alice",
  password = "password123",
): Promise<string> {
  const res = await fetch(`${base}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `username=${username}&password=${password}`,
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  // Extract sid=value from set-cookie header
  const match = setCookie.match(/sid=([^;]+)/);
  return match ? `sid=${match[1]}` : "";
}

describe("GET /authorize", () => {
  it("redirects to login when not authenticated", async () => {
    const res = await fetch(authorizeUrl(), { redirect: "manual" });

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("redirect_to");
  });

  it("shows consent screen when authenticated", async () => {
    const cookie = await loginAndGetCookie();
    const res = await fetch(authorizeUrl(), {
      redirect: "manual",
      headers: { Cookie: cookie },
    });

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("Claude Code CLI");
    expect(body).toContain("openid");
    expect(body).toContain("bookmarks:read");
    expect(body).toContain("Approve");
    expect(body).toContain("Deny");
  });

  it("rejects unknown client_id", async () => {
    const cookie = await loginAndGetCookie();
    const res = await fetch(authorizeUrl({ client_id: "unknown" }), {
      headers: { Cookie: cookie },
    });

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("Unknown client_id");
  });

  it("rejects missing code_challenge", async () => {
    const cookie = await loginAndGetCookie();
    const url = authorizeUrl();
    const u = new URL(url);
    u.searchParams.delete("code_challenge");
    const res = await fetch(u.toString(), {
      headers: { Cookie: cookie },
    });

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("PKCE required");
  });

  it("rejects invalid redirect_uri", async () => {
    const cookie = await loginAndGetCookie();
    const res = await fetch(
      authorizeUrl({ redirect_uri: "http://evil.com/callback" }),
      { headers: { Cookie: cookie } },
    );

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("Invalid redirect_uri");
  });

  it("rejects invalid scopes", async () => {
    const cookie = await loginAndGetCookie();
    const res = await fetch(
      authorizeUrl({ scope: "openid admin:dangerous" }),
      { headers: { Cookie: cookie } },
    );

    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("Invalid scopes");
  });
});

describe("POST /authorize", () => {
  async function getConsentParams(cookie: string): Promise<string> {
    const res = await fetch(authorizeUrl(), {
      redirect: "manual",
      headers: { Cookie: cookie },
    });
    const body = await res.text();
    const match = body.match(/name="params" value="([^"]+)"/);
    return match ? match[1]! : "";
  }

  it("redirects with auth code on approve", async () => {
    const cookie = await loginAndGetCookie();
    const params = await getConsentParams(cookie);

    const res = await fetch(`${base}/authorize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: cookie,
      },
      body: `decision=approve&params=${params}`,
      redirect: "manual",
    });

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("http://127.0.0.1:8900/callback");
    expect(location).toContain("code=");
    expect(location).toContain("state=test-state");
  });

  it("redirects with error=access_denied on deny", async () => {
    const cookie = await loginAndGetCookie();
    const params = await getConsentParams(cookie);

    const res = await fetch(`${base}/authorize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: cookie,
      },
      body: `decision=deny&params=${params}`,
      redirect: "manual",
    });

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("error=access_denied");
    expect(location).toContain("state=test-state");
  });

  it("returns 401 if session expired", async () => {
    const cookie = await loginAndGetCookie();
    const params = await getConsentParams(cookie);

    // Use a bogus cookie to simulate expired session
    const res = await fetch(`${base}/authorize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: "sid=expired-session-id",
      },
      body: `decision=approve&params=${params}`,
      redirect: "manual",
    });

    expect(res.status).toBe(401);
  });
});
