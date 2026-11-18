import { Component, computed, inject, signal } from '@angular/core';
import { apiResource, errorMessage } from '../../core/api';
import { I18nService } from '../../core/i18n.service';
import { Submission } from '../../core/models';
import { RoleService } from '../../core/role.service';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { TabsComponent } from '../../shared/tabs/tabs.component';
import { SubmissionTableComponent } from '../../submissions/submission-table/submission-table.component';

@Component({
  selector: 'app-approvals',
  imports: [IconComponent, PageHeaderComponent, ErrorBoxComponent, SubmissionTableComponent, TabsComponent],
  templateUrl: './approvals.component.html',
})
export class ApprovalsComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly role = inject(RoleService);
  protected readonly tab = signal('pending');
  protected readonly pending = apiResource<Submission[]>(() => (this.role.isLead() ? '/api/approvals/pending' : undefined));
  protected readonly all = apiResource<Submission[]>(() =>
    this.role.isLead() && this.tab() === 'all' ? '/api/submissions?scope=all' : undefined,
  );
  protected readonly error = computed(() => (this.pending.error() ? errorMessage(this.pending.error()) : null));
  protected readonly tabs = computed(() => [
    { id: 'pending', label: this.i18n.t('appr.queue', { n: this.pending.latest()?.length ?? '…' }) },
    { id: 'all', label: this.i18n.t('appr.all') },
  ]);
}
