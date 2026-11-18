import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { apiResource, errorMessage } from '../core/api';
import { I18nService } from '../core/i18n.service';
import { Project, SkillSummary } from '../core/models';
import { ErrorBoxComponent } from '../shared/error-box/error-box.component';
import { IconComponent } from '../shared/icon/icon.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';

/** The team's projects (customer accounts) with their skill counts. */
@Component({
  selector: 'app-projects',
  imports: [RouterLink, IconComponent, PageHeaderComponent, ErrorBoxComponent],
  templateUrl: './projects.component.html',
})
export class ProjectsComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly projects = apiResource<Project[]>(() => '/api/projects');
  protected readonly globalSkills = apiResource<SkillSummary[]>(() => '/api/skills?scope=global');
  protected readonly error = computed(() => (this.projects.error() ? errorMessage(this.projects.error()) : null));

  protected initials(name: string): string {
    return name.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }
}
