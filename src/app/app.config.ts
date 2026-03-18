import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { dpopInterceptor } from './interceptors/dpop.interceptor';

// csrfInterceptor is not needed in stateless JWT mode (Bearer token in
// Authorization header is inherently CSRF-safe). See csrf.interceptor.ts.

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([dpopInterceptor])
    )
  ]
};
