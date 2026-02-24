import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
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

describe("GET /jwks", () => {
  it("returns 200 with JSON content type", async () => {
    const res = await fetch(`${base}/jwks`);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
  });

  it("returns a keys array with one key", async () => {
    const res = await fetch(`${base}/jwks`);
    const body = await res.json();

    expect(Array.isArray(body.keys)).toBe(true);
    expect(body.keys).toHaveLength(1);
  });

  it("key has correct JWK fields", async () => {
    const res = await fetch(`${base}/jwks`);
    const body = await res.json();
    const key = body.keys[0];

    expect(key.kty).toBe("RSA");
    expect(typeof key.kid).toBe("string");
    expect(key.use).toBe("sig");
    expect(key.alg).toBe("RS256");
    expect(typeof key.n).toBe("string");
    expect(typeof key.e).toBe("string");
  });

  it("key matches the module export", async () => {
    const res = await fetch(`${base}/jwks`);
    const body = await res.json();
    const key = body.keys[0];

    expect(key.kid).toBe(getPublicJwk().kid);
  });
});
