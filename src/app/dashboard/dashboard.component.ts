import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SkillCardComponent } from '../catalog/skill-card/skill-card.component';
import { apiResource, errorMessage } from '../core/api';
import { I18nService } from '../core/i18n.service';
import { AuditEvent, SkillSummary, Stats } from '../core/models';
import { RoleService, shortName } from '../core/role.service';
import { ErrorBoxComponent } from '../shared/error-box/error-box.component';
import { IconComponent, IconName } from '../shared/icon/icon.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, IconComponent, PageHeaderComponent, ErrorBoxComponent, SkillCardComponent],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly role = inject(RoleService);
  protected readonly stats = apiResource<Stats>(() => '/api/stats');
  protected readonly skills = apiResource<SkillSummary[]>(() => '/api/skills');
  protected readonly short = shortName;

  protected readonly statsError = computed(() => (this.stats.error() ? errorMessage(this.stats.error()) : null));
  protected readonly roleLabel = computed(() => {
    const u = this.role.user();
    return u ? this.i18n.t('role.' + u.role) : '';
  });
  protected readonly title = computed(() => {
    const u = this.role.user();
    const first = u ? shortName(u.display_name).split(' ')[0] : '';
    return first ? this.i18n.t('dash.welcome', { name: first }) : this.i18n.t('dash.welcomeAnon');
  });
  protected readonly tiles = computed(() => {
    const s = this.stats.latest();
    const lead = this.role.isLead();
    const tiles: { label: string; value: number | undefined; icon: IconName; href: string }[] = [
      { label: this.i18n.t('dash.approvedSkills'), value: s?.published_skills, icon: 'boxes', href: '/skills' },
      // The review queue is a Team Lead concern; employees see their own open submissions instead.
      ...(lead ? [{ label: this.i18n.t('dash.pending'), value: s?.pending_submissions, icon: 'clipboard-check' as IconName, href: '/approvals' }] : []),
      { label: this.i18n.t('dash.myOpen'), value: s?.my_open_submissions, icon: 'file-stack', href: '/submissions' },
      { label: this.i18n.t('dash.categories'), value: s?.categories, icon: 'folder-tree', href: '/skills' },
    ];
    return tiles;
  });
  protected readonly recent = computed(() =>
    [...(this.skills.latest() ?? [])].sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, 3),
  );

  protected action(e: AuditEvent): string {
    const key = `action.${e.action}`;
    const t = this.i18n.t(key);
    return t === key ? e.action : t;
  }
  protected skillOf(e: AuditEvent): string {
    return (e.details['skill'] as string) ?? e.entity_id;
  }
  protected versionOf(e: AuditEvent): string | undefined {
    return e.details['version'] as string | undefined;
  }
  protected commitOf(e: AuditEvent): string | undefined {
    const v = e.details['commit_sha'];
    return typeof v === 'string' ? v : undefined;
  }
}
