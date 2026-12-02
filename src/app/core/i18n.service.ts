import { computed, effect, Service, signal } from '@angular/core';
import { en, he, heServer, MessageKey } from './messages';

export type Locale = 'en' | 'he';

const KEY = 'team-skills-hub.locale';

const DICTS: Record<Locale, Record<MessageKey, string>> = { en, he };

function initialLocale(): Locale {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'en' || stored === 'he') return stored;
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('he') ? 'he' : 'en';
}

@Service()
export class I18nService {
  readonly locale = signal<Locale>(initialLocale());
  readonly dir = computed(() => (this.locale() === 'he' ? 'rtl' : 'ltr'));

  constructor() {
    effect(() => {
      document.documentElement.lang = this.locale();
      document.documentElement.dir = this.dir();
    });
  }

  setLocale(locale: Locale): void {
    try {
      localStorage.setItem(KEY, locale);
    } catch {
      /* ignore */
    }
    this.locale.set(locale);
  }

  /** Translate a key, interpolating `{name}` placeholders. Reads the locale signal, so templates update. */
  t(key: MessageKey | string, vars?: Record<string, string | number>): string {
    const dict = DICTS[this.locale()] as Record<string, string>;
    let s = dict[key] ?? (en as Record<string, string>)[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  }

  /** Plural helper for keys with `_one` / `_other` variants. */
  tn(base: 'explore.count' | 'table.warnings' | 'stars.count', n: number): string {
    return this.t(`${base}_${n === 1 ? 'one' : 'other'}`, { n });
  }

  /** Translate a server-generated message by id or exact text; falls back to the original. */
  ts(message: string, id?: string): string {
    if (this.locale() !== 'he') return message;
    return (id && heServer[id]) || heServer[message] || message;
  }

  date(iso?: string | null): string {
    if (!iso) return '';
    return new Date(iso).toLocaleString(this.locale() === 'he' ? 'he-IL' : undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }
}

/** Direction for user content (skill text, comments): RTL if mostly Hebrew/Arabic letters. */
export function contentDir(text?: string | null): 'rtl' | 'ltr' {
  if (!text) return 'ltr';
  const rtl = (text.match(/[֐-׿؀-ۿ]/g) || []).length;
  const ltr = (text.match(/[A-Za-z]/g) || []).length;
  return rtl > ltr ? 'rtl' : 'ltr';
}
