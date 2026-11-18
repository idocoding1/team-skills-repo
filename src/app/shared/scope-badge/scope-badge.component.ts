import { Component, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../icon/icon.component';

/** "Global" or the project name, so the two kinds of skills are told apart at a glance. */
@Component({
  selector: 'app-scope-badge',
  imports: [IconComponent],
  host: { class: 'contents' },
  templateUrl: './scope-badge.component.html',
})
export class ScopeBadgeComponent {
  protected readonly i18n = inject(I18nService);
  readonly scope = input.required<'global' | 'project'>();
  readonly project = input<string | null>(null);
}
