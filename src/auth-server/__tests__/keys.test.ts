import { describe, it, expect } from "vitest";
import { getPublicJwk, getPrivateKey } from "../keys.js";

describe("keys", () => {
  it("exports a valid JWK with required fields", () => {
    const jwk = getPublicJwk();

    expect(jwk.kty).toBe("RSA");
    expect(typeof jwk.kid).toBe("string");
    expect(jwk.use).toBe("sig");
    expect(jwk.alg).toBe("RS256");
    expect(typeof jwk.n).toBe("string");
    expect(typeof jwk.e).toBe("string");
  });

  it("returns stable keys across calls", () => {
    const a = getPublicJwk();
    const b = getPublicJwk();

    expect(a.kid).toBe(b.kid);
    expect(a.n).toBe(b.n);
  });

  it("exports a private key", () => {
    const key = getPrivateKey();

    expect(key.type).toBe("private");
    expect(key.asymmetricKeyType).toBe("rsa");
  });
});
