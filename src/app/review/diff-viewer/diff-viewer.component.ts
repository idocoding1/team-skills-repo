import { Component, computed, inject, input, signal } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { FileChange, FileChangeStatus, SubmissionCompare } from '../../core/models';
import { IconComponent } from '../../shared/icon/icon.component';
import { diffText, FileDiff, Row, Segment, SplitCell, SplitRow, toRows, toSplitRows } from '../diff/diff.utils';

type ViewMode = 'unified' | 'split';

const VIEW_KEY = 'team-skills-hub.diff-view-mode';

const EMPTY = new Set<number>();

interface ChangedFile extends FileChange {
  diff: FileDiff;
  dir: string;
  name: string;
}

function storedView(): ViewMode {
  try {
    // Side by side is the default for reviews; Unified only if the reviewer chose it.
    return localStorage.getItem(VIEW_KEY) === 'unified' ? 'unified' : 'split';
  } catch {
    return 'split';
  }
}

const STATUS: Record<Exclude<FileChangeStatus, 'unchanged'>, { letter: string; cls: string; label: 'diff.added' | 'diff.modified' | 'diff.removed' }> = {
  added: { letter: 'A', cls: 'bg-success/15 text-(--badge-success-fg) border-success/30', label: 'diff.added' },
  modified: { letter: 'M', cls: 'bg-warning/15 text-(--badge-warning-fg) border-warning/40', label: 'diff.modified' },
  removed: { letter: 'D', cls: 'bg-destructive/10 text-destructive border-destructive/30', label: 'diff.removed' },
};

const FIELD_LABEL: Record<string, string> = {
  scope: 'common.scope',
  project: 'common.project',
  category: 'common.category',
  framework: 'common.framework',
  technology: 'common.technology',
  use_case: 'common.useCase',
};

/**
 * Bitbucket-style diff of a submission against the published version:
 * file list, unified / side-by-side views, line numbers, hunk headers with
 * expandable context, word-level highlights and "Viewed" checkboxes.
 */
@Component({
  selector: 'app-diff-viewer',
  imports: [IconComponent],
  host: { class: 'block' },
  templateUrl: './diff-viewer.component.html',
})
export class DiffViewerComponent {
  protected readonly i18n = inject(I18nService);
  readonly compare = input.required<SubmissionCompare>();

  protected readonly view = signal<ViewMode>(storedView());
  protected readonly showTree = signal(true);
  /** New skill (no published version): one pane per file. Updates: old vs new, side by side. */
  protected readonly isNew = computed(() => this.compare().base_version === null);
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly viewed = signal<ReadonlySet<string>>(new Set());
  private readonly expanded = signal<ReadonlyMap<string, ReadonlySet<number>>>(new Map());

  protected readonly files = computed<ChangedFile[]>(() =>
    this.compare()
      .files.filter((f) => f.status !== 'unchanged')
      .map((f) => {
        const slash = f.path.lastIndexOf('/');
        return { ...f, diff: diffText(f.old_text, f.new_text), dir: f.path.slice(0, Math.max(0, slash)), name: f.path.slice(slash + 1) };
      }),
  );
  protected readonly unchanged = computed(() => this.compare().files.filter((f) => f.status === 'unchanged'));
  protected readonly totals = computed(() =>
    this.files().reduce((t, f) => ({ add: t.add + f.diff.additions, del: t.del + f.diff.deletions }), { add: 0, del: 0 }),
  );
  protected readonly viewedCount = computed(() => this.files().filter((f) => this.viewed().has(f.path)).length);
  protected readonly unifiedRows = computed(
    () => new Map<string, Row[]>(this.files().map((f) => [f.path, toRows(f.diff.lines, this.expanded().get(f.path) ?? EMPTY)])),
  );
  protected readonly splitRows = computed(
    () => new Map<string, SplitRow[]>([...this.unifiedRows()].map(([path, rows]) => [path, toSplitRows(rows)])),
  );

  protected setView(v: ViewMode): void {
    this.view.set(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  }

  protected toggleCollapsed(path: string): void {
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }

  /** Bitbucket/GitHub behaviour: marking a file as viewed collapses it. */
  protected markViewed(path: string, on: boolean): void {
    this.viewed.update((s) => {
      const next = new Set(s);
      if (on) next.add(path);
      else next.delete(path);
      return next;
    });
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (on) next.add(path);
      else next.delete(path);
      return next;
    });
  }

  protected expand(path: string, gapId: number): void {
    this.expanded.update((m) => new Map(m).set(path, new Set([...(m.get(path) ?? []), gapId])));
  }

  protected jump(index: number, path: string): void {
    this.collapsed.update((s) => {
      const next = new Set(s);
      next.delete(path);
      return next;
    });
    queueMicrotask(() => document.getElementById(`diff-file-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  protected status(f: ChangedFile) {
    return STATUS[f.status as keyof typeof STATUS];
  }

  protected fieldLabel(field: string): string {
    const key = FIELD_LABEL[field];
    return key ? this.i18n.t(key) : field.charAt(0).toUpperCase() + field.slice(1).replace('_', ' ');
  }

  /** Five-block change bar next to each file, like Bitbucket's. */
  protected bar(d: FileDiff): string[] {
    const total = d.additions + d.deletions;
    let adds = d.additions ? Math.max(1, Math.round((d.additions / total) * 5)) : 0;
    const dels = d.deletions ? Math.max(1, 5 - adds) : 0;
    adds = Math.min(adds, 5 - dels);
    return [...Array(adds).fill('bg-success'), ...Array(dels).fill('bg-destructive'), ...Array(5 - adds - dels).fill('bg-muted-foreground/25')];
  }

  protected sign(t: string): string {
    return t === 'add' ? '+' : t === 'del' ? '−' : '';
  }

  protected signColor(t: string): string {
    return t === 'add' ? 'text-(--badge-success-fg)' : t === 'del' ? 'text-destructive' : '';
  }

  protected lineBg(t: string): string {
    return t === 'add' ? 'bg-success/10' : t === 'del' ? 'bg-destructive/8' : '';
  }

  protected gutterBg(t: string): string {
    return t === 'add' ? 'bg-success/15' : t === 'del' ? 'bg-destructive/12' : '';
  }

  protected cellBg(c: SplitCell): string {
    return c.type === 'empty' ? 'bg-muted bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--border)_6px_7px)]' : this.lineBg(c.type);
  }

  protected cellGutter(c: SplitCell): string {
    return c.type === 'empty' ? 'bg-muted' : this.gutterBg(c.type);
  }

  protected segClass(t: string, s: Segment): string {
    if (!s.changed) return '';
    return t === 'add' ? 'rounded-sm bg-success/35' : t === 'del' ? 'rounded-sm bg-destructive/30' : '';
  }
}
