import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { apiResource, errorMessage, toQuery } from '../../core/api';
import { contentDir, I18nService } from '../../core/i18n.service';
import { SkillDetail, StarState } from '../../core/models';
import { createZip, saveBlob } from '../../core/zip-writer';
import { shortName } from '../../core/role.service';
import { ClientBadgesComponent } from '../../shared/client-badges/client-badges.component';
import { CompatPanelComponent } from '../../shared/compat-panel/compat-panel.component';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { FileBrowserComponent } from '../../shared/file-browser/file-browser.component';
import { HashComponent } from '../../shared/hash/hash.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { MarkdownComponent } from '../../shared/markdown/markdown.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';
import { TabDef, TabsComponent } from '../../shared/tabs/tabs.component';
import { InstallInstructionsComponent } from '../install-instructions/install-instructions.component';

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

@Component({
  selector: 'app-skill-detail',
  imports: [RouterLink, IconComponent, TabsComponent, MarkdownComponent, FileBrowserComponent, InstallInstructionsComponent, HashComponent, ClientBadgesComponent, CompatPanelComponent, StatusBadgeComponent, ErrorBoxComponent],
  templateUrl: './skill-detail.component.html',
})
export class SkillDetailComponent {
  protected readonly i18n = inject(I18nService);
  /** Route parameter (component input binding). */
  readonly name = input.required<string>();
  /** Selected version; resets when navigating to another skill. */
  protected readonly version = linkedSignal(() => (this.name(), ''));
  protected readonly tab = signal('instructions');

  protected readonly skill = apiResource<SkillDetail>(
    () => `/api/skills/${encodeURIComponent(this.name())}${toQuery({ version: this.version() })}`,
  );
  protected readonly error = computed(() => (this.skill.error() ? errorMessage(this.skill.error()) : null));
  protected readonly selected = computed(() => {
    const s = this.skill.latest();
    return s?.versions.find((v) => v.version === s.selected_version);
  });
  protected readonly tabs = computed<TabDef[]>(() => [
    { id: 'instructions', label: this.i18n.t('common.instructions'), icon: 'file-code' },
    { id: 'files', label: `${this.i18n.t('common.files')} (${this.skill.latest()?.files.length ?? 0})`, icon: 'files' },
    { id: 'install', label: this.i18n.t('detail.install'), icon: 'terminal' },
    { id: 'history', label: this.i18n.t('detail.history'), icon: 'history' },
  ]);
  protected readonly meta = computed<[string, string][]>(() => {
    const s = this.skill.latest();
    if (!s) return [];
    return [
      [this.i18n.t('common.scope'), this.i18n.t(s.scope === 'global' ? 'scope.global' : 'scope.project')],
      [this.i18n.t('common.project'), s.project ?? '—'],
      [this.i18n.t('common.category'), s.category],
      [this.i18n.t('common.framework'), s.framework],
      [this.i18n.t('common.technology'), s.technology],
      [this.i18n.t('common.useCase'), s.use_case],
      [this.i18n.t('common.owner'), s.owner ? shortName(s.owner) : '—'],
    ];
  });
  protected readonly dir = contentDir;
  protected readonly bytes = formatBytes;

  private readonly http = inject(HttpClient);

  /** The star button's state: from the page load, then updated at once on click. */
  protected readonly star = linkedSignal<StarState | null>(() => {
    const s = this.skill.latest();
    return s ? { stars: s.stars, starred: s.starred } : null;
  });
  protected readonly starBusy = signal(false);
  protected readonly starError = signal<string | null>(null);

  /** Stars or unstars the skill; shows the change at once and undoes it if GitHub refuses. */
  protected toggleStar(name: string): void {
    const before = this.star();
    if (!before || this.starBusy()) return;
    const on = !before.starred;
    this.star.set({ starred: on, stars: Math.max(0, before.stars + (on ? 1 : -1)) });
    this.starBusy.set(true);
    this.starError.set(null);
    const url = `/api/skills/${encodeURIComponent(name)}/star`;
    (on ? this.http.put<StarState>(url, null) : this.http.delete<StarState>(url)).subscribe({
      next: (s) => {
        this.star.set(s);
        this.starBusy.set(false);
      },
      error: (e) => {
        this.star.set(before);
        this.starError.set(errorMessage(e));
        this.starBusy.set(false);
      },
    });
  }

  protected readonly downloading = signal(false);
  protected readonly downloadError = signal<string | null>(null);

  /** Packages the selected version as <name>-<version>.zip in the browser (same layout as an upload). */
  protected async download(s: SkillDetail): Promise<void> {
    this.downloading.set(true);
    this.downloadError.set(null);
    try {
      const version = toQuery({ version: s.selected_version });
      const files = await Promise.all(
        s.files.map(async (f) => ({
          path: `${s.name}/${f.path}`,
          data: await firstValueFrom(
            this.http.get(`/api/skills/${encodeURIComponent(s.name)}/files/${f.path.split('/').map(encodeURIComponent).join('/')}${version}`, {
              responseType: 'text',
            }),
          ),
        })),
      );
      saveBlob(createZip(files), `${s.name}-${s.selected_version}.zip`);
    } catch (e) {
      this.downloadError.set(errorMessage(e));
    } finally {
      this.downloading.set(false);
    }
  }
}
