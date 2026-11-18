import { Component, inject, OnDestroy, signal } from '@angular/core';
import { GITHUB_CLIENT_ID, USE_BACKEND } from '../../core/config';
import { github, GitHubError } from '../../core/github';
import { DeviceCode, DeviceFlowError, deviceFlow, UserTokens } from '../../core/github-auth';
import { I18nService } from '../../core/i18n.service';
import { serverAuth } from '../../core/server-auth';
import { session } from '../../core/session';
import { ThemeService } from '../../core/theme.service';
import { IconComponent } from '../../shared/icon/icon.component';

/**
 * Sign in with the user's own GitHub account (OAuth device flow): GitHub shows its login page,
 * the user approves a short code, and the app receives a token it never shows.
 */
@Component({
  selector: 'app-sign-in',
  imports: [IconComponent],
  templateUrl: './sign-in.component.html',
})
export class SignInComponent implements OnDestroy {
  protected readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  /** The GitHub App's Client ID (src/index.html); without it GitHub sign-in is not configured. */
  protected readonly clientId = GITHUB_CLIENT_ID;
  /** With the server, the Client ID lives there, so the button always shows. */
  protected get canSignIn(): boolean {
    return USE_BACKEND || !!this.clientId;
  }

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Shown while waiting for the user to approve the code on GitHub. */
  protected readonly device = signal<DeviceCode | null>(null);
  protected readonly copied = signal(false);
  private abort: AbortController | null = null;

  ngOnDestroy(): void {
    this.abort?.abort();
  }

  protected async signInWithGitHub(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    this.abort = new AbortController();
    try {
      if (USE_BACKEND) {
        const code = await serverAuth.start();
        this.device.set({ ...code, device_code: '' });
        this.busy.set(false);
        window.open(code.verification_uri, '_blank', 'noopener');
        // The server checks write access and team.json before it sets the session cookie.
        await serverAuth.poll(code.interval, code.expires_in, this.abort.signal);
        session.signedIn();
        return;
      }
      const code = await deviceFlow.start(this.clientId);
      this.device.set(code);
      this.busy.set(false);
      window.open(code.verification_uri, '_blank', 'noopener');
      const tokens = await deviceFlow.poll(this.clientId, code, this.abort.signal);
      this.device.set(null);
      await this.finish(tokens);
    } catch (e) {
      this.device.set(null);
      this.busy.set(false);
      if (e instanceof DeviceFlowError && e.code === 'cancelled') return;
      this.error.set(
        e instanceof DeviceFlowError && e.code === 'access_denied'
          ? this.i18n.t('signIn.denied')
          : e instanceof Error
            ? e.message
            : String(e),
      );
    }
  }

  protected cancel(): void {
    this.abort?.abort();
  }

  protected async copyCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      /* clipboard unavailable: the code is on screen */
    }
  }

  /** Checks write access to the skills repository and team membership before keeping the token. */
  private async finish(tokens: UserTokens): Promise<void> {
    this.busy.set(true);
    github.save({ repo: github.settings().repo, ...tokens });
    try {
      const login = await github.testConnection();
      const team = await github.team();
      const known = [...team.leads, ...team.members].some(
        (u) => u.toLowerCase() === login.toLowerCase(),
      );
      if (!known) {
        throw new GitHubError(
          this.i18n.t('signIn.notInTeam', { login, repo: github.settings().repo }),
        );
      }
      session.signedIn();
    } catch (e) {
      github.save({ repo: github.settings().repo, token: '' });
      this.error.set(e instanceof Error ? e.message : String(e));
      this.busy.set(false);
    }
  }
}
