# ═══════════════════════════════════════════════════════════════════
# PROMPT: Build Angular Frontend for SecureApp (DPoP + Session Auth)
# ═══════════════════════════════════════════════════════════════════
#
# Use this prompt with an AI assistant to generate or regenerate
# the Angular frontend for the SecureApp Spring Boot backend.
#
# ═══════════════════════════════════════════════════════════════════

## Context

I have a **Spring Boot 4.0.3 / Java 21** backend with the following security model:

- **Session-based authentication** (JSESSIONID cookie, Spring Session JDBC with PostgreSQL)
- **DPoP (Demonstration of Proof-of-Possession)** — RFC 9449 — binds an ECDSA P-256 keypair to the session
- **CSRF protection** via `CookieCsrfTokenRepository` (XSRF-TOKEN cookie, X-XSRF-TOKEN header)
- **Security headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, etc.
- **CORS**: Only allows `http://localhost:4200`

### Backend runs at: `http://localhost:8080/api`

### API Endpoints:

| Method | Endpoint            | Auth | DPoP | Description              |
|--------|---------------------|------|------|--------------------------|
| GET    | /api/health         | ❌   | ❌   | Health check (public)    |
| POST   | /api/auth/register  | ❌   | ❌   | Register user (public)   |
| POST   | /api/auth/login     | ❌   | ✅   | Login + bind DPoP key    |
| POST   | /api/auth/logout    | ✅   | ✅   | Logout                   |
| GET    | /api/auth/me        | ✅   | ✅   | Get current user         |
| GET    | /api/dashboard      | ✅   | ✅   | Dashboard (any auth user)|
| GET    | /api/admin/users    | ✅   | ✅   | Admin only (ROLE_ADMIN)  |

### API Response Format:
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

### User Response (in data field):
```json
{
  "id": 1,
  "username": "testuser",
  "email": "test@example.com",
  "firstName": "Test",
  "lastName": "User",
  "phoneNumber": null,
  "address": null,
  "enabled": true,
  "roles": ["ROLE_USER"],
  "createdAt": "2026-03-12T...",
  "updatedAt": "2026-03-12T...",
  "lastLogin": "2026-03-12T..."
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
- Generate an **ECDSA P-256** keypair (`crypto.subtle.generateKey`)
- Export the public key as JWK (`crypto.subtle.exportKey('jwk', ...)`)
- Build DPoP proof JWTs with:
  - **Header**: `{ "typ": "dpop+jwt", "alg": "ES256", "jwk": { kty, crv, x, y } }`
  - **Payload**: `{ "jti": "<uuid>", "htm": "<HTTP method>", "htu": "<full URL>", "iat": <epoch seconds> }`
- Sign with `crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, ...)`
- Base64URL encode header, payload, and signature
- Generate a **fresh proof** (new jti + iat) for **every** HTTP request
- Store keypair in memory only (lost on page refresh — user must re-login)

### 2. HTTP Interceptors
- **DPoP Interceptor**: Attaches `DPoP: <proof-jwt>` header to all requests except `/auth/register` and `/health`. Only attaches if keypair exists. Always sets `withCredentials: true`.
- **CSRF Interceptor**: Reads `XSRF-TOKEN` cookie from `document.cookie`, attaches as `X-XSRF-TOKEN` header on POST/PUT/DELETE/PATCH requests.

### 3. Auth Service
- `register(req)` — POST `/api/auth/register` (fetch CSRF token first via GET /health)
- `login(req)` — Generate DPoP keypair → fetch CSRF token → POST `/api/auth/login`
- `logout()` — POST `/api/auth/logout` → clear session + DPoP keys
- `getMe()` — GET `/api/auth/me`
- Store login state in `sessionStorage`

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
- Checks `isLoggedIn` flag in AuthService
- Tries to restore from `sessionStorage`
- Redirects to `/login` if not authenticated

### 6. Important Notes
- Use `withCredentials: true` on all cross-origin requests (for JSESSIONID cookie)
- The backend's CSRF cookie (`XSRF-TOKEN`) is `HttpOnly=false` so JS can read it
- The backend's session cookie is configured with `secure=false`, `same-site=lax` for local HTTP dev
- All requests to protected endpoints need BOTH the session cookie AND a valid DPoP proof
- On page refresh, the DPoP keypair is lost — the user is effectively logged out and must re-login
- The frontend runs on port 4200 (Angular default)

### 7. Running

**Backend:**
```bash
cd E:\Projects\Agristack\poc\SecureDemo
mvn spring-boot:run
# Runs at http://localhost:8080/api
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
