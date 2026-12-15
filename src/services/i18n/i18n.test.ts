import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { defaultLanguagePreferences, LanguageController } from '../languages/controller';
import { formatDueInterval } from '../srs/scheduler';

import { appLocales, createLocaleStore, type AppLocale } from './locale-store';
import messages from './messages.json';
import { translate } from './translate';

describe('interface language preference', () => {
  it('defaults to Vietnamese and persists all choices independently of learning sessions', async () => {
    let saved: string | null = null;
    const storage = { read: async () => saved, write: async (value: AppLocale) => { saved = value; } };
    const learning = new LanguageController({ read: async () => defaultLanguagePreferences, write: async () => { throw Error('Learning preference must not be written'); } }, defaultLanguagePreferences);
    const release = learning.protect('SESSION');
    const session = learning.sessionContext('active-session');
    const store = createLocaleStore(storage);
    await store.getState().load();
    expect(store.getState().locale).toBe('vi');
    for (const locale of appLocales) {
      await store.getState().change(locale);
      const reopened = createLocaleStore(storage);
      await reopened.getState().load();
      expect(reopened.getState().locale).toBe(locale);
      expect(learning.sessionContext('active-session')).toEqual(session);
    }
    release();
  });

  it('keeps the visible language on a failed write and permits retry', async () => {
    let fail = true;
    const store = createLocaleStore({ read: async () => 'zh', write: async () => { if (fail) throw Error('Disk full'); } });
    await store.getState().load();
    await store.getState().change('en');
    expect(store.getState()).toMatchObject({ locale: 'zh', error: 'write', saving: false });
    fail = false;
    await store.getState().change('en');
    expect(store.getState()).toMatchObject({ locale: 'en', error: null });
  });

  it('rejects corrupt storage without overwriting it and deduplicates hydration', async () => {
    let reads = 0, writes = 0, resolveRead!: (v: string) => void;
    const store = createLocaleStore({ read: () => { reads++; return new Promise<string>(resolve => { resolveRead = resolve; }); }, write: async () => { writes++; } });
    const first = store.getState().load(), second = store.getState().load();
    await Promise.resolve();
    expect(reads).toBe(1);
    resolveRead('de');
    await Promise.all([first, second]);
    expect(store.getState()).toMatchObject({ locale: 'vi', error: 'read' });
    const retry = store.getState().load();
    await store.getState().change('zh');
    await Promise.resolve();
    resolveRead('en');
    await retry;
    expect(writes).toBe(0);
    expect(store.getState()).toMatchObject({ locale: 'en', ready: true, error: null });
  });

  it('serializes same-frame taps and validates the public write boundary', async () => {
    let writes = 0, finish!: () => void;
    const store = createLocaleStore({ read: async () => null, write: () => { writes++; return new Promise<void>(resolve => { finish = resolve; }); } });
    await store.getState().load();
    const first = store.getState().change('en');
    await store.getState().change('zh');
    expect(writes).toBe(1);
    finish(); await first;
    expect(store.getState().locale).toBe('en');
    await expect(store.getState().change('ar' as AppLocale)).rejects.toThrow('INVALID_APP_LOCALE');
  });
});

const placeholders = (text: string) => [...text.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/gu)].map(match => match[1]).sort();
describe('offline interface catalog', () => {
  it('formats review intervals without changing their duration', () => {
    const now = new Date('2026-11-17T00:00:00Z');
    const due = '2026-11-17T00:30:00Z';
    expect(formatDueInterval(due, now)).toBe('30 phút');
    expect(formatDueInterval(due, now, 'en-US')).toBe('30 minutes');
    expect(formatDueInterval(due, now, 'zh-CN')).toBe('30分钟');
  });
  it('has two nonempty translations and preserves every placeholder', () => {
    for (const [source, row] of Object.entries(messages)) {
      expect(row, source).toHaveLength(2);
      for (const message of row) {
        expect(message.trim(), source).not.toBe('');
        expect(placeholders(message), source).toEqual(placeholders(source));
        expect(message, source).not.toMatch(/\u2581|<unk>|90000\d/u);
      }
    }
  });

  it('covers every explicit UI message and leaves unknown learner strings intact', () => {
    const catalog: Record<string, unknown> = messages;
    const missing = new Set<string>();
    for (const dir of ['src/app', 'src/components', 'src/hooks', 'src/services/languages']) {
      for (const file of readdirSync(resolve(dir), { recursive: true }).filter(file => typeof file === 'string' && file.endsWith('.tsx'))) {
        const source = ts.createSourceFile(String(file), readFileSync(resolve(dir, String(file)), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        const visit = (node: ts.Node) => {
          if (ts.isCallExpression(node) && node.expression.getText(source) === 'tr') {
            const key = node.arguments[0];
            if (key && ts.isStringLiteral(key) && /[\u00c0-\u1ef9\u0110\u0111]/u.test(key.text) && !catalog[key.text]) missing.add(key.text);
          }
          ts.forEachChild(node, visit);
        };
        visit(source);
      }
    }
    expect([...missing]).toEqual([]);
    expect(translate('en', 'Tên bộ từ riêng của tôi')).toBe('Tên bộ từ riêng của tôi');
    expect(translate('vi', '{value1}', { value1: '$& <script>你好</script>' })).toBe('$& <script>你好</script>');
    expect(translate('en', '{value1}', { value1: 1234 })).toBe('1,234');
    expect(translate('vi', '{value1}', { value1: 1234 })).toBe('1.234');
  });
});
