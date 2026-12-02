/**
 * Server settings, from environment variables (Netlify: Site configuration → Environment
 * variables; locally: a .env file next to package.json, see .env.example).
 */
export interface ServerConfig {
  /** `owner/repo` of the skills repository. */
  repo: string;
  /** The GitHub App's public Client ID (Iv...), for "Sign in with GitHub". */
  clientId: string;
  /**
   * The GitHub App's client secret. Optional: with it, signing out also revokes the user's GitHub
   * token; without it, the token stays valid until it expires (8 hours).
   */
  clientSecret?: string;
  /** The GitHub App's numeric App ID, for its own (installation) token. */
  appId: string;
  /** The GitHub App's private key (PEM). Never sent to the browser. */
  privateKey: string;
  /** Long random string that encrypts the session cookie. */
  sessionSecret: string;
  /** github.com, and the REST API (overridable for tests). */
  githubBase: string;
  apiBase: string;
}

const REQUIRED = [
  'SKILLS_REPO',
  'GITHUB_CLIENT_ID',
  'GITHUB_APP_ID',
  'GITHUB_APP_PRIVATE_KEY',
  'SESSION_SECRET',
] as const;

export class ConfigError extends Error {}

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const missing = REQUIRED.filter((k) => !env[k]?.trim());
  if (missing.length) throw new ConfigError(`Server is not configured: set ${missing.join(', ')}`);
  const secret = env['SESSION_SECRET']!.trim();
  if (secret.length < 32) throw new ConfigError('SESSION_SECRET must be at least 32 characters');
  const repo = env['SKILLS_REPO']!.trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo))
    throw new ConfigError('SKILLS_REPO must look like owner/repo');
  return {
    repo,
    clientId: env['GITHUB_CLIENT_ID']!.trim(),
    clientSecret: env['GITHUB_CLIENT_SECRET']?.trim() || undefined,
    appId: env['GITHUB_APP_ID']!.trim(),
    // Environment variables often hold the PEM on one line with literal \n.
    privateKey: env['GITHUB_APP_PRIVATE_KEY']!.replace(/\\n/g, '\n').trim(),
    sessionSecret: secret,
    githubBase: env['GITHUB_BASE_URL']?.trim() || 'https://github.com',
    apiBase: env['GITHUB_API_URL']?.trim() || 'https://api.github.com',
  };
}
