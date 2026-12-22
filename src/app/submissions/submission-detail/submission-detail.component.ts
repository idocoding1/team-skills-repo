import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { apiResource, errorMessage } from '../../core/api';
import { openThreadCount } from '../../core/comment-threads';
import { contentDir, I18nService } from '../../core/i18n.service';
import { SubmissionComment, SubmissionCompare, SubmissionDetail } from '../../core/models';
import { RoleService, shortName } from '../../core/role.service';
import { DiffViewerComponent } from '../../review/diff-viewer/diff-viewer.component';
import { ClientBadgesComponent } from '../../shared/client-badges/client-badges.component';
import { CompatPanelComponent } from '../../shared/compat-panel/compat-panel.component';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { FileBrowserComponent } from '../../shared/file-browser/file-browser.component';
import { HashComponent } from '../../shared/hash/hash.component';
import { IconComponent, IconName } from '../../shared/icon/icon.component';
import { MarkdownComponent } from '../../shared/markdown/markdown.component';
import { ScopeBadgeComponent } from '../../shared/scope-badge/scope-badge.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';
import { TabDef, TabsComponent } from '../../shared/tabs/tabs.component';
import { ValidationListComponent } from '../../shared/validation-list/validation-list.component';
import { CommentTarget, SubmissionCommentsComponent } from '../submission-comments/submission-comments.component';

function stripFrontmatter(md: string): string {
  const m = md.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return m ? md.slice(m[0].length) : md;
}

interface ActivityItem {
  icon: IconName;
  tone: 'neutral' | 'good' | 'bad';
  who: string;
  text: string;
  date: string;
  comment?: string;
  sha?: string | null;
}

/**
 * One submission, laid out like a Bitbucket pull request: a header with the
 * version change and the Approve / Reject actions, then Overview / Files changed /
 * Comments / Instructions / Files / Checks tabs. Used at /submissions/:id and /approvals/:id.
 * The API enforces every rule; the page only reflects them.
 */
@Component({
  selector: 'app-submission-detail',
  imports: [RouterLink, IconComponent, TabsComponent, MarkdownComponent, FileBrowserComponent, DiffViewerComponent, ValidationListComponent, CompatPanelComponent, ClientBadgesComponent, HashComponent, StatusBadgeComponent, ErrorBoxComponent, ScopeBadgeComponent, SubmissionCommentsComponent],
  templateUrl: './submission-detail.component.html',
})
export class SubmissionDetailComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly role = inject(RoleService);
  private readonly http = inject(HttpClient);

  /** Route parameter and route data (component input binding). */
  readonly id = input.required<string>();
  readonly review = input(false);

  /** /approvals/:id is always review mode; /submissions/:id is review mode for Team Leads. */
  protected readonly reviewMode = computed(() => this.review() || this.role.isLead());
  protected readonly sub = apiResource<SubmissionDetail>(() => `/api/submissions/${encodeURIComponent(this.id())}`);
  /** Submitted files vs. the published version (author and Team Leads may both view it). */
  protected readonly compare = apiResource<SubmissionCompare>(() => `/api/submissions/${encodeURIComponent(this.id())}/compare`);
  /** The discussion on the pull request. */
  protected readonly comments = apiResource<SubmissionComment[]>(() => `/api/submissions/${encodeURIComponent(this.id())}/comments`);
  /** Reviewers land on Files changed, authors on the Overview. */
  protected readonly tab = linkedSignal<string>(() => (this.reviewMode() ? 'changes' : 'overview'));

  protected readonly comment = signal('');
  protected readonly rejecting = signal(false);
  protected readonly busy = signal<'approve' | 'reject' | 'retry' | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Threads that block approval. */
  protected readonly openThreads = computed(() => openThreadCount(this.comments.latest() ?? []));
  /** Comments and replies being written; kept while switching tabs, cleared for another submission. */
  protected readonly drafts = linkedSignal<string, Partial<Record<CommentTarget, string>>>({ source: this.id, computation: () => ({}) });
  protected readonly commentBusy = signal<CommentTarget | null>(null);
  protected readonly commentFailed = signal<{ at: CommentTarget; message: string } | null>(null);
  protected readonly short = shortName;
  protected readonly dir = contentDir;

  protected readonly loadError = computed(() => (this.sub.error() ? errorMessage(this.sub.error()) : null));
  protected readonly compareError = computed(() => (this.compare.error() ? errorMessage(this.compare.error()) : null));
  protected readonly commentsError = computed(() => (this.comments.error() ? errorMessage(this.comments.error()) : null));
  /** Team Leads review pending submissions, including their own. */
  protected readonly canReview = computed(() => this.role.isLead() && this.sub.latest()?.status === 'pending');
  protected readonly body = computed(() => stripFrontmatter(this.sub.latest()?.skill_md ?? ''));
  protected readonly baseVersion = computed(() => this.compare.latest()?.base_version ?? null);
  protected readonly changedCount = computed(() => this.compare.latest()?.files.filter((f) => f.status !== 'unchanged').length ?? 0);
  protected readonly warnings = computed(() => this.sub.latest()?.validation.filter((c) => c.level === 'warn').length ?? 0);
  protected readonly checksFailed = computed(() => !!this.sub.latest()?.validation.some((c) => c.level === 'fail'));
  protected readonly clientStatus = computed(() =>
    Object.fromEntries(Object.entries(this.sub.latest()?.compatibility.clients ?? {}).map(([k, c]) => [k, c.status])),
  );
  protected readonly meta = computed<[string, string][]>(() => {
    const m = this.sub.latest()?.metadata;
    if (!m) return [];
    return [
      [this.i18n.t('common.scope'), this.i18n.t(m.scope === 'global' ? 'scope.global' : 'scope.project')],
      [this.i18n.t('common.project'), m.project ?? '—'],
      [this.i18n.t('common.version'), m.version],
      [this.i18n.t('common.category'), m.category],
      [this.i18n.t('common.framework'), m.framework],
      [this.i18n.t('common.technology'), m.technology],
      [this.i18n.t('common.useCase'), m.use_case],
    ];
  });

  /** Timeline like Bitbucket's activity feed: submitted, then each review decision. */
  protected readonly activity = computed<ActivityItem[]>(() => {
    const s = this.sub.latest();
    if (!s) return [];
    const items: ActivityItem[] = [
      { icon: 'upload', tone: 'neutral', who: shortName(s.submitter.display_name), text: this.i18n.t('pr.evSubmitted', { version: s.version }), date: s.created_at },
    ];
    for (const a of s.approvals) {
      const ok = a.decision === 'approved';
      items.push({
        icon: ok ? 'check' : 'x',
        tone: ok ? 'good' : 'bad',
        who: shortName(a.reviewer.display_name),
        text: this.i18n.t(ok ? (a.commit_sha ? 'pr.evApprovedPublished' : 'pr.evApproved') : 'pr.evRejected'),
        date: a.created_at,
        comment: a.comment || undefined,
        sha: a.commit_sha,
      });
    }
    return items;
  });

  protected readonly tabs = computed<TabDef[]>(() => {
    const s = this.sub.latest();
    const n = this.changedCount();
    return [
      { id: 'overview', label: this.i18n.t('pr.overview') },
      { id: 'changes', icon: 'file-diff', label: `${this.i18n.t('pr.filesChanged')}${this.compare.latest() ? ` (${n})` : ''}` },
      { id: 'comments', icon: 'message-square', label: `${this.i18n.t('comments.title')}${this.comments.latest() ? ` (${this.comments.latest()!.length})` : ''}`, badge: this.openThreads() || null },
      { id: 'instructions', label: this.i18n.t('common.instructions') },
      { id: 'files', label: `${this.i18n.t('common.files')} (${s?.files.length ?? 0})` },
      { id: 'checks', label: this.i18n.t('pr.checks'), badge: this.warnings() || null },
    ];
  });

  protected initials(name: string): string {
    return shortName(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }

  protected sendComment(at: CommentTarget): void {
    const body = { body: this.drafts()[at] ?? '', reply_to: at === 'new' ? null : at };
    this.changeComments(at, this.http.post<SubmissionComment>(this.commentsUrl(), body), (list, c) => {
      this.drafts.set({ ...this.drafts(), [at]: '' });
      return [...list, c];
    });
  }

  protected resolveThread(id: number, resolved: boolean): void {
    const url = `${this.commentsUrl()}/${id}/resolved`;
    const request = resolved ? this.http.put<SubmissionComment>(url, null) : this.http.delete<SubmissionComment>(url);
    this.changeComments(id, request, (list, c) => list.map((x) => (x.id === c.id ? c : x)));
  }

  private commentsUrl(): string {
    return `/api/submissions/${encodeURIComponent(this.id())}/comments`;
  }

  /** Runs a comment request and shows its result without re-reading the list (GitHub's can lag a moment behind). */
  private changeComments(at: CommentTarget, request: Observable<SubmissionComment>, apply: (list: SubmissionComment[], c: SubmissionComment) => SubmissionComment[]): void {
    const id = this.id();
    this.commentBusy.set(at);
    this.commentFailed.set(null);
    request.subscribe({
      next: (c) => {
        this.commentBusy.set(null);
        if (this.id() !== id) return;
        const shown = this.comments.hasValue() ? this.comments.value() : undefined;
        const next = apply(shown ?? [], c);
        if (shown) this.comments.set(next);
        else this.comments.reload();
      },
      error: (e) => {
        this.commentBusy.set(null);
        if (this.id() === id) this.commentFailed.set({ at, message: errorMessage(e) });
      },
    });
  }

  protected act(kind: 'approve' | 'reject' | 'retry'): void {
    const current = this.sub.latest();
    if (!current) return;
    this.busy.set(kind);
    this.actionError.set(null);
    const path = kind === 'retry' ? 'retry-publish' : kind;
    const body = kind === 'retry' ? null : { comment: kind === 'reject' ? this.comment() : '' };
    this.http.post<SubmissionDetail>(`/api/submissions/${current.id}/${path}`, body).subscribe({
      next: (res) => {
        this.sub.set({ ...res, skill_md: current.skill_md });
        this.comment.set('');
        this.rejecting.set(false);
        this.busy.set(null);
      },
      error: (e) => {
        this.actionError.set(errorMessage(e));
        // Refused because of a comment this page has not seen yet? Show it.
        if (kind === 'approve') this.comments.reload();
        this.busy.set(null);
      },
    });
  }
}
