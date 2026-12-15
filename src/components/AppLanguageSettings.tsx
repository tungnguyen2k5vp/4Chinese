import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useStore } from 'zustand';

import { appLocales, localeNames } from '@/services/i18n/locale-store';
import { appLocaleStore, useTranslate } from '@/services/i18n/use-translate';
import { useTheme } from '@/theme/ThemeProvider';

export function AppLanguageSettings() {
  const theme = useTheme(), tr = useTranslate(), preference = useStore(appLocaleStore);
  const [changed, setChanged] = useState(false);
  return <View style={{ gap: 12, paddingVertical: 8 }}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Ionicons name="language-outline" size={23} color={theme.primaryText} /><Text accessibilityRole="header" style={{ flex: 1, fontSize: 18, lineHeight: 26, fontWeight: '800', color: theme.textPrimary }}>{tr('Ngôn ngữ ứng dụng')}</Text></View>
    <Text style={{ color: theme.textSecondary, fontSize: 14, lineHeight: 21 }}>{tr('Đổi ngôn ngữ cho menu, nút và thông báo của ứng dụng.')}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={tr('Ngôn ngữ ứng dụng')} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 16, overflow: 'hidden' }}>
      {appLocales.map((locale, index) => {
        const selected = locale === preference.locale;
        return <Pressable key={locale} accessibilityRole="radio" accessibilityLabel={localeNames[locale]} aria-checked={selected} aria-disabled={!preference.ready || preference.saving} accessibilityState={{ checked: selected, disabled: !preference.ready || preference.saving }} disabled={!preference.ready || preference.saving} onPress={() => {
          if (selected && !preference.error) return;
          setChanged(true); void preference.change(locale);
        }} style={({ pressed }) => ({ minHeight: 56, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: selected ? theme.primarySoft : theme.surface, borderTopWidth: index ? 1 : 0, borderTopColor: theme.border, opacity: pressed || preference.saving ? 0.65 : 1 })}>
          <Text style={{ flex: 1, color: theme.textPrimary, fontSize: 16, lineHeight: 24, fontWeight: selected ? '700' : '500' }}>{localeNames[locale]}</Text>
          <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={selected ? theme.primaryText : theme.textMuted} />
        </Pressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 20, color: preference.error ? theme.error : theme.textMuted }}>{tr(preference.error === 'read' ? 'Chưa đọc được ngôn ngữ đã lưu. Hãy thử lại.' : preference.error === 'write' ? 'Chưa lưu được ngôn ngữ. Lựa chọn trước vẫn được giữ; hãy thử lại.' : !preference.ready ? 'Đang đọc lựa chọn…' : preference.saving ? 'Đang lưu lựa chọn…' : changed ? 'Đã đổi ngôn ngữ ứng dụng.' : 'Áp dụng ngay, không cần mở lại app.')}</Text>
    {preference.error === 'read' ? <Pressable accessibilityRole="button" onPress={() => { void preference.load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: theme.primaryText, fontWeight: '700' }}>{tr('Thử lại')}</Text></Pressable> : null}
  </View>;
}
