import { USE_BACKEND } from './config';
import { github } from './github';
import { serverAuth } from './server-auth';

/** Left over from the removed demo mode; cleared so an old browser does not keep it. */
const OLD_DEMO_KEY = 'team-skills-hub.demo-mode';

function clearOldDemoFlag(): void {
  try {
    localStorage.removeItem(OLD_DEMO_KEY);
  } catch {
    /* storage unavailable */
  }
}

/**
 * Who is using the app: a signed-in GitHub account, or nobody yet (sign-in page). Every change
 * reloads the page so services start clean. With the server (USE_BACKEND) the session is an
 * HTTP-only cookie the browser cannot read: RoleService learns from /api/me whether it exists.
 */
export const session = {
  /** Browser-only mode: no token stored. With the server, RoleService.signedOut decides. */
  needsSignIn: (): boolean => !USE_BACKEND && !github.enabled(),

  /** After a successful GitHub sign-in (token saved, or session cookie set by the server). */
  signedIn(): void {
    clearOldDemoFlag();
    location.reload();
  },

  /** Forgets the token (or ends the server session), back to the sign-in page. */
  signOut(): void {
    clearOldDemoFlag();
    if (USE_BACKEND) {
      void serverAuth.signOut().finally(() => location.reload());
      return;
    }
    github.save({ repo: github.settings().repo, token: '' });
    location.reload();
  },
};
