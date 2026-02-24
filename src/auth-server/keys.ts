import { generateKeyPairSync, createHash, type KeyObject } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});

const publicJwk = publicKey.export({ format: "jwk" });
const kid = createHash("sha256")
  .update(JSON.stringify({ e: publicJwk.e, kty: publicJwk.kty, n: publicJwk.n }))
  .digest("base64url")
  .slice(0, 16);

export function getPublicJwk() {
  return { ...publicJwk, kid, use: "sig" as const, alg: "RS256" as const };
}

export function getPrivateKey(): KeyObject {
  return privateKey;
}
