import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { errorMessage } from '../../core/api';
import { I18nService } from '../../core/i18n.service';
import { FileEntry } from '../../core/models';
import { IconComponent } from '../icon/icon.component';

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Lists files and shows the selected one. `basePath` is the API prefix for file contents. */
@Component({
  selector: 'app-file-browser',
  imports: [IconComponent],
  templateUrl: './file-browser.component.html',
})
export class FileBrowserComponent {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  readonly files = input.required<FileEntry[]>();
  readonly basePath = input.required<string>();
  /** Contents already known (e.g. SKILL.md), shown without a request. */
  readonly initial = input<Record<string, string>>({});

  protected readonly selected = signal<string | null>(null);
  protected readonly current = computed(() => this.selected() ?? this.files()[0]?.path ?? '');
  protected readonly currentSha = computed(() => this.files().find((f) => f.path === this.current())?.sha256.slice(0, 16));
  protected readonly loaded = signal<{ path: string; content: string | null; error: string | null }>({
    path: '',
    content: null,
    error: null,
  });
  protected readonly content = computed(() => {
    const preset = this.initial()[this.current()];
    if (preset !== undefined) return preset;
    const l = this.loaded();
    return l.path === this.current() ? l.content : this.i18n.t('common.loading');
  });
  protected readonly bytes = formatBytes;

  constructor() {
    effect((onCleanup) => {
      const path = this.current();
      if (!path || this.initial()[path] !== undefined) return;
      const url = `${this.basePath()}/${path.split('/').map(encodeURIComponent).join('/')}`;
      const sub = this.http.get(url, { responseType: 'text' }).subscribe({
        next: (content) => this.loaded.set({ path, content, error: null }),
        error: (e) => this.loaded.set({ path, content: null, error: errorMessage(e) }),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
