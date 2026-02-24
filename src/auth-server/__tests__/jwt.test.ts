import { describe, it, expect } from "vitest";
import { createPublicKey, createVerify } from "node:crypto";
import { mintAccessToken, mintIdToken } from "../jwt.js";
import { getPublicJwk } from "../keys.js";

function decodeJwtPart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf-8"));
}

function splitJwt(jwt: string): { header: string; payload: string; signature: string } {
  const parts = jwt.split(".");
  return { header: parts[0]!, payload: parts[1]!, signature: parts[2]! };
}

function verifySignature(jwt: string): boolean {
  const { header, payload, signature } = splitJwt(jwt);
  const signingInput = `${header}.${payload}`;

  const jwk = getPublicJwk();
  const publicKey = createPublicKey({ format: "jwk", key: jwk });

  const verify = createVerify("RSA-SHA256");
  verify.update(signingInput);
  return verify.verify(publicKey, Buffer.from(signature, "base64url"));
}

// Checks that a string is valid base64url (no padding, no +, no /)
function isValidBase64url(str: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(str);
}

describe("JWT structure (JWS Compact Serialization)", () => {
  const accessToken = mintAccessToken({
    sub: "alice",
    clientId: "test-client",
    scopes: ["openid", "profile", "bookmarks:read"],
  });

  const idToken = mintIdToken({
    sub: "alice",
    clientId: "test-client",
    name: "Alice Smith",
    email: "alice@example.com",
  });

  it("access token has exactly three dot-separated segments", () => {
    const parts = accessToken.split(".");
    expect(parts).toHaveLength(3);
    expect(parts[0]!.length).toBeGreaterThan(0);
    expect(parts[1]!.length).toBeGreaterThan(0);
    expect(parts[2]!.length).toBeGreaterThan(0);
  });

  it("id token has exactly three dot-separated segments", () => {
    const parts = idToken.split(".");
    expect(parts).toHaveLength(3);
    expect(parts[0]!.length).toBeGreaterThan(0);
    expect(parts[1]!.length).toBeGreaterThan(0);
    expect(parts[2]!.length).toBeGreaterThan(0);
  });

  it("all segments are valid base64url (no padding)", () => {
    for (const token of [accessToken, idToken]) {
      const parts = token.split(".");
      for (const part of parts) {
        expect(isValidBase64url(part)).toBe(true);
      }
    }
  });

  it("header contains no padding characters", () => {
    for (const token of [accessToken, idToken]) {
      expect(token).not.toContain("=");
    }
  });
});

describe("JWT header", () => {
  const accessToken = mintAccessToken({
    sub: "alice",
    clientId: "test-client",
    scopes: ["openid"],
  });

  it("has alg RS256", () => {
    const { header } = splitJwt(accessToken);
    const decoded = decodeJwtPart(header);
    expect(decoded.alg).toBe("RS256");
  });

  it("has typ JWT", () => {
    const { header } = splitJwt(accessToken);
    const decoded = decodeJwtPart(header);
    expect(decoded.typ).toBe("JWT");
  });

  it("has kid matching the JWKS key", () => {
    const { header } = splitJwt(accessToken);
    const decoded = decodeJwtPart(header);
    expect(decoded.kid).toBe(getPublicJwk().kid);
  });
});

describe("access token claims", () => {
  const token = mintAccessToken({
    sub: "alice",
    clientId: "test-client",
    scopes: ["openid", "profile", "bookmarks:read"],
  });

  it("has correct issuer", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.iss).toBe("http://localhost:9000");
  });

  it("has correct subject", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.sub).toBe("alice");
  });

  it("has audience set to the resource server", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.aud).toBe("http://localhost:3001");
  });

  it("has client_id", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.client_id).toBe("test-client");
  });

  it("has space-separated scopes", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.scope).toBe("openid profile bookmarks:read");
  });

  it("has iat and exp as numbers", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(typeof claims.iat).toBe("number");
    expect(typeof claims.exp).toBe("number");
  });

  it("exp is 3600 seconds after iat", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect((claims.exp as number) - (claims.iat as number)).toBe(3600);
  });

  it("exp is in the future", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.exp as number).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
});

describe("ID token claims", () => {
  const token = mintIdToken({
    sub: "bob",
    clientId: "my-client",
    name: "Bob Jones",
    email: "bob@example.com",
  });

  it("has correct issuer", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.iss).toBe("http://localhost:9000");
  });

  it("has correct subject", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.sub).toBe("bob");
  });

  it("has audience set to the client (not the resource server)", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.aud).toBe("my-client");
  });

  it("includes user profile claims", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims.name).toBe("Bob Jones");
    expect(claims.email).toBe("bob@example.com");
  });

  it("does not include client_id or scope", () => {
    const claims = decodeJwtPart(splitJwt(token).payload);
    expect(claims).not.toHaveProperty("client_id");
    expect(claims).not.toHaveProperty("scope");
  });
});

describe("JWT signature verification", () => {
  it("access token signature is valid against JWKS public key", () => {
    const token = mintAccessToken({
      sub: "alice",
      clientId: "test-client",
      scopes: ["openid"],
    });
    expect(verifySignature(token)).toBe(true);
  });

  it("id token signature is valid against JWKS public key", () => {
    const token = mintIdToken({
      sub: "alice",
      clientId: "test-client",
      name: "Alice Smith",
      email: "alice@example.com",
    });
    expect(verifySignature(token)).toBe(true);
  });

  it("tampered payload fails verification", () => {
    const token = mintAccessToken({
      sub: "alice",
      clientId: "test-client",
      scopes: ["openid"],
    });
    const { header, payload, signature } = splitJwt(token);

    // Tamper with the payload
    const decoded = decodeJwtPart(payload);
    decoded.sub = "eve";
    const tampered = Buffer.from(JSON.stringify(decoded)).toString("base64url");

    const tamperedToken = `${header}.${tampered}.${signature}`;
    expect(verifySignature(tamperedToken)).toBe(false);
  });

  it("tampered header fails verification", () => {
    const token = mintAccessToken({
      sub: "alice",
      clientId: "test-client",
      scopes: ["openid"],
    });
    const { header, payload, signature } = splitJwt(token);

    // Tamper with the header
    const decoded = decodeJwtPart(header);
    decoded.kid = "fake-kid";
    const tampered = Buffer.from(JSON.stringify(decoded)).toString("base64url");

    const tamperedToken = `${tampered}.${payload}.${signature}`;
    expect(verifySignature(tamperedToken)).toBe(false);
  });
});
