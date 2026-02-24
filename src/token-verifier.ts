import { createVerify, createPublicKey } from "node:crypto";
import type { OAuthTokenVerifier } from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";

const JWKS_URL = "http://localhost:9000/jwks";
const EXPECTED_ISSUER = "http://localhost:9000";
const EXPECTED_AUDIENCE = "http://localhost:3001";

interface JwkKey {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
  use?: string;
}

let cachedKeys: JwkKey[] | null = null;

async function fetchJwks(): Promise<JwkKey[]> {
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error(`Failed to fetch JWKS: ${res.status}`);
  const data = (await res.json()) as { keys: JwkKey[] };
  cachedKeys = data.keys;
  return cachedKeys;
}

function base64urlDecode(str: string): Buffer {
  return Buffer.from(str, "base64url");
}

function jwkToPem(jwk: JwkKey): string {
  // Use Node's crypto to import the JWK and export as PEM
  const keyObject = createPublicKey({
    key: { kty: jwk.kty, n: jwk.n, e: jwk.e },
    format: "jwk",
  });
  return keyObject.export({ type: "spki", format: "pem" }) as string;
}

function verifySignature(token: string, pem: string): boolean {
  const dotIdx1 = token.indexOf(".");
  const dotIdx2 = token.indexOf(".", dotIdx1 + 1);
  const signingInput = token.slice(0, dotIdx2);
  const signature = token.slice(dotIdx2 + 1);
  const verify = createVerify("RSA-SHA256");
  verify.update(signingInput);
  return verify.verify(pem, signature, "base64url");
}

export function createTokenVerifier(): OAuthTokenVerifier {
  return {
    async verifyAccessToken(token: string): Promise<AuthInfo> {
      try {
        const parts = token.split(".");
        if (parts.length !== 3) {
          throw new Error("Invalid JWT format");
        }

        // Decode header and payload
        const header = JSON.parse(base64urlDecode(parts[0]!).toString("utf8"));
        const payload = JSON.parse(base64urlDecode(parts[1]!).toString("utf8"));

        // Find matching key
        let keys = cachedKeys ?? (await fetchJwks());
        let jwk = keys.find((k) => k.kid === header.kid);

        // If key not found, refetch once (handles auth server restart with new keys)
        if (!jwk) {
          keys = await fetchJwks();
          jwk = keys.find((k) => k.kid === header.kid);
        }

        if (!jwk) {
          throw new Error(`No matching key found for kid: ${header.kid}`);
        }

        // Verify signature
        const pem = jwkToPem(jwk);
        if (!verifySignature(token, pem)) {
          // Refetch JWKS once on signature failure
          const freshKeys = await fetchJwks();
          const freshJwk = freshKeys.find((k) => k.kid === header.kid);
          if (!freshJwk || !verifySignature(token, jwkToPem(freshJwk))) {
            throw new Error("JWT signature verification failed");
          }
        }

        // Validate claims
        if (payload.iss !== EXPECTED_ISSUER) {
          throw new Error(`Invalid issuer: ${payload.iss}`);
        }
        if (payload.aud !== EXPECTED_AUDIENCE) {
          throw new Error(`Invalid audience: ${payload.aud}`);
        }
        const now = Math.floor(Date.now() / 1000);
        if (payload.exp && payload.exp < now) {
          throw new Error("Token expired");
        }

        return {
          token,
          clientId: payload.client_id ?? "",
          scopes: payload.scope ? payload.scope.split(" ") : [],
          expiresAt: payload.exp,
        };
      } catch (error) {
        // Log here because the SDK's requireBearerAuth middleware
        // silently swallows non-OAuth errors and returns a generic 500
        console.error("[token-verifier] verifyAccessToken failed:", error);
        throw error;
      }
    },
  };
}
