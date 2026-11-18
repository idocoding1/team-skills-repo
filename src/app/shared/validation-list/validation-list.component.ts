import { Component, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { ValidationCheck } from '../../core/models';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-validation-list',
  imports: [IconComponent],
  templateUrl: './validation-list.component.html',
})
export class ValidationListComponent {
  private readonly i18n = inject(I18nService);
  readonly checks = input.required<ValidationCheck[]>();
  /** Passes and generic warnings are translated; failures keep the server's specific details. */
  protected text(c: ValidationCheck): string {
    if (c.level === 'fail') return c.message;
    return this.i18n.ts(c.message, c.level === 'pass' || c.id === 'description.quality' ? c.id : undefined);
  }
}
