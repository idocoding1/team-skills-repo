import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { contentDir, I18nService } from '../../core/i18n.service';
import { SkillSummary } from '../../core/models';
import { ClientBadgesComponent } from '../../shared/client-badges/client-badges.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { ScopeBadgeComponent } from '../../shared/scope-badge/scope-badge.component';
import { StatusBadgeComponent } from '../../shared/status-badge/status-badge.component';

@Component({
  selector: 'app-skill-card',
  imports: [RouterLink, IconComponent, StatusBadgeComponent, ClientBadgesComponent, ScopeBadgeComponent],
  templateUrl: './skill-card.component.html',
})
export class SkillCardComponent {
  readonly skill = input.required<SkillSummary>();
  protected readonly dir = contentDir;
  protected readonly i18n = inject(I18nService);
}
