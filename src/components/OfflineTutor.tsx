import { router, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { AudioButton } from './AudioButton';
import { PrimaryButton } from './PrimaryButton';

import { searchAllContent, type UnifiedSearchResult } from '@/db/unified-search';
import { findTutorNote, type TutorNote } from '@/services/ai/offline-tutor';
import { useTranslate } from '@/services/i18n/use-translate';
import { useTheme } from '@/theme/ThemeProvider';

export function OfflineTutor({ initial = '' }: { initial?: string }) {
  const tr = useTranslate(), t = useTheme(), db = useSQLiteContext();
  const [draft, setDraft] = useState(initial), [busy, setBusy] = useState(false);
  const [note, setNote] = useState<TutorNote | null>(null), [links, setLinks] = useState<UnifiedSearchResult[]>([]), [notice, setNotice] = useState('');
  const ticket = useRef(0);
  const lookup = async (text: string) => {
    const input = text.trim(); if (!input) return;
    const id = ++ticket.current;
    setDraft(input); setLinks([]); setNotice('');
    const note = findTutorNote(input); setNote(note); setBusy(!note);
    if (note) return;
    try {
      const hanzi = input.match(/\p{Script=Han}+/gu);
      const rows = await searchAllContent(db, hanzi?.join(' ') ?? input);
      if (id !== ticket.current) return;
      setLinks(rows.slice(0, 5)); if (!rows.length) setNotice('Chưa tìm thấy. Hãy nhập riêng từ hoặc mẫu câu muốn tra.');
    } catch { if (id === ticket.current) setNotice('Chưa đọc được học liệu. Bạn có thể thử lại.'); }
    finally { if (id === ticket.current) setBusy(false); }
  };
  return <View style={{ gap: 10, width: '100%', maxWidth: 720 }}>
    <Text accessibilityRole="header" style={{ fontSize: 22, color: t.textPrimary, fontWeight: '800' }}>{tr('Hỏi từ học liệu trên máy')}</Text>
    <Text style={{ color: t.textSecondary }}>{tr('Tra từ, xem câu mẫu hoặc so sánh hai từ trong học liệu 4Chinese.')}</Text>
    <TextInput accessibilityLabel={tr('Từ hoặc mẫu câu muốn tra')} placeholder={tr('Ví dụ: 再 và 又 khác nhau thế nào?')} placeholderTextColor={t.textMuted} maxLength={200}
      value={draft} onChangeText={value => { ticket.current++; setBusy(false); setNote(null); setLinks([]); setNotice(''); setDraft(value); }}
      returnKeyType="search" onSubmitEditing={() => void lookup(draft)} style={{ color: t.textPrimary, borderColor: t.border, backgroundColor: t.surface, borderWidth: 1, minHeight: 48, padding: 12, borderRadius: 12 }} />
    <PrimaryButton label={tr('Tra trong học liệu')} disabled={!draft.trim() || busy} loading={busy} onPress={() => void lookup(draft)} />
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{['再 / 又', '咖啡', '吗'].map(q => <PrimaryButton key={q} variant="ghost" label={q} onPress={() => void lookup(q)} />)}</View>
    {note && <View accessibilityLiveRegion="polite" style={{ gap: 8, padding: 16, borderRadius: 14, backgroundColor: t.primarySoft }}>
      <Text selectable style={{ fontWeight: '700', fontSize: 19, color: t.textPrimary }}>{note.title}</Text><Text selectable style={{ color: t.textPrimary, lineHeight: 23 }}>{note.detail}</Text>
      {note.example && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text selectable style={{ flex: 1, fontSize: 19, color: t.textPrimary }}>{note.example}</Text><AudioButton text={note.example} /></View>}
      {note.translation && <Text selectable style={{ color: t.textSecondary }}>{note.translation}</Text>}
    </View>}
    {links.map(item => <PrimaryButton key={item.kind + item.id} label={item.title + ' · ' + item.subtitle} variant="secondary" onPress={() => router.push({ pathname: item.pathname, params: item.params } as Href)} />)}
    {notice && <Text accessibilityLiveRegion="polite" style={{ color: t.textSecondary }}>{tr(notice)}</Text>}
  </View>;
}
