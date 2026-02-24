import { randomUUID } from "node:crypto";
import type { User } from "./users.js";

export interface AuthCode {
  code: string;
  clientId: string;
  user: User;
  scopes: string[];
  codeChallenge: string;
  redirectUri: string;
  expiresAt: number;
}

const codes = new Map<string, AuthCode>();

const CODE_LIFETIME_MS = 10 * 60 * 1000; // 10 minutes

export function createAuthCode(params: {
  clientId: string;
  user: User;
  scopes: string[];
  codeChallenge: string;
  redirectUri: string;
}): string {
  const code = randomUUID();
  codes.set(code, {
    code,
    ...params,
    expiresAt: Date.now() + CODE_LIFETIME_MS,
  });
  return code;
}

export function consumeAuthCode(code: string): AuthCode | null {
  const entry = codes.get(code);
  if (!entry) return null;
  codes.delete(code);
  if (Date.now() > entry.expiresAt) return null;
  return entry;
}
