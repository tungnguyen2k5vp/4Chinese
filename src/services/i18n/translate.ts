import { intlLocales, type AppLocale } from './locale-store';
import messages from './messages.json';

export type MessageValues = Readonly<Record<string, string | number | null | undefined>>;
const catalog: Readonly<Record<string, readonly string[]>> = messages;

/** Explicit UI messages only. Learning content and user-entered strings bypass translation. */
export function translate(locale: AppLocale, source: string, values: MessageValues = {}): string {
  const message = locale === 'vi' ? source : catalog[source]?.[locale === 'en' ? 0 : 1] ?? source;
  return message.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/gu, (token, key: string) => {
    const value = values[key];
    if (!Object.hasOwn(values, key)) return token;
    return typeof value === 'number' ? new Intl.NumberFormat(intlLocales[locale]).format(value) : value ?? '';
  });
}
