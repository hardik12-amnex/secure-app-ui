# ═══════════════════════════════════════════════════════════════════
# PROMPT: Build Angular Frontend for SecureApp (DPoP + HttpOnly JWT)
# ═══════════════════════════════════════════════════════════════════
#
# Use this prompt with an AI assistant to generate or regenerate
# the Angular frontend for the SecureApp Spring Boot backend.
#
# ═══════════════════════════════════════════════════════════════════

## Context

I have a **Spring Boot 4.0.3 / Java 21** backend with the following **secure stateless** security model:

- **Stateless JWT authentication** — server issues a short-lived JWT access token in an **HttpOnly, Secure, SameSite=Strict cookie** (not in response JSON)
- **DPoP (Demonstration of Proof-of-Possession)** — RFC 9449 — binds the JWT to an ECDSA P-256 keypair held in the browser; every request includes a fresh proof
- **No CSRF protection needed** — HttpOnly cookie ("same-site default") + custom DPoP header makes CSRF impossible
- **Security headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, etc.
- **CORS**: Only allows `http://localhost:4200`

### Backend runs at: `http://localhost:8081/api`

### API Endpoints:

| Method | Endpoint            | Auth              | DPoP       | Description                        |
|--------|---------------------|-------------------|------------|-----------------------------------|
| GET    | /api/health         | ❌                | ❌         | Health check (public)             |
| POST   | /api/auth/register  | ❌                | ❌         | Register user (public)            |
| POST   | /api/auth/login     | ❌                | ✅ no ath  | Login → HttpOnly cookie issued    |
| POST   | /api/auth/logout    | ✅ Cookie         | ✅         | Logout (invalidate JWT)           |
| GET    | /api/auth/me        | ✅ Cookie         | ✅         | Get current user                  |
| GET    | /api/dashboard      | ✅ Cookie         | ✅         | Dashboard (any auth user)         |
| GET    | /api/admin/users    | ✅ Cookie (ADMIN) | ✅         | Admin only (ROLE_ADMIN)           |

### Standard API Response Format:
```json
{
  "success": true/false,
  "message": "string",
  "data": { ... },
  "statusCode": 200,
  "timestamp": 1741795200000
}
```

### Login Request Body:
```json
{ "username": "string", "password": "string" }
```

### Login Response (`data` field) — `JwtAuthResponse`:
```json
{
  "accessToken": "eyJhbGciOiJFUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 1,
    "username": "testuser",
    "email": "test@example.com",
    "firstName": "Test",
    "lastName": "User",
    "roles": ["ROLE_USER"],
    "createdAt": "2026-03-17T...",
    "updatedAt": "2026-03-17T...",
    "lastLogin": "2026-03-17T..."
  }
}
```

**Note:** The `accessToken` in the response is for reference only. The actual JWT is set by the server in an HttpOnly cookie and is not accessible to JavaScript.

### Registration Request Body:
```json
{
  "username": "string",
  "email": "string",
  "firstName": "string",
  "lastName": "string",
  "password": "string (min 8 chars)",
  "confirmPassword": "string"
}
```

### Test Credentials:
- **Admin**: username=`admin`, password=`AdminPass123!` (ROLE_ADMIN + ROLE_USER)
- **User**: username=`testuser`, password=`UserPass123!` (ROLE_USER)

---

## Task

Build an **Angular 19+ standalone** frontend application with the following:

### 1. DPoP Service (`dpop.service.ts`)
- Use the browser's **WebCrypto API** (`crypto.subtle`)
- Generate an **ECDSA P-256** keypair with `extractable: true` so the public key can be exported as JWK
- Export the public key as JWK (`crypto.subtle.exportKey('jwk', ...)`)
- Build DPoP proof JWTs with:
  - **Header**: `{ "typ": "dpop+jwt", "alg": "ES256", "jwk": { kty, crv, x, y } }`
  - **Payload**: `{ "jti": "<uuid>", "htm": "<HTTP method>", "htu": "<full URL>", "iat": <epoch seconds> }`
  - **No `ath` claim** — the JWT is in an HttpOnly cookie, inaccessible to JavaScript
- Sign with `crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, ...)`
- Base64URL encode header, payload, and signature
- Generate a **fresh proof** (new jti + iat) for **every** HTTP request
- Store keypair in memory only (lost on page refresh — user must re-login)

### 2. HTTP Interceptors
- **DPoP Interceptor** (`dpop.interceptor.ts`): For every non-public request that has a keypair:
  - Attach `DPoP: <proof-jwt>` header (always)
  - Set `withCredentials: true` so the browser auto-sends the HttpOnly JWT cookie
  - Do NOT manually attach Authorization header — the cookie is automatic
- **CSRF Interceptor** (`csrf.interceptor.ts`): **Not registered** — retained for reference only. HttpOnly cookies + DPoP proof in custom header eliminates CSRF.

### 3. Auth Service
- `register(req)` — POST `/api/auth/register` (public, no token needed)
- `login(req)` — Generate DPoP keypair → POST `/api/auth/login` → server sends HttpOnly JWT cookie (not in response body)
- `logout()` — POST `/api/auth/logout` → wipe in-memory flag + DPoP keypair from memory
- `getMe()` — GET `/api/auth/me`
- `isLoggedIn` — in-memory flag; `true` only when user has logged in this session
- No persistent storage — `localStorage`, `sessionStorage`, or token in memory. Browser automatically manages the HttpOnly cookie.
- No `restoreSession()` — page refresh clears all auth state and requires re-login (correct for stateless architecture)

### 4. Pages
- **Login Page** (`/login`): Username + password form, gradient background, calls `login()`
- **Register Page** (`/register`): Full registration form (username, email, firstName, lastName, password, confirmPassword)
- **Dashboard Page** (`/dashboard`): Protected by auth guard. Shows:
  - Welcome message with user name
  - Health status indicator
  - User profile details
  - API test runner (tests all endpoints, shows pass/fail results)
  - Security features list
  - Logout button

### 5. Auth Guard
- Checks `AuthService.isLoggedIn` (in-memory token present)
- Redirects to `/login` if token absent — no session restoration
- Page refresh always requires re-login (this is correct stateless behaviour)

### 6. Important Notes
- **`withCredentials: true`** — required for all authenticated requests so the browser auto-sends the HttpOnly JWT cookie
- **No CSRF token needed** — custom DPoP header + HttpOnly cookie (same-site default) makes CSRF impossible
- All requests to protected endpoints automatically include the HttpOnly JWT cookie (browser-managed) PLUS a fresh DPoP proof in the `DPoP` header
- On page refresh, the in-memory keypair is lost — the user must re-login to generate a new keypair (this is correct stateless behaviour)
- The frontend runs on port 4200 (Angular default)

### 7. Running

**Backend:**
```bash
cd E:\Projects\Agristack\poc\SecureDemo
mvn spring-boot:run
# Runs at http://localhost:8081/api
```

**Frontend:**
```bash
cd E:\Projects\Agristack\poc\SecureDemo\secure-app-ui
npm install
npx ng serve
# Runs at http://localhost:4200
```

**Database:**
- PostgreSQL on localhost:5432, database: `secureapp_db`, user: `postgres`, password: `postgres`
- Run `init-database.sql` to set up roles and test users
