/**
 * Use the server (server/, a Netlify Function at /api): sign-in, sessions, approvals and
 * validation happen there and no GitHub token is kept in the browser. Set
 * `window.TEAM_SKILLS_BACKEND = true` in src/index.html. False = the browser-only mode.
 */
export const USE_BACKEND: boolean = (globalThis as { TEAM_SKILLS_BACKEND?: boolean }).TEAM_SKILLS_BACKEND === true;

/**
 * Backend base URL ('' = this site, used with USE_BACKEND). Override without rebuilding by
 * setting `window.TEAM_SKILLS_API_URL` in src/index.html.
 */
export const API_URL: string = USE_BACKEND
  ? ''
  : ((globalThis as { TEAM_SKILLS_API_URL?: string }).TEAM_SKILLS_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

/**
 * Serve every `/api/...` request from the in-memory mock API (src/app/mocks) instead of
 * a backend. Set `window.TEAM_SKILLS_USE_MOCKS = false` in src/index.html to call a real API.
 */
/** `owner/repo` of the approved skills repository. Set `window.TEAM_SKILLS_GITHUB_REPO` in src/index.html. */
export const GITHUB_REPO: string = (
  (globalThis as { TEAM_SKILLS_GITHUB_REPO?: string }).TEAM_SKILLS_GITHUB_REPO || 'idocoding1/team-skills-repo'
).trim();

/**
 * Client ID of the team's GitHub App, for "Sign in with GitHub" (device flow). Public, not a secret.
 * Set `window.TEAM_SKILLS_GITHUB_CLIENT_ID` in src/index.html; empty hides the button.
 */
export const GITHUB_CLIENT_ID: string = ((globalThis as { TEAM_SKILLS_GITHUB_CLIENT_ID?: string }).TEAM_SKILLS_GITHUB_CLIENT_ID ?? '').trim();

export const USE_MOCK_API: boolean =
  !USE_BACKEND && ((globalThis as { TEAM_SKILLS_USE_MOCKS?: boolean }).TEAM_SKILLS_USE_MOCKS ?? true);
