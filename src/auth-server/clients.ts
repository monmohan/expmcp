import { randomUUID } from "node:crypto";

export interface Client {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  token_endpoint_auth_method: string;
  scope: string;
}

const clients = new Map<string, Client>([
  [
    "claude-code-cli",
    {
      client_id: "claude-code-cli",
      client_name: "Claude Code CLI",
      redirect_uris: ["http://127.0.0.1:8900/callback"],
      grant_types: ["authorization_code"],
      token_endpoint_auth_method: "none",
      scope: "openid profile bookmarks:read bookmarks:write",
    },
  ],
]);

export function getClient(clientId: string): Client | null {
  return clients.get(clientId) ?? null;
}

export function registerClient(metadata: {
  redirect_uris: string[];
  client_name: string;
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
  scope: string;
}): Record<string, unknown> {
  const clientId = randomUUID();

  const client: Client = {
    client_id: clientId,
    client_name: metadata.client_name,
    redirect_uris: metadata.redirect_uris,
    grant_types: metadata.grant_types,
    token_endpoint_auth_method: metadata.token_endpoint_auth_method,
    scope: metadata.scope,
  };

  clients.set(clientId, client);

  return {
    client_id: clientId,
    client_name: metadata.client_name,
    redirect_uris: metadata.redirect_uris,
    grant_types: metadata.grant_types,
    response_types: metadata.response_types,
    token_endpoint_auth_method: metadata.token_endpoint_auth_method,
    client_id_issued_at: Math.floor(Date.now() / 1000),
  };
}
