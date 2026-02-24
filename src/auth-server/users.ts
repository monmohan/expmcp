export interface User {
  sub: string;
  name: string;
  email: string;
}

const users: Record<string, { password: string; user: User }> = {
  alice: {
    password: "password123",
    user: { sub: "alice", name: "Alice Smith", email: "alice@example.com" },
  },
  bob: {
    password: "password456",
    user: { sub: "bob", name: "Bob Jones", email: "bob@example.com" },
  },
};

export function authenticateUser(
  username: string,
  password: string,
): User | null {
  const entry = users[username];
  if (!entry || entry.password !== password) {
    return null;
  }
  return entry.user;
}
