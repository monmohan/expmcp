import { randomUUID } from "node:crypto";

export interface RefreshTokenData {
  token: string;
  sub: string;
  clientId: string;
  scopes: string[]; // originally consented scopes
  expiresAt: number;
}

const tokens = new Map<string, RefreshTokenData>();

const REFRESH_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000; // 24 hours

export function createRefreshToken(params: {
  sub: string;
  clientId: string;
  scopes: string[];
}): string {
  const token = randomUUID();
  tokens.set(token, {
    token,
    ...params,
    expiresAt: Date.now() + REFRESH_TOKEN_LIFETIME_MS,
  });
  return token;
}

export function consumeRefreshToken(token: string): RefreshTokenData | null {
  const entry = tokens.get(token);
  if (!entry) return null;
  tokens.delete(token); // rotation: invalidate old token
  if (Date.now() > entry.expiresAt) return null;
  return entry;
}
