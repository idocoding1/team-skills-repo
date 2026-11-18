import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { apiResource, errorDetails, errorMessage } from '../../core/api';
import { I18nService } from '../../core/i18n.service';
import { MessageKey } from '../../core/messages';
import { Facets, Project, Submission, ValidationCheck } from '../../core/models';
import { IconComponent } from '../../shared/icon/icon.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { ValidationListComponent } from '../../shared/validation-list/validation-list.component';

type TextField = 'version' | 'scope' | 'project' | 'category' | 'framework' | 'technology' | 'use_case' | 'tags' | 'changelog';

type FacetField = 'category' | 'framework' | 'technology' | 'use_case';

const FIELDS: { key: FacetField; label: MessageKey; placeholder: string }[] = [
  { key: 'category', label: 'common.category', placeholder: 'Frontend' },
  { key: 'framework', label: 'common.framework', placeholder: 'React' },
  { key: 'technology', label: 'common.technology', placeholder: 'TypeScript' },
  { key: 'use_case', label: 'common.useCase', placeholder: 'Code Review' },
];

const NEXT_STEPS: MessageKey[] = ['submit.next1', 'submit.next2', 'submit.next3', 'submit.next4', 'submit.next5'];

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

@Component({
  selector: 'app-submit',
  imports: [IconComponent, PageHeaderComponent, ValidationListComponent],
  templateUrl: './submit.component.html',
})
export class SubmitComponent {
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  protected readonly fields = FIELDS;
  protected readonly nextSteps = NEXT_STEPS;
  protected readonly clientOptions = [
    { key: 'claude' as const, label: 'Claude Code' },
    { key: 'codex' as const, label: 'Codex' },
  ];
  protected readonly bytes = formatBytes;
  protected readonly facets = apiResource<Facets>(() => '/api/facets');
  protected readonly projects = apiResource<Project[]>(() => '/api/projects');

  protected readonly file = signal<File | null>(null);
  /** A single .md upload is the skill's SKILL.md (instruction-only skill). */
  protected readonly isMarkdown = computed(() => /\.(md|markdown)$/i.test(this.file()?.name ?? ''));
  protected readonly form = signal<Record<TextField, string>>({
    version: '1.0.0',
    scope: 'project',
    project: '',
    category: '',
    framework: '',
    technology: '',
    use_case: '',
    tags: '',
    changelog: '',
  });
  protected readonly clients = signal({ claude: true, codex: true });
  protected readonly busy = signal(false);
  protected readonly error = signal<{
    message: string;
    checks: ValidationCheck[];
    fields: { field: string; message: string }[];
  } | null>(null);
  protected readonly canSubmit = computed(
    () => !!this.file() && !this.busy() && (this.clients().claude || this.clients().codex),
  );

  /** Sentinel option value: the author types a value that is not in the list yet. */
  protected readonly other = '__other__';
  /** Fields where "Other…" is selected and a free-text value is being typed. */
  protected readonly custom = signal<ReadonlySet<FacetField>>(new Set());

  protected choose(key: FacetField, value: string): void {
    const isOther = value === this.other;
    this.custom.update((s) => {
      const next = new Set(s);
      if (isOther) next.add(key);
      else next.delete(key);
      return next;
    });
    this.form.update((f) => ({ ...f, [key]: isOther ? '' : value }));
  }

  protected set(key: TextField, e: Event): void {
    const value = (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, [key]: value }));
  }

  protected readonly scopes = [
    { value: 'global', icon: 'globe', label: 'scope.global', desc: 'scope.globalDesc' },
    { value: 'project', icon: 'folder-tree', label: 'scope.project', desc: 'scope.projectDesc' },
  ] as const;

  protected setScope(scope: 'global' | 'project'): void {
    this.form.update((f) => ({ ...f, scope, project: scope === 'global' ? '' : f.project }));
  }

  protected toggleClient(key: 'claude' | 'codex', checked: boolean): void {
    this.clients.update((c) => ({ ...c, [key]: checked }));
  }

  protected pick(e: Event): void {
    this.file.set((e.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected submit(e: Event): void {
    e.preventDefault();
    const file = this.file();
    if (!file || !(e.target as HTMLFormElement).reportValidity()) return;
    const fd = new FormData();
    fd.append('file', file);
    for (const [k, v] of Object.entries(this.form())) fd.append(k, v);
    fd.append('clients', Object.entries(this.clients()).filter(([, on]) => on).map(([k]) => k).join(','));
    this.busy.set(true);
    this.error.set(null);
    this.http.post<Submission>('/api/submissions', fd).subscribe({
      next: (sub) => this.router.navigate(['/submissions', sub.id]),
      error: (err) => {
        const details = errorDetails(err) as Record<string, unknown>[];
        this.error.set({
          message: errorMessage(err),
          checks: details.filter((d) => 'level' in d) as unknown as ValidationCheck[],
          fields: details.filter((d) => 'field' in d) as unknown as { field: string; message: string }[],
        });
        this.busy.set(false);
      },
    });
  }
}
