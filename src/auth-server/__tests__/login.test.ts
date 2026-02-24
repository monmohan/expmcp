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

describe("GET /login", () => {
  it("returns 200 with HTML login form", async () => {
    const res = await fetch(`${base}/login`);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("<form");
    expect(body).toContain('name="username"');
    expect(body).toContain('name="password"');
  });

  it("includes redirect_to as hidden field when provided", async () => {
    const res = await fetch(`${base}/login?redirect_to=/authorize%3Ffoo%3Dbar`);
    const body = await res.text();

    expect(body).toContain('name="redirect_to"');
    expect(body).toContain("/authorize?foo=bar");
  });
});

describe("POST /login", () => {
  it("returns 401 for invalid credentials", async () => {
    const res = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "username=alice&password=wrong",
      redirect: "manual",
    });

    expect(res.status).toBe(401);
    const body = await res.text();
    expect(body).toContain("Invalid username or password");
  });

  it("sets session cookie on successful login", async () => {
    const res = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "username=alice&password=password123",
      redirect: "manual",
    });

    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("sid=");
    const body = await res.text();
    expect(body).toContain("Alice Smith");
  });

  it("redirects to redirect_to after successful login", async () => {
    const res = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "username=bob&password=password456&redirect_to=/authorize%3Ftest%3D1",
      redirect: "manual",
    });

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location");
    expect(location).toContain("/authorize");
  });

  it("returns 401 for unknown user", async () => {
    const res = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "username=unknown&password=pass",
      redirect: "manual",
    });

    expect(res.status).toBe(401);
  });
});
