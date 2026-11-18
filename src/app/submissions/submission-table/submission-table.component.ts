import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { contentDir, I18nService } from '../../core/i18n.service';
import { Submission } from '../../core/models';
import { shortName } from '../../core/role.service';
import { HashComponent } from '../../shared/hash/hash.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';

@Component({
  selector: 'app-submission-table',
  imports: [RouterLink, HashComponent, StatusBadgeComponent],
  templateUrl: './submission-table.component.html',
})
export class SubmissionTableComponent {
  protected readonly i18n = inject(I18nService);
  readonly items = input.required<Submission[]>();
  readonly hrefBase = input.required<string>();
  readonly showSubmitter = input(false);
  protected readonly dir = contentDir;
  protected readonly short = shortName;
  protected warnings(s: Submission): number {
    return s.validation.filter((c) => c.level === 'warn').length;
  }
}
