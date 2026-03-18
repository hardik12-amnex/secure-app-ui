# Security Implementation Note — Agristack Secure App UI (POC)
 
**Date:** March 17, 2026  
**Project:** Agristack Secure Application — Angular Frontend (POC)  
**Proof of concept by Hardik Siroya.**

---

## Overview

This document outlines the security vulnerabilities addressed during the development of the Agristack secure application frontend. The application uses a **stateless JWT + DPoP architecture with HttpOnly cookies**: the backend issues a short-lived JWT in an HttpOnly, Secure, SameSite=Strict cookie; the frontend proves key possession with DPoP on every request.

Each item is described in terms of the security problem, the recognised industry solution, and how this project has specifically implemented that solution in code.

---

## 1. Cross-Site Request Forgery (CSRF)

**Security Issue**  
CSRF is an attack where a malicious website tricks an authenticated user's browser into making an unwanted state-changing request to our application. It is a concern only when authentication relies on a mechanism that a cross-origin page can manipulate.

**Solution**  
CSRF can be eliminated through two mechanisms:
1. **HttpOnly cookies** — The JWT is stored solely in an HttpOnly cookie, which the browser includes automatically on any same-origin request. A cross-origin attacker cannot read or manipulate this cookie due to the Same-Origin Policy.
2. **Proof-of-Possession** — Even if intercepted during transmission, the JWT is useless without the cryptographic keypair held exclusively in the browser (DPoP binding).

**How Our Project Has Resolved It**  
- The backend issues the JWT in an **HttpOnly, Secure, SameSite=Strict cookie**. JavaScript cannot read or write this cookie, eliminating the attack vector entirely.  
- `csrfInterceptor` ([src/app/interceptors/csrf.interceptor.ts](src/app/interceptors/csrf.interceptor.ts)) is a no-op, retained for reference but **not registered** in [src/app/app.config.ts](src/app/app.config.ts).  
- The HTTP `DPoP` header (set by `dpopInterceptor`) cannot be injected by cross-origin pages without a CORS pre-flight check, providing defense-in-depth.  
- The backend is configured to run in stateless mode (`SessionCreationPolicy.STATELESS`), issuing JWTs in HttpOnly cookies instead of session cookies.

---

## 2. Token Theft & Session Hijacking (OAuth2 Bearer Token Replay)

**Security Issue**  
Traditional Bearer tokens (e.g., JWTs in an `Authorization: Bearer …` header) are *possession-only* credentials: anyone who steals the token from network traffic, browser storage, or logs can reuse it freely until it expires. This is a significant risk in high-value applications like Agristack that deal with farmer financial and land data.

**Solution**  
RFC 9449 — **DPoP (Demonstration of Proof-of-Possession)** — binds an access token to a client-held cryptographic keypair. Every API request must be accompanied by a freshly-signed, single-use DPoP proof JWT containing the request method and URI. Even if a token is intercepted, it is useless without the corresponding private key, which never leaves the browser.

**How Our Project Has Resolved It**  
- `DpopService` ([src/app/services/dpop.service.ts](src/app/services/dpop.service.ts)) uses the **browser's native WebCrypto API** to generate an in-memory **ECDSA P-256 keypair** at login time. The private key is non-exportable and never written to disk, localStorage, or any persistent store.  
- For every authenticated HTTP request, `DpopService.createProof()` constructs a DPoP proof JWT containing:
  - `typ: "dpop+jwt"` — type identifier  
  - `alg: "ES256"` — ECDSA P-256 with SHA-256  
  - `jwk` — the session's public key (embedded in the header)  
  - `jti` — a cryptographically random UUID, preventing proof replay  
  - `htm` / `htu` — the exact HTTP method and URL, binding the proof to this specific request  
  - `iat` — issue timestamp, allowing the server to reject stale proofs  
- The backend embeds the DPoP JWK thumbprint as `cnf.jkt` (confirmation claim) in the issued JWT, so every subsequent request is verified to originate from the holder of the matching private key.  
- The `dpopInterceptor` ([src/app/interceptors/dpop.interceptor.ts](src/app/interceptors/dpop.interceptor.ts)) transparently attaches the `DPoP` proof header on every outgoing authenticated request, and sets `withCredentials: true` so the browser auto-sends the HttpOnly JWT cookie.  
- On logout, `DpopService.clearKeyPair()` destroys the keypair from memory, immediately invalidating any intercepted tokens.

---

## 3. Broken Access Control (Unauthorised Route Access)

**Security Issue**  
Without proper access enforcement on the frontend, a user could manually navigate to `/dashboard` or other protected pages without being authenticated, potentially accessing sensitive UI and triggering backend data calls.

**Solution**  
Route Guards enforce authentication checks before a route is activated. Unauthenticated users are redirected to the login page before any protected component is rendered.

**How Our Project Has Resolved It**  
- `authGuard` ([src/app/guards/auth.guard.ts](src/app/guards/auth.guard.ts)) is applied to the `/dashboard` route ([src/app/app.routes.ts](src/app/app.routes.ts)) via Angular's `canActivate` mechanism.  
- The guard checks `AuthService.isLoggedIn`, which returns `true` only when a JWT access token is present in memory. In stateless mode there is no session to restore, so a page refresh always redirects to `/login`.  
- All unknown or unmatched routes (`**`) are also redirected to `/login`, preventing information disclosure through invalid paths.

---

## 4. Insecure Token Storage & Credential Exposure

**Security Issue**  
Storing access tokens or session state in `localStorage` or `sessionStorage` is dangerous because it is accessible to any JavaScript on the page. If an XSS attack injects malicious code, that code can steal the token instantly. Even HttpOnly cookies can be stolen via XSS (via CSRF or cross-site traffic hijacking), but they offer better protection than client-accessible storage.

**Solution**  
The most secure approach is to store tokens in **HttpOnly cookies**. The browser's cookie mechanism automatically enforces:
- **HttpOnly flag** — JavaScript cannot read or write the cookie (defeating XSS token theft)
- **Secure flag** — cookie is only sent over HTTPS (preventing man-in-the-middle theft)
- **SameSite=Strict flag** — cookie is not sent to cross-origin requests (preventing CSRF cookie injection)

Additionally, proof-of-possession (DPoP) ensures that even if a token is somehow intercepted, it is useless without the private key.

**How Our Project Has Resolved It**  
- `AuthService` ([src/app/services/auth.service.ts](src/app/services/auth.service.ts)) stores only a simple `_isLoggedIn` flag in memory — no tokens, no credentials, no sensitive data.  
- The actual JWT access token is issued by the backend in an **HttpOnly, Secure, SameSite=Strict cookie** and never exposed to JavaScript.  
- The browser automatically includes this cookie on same-origin cross-site requests (with credentials), and the backend validates both the JWT signature and the matching DPoP proof.  
- On logout, the server invalidates the token (and the browser clears the cookie), ensuring no residual auth state.  
- Passwords are never stored; the DPoP private key is non-exportable and cleared from memory on logout or page refresh.

---

## 5. Role-Based Access Control (Privilege Escalation)

**Security Issue**  
If all authenticated users can call any API endpoint, a regular user could escalate their privileges and access administrative data (e.g., listing all registered farmers, modifying records).

**Solution**  
Separate API endpoints by required role and enforce access checks on both frontend (UX) and backend (authoritative enforcement). The frontend should not expose admin functionality to non-admin users, and the backend must independently verify roles.

**How Our Project Has Resolved It**  
- `DashboardService` ([src/app/services/dashboard.service.ts](src/app/services/dashboard.service.ts)) exposes a separate `getAdminUsers()` call targeting `/api/admin/users`, which the backend protects with `ROLE_ADMIN` enforcement.  
- The frontend `DashboardComponent` ([src/app/pages/dashboard/dashboard.component.ts](src/app/pages/dashboard/dashboard.component.ts)) handles `403 Access Denied` responses gracefully by displaying an error message rather than crashing or leaking information.  
- This dual-layer approach means even if a user manually triggers the admin API call, the backend independently rejects the request based on the roles encoded in the JWT.

---

## 6. Automatic Token Expiry & Forced Re-Authentication

**Security Issue**  
If an expired or revoked JWT is not detected on the frontend, the application continues to make API calls that will fail with `401 Unauthorized`, causing undefined behaviour and potentially leaking information about the auth state.

**Solution**  
Intercept `401` responses globally and immediately clear the local login state, redirecting the user to the login page. Additionally, use short token expiry times to limit the window in which a leaked token can be misused.

**How Our Project Has Resolved It**  
- In `DashboardComponent.loadDashboard()` ([src/app/pages/dashboard/dashboard.component.ts](src/app/pages/dashboard/dashboard.component.ts)), a `401` error response from the backend triggers `AuthService.clearSession()` (which wipes the in-memory login flag and DPoP keys) followed by an immediate redirect to `/login`.  
- Additionally, the backend configures short JWT expiry (`expiresIn`) so tokens are inherently short-lived. When a token expires, the browser automatically stops sending it (as the server will reject it), and the user must re-login to obtain a fresh token with an updated expiry.  
- The HttpOnly cookie is automatically cleared when the token expires and is no longer valid, preventing indefinite exposure even if a machine is compromised.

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

---

## Summary Table

| &nbsp; # &nbsp; | 🔒 Security Issue | 🏷️ OWASP Category | ✅ Implementation |
|:---:|:---|:---:|:---|
| **1** | **CSRF — HttpOnly Cookie + DPoP** | `A01` Broken Access Control | JWT in HttpOnly cookie (JS cannot read/write) + DPoP proof in custom header blocks cross-origin injection |
| **2** | **Token Theft / Bearer Token Replay** | `A07` Identification & Auth Failures | DPoP (RFC 9449) proof-of-possession via `DpopService` + `dpopInterceptor` — JWK thumbprint (`cnf.jkt`) in token binds proof to HTTP request; private key never leaves browser |
| **3** | **Unauthorised Route Access** | `A01` Broken Access Control | `authGuard` checks in-memory flag; no session restoration; all unknown routes redirect to `/login` |
| **4** | **Insecure Token Storage** | `A02` Cryptographic Failures | JWT stored exclusively in HttpOnly cookie (inaccessible to JS); no `localStorage` or `sessionStorage`; cleared via session invalidation |
| **5** | **Privilege Escalation** | `A01` Broken Access Control | Role-separated API endpoints; backend enforces `ROLE_ADMIN` via JWT claims; frontend handles `403` gracefully |
| **6** | **Stale Token Exploitation** | `A07` Identification & Auth Failures | `401` responses wipe in-memory login flag and redirect; short JWT expiry limits misuse window |
| **7** | **Weak Credentials / Input Validation** | `A07` Identification & Auth Failures | Required-field checks, password confirmation match, and minimum 8-character length enforced on registration |

---

*This note covers the Angular frontend (UI) layer of the POC. The backend (Spring Boot) enforces independent, authoritative checks for all the same concerns, ensuring defence-in-depth.*
