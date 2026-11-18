import { Component, computed, inject } from '@angular/core';
import { apiResource } from '../core/api';
import { API_URL, USE_BACKEND } from '../core/config';
import { github } from '../core/github';
import { session } from '../core/session';
import { I18nService, Locale } from '../core/i18n.service';
import { RoleService, shortName } from '../core/role.service';
import { ThemeMode, ThemeService } from '../core/theme.service';
import { IconComponent, IconName } from '../shared/icon/icon.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';

const LANGUAGES: { value: Locale; label: string; hint: string; dir: 'ltr' | 'rtl' }[] = [
  { value: 'en', label: 'English', hint: 'Left-to-right', dir: 'ltr' },
  { value: 'he', label: 'עברית', hint: 'מימין לשמאל', dir: 'rtl' },
];

const THEMES: { value: ThemeMode; icon: IconName; label: 'theme.light' | 'theme.dark' | 'theme.system' }[] = [
  { value: 'light', icon: 'sun', label: 'theme.light' },
  { value: 'dark', icon: 'moon', label: 'theme.dark' },
  { value: 'system', icon: 'monitor', label: 'theme.system' },
];

@Component({
  selector: 'app-settings',
  imports: [IconComponent, PageHeaderComponent],
  templateUrl: './settings.component.html',
})
export class SettingsComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly role = inject(RoleService);
  protected readonly theme = inject(ThemeService);
  protected readonly themes = THEMES;
  protected readonly health = apiResource<{ status: string; skills_repo: string }>(() => '/api/health');
  protected readonly languages = LANGUAGES;
  protected readonly apiUrl = API_URL || location.origin;
  protected readonly backend = USE_BACKEND;
  /** owner/repo: from the server in server mode, else the browser's GitHub settings. */
  protected readonly repo = computed(() =>
    USE_BACKEND ? (this.health.latest()?.skills_repo ?? '').replace('https://github.com/', '') : github.settings().repo,
  );
  protected readonly short = shortName;

  protected readonly github = github;

  /** GitHub mode: sign out. Demo mode: back to the sign-in page. */
  protected signOut(): void {
    session.signOut();
  }
}
