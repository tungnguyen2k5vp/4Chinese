import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Image, Linking, Text, useWindowDimensions, View } from 'react-native';

import { PracticeChoice, PracticeRoundHeader, usePracticeStyles } from './PracticeUI';

import { AudioButton } from '@/components/AudioButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Disclosure } from '@/components/chinese/Disclosure';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { StudyTransition } from '@/components/ui/StudyTransition';
import { playFeedback } from '@/services/feedback/feedback-service';
import { useTranslate } from '@/services/i18n/use-translate';
import { shuffled } from '@/services/learning/interactive-content';
import { photoTopics, type PhotoTopic } from '@/services/learning/photo-topics';
import { useAppStore } from '@/stores/app-store';
import { useTheme } from '@/theme/ThemeProvider';

type Card = PhotoTopic['cards'][number];

export function PhotoLibrary({ onPlay }: { onPlay: (topic: PhotoTopic) => void }) {
  const s = usePracticeStyles(), t = useTheme(), tr = useTranslate();
  const wide = useWindowDimensions().width >= 760;
  return <>
    <Text accessibilityRole="header" style={s.title}>{tr('Đoán chữ qua ảnh')}</Text>
    <Text style={s.copy}>{tr('Chọn một chủ đề. Nhìn bốn bức ảnh và tìm từ tiếng Trung tương ứng.')}</Text>
    <View style={s.wrap}>{photoTopics.map(topic => <MotionPressable key={topic.id} onPress={() => onPlay(topic)} accessibilityLabel={tr('Chơi chủ đề {topic}', { topic: tr(topic.title) })}
      style={{ flexBasis: wide ? '23%' : '47%', flexGrow: 1, overflow: 'hidden', borderRadius: 14, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1 }}>
      <Image accessible={false} source={topic.cards[0].image} style={{ width: '100%', height: wide ? 150 : 112 }} />
      <View style={{ padding: 12, gap: 3 }}><Text style={s.heading}>{tr(topic.title)}</Text><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.pinyin}>{topic.hanzi}</Text><Ionicons name="play-circle" size={23} color={t.primaryText} /></View></View>
    </MotionPressable>)}</View>
  </>;
}

export function PhotoRound({ topic, onExit }: { topic: PhotoTopic; onExit: () => void }) {
  const tr = useTranslate(), s = usePracticeStyles(), t = useTheme();
  const settings = useAppStore(state => state.settings);
  const makeRound = (cards: readonly Card[]) => shuffled(cards).map(card => ({ card, options: shuffled<Card>(topic.cards) }));
  const [round, setRound] = useState(() => makeRound(topic.cards));
  const [index, setIndex] = useState(0), [choice, setChoice] = useState<Card | null>(null), [missed, setMissed] = useState<Card[]>([]);
  const [linkError, setLinkError] = useState(false);
  const locked = useRef(false);
  const restart = (cards: readonly Card[]) => { setRound(makeRound(cards)); setIndex(0); setChoice(null); setMissed([]); setLinkError(false); locked.current = false; };
  const current = round[index];
  if (!current) return <>
    <Ionicons name="trophy-outline" size={48} color={t.primaryText} />
    <Text accessibilityRole="header" style={s.title}>{tr(topic.title)} · {round.length - missed.length}/{round.length}</Text>
    <Text style={s.copy}>{tr('Số ảnh nhận ra ngay lần đầu.')}</Text>
    <View style={s.wrap}>{round.map(({ card }) => <View key={card.hanzi} style={{ flexGrow: 1, flexBasis: '46%', gap: 4 }}>
      <Image accessible={false} source={card.image} style={{ width: '100%', height: 96, borderRadius: 12 }} />
      <View style={s.row}><Ionicons name={missed.includes(card) ? 'refresh-circle-outline' : 'checkmark-circle'} color={missed.includes(card) ? t.warning : t.success} size={18} /><Text style={s.heading}>{card.hanzi}</Text></View>
    </View>)}</View>
    {missed.length > 0 && <PrimaryButton label={tr('Chơi lại ảnh sai')} onPress={() => restart(missed)} />}
    <PrimaryButton label={tr('Chơi lại một lượt')} variant="secondary" onPress={() => restart(topic.cards)} /><PrimaryButton label={tr('Đổi chủ đề')} variant="ghost" onPress={onExit} />
  </>;
  const { card, options } = current;
  const open = (url: string) => { void Linking.openURL(url).catch(() => setLinkError(true)); };
  return <>
    <PracticeRoundHeader title={topic.title} current={index + 1} total={round.length} onExit={onExit} />
    <StudyTransition turnKey={card.hanzi} effect="reveal"><Image accessibilityLabel={tr(card.hint)} source={card.image} resizeMode="contain" style={{ width: '100%', height: 244, borderRadius: 16, backgroundColor: t.surface }} /></StudyTransition>
    <Text style={s.heading}>{tr('Ảnh này gợi đến từ nào?')}</Text>
    <Disclosure key={card.hanzi} title={tr('Gợi ý bằng lời')}><Text style={s.copy}>{tr(card.hint)}</Text></Disclosure>
    <View style={s.wrap}>{options.map(option => <View key={option.hanzi} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <PracticeChoice label={option.hanzi} selected={choice === option} correct={!!choice && option === card} disabled={!!choice} onPress={() => {
        if (locked.current) return;
        locked.current = true; setChoice(option);
        if (option !== card) setMissed(old => [...old, card]);
        void playFeedback(option === card ? 'success' : 'error', settings ?? {});
      }} />
    </View>)}</View>
    {choice && <StudyTransition turnKey={card.hanzi} animateOnMount effect={choice === card ? 'success' : 'reveal'}>
      <View style={[s.row, { paddingVertical: 8 }]}><View style={{ flex: 1 }}><Text accessibilityLiveRegion="polite" style={s.heading}>{choice === card ? tr('Chính xác!') : tr('Đáp án đúng')} · {card.hanzi}</Text><Text style={s.pinyin}>{card.pinyin} · {tr(card.meaning)}</Text></View><AudioButton text={card.hanzi} /></View>
      <PrimaryButton label={tr(index + 1 === round.length ? 'Xem kết quả' : 'Ảnh tiếp theo')} onPress={() => { if (!locked.current) return; locked.current = false; setChoice(null); setIndex(index + 1); setLinkError(false); }} />
    </StudyTransition>}
    <Disclosure key={card.source} title={tr('Nguồn ảnh')}><Text selectable style={s.meta}>{card.title} · {card.author} · {card.license}</Text><Text style={s.meta}>{tr('Ảnh được thu nhỏ và chuyển sang WebP.')}</Text>
      <PrimaryButton label={tr('Xem ảnh gốc')} variant="ghost" onPress={() => open(card.source)} /><PrimaryButton label={tr('Giấy phép ảnh')} variant="ghost" onPress={() => open(card.licenseUrl)} />
      {linkError && <Text accessibilityRole="alert" style={s.meta}>{card.source}{'\n'}{card.licenseUrl}</Text>}
    </Disclosure>
  </>;
}
