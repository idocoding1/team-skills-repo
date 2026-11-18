import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-hash',
  templateUrl: './hash.component.html',
})
export class HashComponent {
  readonly value = input<string | null | undefined>();
  readonly n = input(12);
  protected readonly short = computed(() => (this.value() ?? '').replace(/^sha256:/, '').slice(0, this.n()));
}
