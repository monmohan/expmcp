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

describe("GET /.well-known/openid-configuration", () => {
  it("returns 200 with JSON content type", async () => {
    const res = await fetch(`${base}/.well-known/openid-configuration`);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
  });

  it("contains required OIDC discovery fields", async () => {
    const res = await fetch(`${base}/.well-known/openid-configuration`);
    const body = await res.json();

    const requiredFields = [
      "issuer",
      "authorization_endpoint",
      "token_endpoint",
      "jwks_uri",
      "response_types_supported",
      "grant_types_supported",
      "subject_types_supported",
      "id_token_signing_alg_values_supported",
    ];

    for (const field of requiredFields) {
      expect(body).toHaveProperty(field);
    }
  });

  it("has correct issuer", async () => {
    const res = await fetch(`${base}/.well-known/openid-configuration`);
    const body = await res.json();

    expect(body.issuer).toBe("http://localhost:9000");
  });

  it("all endpoint URLs use the issuer base", async () => {
    const res = await fetch(`${base}/.well-known/openid-configuration`);
    const body = await res.json();
    const issuer: string = body.issuer;

    expect(body.authorization_endpoint).toMatch(new RegExp(`^${issuer}`));
    expect(body.token_endpoint).toMatch(new RegExp(`^${issuer}`));
    expect(body.jwks_uri).toMatch(new RegExp(`^${issuer}`));
  });

  it("includes expected scopes", async () => {
    const res = await fetch(`${base}/.well-known/openid-configuration`);
    const body = await res.json();

    expect(body.scopes_supported).toContain("openid");
    expect(body.scopes_supported).toContain("profile");
    expect(body.scopes_supported).toContain("bookmarks:read");
    expect(body.scopes_supported).toContain("bookmarks:write");
  });
});
