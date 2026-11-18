import { createSign } from 'node:crypto';
import type { ServerConfig } from './config';

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url');

/** A JWT signed with the App's private key (RS256): proves "I am the GitHub App", valid 9 minutes. */
export function appJwt(appId: string, privateKey: string, now = Date.now()): string {
  const iat = Math.floor(now / 1000) - 60; // allow for clock drift
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iat, exp: iat + 600, iss: appId }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${signer.sign(privateKey).toString('base64url')}`;
}

/**
 * The GitHub App's installation token for the skills repository (1 hour). Cached and renewed
 * 5 minutes early. This token merges and closes pull requests, so only the server can publish.
 */
export class AppTokens {
  private cached: { token: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;
  private installationId: number | null = null;

  constructor(private readonly cfg: ServerConfig) {}

  token(): Promise<string> {
    if (this.cached && Date.now() < this.cached.expiresAt - 5 * 60_000)
      return Promise.resolve(this.cached.token);
    this.pending ??= this.mint().finally(() => (this.pending = null));
    return this.pending;
  }

  private async mint(): Promise<string> {
    const jwt = appJwt(this.cfg.appId, this.cfg.privateKey);
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${jwt}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.installationId === null) {
      const res = await fetch(`${this.cfg.apiBase}/repos/${this.cfg.repo}/installation`, {
        headers,
      });
      if (!res.ok)
        throw new Error(`The GitHub App is not installed on ${this.cfg.repo} (${res.status})`);
      this.installationId = ((await res.json()) as { id: number }).id;
    }
    const res = await fetch(
      `${this.cfg.apiBase}/app/installations/${this.installationId}/access_tokens`,
      { method: 'POST', headers },
    );
    if (!res.ok) throw new Error(`Could not get the GitHub App's token (${res.status})`);
    const t = (await res.json()) as { token: string; expires_at: string };
    this.cached = { token: t.token, expiresAt: Date.parse(t.expires_at) };
    return t.token;
  }
}
