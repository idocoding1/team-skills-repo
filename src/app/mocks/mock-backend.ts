import { HttpBackend, HttpErrorResponse, HttpEvent, HttpHeaders, HttpRequest, HttpResponse, HttpXhrBackend } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiError, BinaryBody, mockDb, TextBody } from './mock-db';

/** Simulated network latency in ms, so loading states are visible. */
export const MOCK_LATENCY_MS = 250;

export class MockApiBackend implements HttpBackend {
  /** Requests that are not for the API (e.g. assets) still go to the network. */
  private readonly real = inject(HttpXhrBackend);

  handle(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const url = new URL(req.urlWithParams, window.location.origin);
    if (!url.pathname.startsWith('/api/')) return this.real.handle(req);

    return new Observable<HttpEvent<unknown>>((observer) => {
      let cancelled = false;
      const timer = setTimeout(async () => {
        try {
          const result = await mockDb.handle({
            method: req.method,
            path: url.pathname,
            query: url.searchParams,
            body: req.body,
            username: req.headers.get('X-Demo-User'),
          });
          if (cancelled) return;
          const status = req.method === 'POST' && url.pathname === '/api/submissions' ? 201 : 200;
          const isText = result instanceof TextBody;
          const isFile = result instanceof BinaryBody;
          const body = isText ? result.text : isFile ? result.blob : result;
          const headers = new HttpHeaders({ 'Content-Type': isText ? 'text/plain' : isFile ? 'application/zip' : 'application/json' });
          observer.next(new HttpResponse({ body, status, statusText: 'OK', headers, url: req.urlWithParams }));
          observer.complete();
        } catch (e) {
          if (cancelled) return;
          const err = e instanceof ApiError ? e : new ApiError(500, e instanceof Error ? e.message : String(e));
          if (!(e instanceof ApiError)) console.error('[mock-api]', e);
          observer.error(
            new HttpErrorResponse({
              error: { detail: err.detail, errors: err.errors },
              status: err.status,
              statusText: 'Mock API error',
              url: req.urlWithParams,
            }),
          );
        }
      }, MOCK_LATENCY_MS);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    });
  }
}
