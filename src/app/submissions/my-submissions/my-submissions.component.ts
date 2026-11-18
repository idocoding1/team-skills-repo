import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { apiResource, errorMessage } from '../../core/api';
import { I18nService } from '../../core/i18n.service';
import { Submission } from '../../core/models';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { SubmissionTableComponent } from '../submission-table/submission-table.component';

@Component({
  selector: 'app-my-submissions',
  imports: [RouterLink, IconComponent, PageHeaderComponent, ErrorBoxComponent, SubmissionTableComponent],
  templateUrl: './my-submissions.component.html',
})
export class MySubmissionsComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly subs = apiResource<Submission[]>(() => '/api/submissions?scope=mine');
  protected readonly error = computed(() => (this.subs.error() ? errorMessage(this.subs.error()) : null));
}
