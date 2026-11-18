import { HttpErrorResponse, HttpInterceptorFn, httpResource } from '@angular/common/http';
import { tap } from 'rxjs';
import { inject, linkedSignal, Signal } from '@angular/core';
import { API_URL, USE_BACKEND } from './config';
import { RoleService } from './role.service';

export { API_URL };

/**
 * Prefixes relative `/api/...` URLs with API_URL and adds the demo identity header.
 * DEMO ONLY: X-Demo-User simulates a user; it is not authentication.
 */
export const demoUserInterceptor: HttpInterceptorFn = (req, next) => {
  const role = inject(RoleService);
  let r = req.url.startsWith('/api/') ? req.clone({ url: API_URL + req.url }) : req;
  const username = role.username();
  if (USE_BACKEND) {
    // Identity is the session cookie; a 401 means it expired or the user left team.json.
    return next(r).pipe(tap({ error: (e: unknown) => e instanceof HttpErrorResponse && e.status === 401 && role.signedOut.set(true) }));
  }
  if (username) r = r.clone({ setHeaders: { 'X-Demo-User': username } });
  return next(r);
};

/** Human-readable message for an API error (uses the backend's `detail`). */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return `Cannot reach the API at ${API_URL}. Is the backend running?`;
    const detail = (err.error as { detail?: unknown } | null)?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map((d: { msg?: string }) => d.msg).join('; ');
    return `${err.status} ${err.statusText}`;
  }
  return err instanceof Error ? err.message : String(err);
}

/** Server-side error details (`errors` field): validation checks or field errors. */
export function errorDetails(err: unknown): unknown[] {
  if (err instanceof HttpErrorResponse) {
    const errors = (err.error as { errors?: unknown } | null)?.errors;
    if (Array.isArray(errors)) return errors;
  }
  return [];
}

export function toQuery(params: Record<string, string | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/**
 * Signal-based GET of an API path. Re-fetches when the path or the demo user changes;
 * `undefined` skips the request. Must be called in an injection context.
 */
export function apiResource<T>(path: () => string | undefined) {
  const role = inject(RoleService);
  const res = httpResource<T>(() => {
    const p = path();
    // Reading user() makes the resource reload when the demo role is switched.
    return role.user() && p ? p : undefined;
  });
  /** Last successful value, kept while a new request is loading (avoids flicker). */
  const latest = linkedSignal<T | undefined, T | undefined>({
    source: () => (res.hasValue() ? res.value() : undefined),
    computation: (v, prev) => v ?? prev?.value,
  });
  return Object.assign(res, { latest: latest as Signal<T | undefined> });
}
