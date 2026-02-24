import { createSign } from "node:crypto";
import { getPrivateKey, getPublicJwk } from "./keys.js";

function base64url(data: string | Buffer): string {
  const buf = typeof data === "string" ? Buffer.from(data) : data;
  return buf.toString("base64url");
}

function signJwt(payload: Record<string, unknown>): string {
  const jwk = getPublicJwk();

  const header = {
    alg: "RS256",
    typ: "JWT",
    kid: jwk.kid,
  };

  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const sign = createSign("RSA-SHA256");
  sign.update(signingInput);
  const signature = sign.sign(getPrivateKey(), "base64url");

  return `${signingInput}.${signature}`;
}

const ACCESS_TOKEN_LIFETIME = 3600; // 1 hour in seconds

export function mintAccessToken(params: {
  sub: string;
  clientId: string;
  scopes: string[];
}): string {
  const now = Math.floor(Date.now() / 1000);

  return signJwt({
    iss: "http://localhost:9000",
    sub: params.sub,
    aud: "http://localhost:3001",
    client_id: params.clientId,
    scope: params.scopes.join(" "),
    iat: now,
    exp: now + ACCESS_TOKEN_LIFETIME,
  });
}

export function mintIdToken(params: {
  sub: string;
  clientId: string;
  name: string;
  email: string;
}): string {
  const now = Math.floor(Date.now() / 1000);

  return signJwt({
    iss: "http://localhost:9000",
    sub: params.sub,
    aud: params.clientId,
    name: params.name,
    email: params.email,
    iat: now,
    exp: now + ACCESS_TOKEN_LIFETIME,
  });
}
