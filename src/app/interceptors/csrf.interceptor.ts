import { HttpInterceptorFn } from '@angular/common/http';

/**
 * CSRF Interceptor — NOT REGISTERED in stateless JWT mode.
 *
 * CSRF protection is unnecessary when authentication is carried in a custom
 * request header (Authorization: Bearer …) rather than a browser-managed
 * cookie. Cross-origin requests cannot include custom headers without an
 * explicit CORS pre-flight, so forged requests are blocked at the browser
 * level without a synchronised token.
 *
 * This file is retained for reference. If the application is ever reverted
 * to session/cookie-based authentication, re-add `csrfInterceptor` to the
 * `withInterceptors([…])` array in app.config.ts.
 */
export const csrfInterceptor: HttpInterceptorFn = (req, next) => next(req);
