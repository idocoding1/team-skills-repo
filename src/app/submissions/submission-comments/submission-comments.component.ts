import { Component, computed, inject, input, model, output } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { SubmissionComment } from '../../core/models';
import { shortName } from '../../core/role.service';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { MarkdownComponent } from '../../shared/markdown/markdown.component';

/**
 * The discussion on a submission's pull request, and a box to add to it. The parent loads and
 * sends comments and holds the draft, so switching tabs does not lose what was typed.
 */
@Component({
  selector: 'app-submission-comments',
  imports: [ErrorBoxComponent, IconComponent, MarkdownComponent],
  templateUrl: './submission-comments.component.html',
})
export class SubmissionCommentsComponent {
  protected readonly i18n = inject(I18nService);
  /** Undefined while loading. */
  readonly comments = input<SubmissionComment[]>();
  readonly loadError = input<string | null>(null);
  readonly sendError = input<string | null>(null);
  readonly sending = input(false);
  readonly draft = model('');
  readonly send = output<void>();
  protected readonly short = shortName;
  protected readonly canSend = computed(() => !this.sending() && !!this.draft().trim());

  protected submit(): void {
    if (this.canSend()) this.send.emit();
  }
}
