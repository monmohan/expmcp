import { Router } from "express";
import { authenticateUser } from "../users.js";
import { createSession, SESSION_COOKIE } from "../sessions.js";

const router = Router();

function loginPage(error?: string, redirectTo?: string): string {
  return `<!DOCTYPE html>
<html>
<head><title>Login</title></head>
<body>
  <h1>Login</h1>
  ${error ? `<p style="color:red">${error}</p>` : ""}
  <form method="POST" action="/login">
    ${redirectTo ? `<input type="hidden" name="redirect_to" value="${redirectTo}" />` : ""}
    <label>Username: <input name="username" type="text" required /></label><br><br>
    <label>Password: <input name="password" type="password" required /></label><br><br>
    <button type="submit">Login</button>
  </form>
</body>
</html>`;
}

router.get("/login", (req, res) => {
  const redirectTo = req.query.redirect_to as string | undefined;
  res.type("html").send(loginPage(undefined, redirectTo));
});

router.post("/login", (req, res) => {
  const { username, password, redirect_to } = req.body;

  const user = authenticateUser(username, password);
  if (!user) {
    res.status(401).type("html").send(loginPage("Invalid username or password", redirect_to));
    return;
  }

  const sessionId = createSession(user);
  res.cookie(SESSION_COOKIE, sessionId, { httpOnly: true, sameSite: "lax" });

  if (redirect_to) {
    res.redirect(redirect_to);
  } else {
    res.type("html").send(`<!DOCTYPE html>
<html>
<head><title>Logged in</title></head>
<body>
  <h1>Logged in as ${user.name}</h1>
  <p>You can close this page or navigate to an authorization URL.</p>
</body>
</html>`);
  }
});

export default router;
