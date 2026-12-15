import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Switch, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { ChineseScreen as Screen } from '@/components/ChineseScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PhotoLibrary, PhotoRound } from '@/components/learning/PhotoTrail';
import { PracticeArt, PracticeObject } from '@/components/learning/PracticeArt';
import { PracticeChoice, PracticeFeedback, PracticeResult, usePracticeStyles } from '@/components/learning/PracticeUI';
import { AnimatedProgressBar } from '@/components/ui/AnimatedProgressBar';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { StudyTransition } from '@/components/ui/StudyTransition';
import { speakChinese, stopChineseSpeech } from '@/services/audio/chinese-speech';
import { playFeedback } from '@/services/feedback/feedback-service';
import { useTranslate } from '@/services/i18n/use-translate';
import { practiceScenes, type PracticeScene, type SceneWord } from '@/services/learning/interactive-content';
import type { PhotoTopic } from '@/services/learning/photo-topics';
import { useAppStore } from '@/stores/app-store';
import { useTheme } from '@/theme/ThemeProvider';

export default function InteractiveScenes() {
  const tr = useTranslate();
  const s = usePracticeStyles(), t = useTheme();
  const [scene, setScene] = useState<PracticeScene | null>(null);
  const [topic, setTopic] = useState<PhotoTopic | null>(null);
  return <Screen key={topic?.id ?? scene?.id ?? 'library'} title={tr("Tiếng Trung quanh mình")} hideHeader>
    {topic ? <PhotoRound key={topic.id} topic={topic} onExit={() => setTopic(null)} /> : scene ? <SceneExplorer key={scene.id} scene={scene} onBack={() => setScene(null)} /> : <>
      <PhotoLibrary onPlay={setTopic} />
      <Text style={s.heading}>{tr("Luyện hội thoại theo cảnh")}</Text>
      {practiceScenes.map(item => <MotionPressable key={item.id} accessibilityLabel={tr("Khám phá {value1}", { value1: tr(item.title) })} onPress={() => setScene(item)} style={[s.row, { paddingVertical: 12, borderBottomWidth: 1, borderColor: t.border }]}>
        <View style={{ flex: 1, gap: 3 }}><Text style={s.heading}>{tr(item.title)}</Text><Text style={s.meta}>{tr(item.subtitle)}</Text></View><Ionicons name="chevron-forward" size={22} color={t.primaryText} />
      </MotionPressable>)}
    </>}
  </Screen>;
}

function SceneExplorer({ scene, onBack }: { scene: PracticeScene; onBack: () => void }) {
  const tr = useTranslate();
  const s = usePracticeStyles(), t = useTheme(), settings = useAppStore(state => state.settings);
  const [word, setWord] = useState<SceneWord>(scene.words[0]!);
  const [seen, setSeen] = useState<string[]>([]);
  const [mode, setMode] = useState<'explore' | 'dialogue'>('explore');
  const [autoSound, setAutoSound] = useState(true), [speechError, setSpeechError] = useState('');
  const [turn, setTurn] = useState(0), [choice, setChoice] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const lock = useRef(false), nextLock = useRef(false), speechRequest = useRef(0);
  useEffect(() => { nextLock.current = false; }, [turn]);
  const soundOn = settings?.soundEnabled ?? true;
  const stop = useCallback(() => { speechRequest.current++; void stopChineseSpeech().catch(() => undefined); }, []);
  useFocusEffect(useCallback(() => stop, [stop]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') stop(); });
    return () => sub.remove();
  }, [stop]);
  useEffect(() => { if (!soundOn || !autoSound) stop(); }, [autoSound, soundOn, stop]);
  const explore = (item: SceneWord) => {
    setWord(item); setSeen(old => old.includes(item.id) ? old : [...old, item.id]); setSpeechError('');
    if (!soundOn || !autoSound) return;
    const request = ++speechRequest.current;
    void speakChinese(item.hanzi, { rate: settings?.speechRate ?? 0.82, onError: () => { if (request === speechRequest.current) setSpeechError('Chưa phát được giọng đọc. Bạn có thể thử lại bằng nút loa.'); } }).then(result => {
      if (request === speechRequest.current && !result.ok && result.reason !== 'cancelled') setSpeechError('Chưa có giọng tiếng Trung. Hãy cài giọng đọc máy trong cài đặt thiết bị.');
    }).catch(() => { if (request === speechRequest.current) setSpeechError('Chưa phát được giọng đọc. Bạn vẫn có thể đọc pinyin và tiếp tục.'); });
  };
  const reset = () => { lock.current = false; nextLock.current = false; setTurn(0); setChoice(null); setResults([]); };
  if (turn >= scene.dialogue.length) return <PracticeResult scene={scene.id} correct={results.filter(Boolean).length} total={results.length} onRestart={reset} />;
  const line = scene.dialogue[turn]!;
  return <>
    <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}><View style={{ flex: 1 }}><Text style={s.title}>{scene.title}</Text><Text style={s.meta}>{scene.subtitle}</Text></View><PrimaryButton label={tr("Đổi khung cảnh")} variant="ghost" onPress={() => { stop(); onBack(); }} /></View>
    <PrimaryButton label={tr("Thử nhiệm vụ giao đồ trong cảnh")} variant="secondary" onPress={() => { stop(); router.push({ pathname: '/practice/missions', params: { scene: scene.id } }); }} />
    <View accessibilityRole="tablist" style={s.row}>{(['explore', 'dialogue'] as const).map(key => <MotionPressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} onPress={() => { stop(); setMode(key); }} style={[s.chip, { flex: 1, backgroundColor: mode === key ? t.primarySoft : t.surface, borderColor: mode === key ? t.primary : t.border }]}><Text style={[s.copy, { textAlign: 'center', color: t.primaryText, fontWeight: '700' }]}>{key === 'explore' ? tr("Khám phá đồ vật") : tr("Thử hội thoại")}</Text></MotionPressable>)}</View>
    {mode === 'explore' ? <>
      <Text style={s.meta}>{tr("Chạm để nghe · đã khám phá {value1}/{value2}", { value1: seen.length, value2: scene.words.length })}</Text>
      <View style={{ height: 140, borderRadius: 16, overflow: 'hidden' }}><PracticeArt scene={scene.id} /></View>
      <View style={s.wrap}>{scene.words.map(item => <MotionPressable key={item.id} haptic accessibilityLabel={tr(item.meaning)} accessibilityState={{ selected: item.id === word.id }} onPress={() => explore(item)} style={[s.chip, s.row, { backgroundColor: seen.includes(item.id) ? t.primarySoft : t.surface }]}>
        <PracticeObject id={item.id} /><Text style={s.copy}>{item.hanzi}</Text>{seen.includes(item.id) && <Ionicons name="checkmark" size={16} color={t.primaryText} />}
      </MotionPressable>)}</View>
      <StudyTransition turnKey={word.id} effect="reveal"><View style={s.panel}>
        <View style={s.row}><View style={{ flex: 1 }}><Text selectable style={s.chinese}>{word.hanzi}</Text><Text style={s.pinyin}>{word.pinyin}</Text><Text style={s.copy}>{word.meaning}</Text></View><AudioButton text={word.hanzi} /></View>
        <View style={{ height: 1, backgroundColor: t.border }} /><Text selectable style={[s.chinese, { fontSize: 21, lineHeight: 32 }]}>{word.sentence}</Text><Text style={s.pinyin}>{word.sentencePinyin}</Text><Text style={s.copy}>{word.translation}</Text>
        <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.meta}>{tr("Nghe cả câu · giọng đọc máy")}</Text><AudioButton text={word.sentence} size={20} /></View>
      </View></StudyTransition>
      <View style={s.row}><Switch accessibilityLabel={tr("Tự phát âm khi chạm đồ vật")} value={autoSound && soundOn} disabled={!soundOn} onValueChange={setAutoSound} trackColor={{ true: t.primary }} /><Text style={[s.copy, { flex: 1 }]}>{soundOn ? tr("Tự phát âm khi chạm") : tr("Âm thanh đang tắt trong Cài đặt")}</Text></View>
      {speechError ? <Text accessibilityLiveRegion="polite" style={s.copy}>{tr(speechError)}</Text> : null}
      <PrimaryButton label={tr("Thử hội thoại · {value1}", { value1: scene.mission })} onPress={() => { stop(); setMode('dialogue'); }} />
      <PrimaryButton label={tr("Ghép câu trong khung cảnh này")} variant="secondary" onPress={() => { stop(); router.push({ pathname: '/practice/sentences', params: { scene: scene.id } }); }} />
    </> : <>
      <Text style={s.meta}>{tr("{value1} · Lượt {value2}/{value3}", { value1: scene.mission, value2: turn + 1, value3: scene.dialogue.length })}</Text>
      <AnimatedProgressBar progress={turn / scene.dialogue.length} color={t.primary} trackColor={t.border} accessibilityLabel={tr("Hội thoại: lượt {value1} trên {value2}", { value1: turn + 1, value2: scene.dialogue.length })} />
      <StudyTransition turnKey={`turn-${turn}`}><View style={s.panel}><Text style={s.meta}>{tr("NGƯỜI ĐỐI THOẠI")}</Text><View style={s.row}><Text selectable style={[s.chinese, { flex: 1 }]}>{line.prompt}</Text><AudioButton text={line.prompt} /></View><Text style={s.pinyin}>{line.pinyin}</Text><Text style={s.copy}>{line.meaning}</Text></View></StudyTransition>
      <Text style={s.heading}>{tr("Bạn sẽ trả lời thế nào?")}</Text>
      <View style={{ gap: 10 }}>{line.choices.map((text, i) => <PracticeChoice key={`${turn}-${i}`} label={text} selected={choice === i} disabled={choice !== null} correct={choice !== null && i === line.answer} prefix={String.fromCharCode(65 + i)} onPress={() => {
        if (lock.current) return; lock.current = true; setChoice(i); setResults(old => [...old, i === line.answer]); void playFeedback(i === line.answer ? 'success' : 'error', settings ?? {});
      }} />)}</View>
      {choice !== null ? <><PracticeFeedback correct={choice === line.answer} explanation={line.explanation} chinese={line.choices[line.answer]} turnKey={`${turn}-${choice}`} /><PrimaryButton label={turn === scene.dialogue.length - 1 ? tr("Xem kết quả hội thoại") : tr("Lượt tiếp theo")} onPress={() => { if (choice === null || nextLock.current) return; nextLock.current = true; stop(); lock.current = false; setChoice(null); setTurn(value => value + 1); }} /></> : null}
    </>}
  </>;
}
