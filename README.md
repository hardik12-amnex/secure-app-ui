# SecureApp — Angular Frontend + Spring Boot Backend

## 🚀 Quick Start — Run Both Applications

### Prerequisites
- **Java 21** (for Spring Boot backend)
- **Node.js 18+** (for Angular frontend)
- **PostgreSQL** running on localhost:5432 with database `secureapp_db`
- **Maven** (or use the Maven wrapper `./mvnw`)

### Step 1: Start the Backend (Spring Boot)
```bash
cd E:\Projects\Agristack\poc\SecureDemo
mvn spring-boot:run
```
The backend starts at: **http://localhost:8080/api**

### Step 2: Start the Frontend (Angular)
```bash
cd E:\Projects\Agristack\poc\SecureDemo\secure-app-ui
npm install      # first time only
npx ng serve
```
The frontend starts at: **http://localhost:4200**

### Step 3: Open the Browser
Navigate to **http://localhost:4200** → You'll see the Login page.

---

## 🧪 Testing the Application

### Test Credentials (from init-database.sql)
| Username   | Password        | Roles                  |
|------------|-----------------|------------------------|
| `admin`    | `AdminPass123!` | ROLE_ADMIN, ROLE_USER  |
| `testuser` | `UserPass123!`  | ROLE_USER              |

### Test Flow
1. **Register** — Go to `/register`, create a new account
2. **Login** — Go to `/login`, sign in with credentials
   - Angular generates an ECDSA P-256 keypair using WebCrypto API
   - A DPoP proof JWT is created and sent in the `DPoP` header
   - Server validates the proof, issues a JWT access token in an **HttpOnly, Secure, SameSite=Strict cookie**
   - The cookie is automatically managed by the browser (JavaScript cannot access it)
3. **Dashboard** — After login, you're redirected to `/dashboard`
   - Every API request includes a fresh DPoP proof (no `ath` claim needed since JWT is HttpOnly)
   - Browser automatically sends the HttpOnly JWT cookie with requests
   - View your profile, run API tests, check security features
4. **API Tests** — Click "🛡️ Security Tests" tab → "Run All Tests"
   - Tests health endpoint (public)
   - Tests /auth/me (JWT + DPoP required)
   - Tests /dashboard (JWT + DPoP required)
   - Tests /admin/users (ROLE_ADMIN required — returns 403 for normal users)
5. **Logout** — Click Logout button (clears token + DPoP keypair from memory)

> **Note:** Because the HttpOnly cookie is cleared on logout, refreshing the page after logout requires a fresh login. The cookie is invalid until you log in again.

---

## 📁 Project Structure

### Backend (Spring Boot)
```
SecureDemo/
├── src/main/java/com/example/secureapp/
│   ├── config/
│   │   ├── SecurityConfig.java           # CORS, stateless session, JWT filter chain
│   │   └── WebMvcConfig.java             # MVC interceptor registration
│   ├── controller/
│   │   ├── AuthController.java           # /auth/register, /auth/login, /auth/logout, /auth/me
│   │   └── DashboardController.java      # /health, /dashboard, /admin/users
│   ├── dpop/
│   │   ├── DPoPAuthenticationFilter.java # Validates DPoP proof on every request
│   │   ├── DPoPConstants.java            # Header names, claim names, limits
│   │   ├── DPoPProofValidator.java       # JWT parsing, ES256 signature verification
│   │   ├── DPoPReplayProtectionService.java # jti uniqueness check (Caffeine cache)
│   │   ├── DPoPTokenBindingService.java  # Verifies cnf.jkt in JWT matches DPoP JWK
│   │   └── DPoPValidationException.java
│   ├── jwt/
│   │   ├── JwtTokenProvider.java         # Issues + validates JWT access tokens
│   │   └── JwtAuthenticationFilter.java  # Extracts Bearer token, sets SecurityContext
│   ├── dto/
│   │   ├── ApiResponse.java              # Standard { success, message, data, statusCode }
│   │   ├── LoginRequest.java             # { username, password }
│   │   ├── JwtAuthResponse.java          # { accessToken, tokenType, expiresIn, user }
│   │   ├── SignUpRequest.java            # { username, email, firstName, lastName, ... }
│   │   └── UserResponse.java             # { id, username, email, roles, ... }
│   ├── entity/
│   │   ├── User.java
│   │   └── Role.java
│   ├── filter/
│   │   └── SecurityHeadersFilter.java    # CSP, HSTS, X-Frame-Options, etc.
│   └── security/
│       ├── AuthorizationInterceptor.java # Role-based path authorization
│       └── RolePermissionMapping.java
└── src/main/resources/
    └── application.properties
```

### Frontend (Angular 19)
```
secure-app-ui/
├── src/
│   ├── main.ts                           # Bootstrap
│   ├── index.html
│   ├── styles.css                        # Global styles
│   └── app/
│       ├── app.component.ts              # Root component
│       ├── app.config.ts                 # Providers (HTTP, Router, dpopInterceptor)
│       ├── app.routes.ts                 # Routes: /login, /register, /dashboard
│       ├── guards/
│       │   └── auth.guard.ts             # Route guard — checks in-memory flag
│       ├── interceptors/
│       │   ├── dpop.interceptor.ts       # Attaches DPoP proof JWT + withCredentials for HttpOnly cookie
│       │   └── csrf.interceptor.ts       # Retained for reference — NOT registered
│       ├── services/
│       │   ├── auth.service.ts           # Login, register, logout — HttpOnly cookie management
│       │   ├── dashboard.service.ts      # Health, dashboard, admin API calls
│       │   └── dpop.service.ts           # WebCrypto ECDSA P-256 keypair + DPoP proof creation
│       └── pages/
│           ├── login/                    # Login page with form
│           ├── register/                 # Registration page with form
│           └── dashboard/                # Dashboard with tabs (Overview, Profile, Security Tests)
├── angular.json
├── package.json
└── tsconfig.json
```

---

## 🔒 Security Architecture — Stateless Request Flow (HttpOnly Cookie + DPoP)

```
┌─────────────────────────────────────────────────────────────────┐
│  Angular App (localhost:4200)                                    │
│                                                                  │
│  1. WebCrypto: Generate ECDSA P-256 keypair                     │
│  2. DPoP Service: Build JWT { typ:dpop+jwt, alg:ES256, jwk:{} }│
│  3. Sign JWT with private key                                    │
│  4. HTTP Interceptor: Attach DPoP: <proof-jwt> header           │
│     + Enable withCredentials: true (auto-send HttpOnly cookie)  │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼ POST /api/auth/login
                         Header: DPoP: <signed-jwt>
                         (no ath claim yet)
                       │
                       ◀ Response: { accessToken, tokenType, expiresIn, user }
                         + Set-Cookie: jwt=<HttpOnly-token>; Secure; SameSite=Strict
                       │
                       ▼ GET /api/dashboard (subsequent requests)
                         Header: DPoP: <fresh-proof-without-ath>
                         Cookie: jwt=<HttpOnly-token> (auto-sent by browser)
                       │
┌──────────────────────▼──────────────────────────────────────────┐
│  Spring Boot (localhost:8080/api)                                │
│                                                                  │
│  Filter Chain:                                                   │
│    ① CORS Filter → validates Origin: localhost:4200              │
│    ② JwtAuthenticationFilter → validates cookie JWT signature    │
│       - Verify JWT signature from HttpOnly cookie                │
│       - Extract roles and cnf.jkt (DPoP key thumbprint)         │
│       - Populate SecurityContext                                 │
│    ③ DPoPAuthenticationFilter → validates DPoP proof JWT         │
│       - Parse proof, verify ES256 signature                      │
│       - Check htm (method), htu (URI), iat (time), jti (unique) │
│       - NO ath check (token is HttpOnly-inaccessible)           │
│       - Verify JWK thumbprint matches cnf.jkt in the JWT        │
│    ④ AuthorizationInterceptor → checks role permissions          │
│    ⑤ Controller → returns response                               │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔑 DPoP Flow Explained (HttpOnly Cookie Mode)

### What happens at Login:
1. Angular generates ECDSA P-256 keypair using `crypto.subtle.generateKey()`
2. Creates a DPoP proof JWT (no `ath` yet — token will be HttpOnly):
   ```json
   Header:  { "typ": "dpop+jwt", "alg": "ES256", "jwk": { "kty":"EC", "crv":"P-256", "x":"...", "y":"..." } }
   Payload: { "jti": "uuid", "htm": "POST", "htu": "http://localhost:8081/api/auth/login", "iat": 1741795200 }
   ```
3. Signs the proof and sends `POST /api/auth/login` with `DPoP: <signed-proof>`
4. Server validates the proof, issues a JWT with DPoP key thumbprint (`cnf.jkt`), and sends it back in an **HttpOnly cookie**
5. Browser automatically stores and manages the cookie (JavaScript has no access)

### What happens on subsequent requests:
1. Angular generates a **fresh** DPoP proof (new `jti`, new `iat`) containing:
   ```json
   { "jti": "...", "htm": "GET", "htu": "...", "iat": ... }
   ```
   **No `ath` claim** — the token is HttpOnly and inaccessible to JavaScript
2. Browser automatically includes the HttpOnly JWT cookie
3. Server verifies: JWT signature + DPoP proof signature + JWK thumbprint matches `cnf.jkt` in token
4. Both the token and proof must come from the same request to match the thumbprints

---

## 🛠️ API Endpoints

| Method | Endpoint            | Auth Required     | DPoP Required | Description                      |
|--------|---------------------|-------------------|---------------|----------------------------------|
| GET    | /api/health         | ❌                | ❌            | Health check                     |
| POST   | /api/auth/register  | ❌                | ❌            | Register new user                |
| POST   | /api/auth/login     | ❌                | ✅ (at login) | Login → returns HttpOnly cookie  |
| POST   | /api/auth/logout    | ✅ Cookie         | ✅            | Logout (server invalidates JWT)  |
| GET    | /api/auth/me        | ✅ Cookie         | ✅            | Get current user                 |
| GET    | /api/dashboard      | ✅ Cookie         | ✅            | Dashboard data                   |
| GET    | /api/admin/users    | ✅ Cookie (ADMIN) | ✅            | Admin-only endpoint              |

### Login Response Format
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "accessToken": "eyJhbGciOiJFUzI1NiJ9...",
    "tokenType": "Bearer",
    "expiresIn": 3600,
    "user": {
      "id": 1, "username": "testuser", "roles": ["ROLE_USER"], ...
    }
  },
  "statusCode": 200
}
```

---

## ⚠️ Troubleshooting

### 401 Unauthorized after page refresh?
- The HttpOnly cookie persists on disk. After a page refresh, the browser automatically re-sends it.
- If you see a 401, your session may have expired on the server — log in again.

### CORS errors?
- Backend CORS is configured to allow `http://localhost:4200`
- Check that Angular is running on port 4200

### DPoP validation fails?
- Ensure your system clock is accurate (iat check has ±300s tolerance)
- Check browser console for WebCrypto errors
- The keypair is stored in memory — page refresh loses it (re-login required)

### 403 on admin endpoint?
- Expected for non-admin users. The backend enforces `ROLE_ADMIN` independently of the frontend.

