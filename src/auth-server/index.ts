import express from "express";
import cookieParser from "cookie-parser";
import discoveryRouter from "./routes/discovery.js";
import jwksRouter from "./routes/jwks.js";
import loginRouter from "./routes/login.js";
import authorizeRouter from "./routes/authorize.js";
import tokenRouter from "./routes/token.js";
import registerRouter from "./routes/register.js";

export const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// --- Logging helpers ---

/** Truncate long string values (tokens, codes, cookies) for readability */
function truncateValue(val: string, maxLen = 20): string {
  if (val.length <= maxLen) return val;
  return val.slice(0, maxLen) + "...(truncated)";
}

/** Redact sensitive fields and truncate long values in an object (shallow) */
function redactBody(obj: Record<string, unknown>): Record<string, unknown> {
  const sensitiveKeys = new Set(["password", "client_secret"]);
  const longValueKeys = new Set(["access_token", "id_token", "refresh_token", "code"]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (sensitiveKeys.has(k)) {
      out[k] = "***";
    } else if (longValueKeys.has(k) && typeof v === "string") {
      out[k] = truncateValue(v);
    } else if (typeof v === "string" && v.length > 120) {
      out[k] = truncateValue(v, 60);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Pretty-print a JSON body with 2-space indent, each line prefixed with `prefix` */
function prettyBody(body: unknown, prefix: string): string {
  if (body == null) return "";
  const obj = typeof body === "object" ? body : body;
  const json = JSON.stringify(obj, null, 2);
  return json
    .split("\n")
    .map((line) => prefix + line)
    .join("\n");
}

/** Extract a short session id from a Cookie header */
function shortCookie(cookie: string | undefined): string | undefined {
  if (!cookie) return undefined;
  const match = cookie.match(/sid=([^;]+)/);
  if (!match) return undefined;
  return "sid=" + truncateValue(match[1]!, 8);
}

// --- Logging middleware ---

app.use((req, res, next) => {
  const start = Date.now();
  const { method, url } = req;

  // Capture request info upfront
  const reqBody =
    req.body && Object.keys(req.body).length > 0
      ? redactBody(req.body as Record<string, unknown>)
      : undefined;

  const reqHeaders: string[] = [];
  if (req.headers["content-type"]) reqHeaders.push(`  Content-Type: ${req.headers["content-type"]}`);
  if (req.headers["authorization"]) {
    const auth = req.headers["authorization"];
    reqHeaders.push(`  Authorization: ${truncateValue(auth, 30)}`);
  }
  const cookie = shortCookie(req.headers["cookie"]);
  if (cookie) reqHeaders.push(`  Cookie: ${cookie}`);

  // Capture response body by intercepting res.json and res.send
  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);
  let responseBody: unknown;
  let isHtml = false;

  res.json = (body: unknown) => {
    responseBody = body;
    return originalJson(body);
  };
  res.send = (body: unknown) => {
    if (!responseBody) {
      if (typeof body === "string" && body.length > 200) {
        isHtml = true;
      } else {
        responseBody = body;
      }
    }
    return originalSend(body);
  };

  // Log everything together on finish
  res.on("finish", () => {
    const duration = Date.now() - start;
    const lines: string[] = [];

    // Request line
    lines.push(`[auth] ${method} ${url}`);

    // Request headers
    for (const h of reqHeaders) lines.push(h);

    // Request body
    if (reqBody) {
      lines.push("  req: " + prettyBody(reqBody, "  ").trimStart());
    }

    // Response status
    const location = res.getHeader("location") as string | undefined;
    const statusSuffix = isHtml ? " (HTML)" : "";
    if (res.statusCode >= 300 && res.statusCode < 400 && location) {
      lines.push(`  res: ${res.statusCode} (${duration}ms)`);
      lines.push(`  Location: ${location}`);
    } else {
      lines.push(`  res: ${res.statusCode} (${duration}ms)${statusSuffix}`);
    }

    // Response headers of interest
    const setCookie = res.getHeader("set-cookie");
    if (setCookie) {
      const val = Array.isArray(setCookie) ? setCookie[0] : String(setCookie);
      const short = shortCookie(val);
      if (short) lines.push(`  Set-Cookie: ${short}`);
    }
    const wwwAuth = res.getHeader("www-authenticate");
    if (wwwAuth) lines.push(`  WWW-Authenticate: ${wwwAuth}`);

    // Response body
    if (responseBody && !isHtml) {
      const body =
        typeof responseBody === "object" && responseBody !== null
          ? redactBody(responseBody as Record<string, unknown>)
          : responseBody;
      lines.push("  body: " + prettyBody(body, "  ").trimStart());
    }

    console.log(lines.join("\n") + "\n");
  });

  next();
});

app.use(discoveryRouter);
app.use(jwksRouter);
app.use(loginRouter);
app.use(authorizeRouter);
app.use(tokenRouter);
app.use(registerRouter);

const PORT = 9000;

const server = app.listen(PORT, "127.0.0.1", () => {
  console.error(`Auth server running at http://127.0.0.1:${PORT}`);
});

export default server;
