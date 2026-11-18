import { HttpBackend, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { demoUserInterceptor } from './core/api';
import { USE_MOCK_API } from './core/config';
import { MockApiBackend } from './mocks/mock-backend';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([demoUserInterceptor])),
    // Must come after provideHttpClient so it replaces the real backend.
    ...(USE_MOCK_API ? [{ provide: HttpBackend, useClass: MockApiBackend }] : []),
    provideRouter(routes, withComponentInputBinding()),
  ],
};
