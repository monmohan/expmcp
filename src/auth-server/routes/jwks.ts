import { Router } from "express";
import { getPublicJwk } from "../keys.js";

const router = Router();

router.get("/jwks", (_req, res) => {
  res.json({ keys: [getPublicJwk()] });
});

export default router;
