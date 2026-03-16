import { HttpInterceptorFn } from '@angular/common/http';

/**
 * CSRF Interceptor
 *
 * Reads the XSRF-TOKEN cookie (set by Spring's CookieCsrfTokenRepository)
 * and attaches it as the X-XSRF-TOKEN header on state-changing requests
 * (POST, PUT, DELETE, PATCH).
 *
 * Note: The cookie is HttpOnly=false so JavaScript can read it.
 */
export const csrfInterceptor: HttpInterceptorFn = (req, next) => {
  // Only add CSRF token for state-changing methods
  const csrfMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];
  if (!csrfMethods.includes(req.method.toUpperCase())) {
    return next(req);
  }

  // Read the XSRF-TOKEN cookie
  const csrfToken = getCookie('XSRF-TOKEN');
  if (csrfToken) {
    const cloned = req.clone({
      setHeaders: { 'X-XSRF-TOKEN': csrfToken }
    });
    return next(cloned);
  }

  return next(req);
};

function getCookie(name: string): string | null {
  const matches = document.cookie.match(
    new RegExp('(?:^|; )' + name.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)')
  );
  return matches ? decodeURIComponent(matches[1]) : null;
}
