import { createStore } from 'zustand/vanilla';

export type AppLocale = 'vi' | 'en' | 'zh';
export const appLocales = ['vi', 'en', 'zh'] as const;
export const localeNames: Record<AppLocale, string> = { vi: 'Tiếng Việt', en: 'English', zh: '中文（简体）' };
export const intlLocales: Record<AppLocale, string> = { vi: 'vi-VN', en: 'en-US', zh: 'zh-CN' };
export const isAppLocale = (value: unknown): value is AppLocale => appLocales.some(locale => locale === value);
export interface LocaleStorage { read(): Promise<string | null>; write(value: AppLocale): Promise<void> }

/** A UI preference only; never touches learning-language/session state or learner databases. */
export function createLocaleStore(storage: LocaleStorage) {
  let pending: Promise<void> | null = null;
  return createStore<{
    locale: AppLocale; ready: boolean; saving: boolean; error: 'read' | 'write' | null;
    load(): Promise<void>; change(locale: AppLocale): Promise<void>;
  }>((set, get) => ({
    locale: 'vi', ready: false, saving: false, error: null,
    load: () => {
      if (pending) return pending;
      if (get().saving) return Promise.resolve();
      set({ ready: false, error: null });
      return pending = Promise.resolve().then(() => storage.read()).then(value => {
        if (value !== null && !isAppLocale(value)) throw new Error('INVALID_APP_LOCALE');
        set({ locale: value ?? 'vi', ready: true, error: null });
      }).catch(() => { set({ ready: true, error: 'read' }); }).finally(() => { pending = null; });
    },
    change: async locale => {
      if (!isAppLocale(locale)) throw new Error('INVALID_APP_LOCALE');
      if (!get().ready || get().saving || (get().locale === locale && !get().error)) return;
      set({ saving: true, error: null });
      try { await storage.write(locale); set({ locale }); }
      catch { set({ error: 'write' }); }
      finally { set({ saving: false }); }
    },
  }));
}
