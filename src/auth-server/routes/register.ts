import { Router } from "express";
import express from "express";
import { registerClient } from "../clients.js";

const router = Router();

router.use(express.json());

router.post("/register", (req, res) => {
  const body = req.body;

  // redirect_uris is required per RFC 7591
  if (
    !body.redirect_uris ||
    !Array.isArray(body.redirect_uris) ||
    body.redirect_uris.length === 0
  ) {
    res.status(400).json({
      error: "invalid_client_metadata",
      error_description: "redirect_uris is required and must be a non-empty array",
    });
    return;
  }

  // Validate each redirect_uri is a string
  if (!body.redirect_uris.every((uri: unknown) => typeof uri === "string")) {
    res.status(400).json({
      error: "invalid_client_metadata",
      error_description: "Each redirect_uri must be a string",
    });
    return;
  }

  const clientInfo = registerClient({
    redirect_uris: body.redirect_uris,
    client_name: body.client_name ?? "Unknown Client",
    grant_types: body.grant_types ?? ["authorization_code"],
    response_types: body.response_types ?? ["code"],
    token_endpoint_auth_method: body.token_endpoint_auth_method ?? "none",
    scope: body.scope ?? "openid profile bookmarks:read bookmarks:write",
  });

  res.status(201).json(clientInfo);
});

export default router;
