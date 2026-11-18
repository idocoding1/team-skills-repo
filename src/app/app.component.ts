import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { I18nService } from './core/i18n.service';
import { MessageKey } from './core/messages';
import { Stats } from './core/models';
import { RoleService } from './core/role.service';
import { ThemeService } from './core/theme.service';
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { session } from './core/session';
import { RoleSwitcherComponent } from './layout/role-switcher/role-switcher.component';
import { IconComponent, IconName } from './shared/icon/icon.component';

const NAV: { href: string; label: MessageKey; icon: IconName; leadOnly?: boolean }[] = [
  { href: '/', label: 'nav.dashboard', icon: 'layout-dashboard' },
  { href: '/skills', label: 'nav.explore', icon: 'boxes' },
  { href: '/projects', label: 'nav.projects', icon: 'folder-tree' },
  { href: '/submissions', label: 'nav.mySubmissions', icon: 'file-stack' },
  { href: '/submit', label: 'nav.submit', icon: 'upload' },
  { href: '/approvals', label: 'nav.approvals', icon: 'clipboard-check', leadOnly: true },
  { href: '/settings', label: 'nav.settings', icon: 'settings' },
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, IconComponent, RoleSwitcherComponent, SignInComponent],
  templateUrl: './app.component.html',
})
export class AppComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly role = inject(RoleService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  /** No GitHub token and demo mode not chosen: show the sign-in page instead of the app. */
  protected readonly signIn = computed(() => session.needsSignIn() || this.role.signedOut());
  /** Menu for the signed-in user: lead-only pages (Pending approvals) are hidden from employees. */
  protected readonly nav = computed(() => NAV.filter((item) => !item.leadOnly || this.role.isLead()));
  protected readonly menuOpen = signal(false);
  protected readonly query = signal('');
  protected readonly pending = signal<number | null>(null);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  constructor() {
    // Close the mobile menu and refresh the pending-approvals badge on navigation / role switch.
    effect((onCleanup) => {
      this.url();
      this.menuOpen.set(false);
      if (!this.role.user()) return;
      const sub = this.http.get<Stats>('/api/stats').subscribe({
        next: (s) => this.pending.set(s.pending_submissions),
        error: () => this.pending.set(null),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  /** Submission / review pages use the full width, like a Bitbucket pull request. */
  protected readonly fullWidth = computed(() => /^\/(approvals|submissions)\/\d+/.test(this.url()));

  protected isActive(href: string): boolean {
    const path = this.url().split('?')[0];
    return href === '/' ? path === '/' : path.startsWith(href);
  }

  protected search(e: Event): void {
    e.preventDefault();
    const q = this.query().trim();
    this.router.navigate(['/skills'], { queryParams: q ? { q } : {} });
  }

  protected signOut(): void {
    session.signOut();
  }
}
