import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { needsResolving, toThreads } from '../../core/comment-threads';
import { I18nService } from '../../core/i18n.service';
import { SubmissionComment } from '../../core/models';
import { RoleService, shortName } from '../../core/role.service';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { MarkdownComponent } from '../../shared/markdown/markdown.component';

/** Where a draft, a request or an error belongs: a thread (its first comment's id) or the new-comment box. */
export type CommentTarget = number | 'new';

/**
 * The discussion on a submission's pull request, as threads that are resolved like in Bitbucket or
 * Azure DevOps. The parent loads and sends comments and holds the drafts, so switching tabs does
 * not lose what was typed.
 */
@Component({
  selector: 'app-submission-comments',
  imports: [NgTemplateOutlet, ErrorBoxComponent, IconComponent, MarkdownComponent],
  templateUrl: './submission-comments.component.html',
})
export class SubmissionCommentsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly role = inject(RoleService);
  /** Undefined while loading. */
  readonly comments = input<SubmissionComment[]>();
  readonly loadError = input<string | null>(null);
  /** The last failed action, and where to show it. */
  readonly failed = input<{ at: CommentTarget; message: string } | null>(null);
  /** Where a request is running. */
  readonly busy = input<CommentTarget | null>(null);
  readonly drafts = model<Partial<Record<CommentTarget, string>>>({});
  readonly send = output<CommentTarget>();
  readonly resolve = output<{ id: number; resolved: boolean }>();

  protected readonly threads = computed(() => {
    const list = this.comments();
    return list && toThreads(list);
  });
  /** Resolved threads are folded; these were opened by hand. */
  protected readonly expanded = signal<ReadonlySet<number>>(new Set());
  protected readonly replying = signal<number | null>(null);
  protected readonly short = shortName;
  protected readonly isOpen = needsResolving;

  /** The API enforces this too. */
  protected canResolve(root: SubmissionComment): boolean {
    return !root.bot && (this.role.isLead() || root.author.username.toLowerCase() === this.role.username()?.toLowerCase());
  }

  protected toggle(id: number): void {
    const next = new Set(this.expanded());
    if (!next.delete(id)) next.add(id);
    this.expanded.set(next);
  }

  protected draft(at: CommentTarget): string {
    return this.drafts()[at] ?? '';
  }

  protected write(at: CommentTarget, text: string): void {
    this.drafts.set({ ...this.drafts(), [at]: text });
  }

  protected canSend(at: CommentTarget): boolean {
    return this.busy() === null && !!this.draft(at).trim();
  }

  protected submit(at: CommentTarget): void {
    if (!this.canSend(at)) return;
    this.replying.set(null); // the box stays while its draft does: until the reply is posted
    this.send.emit(at);
  }

  /** The reply box stays while there is unsent text in it (e.g. after a failure or a tab switch). */
  protected showReply(id: number): boolean {
    return this.replying() === id || !!this.draft(id);
  }

  protected cancelReply(id: number): void {
    this.write(id, '');
    this.replying.set(null);
  }
}
