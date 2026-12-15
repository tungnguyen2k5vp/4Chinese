import { useCallback } from 'react';
import { useStore } from 'zustand';

import { createLocaleStore, intlLocales } from './locale-store';
import { localeStorage } from './storage';
import { translate, type MessageValues } from './translate';

export const appLocaleStore = createLocaleStore(localeStorage);
export function useTranslate() {
  const locale = useStore(appLocaleStore, state => state.locale);
  return useCallback((source: string, values?: MessageValues) => translate(locale, source, values), [locale]);
}
/** For native dialogs at the moment they are opened, not for storing translated learner data. */
export const translateNow = (source: string, values?: MessageValues) => translate(appLocaleStore.getState().locale, source, values);
export const getIntlLocale = () => intlLocales[appLocaleStore.getState().locale];
export function useIntlLocale() {
  return intlLocales[useStore(appLocaleStore, state => state.locale)];
}
