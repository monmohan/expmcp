import { randomUUID } from "node:crypto";
import type { User } from "./users.js";

const sessions = new Map<string, User>();

export const SESSION_COOKIE = "sid";

export function createSession(user: User): string {
  const id = randomUUID();
  sessions.set(id, user);
  return id;
}

export function getSession(sessionId: string): User | null {
  return sessions.get(sessionId) ?? null;
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}
