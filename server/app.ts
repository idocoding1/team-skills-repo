import express, { type NextFunction, type Request, type Response } from 'express';
import { GitHubClient, GitHubError } from '../src/app/core/github';
import { pollDeviceOnce, refreshUserToken, startDeviceFlow } from '../src/app/core/github-auth';
import { ApiError, BinaryBody, MockDb, TextBody } from '../src/app/mocks/mock-db';
import { ConfigError, loadConfig, type ServerConfig } from './config';
import { AppTokens } from './github-app';
import { rateLimit, type RateLimit } from './rate-limit';
import {
  cookie,
  DEVICE_COOKIE,
  type DeviceState,
  open,
  parseCookies,
  seal,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  type Session,
} from './session';

/**
 * The Team Skills Hub API. It serves the same /api contract the browser-only mode answers
 * itself, by running the same engine (src/app/mocks/mock-db.ts) with server-side clients:
 * - reads, merges and rejections use the GitHub App's installation token (never the browser);
 * - a submission's pull request is opened with the signed-in user's own token, so they are its author;
 * - who is signed in comes from an encrypted HTTP-only cookie, and roles from team.json.
 */
export interface AppOptions {
  /** Per-IP limits on the sign-in endpoints (defaults suit real use; tests lower them). */
  limits?: { device?: RateLimit; poll?: RateLimit };
}

/** Starting a sign-in: 10 per 10 minutes. Polling: GitHub asks for one every 5 s, so 30 a minute. */
const DEFAULT_LIMITS = {
  device: { max: 10, windowMs: 10 * 60_000 },
  poll: { max: 30, windowMs: 60_000 },
};

/** Shown to the browser when the server is not configured; the details go to the server log. */
const NOT_CONFIGURED = 'The server is not configured yet. The details are in the server log.';

export function createApp(
  config: ServerConfig | (() => ServerConfig) = loadConfig,
  options: AppOptions = {},
) {
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  let state: { cfg: ServerConfig; engine: MockDb; appGh: GitHubClient } | null = null;
  const ready = () => {
    if (!state) {
      const cfg = typeof config === 'function' ? config() : config;
      const tokens = new AppTokens(cfg);
      const appGh = new GitHubClient({
        repo: cfg.repo,
        apiBase: cfg.apiBase,
        tokenProvider: () => tokens.token(),
      });
      state = { cfg, engine: new MockDb(null, { gh: appGh, appGh }), appGh };
    }
    return state;
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true); // Netlify terminates TLS: req.secure follows X-Forwarded-Proto

  // Netlify rewrites /api/* to /.netlify/functions/api/*; route both the same way.
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api'))
      req.url = '/api' + req.url.slice('/.netlify/functions/api'.length);
    next();
  });

  app.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });

  // Cross-site request protection on top of SameSite=Lax: a write must come from this site.
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin) {
      const host = req.get('x-forwarded-host') ?? req.get('host');
      let originHost: string | null = null;
      try {
        originHost = new URL(origin).host; // "null" (sandboxed pages) and garbage do not parse
      } catch {
        /* refused below */
      }
      if (originHost !== host)
        return void res.status(403).json({ detail: 'Cross-site request refused' });
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.raw({ type: 'multipart/form-data', limit: '6mb' }));

  const secure = (req: Request) => req.secure;
  const setCookie = (res: Response, req: Request, name: string, value: string, maxAge: number) =>
    res.append('Set-Cookie', cookie(name, value, maxAge, secure(req)));
  const clearCookie = (res: Response, req: Request, name: string) =>
    setCookie(res, req, name, '', 0);

  app.get('/api/health', (_req, res) => {
    try {
      const { cfg } = ready();
      res.json({ status: 'ok', skills_repo: `https://github.com/${cfg.repo}`, backend: true });
    } catch (e) {
      console.error('[api] health:', (e as Error).message);
      res.status(503).json({ status: 'error', detail: NOT_CONFIGURED });
    }
  });

  // ------------------------------------------------------------------ sign-in (device flow)
  app.post('/api/auth/device', rateLimit(limits.device), async (req, res, next) => {
    try {
      const { cfg } = ready();
      const code = await startDeviceFlow(cfg.clientId, cfg.githubBase);
      const device: DeviceState = {
        deviceCode: code.device_code,
        expiresAt: Date.now() + code.expires_in * 1000,
      };
      setCookie(res, req, DEVICE_COOKIE, seal(device, cfg.sessionSecret), code.expires_in);
      // The device code stays in the encrypted cookie; the browser only sees what the user types.
      res.json({
        user_code: code.user_code,
        verification_uri: code.verification_uri,
        expires_in: code.expires_in,
        interval: code.interval,
      });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/auth/poll', rateLimit(limits.poll), async (req, res, next) => {
    try {
      const { cfg, appGh } = ready();
      const device = open<DeviceState>(
        parseCookies(req.get('cookie'))[DEVICE_COOKIE],
        cfg.sessionSecret,
      );
      if (!device || Date.now() > device.expiresAt) {
        clearCookie(res, req, DEVICE_COOKIE);
        return void res.json({
          status: 'failed',
          code: 'expired_token',
          message: 'The code expired before it was approved. Start again.',
        });
      }
      const r = await pollDeviceOnce(cfg.clientId, device.deviceCode, cfg.githubBase);
      if (r.status === 'pending') return void res.json(r);
      clearCookie(res, req, DEVICE_COOKIE);
      if (r.status === 'failed') return void res.json(r);

      // Approved on GitHub: check write access and team membership before opening a session.
      const user = new GitHubClient({
        repo: cfg.repo,
        apiBase: cfg.apiBase,
        token: r.tokens.token,
      });
      let login: string;
      try {
        login = await user.testConnection();
      } catch (e) {
        return void res
          .status(403)
          .json({ status: 'failed', code: 'no_write_access', message: (e as Error).message });
      }
      const team = await appGh.team();
      const known = [...team.leads, ...team.members].some(
        (u) => u.toLowerCase() === login.toLowerCase(),
      );
      if (!known) {
        return void res.status(403).json({
          status: 'failed',
          code: 'not_in_team',
          message: `You are signed in to GitHub as '${login}', but that account is not listed in team.json in ${cfg.repo}. Ask a Team Lead to add you.`,
        });
      }
      const session: Session = { login, ...r.tokens };
      setCookie(res, req, SESSION_COOKIE, seal(session, cfg.sessionSecret), SESSION_MAX_AGE_S);
      res.json({ status: 'done', login });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    clearCookie(res, req, SESSION_COOKIE);
    clearCookie(res, req, DEVICE_COOKIE);
    // With the client secret, also revoke the GitHub token, so a copied cookie or token stops
    // working now rather than when it expires. Signing out succeeds even if GitHub does not answer.
    try {
      const { cfg } = ready();
      const session = open<Session>(
        parseCookies(req.get('cookie'))[SESSION_COOKIE],
        cfg.sessionSecret,
      );
      if (session && cfg.clientSecret) await revokeToken(cfg, session.token);
    } catch (e) {
      console.error('[api] token revocation failed:', (e as Error).message);
    }
    res.status(204).end();
  });

  // ------------------------------------------------------------------ everything else: the engine
  app.use('/api', async (req, res, next) => {
    try {
      const { cfg, engine } = ready();
      let session = open<Session>(
        parseCookies(req.get('cookie'))[SESSION_COOKIE],
        cfg.sessionSecret,
      );
      if (!session) return void res.status(401).json({ detail: 'Not signed in' });

      // Renew the 8-hour GitHub token a minute before it runs out (device-flow tokens need no secret).
      if (session.expiresAt && Date.now() > session.expiresAt - 60_000) {
        if (!session.refreshToken) return void unauthorized(res, req);
        try {
          session = {
            login: session.login,
            ...(await refreshUserToken(cfg.clientId, session.refreshToken, cfg.githubBase)),
          };
        } catch {
          return void unauthorized(res, req);
        }
        setCookie(res, req, SESSION_COOKIE, seal(session, cfg.sessionSecret), SESSION_MAX_AGE_S);
      }

      const url = new URL(
        req.originalUrl.replace(/^\/\.netlify\/functions\/api/, '/api'),
        'http://local',
      );
      let body: unknown = req.body;
      if (req.is('multipart/form-data') && Buffer.isBuffer(req.body)) {
        body = await new globalThis.Request('http://local', {
          method: 'POST',
          headers: { 'content-type': req.get('content-type')! },
          body: new Uint8Array(req.body),
        })
          .formData()
          .catch(() => {
            throw new ApiError(400, 'The upload could not be read');
          });
      }
      const result = await engine.handle({
        method: req.method,
        path: url.pathname,
        query: url.searchParams,
        body,
        username: session.login,
        gh: new GitHubClient({ repo: cfg.repo, apiBase: cfg.apiBase, token: session.token }),
      });

      if (result instanceof TextBody) return void res.type('text/plain').send(result.text);
      if (result instanceof BinaryBody) {
        res.type('application/zip').attachment(result.filename);
        return void res.send(Buffer.from(await result.blob.arrayBuffer()));
      }
      res
        .status(req.method === 'POST' && url.pathname === '/api/submissions' ? 201 : 200)
        .json(result);
    } catch (e) {
      next(e);
    }
  });

  const unauthorized = (res: Response, req: Request) => {
    clearCookie(res, req, SESSION_COOKIE);
    res.status(401).json({ detail: 'Your sign-in has expired. Sign in again.' });
  };

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError)
      return void res.status(err.status).json({ detail: err.detail, errors: err.errors });
    if (err instanceof ConfigError) {
      console.error('[api]', err.message);
      return void res.status(503).json({ detail: NOT_CONFIGURED });
    }
    if (err instanceof GitHubError) return void res.status(502).json({ detail: err.message });
    if ((err as { type?: string })?.type === 'entity.too.large')
      return void res.status(413).json({ detail: 'Upload is too large' });
    console.error('[api]', err);
    res.status(500).json({ detail: 'Internal error' });
  });

  return app;
}

/** DELETE /applications/{client_id}/token: GitHub's way to revoke a user token (needs the secret). */
async function revokeToken(cfg: ServerConfig, token: string): Promise<void> {
  const res = await fetch(`${cfg.apiBase}/applications/${cfg.clientId}/token`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(5000),
  });
  // 404: the token was already revoked or had expired.
  if (!res.ok && res.status !== 404) throw new Error(`GitHub answered ${res.status}`);
}
