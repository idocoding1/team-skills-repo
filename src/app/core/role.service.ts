import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { API_URL as API_BASE, USE_BACKEND } from './config';
import { github } from './github';
import { User } from './models';

export const DEMO_USER_KEY = 'team-skills-hub.demo-user';

function readStored(): string | null {
  try {
    return localStorage.getItem(DEMO_USER_KEY);
  } catch {
    return null;
  }
}

@Service()
export class RoleService {
  // HttpBackend bypasses interceptors (the interceptor itself depends on this service).
  private readonly http = new HttpClient(inject(HttpBackend));

  readonly users = signal<User[]>([]);
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly username = computed(() => this.user()?.username ?? readStored());
  readonly isLead = computed(() => this.user()?.role === 'team_lead');
  /** Signed in with GitHub (browser token or server session): team.json decides the role. */
  readonly githubMode = USE_BACKEND || github.enabled();
  /** Server mode: no valid session cookie (never signed in, expired, or removed from team.json). */
  readonly signedOut = signal(false);

  constructor() {
    this.http.get<User[]>(`${API_BASE}/api/users`).subscribe({
      next: (list) => {
        this.users.set(list);
        if (this.githubMode) {
          void this.signInWithGitHub(list);
          return;
        }
        const stored = readStored();
        const chosen = list.find((u) => u.username === stored) ?? list.find((u) => u.role === 'employee') ?? list[0];
        if (chosen) this.select(chosen);
        this.ready.set(true);
      },
      error: (err: { status?: number; error?: { detail?: unknown } }) => {
        if (USE_BACKEND && err.status === 401) {
          this.signedOut.set(true);
          this.ready.set(true);
          return;
        }
        const detail = err.error?.detail;
        this.error.set(
          this.githubMode && typeof detail === 'string' ? detail : `Cannot reach the API at ${API_BASE}. Is the backend running?`,
        );
        this.ready.set(true);
      },
    });
  }

  private async signInWithGitHub(list: User[]): Promise<void> {
    if (USE_BACKEND) {
      // The server knows who the session cookie belongs to.
      this.http.get<User>(`${API_BASE}/api/me`).subscribe({
        next: (me) => {
          this.select(me);
          this.ready.set(true);
        },
        error: (err: { status?: number; error?: { detail?: unknown } }) => {
          if (err.status === 401) this.signedOut.set(true);
          else this.error.set(typeof err.error?.detail === 'string' ? err.error.detail : 'Cannot reach the server');
          this.ready.set(true);
        },
      });
      return;
    }
    try {
      const { login } = await github.whoAmI();
      const u = list.find((x) => x.username.toLowerCase() === login.toLowerCase());
      if (u) this.select(u);
      else this.error.set(`Your GitHub account '${login}' is not listed in team.json. Ask a Team Lead to add you.`);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    }
    this.ready.set(true);
  }

  setUsername(username: string): void {
    if (this.githubMode) return;
    const u = this.users().find((x) => x.username === username);
    if (u) this.select(u);
  }

  private select(u: User): void {
    try {
      localStorage.setItem(DEMO_USER_KEY, u.username);
    } catch {
      /* storage unavailable */
    }
    this.user.set(u);
  }
}

export const shortName = (displayName: string): string => displayName.replace(/ \(.*\)$/, '');
