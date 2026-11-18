import { Component, input } from '@angular/core';

@Component({
  selector: 'app-error-box',
  templateUrl: './error-box.component.html',
})
export class ErrorBoxComponent {
  readonly message = input<string | null | undefined>();
}
