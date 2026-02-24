import { Router } from "express";

const router = Router();

const metadata = {
  issuer: "http://localhost:9000",
  authorization_endpoint: "http://localhost:9000/authorize",
  token_endpoint: "http://localhost:9000/token",
  jwks_uri: "http://localhost:9000/jwks",
  registration_endpoint: "http://localhost:9000/register",
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: ["openid", "profile", "bookmarks:read", "bookmarks:write"],
};

router.get("/.well-known/openid-configuration", (_req, res) => {
  res.json(metadata);
});

router.get("/.well-known/oauth-authorization-server", (_req, res) => {
  res.json(metadata);
});

export default router;
