import { Component, inject } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { RoleService, shortName } from '../../core/role.service';
import { session } from '../../core/session';
import { IconComponent } from '../../shared/icon/icon.component';

@Component({
  selector: 'app-role-switcher',
  imports: [IconComponent],
  templateUrl: './role-switcher.component.html',
})
export class RoleSwitcherComponent {
  protected readonly role = inject(RoleService);
  protected readonly i18n = inject(I18nService);
  protected readonly short = shortName;

  protected signOut(): void {
    session.signOut();
  }
}
