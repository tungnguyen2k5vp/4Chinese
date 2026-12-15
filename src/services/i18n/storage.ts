import { Platform } from 'react-native';

import type { LocaleStorage } from './locale-store';

const key = '4chinese.interface-language.v1';
export const localeStorage: LocaleStorage = {
  read: () => Platform.OS === 'web'
    ? Promise.resolve().then(() => globalThis.localStorage.getItem(key))
    : import('expo-secure-store').then(storage => storage.getItemAsync(key)),
  write: value => Platform.OS === 'web'
    ? Promise.resolve().then(() => { globalThis.localStorage.setItem(key, value); })
    : import('expo-secure-store').then(storage => storage.setItemAsync(key, value)),
};
