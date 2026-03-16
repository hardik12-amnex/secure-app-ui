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
| Username   | Password       | Roles                  |
|------------|----------------|------------------------|
| `admin`    | `AdminPass123!` | ROLE_ADMIN, ROLE_USER |
| `testuser` | `UserPass123!`  | ROLE_USER             |

### Test Flow
1. **Register** — Go to `/register`, create a new account
2. **Login** — Go to `/login`, sign in with credentials
   - Angular generates an ECDSA P-256 keypair using WebCrypto API
   - A DPoP proof JWT is created and sent in the `DPoP` header
   - Server validates the proof and binds the public key to the session
3. **Dashboard** — After login, you're redirected to `/dashboard`
   - Every API request includes a fresh DPoP proof
   - View your profile, run API tests, check security features
4. **API Tests** — Click "🛡️ Security Tests" tab → "Run All Tests"
   - Tests health endpoint (public)
   - Tests /auth/me (auth + DPoP required)
   - Tests /dashboard (auth + DPoP required)
   - Tests /admin/users (ROLE_ADMIN required — returns 403 for normal users)
5. **Logout** — Click Logout button

---

## 📁 Project Structure

### Backend (Spring Boot)
```
SecureDemo/
├── src/main/java/com/example/secureapp/
│   ├── config/
│   │   ├── SecurityConfig.java        # CORS, CSRF, session, filter chain
│   │   ├── SessionConfig.java         # JDBC session store (PostgreSQL)
│   │   └── WebMvcConfig.java          # MVC interceptor registration
│   ├── controller/
│   │   ├── AuthController.java        # /auth/register, /auth/login, /auth/logout, /auth/me
│   │   └── DashboardController.java   # /health, /dashboard, /admin/users
│   ├── dpop/
│   │   ├── DPoPAuthenticationFilter.java  # Validates DPoP proof on every request
│   │   ├── DPoPConstants.java             # Header names, claim names, limits
│   │   ├── DPoPProofValidator.java        # JWT parsing, ES256 signature verification
│   │   ├── DPoPReplayProtectionService.java # jti uniqueness check (Caffeine cache)
│   │   ├── DPoPSessionBindingService.java   # Binds public key to session at login
│   │   └── DPoPValidationException.java
│   ├── dto/
│   │   ├── ApiResponse.java           # Standard { success, message, data, statusCode }
│   │   ├── LoginRequest.java          # { username, password }
│   │   ├── SignUpRequest.java         # { username, email, firstName, lastName, password, confirmPassword }
│   │   └── UserResponse.java          # { id, username, email, roles, ... }
│   ├── entity/
│   │   ├── User.java
│   │   └── Role.java
│   ├── filter/
│   │   ├── SecurityHeadersFilter.java # CSP, HSTS, X-Frame-Options, etc.
│   │   └── SessionValidationFilter.java # Validates session exists + not expired
│   └── security/
│       ├── AuthorizationInterceptor.java  # Role-based path authorization
│       └── RolePermissionMapping.java
└── src/main/resources/
    └── application.properties
```

### Frontend (Angular 19)
```
secure-app-ui/
├── src/
│   ├── main.ts                        # Bootstrap
│   ├── index.html
│   ├── styles.css                     # Global styles
│   └── app/
│       ├── app.component.ts           # Root component
│       ├── app.config.ts              # Providers (HTTP, Router, Interceptors)
│       ├── app.routes.ts              # Routes: /login, /register, /dashboard
│       ├── guards/
│       │   └── auth.guard.ts          # Route guard — redirects to /login if not authenticated
│       ├── interceptors/
│       │   ├── dpop.interceptor.ts    # Attaches DPoP proof JWT to every request
│       │   └── csrf.interceptor.ts    # Reads XSRF-TOKEN cookie, sends X-XSRF-TOKEN header
│       ├── services/
│       │   ├── auth.service.ts        # Login, register, logout, session management
│       │   ├── dashboard.service.ts   # Health, dashboard, admin API calls
│       │   └── dpop.service.ts        # WebCrypto ECDSA P-256 keypair + DPoP proof JWT creation
│       └── pages/
│           ├── login/                 # Login page with form
│           ├── register/              # Registration page with form
│           └── dashboard/             # Dashboard with tabs (Overview, Profile, Security Tests)
├── angular.json
├── package.json
└── tsconfig.json
```

---

## 🔒 Security Architecture — Request Flow

```
┌─────────────────────────────────────────────────────────────────┐
│  Angular App (localhost:4200)                                    │
│                                                                  │
│  1. WebCrypto: Generate ECDSA P-256 keypair                     │
│  2. DPoP Service: Build JWT { typ:dpop+jwt, alg:ES256, jwk:{} }│
│  3. Sign JWT with private key                                    │
│  4. HTTP Interceptor: Attach DPoP header + JSESSIONID cookie    │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼ POST /api/auth/login
                         Header: DPoP: <signed-jwt>
                         Header: X-XSRF-TOKEN: <csrf-token>
                         Cookie: JSESSIONID=xxx
                       │
┌──────────────────────▼──────────────────────────────────────────┐
│  Spring Boot (localhost:8080/api)                                │
│                                                                  │
│  Filter Chain:                                                   │
│    ① CORS Filter → validates Origin: localhost:4200              │
│    ② CSRF Filter → validates X-XSRF-TOKEN header                │
│    ③ DPoPAuthenticationFilter → validates DPoP proof JWT         │
│       - Parse JWT, verify ES256 signature                        │
│       - Check htm (method), htu (URI), iat (time), jti (unique) │
│       - Compare JWK thumbprint vs session-bound key              │
│    ④ SessionValidationFilter → validates session exists          │
│    ⑤ AuthorizationInterceptor → checks role permissions          │
│    ⑥ Controller → returns response                               │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔑 DPoP Flow Explained

### What happens at Login:
1. Angular generates ECDSA P-256 keypair using `crypto.subtle.generateKey()`
2. Creates a DPoP proof JWT:
   ```json
   Header: { "typ": "dpop+jwt", "alg": "ES256", "jwk": { "kty":"EC", "crv":"P-256", "x":"...", "y":"..." } }
   Payload: { "jti": "uuid", "htm": "POST", "htu": "http://localhost:8080/api/auth/login", "iat": 1741795200 }
   ```
3. Signs the JWT with the private key
4. Sends `POST /api/auth/login` with `DPoP: <signed-jwt>` header
5. Server validates the proof, extracts the public key, binds it to the session

### What happens on subsequent requests:
1. Angular generates a **fresh** DPoP proof (new jti, new iat) for each request
2. Signs with the **same private key** generated at login
3. Server verifies the proof and checks that the JWK thumbprint matches the session-bound key

---

## 🛠️ API Endpoints

| Method | Endpoint            | Auth Required | DPoP Required | Description              |
|--------|---------------------|---------------|---------------|--------------------------|
| GET    | /api/health         | ❌            | ❌            | Health check             |
| POST   | /api/auth/register  | ❌            | ❌            | Register new user        |
| POST   | /api/auth/login     | ❌            | ✅ (at login) | Login + DPoP key binding |
| POST   | /api/auth/logout    | ✅            | ✅            | Logout                   |
| GET    | /api/auth/me        | ✅            | ✅            | Get current user         |
| GET    | /api/dashboard      | ✅            | ✅            | Dashboard data           |
| GET    | /api/admin/users    | ✅ (ADMIN)    | ✅            | Admin-only endpoint      |

---

## ⚠️ Troubleshooting

### Cookie not being sent?
- Ensure `server.servlet.session.cookie.secure=false` in `application.properties` (for HTTP localhost)
- Ensure `server.servlet.session.cookie.same-site=lax`
- Ensure `withCredentials: true` on HTTP requests

### CORS errors?
- Backend CORS is configured to allow `http://localhost:4200`
- Check that Angular is running on port 4200

### DPoP validation fails?
- Ensure your system clock is accurate (iat check has ±300s tolerance)
- Check browser console for WebCrypto errors
- The keypair is stored in memory — page refresh loses it (re-login required)

### CSRF 403 errors on POST/PUT/DELETE?
- The CSRF interceptor reads the `XSRF-TOKEN` cookie and sends it as `X-XSRF-TOKEN` header
- First do a GET request (like /health) to receive the CSRF cookie from Spring
