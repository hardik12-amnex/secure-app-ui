import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { DpopService } from '../services/dpop.service';
import { from, switchMap } from 'rxjs';

/**
 * Stateless JWT + DPoP HTTP Interceptor (HttpOnly Cookie Mode)
 *
 * For every authenticated request this interceptor:
 *   1. Attaches `DPoP: <proof-jwt>` — a fresh single-use proof signed with the
 *      session's private key per RFC 9449. Contains jti, htm, htu, iat (no ath,
 *      since the JWT token is in an HttpOnly cookie and inaccessible to JS).
 *   2. Sets `withCredentials: true` so the browser automatically sends the HttpOnly
 *      JWT cookie with the request.
 *
 * Public endpoints that require no token or DPoP proof:
 *   - /auth/register
 *   - /health
 */
export const dpopInterceptor: HttpInterceptorFn = (req, next) => {
  const dpopService = inject(DpopService);

  // Public endpoints — pass through unchanged
  if (req.url.includes('/auth/register') || req.url.includes('/health')) {
    return next(req);
  }

  // No keypair yet (before login) — pass through unchanged
  if (!dpopService.hasKeyPair()) {
    return next(req);
  }

  // Generate a fresh DPoP proof (no ath since token is HttpOnly)
  return from(dpopService.createProof(req.method, req.url)).pipe(
    switchMap(proof => {
      const cloned = req.clone({
        setHeaders: { 'DPoP': proof },
        withCredentials: true
      });
      return next(cloned);
    })
  );
};
