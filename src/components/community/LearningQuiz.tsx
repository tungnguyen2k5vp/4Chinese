import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { SocialInput } from './SocialInput';

import { AudioButton } from '@/components/AudioButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PracticeChoice, PracticeFeedback, usePracticeStyles } from '@/components/learning/PracticeUI';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { encodeLearningQuiz, learningQuizSchema, quizTemplates, type LearningQuiz } from '@/services/community/learning-quiz';
import { playFeedback } from '@/services/feedback/feedback-service';
import { useTranslate } from '@/services/i18n/use-translate';
import { useAppStore } from '@/stores/app-store';
import { useTheme } from '@/theme/ThemeProvider';

export function CommunityLearningQuiz({ quiz, compact = false, onOpen }: { quiz: LearningQuiz; compact?: boolean; onOpen?: () => void }) {
  const tr = useTranslate();
  const s = usePracticeStyles(), t = useTheme(), settings = useAppStore(state => state.settings);
  const [choice, setChoice] = useState<number | null>(null), [run, setRun] = useState(0), lock = useRef(false);
  const inner = <>
    <Text style={[s.meta, { color: t.skillColors.grammar, fontWeight: '800' }]}>{tr("ĐỐ VUI · {value1}", { value1: quiz.kind === 'listen' ? tr("NGHE & ĐOÁN") : quiz.kind === 'sentence' ? tr("CHỌN CÂU ĐÚNG") : tr("ĐOÁN NGHĨA") })}</Text>
    <Text style={s.heading}>{quiz.question}</Text>
    {quiz.chinese && quiz.kind !== 'listen' ? <Text selectable={!compact} style={s.chinese}>{quiz.chinese}</Text> : null}
    {compact ? <Text style={s.copy}>{tr("{value1} lựa chọn · mở bài để thử sức →", { value1: quiz.choices.length })}</Text> : <>
      {quiz.chinese ? <View style={s.row}><AudioButton text={quiz.chinese} accessibilityLabel={tr("Nghe nội dung bài đố")} /><Text style={s.meta}>{tr("Giọng đọc máy · giữ để nghe chậm")}</Text></View> : null}
      {quiz.kind === 'listen' && settings?.soundEnabled === false ? <Text accessibilityRole="alert" style={s.copy}>{tr("Bật Âm thanh trong Cài đặt để nghe câu hỏi.")}</Text> : null}
      {quiz.choices.map((text, i) => <PracticeChoice key={i} label={text} prefix={String.fromCharCode(65 + i)} selected={choice === i} correct={choice !== null && quiz.answer === i} disabled={choice !== null} onPress={() => { if (lock.current) return; lock.current = true; setChoice(i); void playFeedback(i === quiz.answer ? 'success' : 'error', settings ?? {}); }} />)}
      {choice !== null ? <><PracticeFeedback correct={choice === quiz.answer} explanation={quiz.explanation} chinese={quiz.kind === 'listen' ? quiz.chinese : undefined} turnKey={`quiz-${run}-${choice}`} /><PrimaryButton label={tr("Thử lại bài đố")} variant="ghost" onPress={() => { setChoice(null); setRun(value => value + 1); lock.current = false; }} /></> : null}
      <Text style={s.meta}>{tr("Đáp án do tác giả bài viết cung cấp. Lượt chơi không lưu điểm hay thay đổi tiến độ học.")}</Text>
    </>}
  </>;
  return compact ? <MotionPressable accessibilityLabel={tr("Chơi bài đố: {value1}", { value1: quiz.question })} onPress={() => onOpen?.()} style={[s.panel, { backgroundColor: t.skillSurfaces.grammar }]}>{inner}</MotionPressable> : <View style={[s.panel, { backgroundColor: t.skillSurfaces.grammar }]}>{inner}</View>;
}

export function QuizComposer({ value, onChange, introduction, disabled }: { value: LearningQuiz; onChange: (quiz: LearningQuiz) => void; introduction: string; disabled: boolean }) {
  const tr = useTranslate();
  const s = usePracticeStyles(), t = useTheme();
  const [preview, setPreview] = useState(false);
  const parsed = learningQuizSchema.safeParse(value);
  let validation = parsed.success ? '' : parsed.error.issues[0]?.message ?? 'Kiểm tra nội dung bài đố.';
  if (parsed.success) { try { encodeLearningQuiz(parsed.data, introduction); } catch (e) { validation = e instanceof Error ? e.message : 'Bài đố chưa hợp lệ.'; } }
  return <View style={s.panel}>
    <Text style={s.heading}>{tr("Thiết kế bài đố của bạn")}</Text><Text style={s.meta}>{tr("Chọn mẫu để bắt đầu, rồi sửa câu hỏi, lựa chọn và lời giải. Chạm chữ cái để đánh dấu đáp án đúng.")}</Text>
    <View style={s.wrap}>{quizTemplates.map(template => <MotionPressable key={template.title} accessibilityLabel={tr("Mẫu bài đố {value1}", { value1: template.title })} disabled={disabled} onPress={() => { onChange({ ...template.quiz, choices: [...template.quiz.choices] }); setPreview(false); }} style={s.chip}><Text style={s.copy}>{template.title}</Text></MotionPressable>)}</View>
    <Text style={s.copy}>{tr("Câu hỏi")}</Text><SocialInput placeholder={tr("Câu hỏi bài đố")} value={value.question} editable={!disabled} maxLength={240} onChangeText={question => onChange({ ...value, question })} multiline />
    <Text style={s.copy}>{value.kind === 'listen' ? tr("Nội dung phát âm (ẩn trước khi chọn đáp án)") : tr("Hán tự hoặc câu gợi ý (không bắt buộc)")}</Text><SocialInput placeholder={tr("Nội dung tiếng Trung bài đố")} value={value.chinese} editable={!disabled} maxLength={100} onChangeText={chinese => onChange({ ...value, chinese })} />
    {value.choices.map((choice, i) => <View key={i} style={s.row}><MotionPressable accessibilityRole="radio" accessibilityLabel={tr("Đặt {value1} làm đáp án đúng", { value1: String.fromCharCode(65 + i) })} accessibilityState={{ checked: value.answer === i }} disabled={disabled} onPress={() => onChange({ ...value, answer: i })} style={[s.chip, { backgroundColor: value.answer === i ? t.successSoft : t.surface, borderColor: value.answer === i ? t.success : t.border }]}><Text style={s.heading}>{String.fromCharCode(65 + i)}{value.answer === i ? ' ✓' : ''}</Text></MotionPressable><SocialInput style={{ flex: 1 }} placeholder={tr("Đáp án {value1}", { value1: String.fromCharCode(65 + i) })} value={choice} editable={!disabled} maxLength={100} onChangeText={text => onChange({ ...value, choices: value.choices.map((old, index) => index === i ? text : old) })} /></View>)}
    <View style={s.row}>{value.choices.length < 4 ? <PrimaryButton label={tr("Thêm lựa chọn")} disabled={disabled} variant="ghost" onPress={() => onChange({ ...value, choices: [...value.choices, ''] })} /> : null}{value.choices.length > 2 ? <PrimaryButton label={tr("Bỏ lựa chọn cuối")} disabled={disabled} variant="ghost" onPress={() => onChange({ ...value, choices: value.choices.slice(0, -1), answer: Math.min(value.answer, value.choices.length - 2) })} /> : null}</View>
    <Text style={s.copy}>{tr("Lời giải sau khi trả lời")}</Text><SocialInput placeholder={tr("Giải thích đáp án bài đố")} value={value.explanation} editable={!disabled} maxLength={500} multiline onChangeText={explanation => onChange({ ...value, explanation })} />
    {validation ? <Text accessibilityLiveRegion="polite" style={[s.copy, { color: t.error }]}>{validation}</Text> : null}
    <PrimaryButton label={preview ? tr("Đóng bản xem thử") : tr("Chơi thử trước khi đăng")} variant="secondary" disabled={disabled || !!validation} onPress={() => setPreview(old => !old)} />
    {preview && parsed.success ? <CommunityLearningQuiz key={JSON.stringify(value)} quiz={parsed.data} /> : null}
  </View>;
}
