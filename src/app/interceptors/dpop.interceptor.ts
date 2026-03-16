import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { DpopService } from '../services/dpop.service';
import { from, switchMap } from 'rxjs';

/**
 * HTTP Interceptor that attaches a fresh DPoP proof JWT to every request
 * that requires authentication.
 *
 * Excluded endpoints (public):
 *   - /auth/register (no session yet)
 *   - /health
 *
 * For /auth/login — the DPoP proof IS needed (keypair generated before request).
 * For /auth/logout — proof needed to pass the DPoP filter.
 */
export const dpopInterceptor: HttpInterceptorFn = (req, next) => {
  const dpopService = inject(DpopService);

  // Skip DPoP for public endpoints that don't need it
  if (req.url.includes('/auth/register') || req.url.includes('/health')) {
    return next(req);
  }

  // Only attach DPoP if we have a keypair
  if (!dpopService.hasKeyPair()) {
    return next(req);
  }

  // Generate a fresh DPoP proof for this request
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
