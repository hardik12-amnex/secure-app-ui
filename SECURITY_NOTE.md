# Security Implementation Note — Agristack Secure App UI (POC)
 
**Date:** March 13, 2026  
**Project:** Agristack Secure Application — Angular Frontend (POC)
**Proof of concept by Hardik Siroya.**

---

## Overview

This document outlines the security vulnerabilities addressed during the development of the Agristack secure application frontend. Each item is described in terms of the security problem, the recognised industry solution, and how this project has specifically implemented that solution in code.

---

## 1. Cross-Site Request Forgery (CSRF)

**Security Issue**  
CSRF is an attack where a malicious website tricks an authenticated user's browser into making an unwanted state-changing request (e.g., funds transfer, data modification) to our application. Because browsers automatically attach cookies to all requests to a domain, the server cannot distinguish a legitimate request from a forged one.

**Solution**  
The industry-standard defence is the Synchronised Token Pattern: the server generates a unique, unpredictable token and requires that every state-changing HTTP request (POST, PUT, DELETE, PATCH) include this token as a custom request header. Since a cross-origin attacker cannot read the token value (due to the Same-Origin Policy), they cannot forge a valid request.

**How Our Project Has Resolved It**  
- The backend (Spring Boot) uses `CookieCsrfTokenRepository`, which writes the CSRF token into a JavaScript-readable cookie named `XSRF-TOKEN`.  
- Before any state-changing operation, `AuthService.ensureCsrfToken()` ([src/app/services/auth.service.ts](src/app/services/auth.service.ts)) makes a GET request to `/api/health` with credentials, which causes the server to set this cookie.  
- The `csrfInterceptor` ([src/app/interceptors/csrf.interceptor.ts](src/app/interceptors/csrf.interceptor.ts)) automatically intercepts every outgoing POST / PUT / DELETE / PATCH request, reads the `XSRF-TOKEN` cookie, and re-sends its value in the `X-XSRF-TOKEN` header.  
- This means no state-changing API call can succeed unless the browser already holds the server-issued token — a condition an attacker's forged request can never satisfy.

---

## 2. Token Theft & Session Hijacking (OAuth2 Bearer Token Replay)

**Security Issue**  
Traditional Bearer tokens (e.g., JWTs in an `Authorization: Bearer …` header) are *possession-only* credentials: anyone who steals the token from network traffic, browser storage, or logs can reuse it freely until it expires. This is a significant risk in high-value applications like Agristack that deal with farmer financial and land data.

**Solution**  
RFC 9449 — **DPoP (Demonstration of Proof-of-Possession)** — binds an access token to a client-held cryptographic keypair. Every API request must be accompanied by a freshly-signed, single-use DPoP proof JWT. Even if a token is intercepted, it is useless without the corresponding private key, which never leaves the browser.

**How Our Project Has Resolved It**  
- `DpopService` ([src/app/services/dpop.service.ts](src/app/services/dpop.service.ts)) uses the **browser's native WebCrypto API** to generate an in-memory **ECDSA P-256 keypair** at login time. The private key is non-exportable and never written to disk, localStorage, or any persistent store.  
- For every authenticated HTTP request, `DpopService.createProof()` constructs a DPoP proof JWT containing:
  - `typ: "dpop+jwt"` — type identifier  
  - `alg: "ES256"` — ECDSA P-256 with SHA-256  
  - `jwk` — the session's public key (embedded in the header)  
  - `jti` — a cryptographically random UUID, preventing proof replay  
  - `htm` / `htu` — the exact HTTP method and URL, binding the proof to this one request  
  - `iat` — issue timestamp, allowing the server to reject stale proofs  
- The `dpopInterceptor` ([src/app/interceptors/dpop.interceptor.ts](src/app/interceptors/dpop.interceptor.ts)) transparently attaches this proof as the `DPoP` header on every outgoing authenticated request.  
- On logout, `DpopService.clearKeyPair()` destroys the keypair from memory, immediately invalidating any intercepted tokens.

---

## 3. Broken Access Control (Unauthorised Route Access)

**Security Issue**  
Without proper access enforcement on the frontend, a user could manually navigate to `/dashboard` or other protected pages without being authenticated, potentially accessing sensitive UI and triggering backend data calls.

**Solution**  
Route Guards enforce authentication checks before a route is activated. Unauthenticated users are redirected to the login page before any protected component is rendered.

**How Our Project Has Resolved It**  
- `authGuard` ([src/app/guards/auth.guard.ts](src/app/guards/auth.guard.ts)) is applied to the `/dashboard` route ([src/app/app.routes.ts](src/app/app.routes.ts)) via Angular's `canActivate` mechanism.  
- On every navigation attempt to a protected route, the guard checks `AuthService.isLoggedIn`. If not authenticated, it attempts to restore the session from `sessionStorage`. If still unauthenticated, it redirects the user to `/login` and blocks the route entirely.  
- All unknown or unmatched routes (`**`) are also redirected to `/login`, preventing information disclosure through invalid paths.

---

## 4. Insecure Session Storage & Credential Exposure

**Security Issue**  
Storing sensitive session data (tokens, user credentials) in `localStorage` is dangerous because it persists indefinitely, is accessible to any JavaScript on the page, and survives browser restarts — increasing the window of exposure in case of XSS.

**Solution**  
Use `sessionStorage` for session state. Unlike `localStorage`, `sessionStorage` is automatically cleared when the browser tab is closed, limiting the lifetime of any exposure. Credentials (passwords) must never be stored at all.

**How Our Project Has Resolved It**  
- `AuthService` ([src/app/services/auth.service.ts](src/app/services/auth.service.ts)) stores only the non-sensitive `isLoggedIn` flag and the user profile (no passwords, no tokens) in `sessionStorage`.  
- The actual session authentication is maintained server-side via an `HttpOnly` session cookie, sent automatically by the browser using `withCredentials: true`. This cookie is not accessible to JavaScript, eliminating theft via XSS.  
- `clearSession()` removes all `sessionStorage` entries and the DPoP keypair on logout, ensuring no residual data remains.




## 5. Role-Based Access Control (Privilege Escalation)

**Security Issue**  
If all authenticated users can call any API endpoint, a regular user could escalate their privileges and access administrative data (e.g., listing all registered farmers, modifying records).

**Solution**  
Separate API endpoints by required role and enforce access checks on both frontend (UX) and backend (authoritative enforcement). The frontend should not expose admin functionality to non-admin users, and the backend must independently verify roles.

**How Our Project Has Resolved It**  
- `DashboardService` ([src/app/services/dashboard.service.ts](src/app/services/dashboard.service.ts)) exposes a separate `getAdminUsers()` call targeting `/api/admin/users`, which the backend protects with `ROLE_ADMIN` enforcement.  
- The frontend `DashboardComponent` ([src/app/pages/dashboard/dashboard.component.ts](src/app/pages/dashboard/dashboard.component.ts)) handles `403 Access Denied` responses gracefully by displaying an error message rather than crashing or leaking information.  
- This dual-layer approach means even if a user manually triggers the admin API call, the backend independently rejects the request.

---

## 6. Automatic Session Expiry & Forced Re-Authentication

**Security Issue**  
If an expired or invalidated server session is not detected on the frontend, the application continues to make API calls that will fail with `401 Unauthorized`, causing undefined behaviour and potentially leaking information about the session state.

**Solution**  
Intercept `401` responses globally and immediately clear the local session state, redirecting the user to the login page. This prevents stale session exploitation.

**How Our Project Has Resolved It**  
- In `DashboardComponent.loadDashboard()` ([src/app/pages/dashboard/dashboard.component.ts](src/app/pages/dashboard/dashboard.component.ts)), a `401` error response from the backend triggers `AuthService.clearSession()` followed by an immediate redirect to `/login`.  
- This ensures no protected data is accessible once the server-side session has expired, regardless of what `sessionStorage` contains.

---

## 7. Input Validation & Weak Password Prevention

**Security Issue**  
Accepting arbitrary or malformed user input without validation can lead to weak credentials being set, inconsistent data reaching the backend, and potential injection vectors being exposed.

**Solution**  
Apply client-side validation as a first line of defence (for user experience) while relying on server-side validation as the authoritative check. Enforce minimum password strength requirements.

**How Our Project Has Resolved It**  
- `RegisterComponent` ([src/app/pages/register/register.component.ts](src/app/pages/register/register.component.ts)) enforces:
  - All fields are required before submission.
  - Password and confirm-password fields must match.
  - Password minimum length of 8 characters.
- These checks prevent obviously invalid data from being sent to the backend, reducing unnecessary API load and guiding users toward secure credential choices.  
- Final authoritative validation is deferred to the backend (Spring Boot), maintaining the principle that the frontend is never the sole security boundary.



## Summary Table

| &nbsp; # &nbsp; | 🔒 Security Issue | 🏷️ OWASP Category | ✅ Implementation |
|:---:|:---|:---:|:---|
| **1** | **Cross-Site Request Forgery (CSRF)** | `A01` Broken Access Control | `csrfInterceptor` reads the `XSRF-TOKEN` cookie and attaches it as `X-XSRF-TOKEN` on every state-changing request |
| **2** | **Token Theft / Bearer Token Replay** | `A07` Identification & Auth Failures | DPoP (RFC 9449) proof-of-possession via `DpopService` + `dpopInterceptor` — private key never leaves the browser |
| **3** | **Unauthorised Route Access** | `A01` Broken Access Control | `authGuard` blocks unauthenticated navigation; all unknown routes redirect to `/login` |
| **4** | **Insecure Session Storage** | `A02` Cryptographic Failures | Only non-sensitive profile data in `sessionStorage`; real auth via `HttpOnly` cookie unreachable by JavaScript |
| **5** | **Privilege Escalation** | `A01` Broken Access Control | Role-separated API endpoints; backend enforces `ROLE_ADMIN`; frontend handles `403` gracefully |
| **6** | **Stale Session Exploitation** | `A07` Identification & Auth Failures | `401` responses auto-clear local session and redirect to login, preventing expired-session reuse |
| **7** | **Weak Credentials / Input Validation** | `A07` Identification & Auth Failures | Required-field checks, password confirmation match, and minimum 8-character length enforced on registration |

---

*This note covers the Angular frontend (UI) layer of the POC. The backend (Spring Boot) enforces independent, authoritative checks for all the same concerns, ensuring defence-in-depth.*
