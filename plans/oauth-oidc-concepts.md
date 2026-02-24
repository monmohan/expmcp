# Authorization Server vs Identity Provider vs OIDC

A conceptual breakdown of the key components in OAuth 2.0 and OpenID Connect.

---

## Authorization Server (AS) — "What are you allowed to do?"

The AS is an **OAuth 2.0 concept**. Its job is managing **access delegation**.

### Key responsibilities

- **Client registration** — track which apps/services are allowed to request access
- **Authorization grants** — issue authorization codes after user consent
- **Token issuance** — mint access tokens (and refresh tokens)
- **Token validation/introspection** — verify tokens are valid, not expired, not revoked
- **Scope management** — define and enforce what permissions a token carries (e.g., `bookmarks:read`)
- **PKCE handling** — protect the authorization code flow from interception

**It answers:** "Is this client allowed to perform this action?"

---

## Identity Provider (IdP) — "Who are you?"

The IdP is an **authentication concept**. Its job is proving **user identity**.

### Key responsibilities

- **User authentication** — login forms, password verification, MFA
- **User directory** — store and manage user accounts and profiles
- **Identity assertions** — issue claims about who the user is (name, email, roles)
- **Session management** — track who's logged in, handle logout
- **Federation** — "Sign in with Google/GitHub/etc."

**It answers:** "Who is this human, and what attributes do they have?"

---

## How OIDC Brings Them Together

OIDC is a **layer on top of OAuth 2.0** that merges both roles:

```
┌─────────────────────────────────────────┐
│              OIDC Provider              │
│                                         │
│  ┌─────────────┐   ┌────────────────┐  │
│  │     IdP      │   │       AS       │  │
│  │              │   │                │  │
│  │ • Login UI   │   │ • Auth codes   │  │
│  │ • User DB    │   │ • Access tokens│  │
│  │ • Who are you│   │ • Scopes       │  │
│  │ • MFA        │   │ • Client reg   │  │
│  └──────┬───────┘   └───────┬────────┘  │
│         │                   │           │
│         └─────────┬─────────┘           │
│                   │                     │
│           OIDC additions:               │
│           • ID Token (JWT)              │
│           • UserInfo endpoint           │
│           • Discovery (/.well-known/)   │
│           • Standard claims             │
│           • openid scope                │
└─────────────────────────────────────────┘
```

### What OIDC adds to OAuth

| Concept | OAuth 2.0 (AS only) | OIDC (AS + IdP) |
|---|---|---|
| Access Token | Yes — opaque or JWT, represents authorization | Same |
| ID Token | No | **Yes** — JWT with user identity claims (sub, name, email) |
| UserInfo endpoint | No | **Yes** — `/userinfo` returns user profile |
| Discovery | Optional (RFC 8414) | **Required** — `/.well-known/openid-configuration` |
| Standard scopes | You define your own | **`openid`** (required), `profile`, `email`, `address`, `phone` |
| User identity in token | Not guaranteed | **Guaranteed** — `sub` claim identifies the user |

---

## The Flow With All Pieces

1. Client says: "I need access" → talks to **AS**
2. AS says: "Let's check who you are" → redirects to **IdP** (login)
3. User authenticates with **IdP** → "I'm Alice"
4. **IdP** tells **AS** → "This is Alice, authenticated"
5. AS asks Alice: "Do you consent to give Client X these scopes?" → consent screen
6. Alice approves → AS issues **authorization code**
7. Client exchanges code → AS returns **access token** + **ID token** (OIDC)
8. Client calls MCP server with access token
9. MCP server validates token → knows **what's allowed** (scopes from AS) AND **who's asking** (claims from IdP)

---

## How This Applies to an MCP Server

### Roles in the system

| Component | Role |
|---|---|
| MCP Client (Claude Code, etc.) | **Client** — requests access on behalf of a user |
| OIDC Provider (Keycloak, Auth0, etc.) | **AS + IdP** — authenticates users, issues tokens |
| MCP Server (your Express app) | **Resource Server** — validates tokens, enforces access |

### The MCP server is a Resource Server

The MCP server does **not** need to be an AS or IdP. Its responsibilities are:

- **Validate tokens** — verify JWT signature, expiration, audience
- **Extract identity** — read user claims from the token (sub, name, roles)
- **Enforce authorization** — check scopes and roles before allowing tool execution

### Where the AS/IdP lives

The AS and IdP can live:

- **Outside your process** (Keycloak, Auth0, etc.) — the AS/IdP is a separate service; your MCP server only validates tokens and enforces access
- **Inside your process** — you implement the AS/IdP yourself using the MCP SDK's `OAuthServerProvider` interface; more work, but no external dependencies

In products like Keycloak, **both the AS and IdP roles live in one system**. But conceptually they are separate concerns, and understanding the distinction helps when designing your auth architecture.
