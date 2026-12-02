import { Location } from '@angular/common';
import { Component, computed, effect, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { apiResource, errorMessage, toQuery } from '../../core/api';
import { I18nService } from '../../core/i18n.service';
import { MessageKey } from '../../core/messages';
import { Facets, SkillSummary } from '../../core/models';
import { CLIENT_LABEL } from '../../shared/client-badges/client-badges.component';
import { ErrorBoxComponent } from '../../shared/error-box/error-box.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { SkillCardComponent } from '../skill-card/skill-card.component';

type FilterKey = 'q' | 'scope' | 'project' | 'category' | 'framework' | 'technology' | 'use_case' | 'client';

type Filters = Record<FilterKey, string>;

/** Result order (`sort` in the URL); empty = by name. */
type Sort = '' | 'stars' | 'recent';
const SORTS: { value: Sort; label: MessageKey }[] = [
  { value: '', label: 'explore.sortName' },
  { value: 'stars', label: 'explore.sortStars' },
  { value: 'recent', label: 'explore.sortRecent' },
];

const KEYS: FilterKey[] = ['q', 'scope', 'project', 'category', 'framework', 'technology', 'use_case', 'client'];

const SELECTS: { key: 'project' | 'category' | 'framework' | 'technology' | 'use_case'; label: MessageKey }[] = [
  { key: 'project', label: 'common.project' },
  { key: 'category', label: 'common.category' },
  { key: 'framework', label: 'common.framework' },
  { key: 'technology', label: 'common.technology' },
  { key: 'use_case', label: 'common.useCase' },
];

@Component({
  selector: 'app-explore',
  imports: [IconComponent, PageHeaderComponent, ErrorBoxComponent, SkillCardComponent],
  templateUrl: './explore.component.html',
})
export class ExploreComponent {
  protected readonly i18n = inject(I18nService);
  private readonly location = inject(Location);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly selects = SELECTS;
  protected readonly sorts = SORTS;
  protected readonly clientLabel = CLIENT_LABEL;

  /** Filters reset from the URL on navigation (e.g. the top-bar search), editable locally. */
  protected readonly filters = linkedSignal<Filters>(() => {
    const p = this.params();
    return Object.fromEntries(KEYS.map((k) => [k, p?.get(k) ?? ''])) as Filters;
  });
  /** Not a filter: kept when filters are cleared. */
  protected readonly sort = linkedSignal<Sort>(() => {
    const v = this.params()?.get('sort') ?? '';
    return SORTS.some((s) => s.value === v) ? (v as Sort) : '';
  });
  private readonly debouncedQ = linkedSignal(() => this.filters().q);
  protected readonly active = computed(() => Object.values(this.filters()).some(Boolean));
  private readonly query = computed(() =>
    toQuery({ ...this.filters(), q: this.debouncedQ(), sort: this.sort() }),
  );

  protected readonly skills = apiResource<SkillSummary[]>(() => `/api/skills${this.query()}`);
  protected readonly facets = apiResource<Facets>(() => '/api/facets');
  protected readonly error = computed(() => (this.skills.error() ? errorMessage(this.skills.error()) : null));

  constructor() {
    // Debounce free-text search.
    effect((onCleanup) => {
      const q = this.filters().q;
      const id = setTimeout(() => this.debouncedQ.set(q), 200);
      onCleanup(() => clearTimeout(id));
    });
    // Keep the URL shareable without triggering a router navigation (no reload, no re-init).
    effect(() => this.location.replaceState('/skills', this.query().slice(1)));
  }

  protected set(key: FilterKey, value: string): void {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  protected clear(): void {
    this.filters.set({ q: '', scope: '', project: '', category: '', framework: '', technology: '', use_case: '', client: '' });
    this.debouncedQ.set('');
  }
}
