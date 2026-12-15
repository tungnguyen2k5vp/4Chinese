import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useStore } from 'zustand';

import { appLocaleStore } from './use-translate';

export function LocaleHydrator() {
  const locale = useStore(appLocaleStore, state => state.locale);
  useEffect(() => { if (!appLocaleStore.getState().ready) void appLocaleStore.getState().load(); }, []);
  useEffect(() => { if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale; }, [locale]);
  return null;
}
