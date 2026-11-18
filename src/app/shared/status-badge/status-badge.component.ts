import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { SubmissionStatus } from '../../core/models';
import { IconComponent, IconName } from '../icon/icon.component';

type StatusKey = SubmissionStatus | 'approved_catalog';

const STATUS: Record<StatusKey, { cls: string; icon: IconName }> = {
  pending: { cls: 'badge-warning', icon: 'clock' },
  approved: { cls: 'badge-info', icon: 'circle-dot' },
  published: { cls: 'badge-success', icon: 'check-circle' },
  rejected: { cls: 'badge-destructive', icon: 'x-circle' },
  publish_failed: { cls: 'badge-destructive', icon: 'alert-triangle' },
  integrity_failed: { cls: 'badge-destructive', icon: 'alert-triangle' },
  approved_catalog: { cls: 'badge-success', icon: 'check-circle' },
};

@Component({
  selector: 'app-status-badge',
  imports: [IconComponent],
  templateUrl: './status-badge.component.html',
})
export class StatusBadgeComponent {
  protected readonly i18n = inject(I18nService);
  readonly status = input.required<StatusKey>();
  protected readonly meta = computed(() => STATUS[this.status()] ?? { cls: 'badge-secondary', icon: 'circle-dot' as IconName });
}
