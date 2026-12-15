import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Disclosure } from '@/components/chinese/Disclosure';
import { radius, spacing, themedCard } from '@/constants/design';
import { useTranslate } from '@/services/i18n/use-translate';
import {
  DEFAULT_REVIEW_SCHEDULE,
  MAX_REVIEW_INTERVAL_MINUTES,
  isReviewSchedule,
  type ReviewSchedule,
} from '@/services/srs/review-schedule';
import { useTheme } from '@/theme/ThemeProvider';
import type { UserSettings } from '@/types/models';

const units = [
  { label: 'Phút', minutes: 1 },
  { label: 'Giờ', minutes: 60 },
  { label: 'Ngày', minutes: 1440 },
] as const;
const modes = [
  { label: 'Mặc định', custom: false },
  { label: 'Tùy chỉnh', custom: true },
] as const;
type DraftRow = { value: string; unit: typeof units[number] };

export function ReviewScheduleSettings({ settings, onSave }: {
  settings: UserSettings;
  onSave: (schedule: ReviewSchedule | null) => Promise<void>;
}) {
  const theme = useTheme();
  const tr = useTranslate();
  const styles = createStyles(theme);
  const [custom, setCustom] = useState<boolean | null>(null);
  const [draft, setDraft] = useState<DraftRow[] | null>(null);
  const [deepOpen, setDeepOpen] = useState(false);
  const [errorIndex, setErrorIndex] = useState(-1);
  const [status, setStatus] = useState<'saving' | 'saved' | 'failed' | null>(null);
  const pending = useRef(false);

  const saved = settings.reviewSchedule;
  const savedIntervals = (saved ?? DEFAULT_REVIEW_SCHEDULE).intervalMinutes;
  const isCustom = custom ?? Boolean(saved);
  const rows = draft ?? savedIntervals.map(minutes => {
    const unit = units.findLast(option => minutes % option.minutes === 0) ?? units[0];
    return { value: String(minutes / unit.minutes), unit };
  });
  const minutes = rows.map(row => /^\d+$/u.test(row.value.trim()) ? Number(row.value) * row.unit.minutes : NaN);
  const dirty = isCustom !== Boolean(saved) ||
    (isCustom && minutes.some((value, index) => value !== savedIntervals[index]));
  const saving = status === 'saving';
  const invalidRange = (value = NaN) => !Number.isInteger(value) || value < 1 || value > MAX_REVIEW_INTERVAL_MINUTES;
  const levelLabel = (index: number) => index < 6
    ? tr('Mức {level}', { level: index + 1 })
    : tr('Nhớ sâu · Bậc {stage}', { stage: index - 5 });
  const intervalError = (index: number) => invalidRange(minutes[index])
    ? tr('Nhập số nguyên dương với khoảng chờ tối đa 365 ngày.')
    : tr('Khoảng chờ phải bằng hoặc dài hơn mức trước.');

  function editRow(index: number, row: DraftRow) {
    if (pending.current) return;
    setDraft(current => (current ?? rows).map((item, at) => at === index ? row : item));
    setErrorIndex(-1);
    setStatus(null);
  }

  async function save() {
    if (pending.current || !dirty) return;
    Keyboard.dismiss();
    const candidate = { intervalMinutes: minutes };
    const schedule = isReviewSchedule(candidate) ? candidate : null;
    if (isCustom && !schedule) {
      const index = minutes.findIndex((value, at) => invalidRange(value) || value < (minutes[at - 1] ?? 1));
      setErrorIndex(index);
      setDeepOpen(index >= 6 || deepOpen);
      return;
    }
    pending.current = true;
    setStatus('saving');
    try {
      await onSave(isCustom ? schedule : null);
      setDraft(null);
      setCustom(null);
      setStatus('saved');
    } catch {
      setStatus('failed');
    } finally {
      pending.current = false;
    }
  }

  function renderRow(row: DraftRow, index: number) {
    const label = levelLabel(index);
    return (
      <View key={index} style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.controls}>
          <TextInput
            accessibilityLabel={tr('Khoảng chờ · {level}', { level: label })}
            editable={!saving}
            inputMode="numeric"
            value={row.value}
            onChangeText={value => editRow(index, { ...row, value })}
            style={[styles.input, errorIndex === index && { borderColor: theme.error }]}
          />
          <View accessibilityRole="radiogroup" accessibilityLabel={tr('Đơn vị · {level}', { level: label })} style={styles.choices}>
            {units.map(unit => (
              <Pressable
                key={unit.minutes}
                accessibilityRole="radio"
                aria-checked={row.unit === unit}
                accessibilityState={{ checked: row.unit === unit, disabled: saving }}
                disabled={saving}
                onPress={() => editRow(index, { ...row, unit })}
                style={[styles.choice, row.unit === unit && styles.selected]}
              >
                <Text style={[styles.choiceText, row.unit === unit && styles.selectedText]}>{tr(unit.label)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {errorIndex === index ? <Text style={styles.error}>{intervalError(index)}</Text> : null}
      </View>
    );
  }

  return (
    <View style={themedCard(theme)}>
      <Disclosure title={tr('Lịch ôn tiếng Trung')}>
        <Text style={styles.help}>{tr('Áp dụng khi học hoặc ôn từ lần sau. Tiến độ và các ngày ôn đã hẹn vẫn được giữ nguyên.')}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={tr('Lịch ôn tiếng Trung')} style={styles.choices}>
          {modes.map(mode => (
            <Pressable
              key={mode.label}
              accessibilityRole="radio"
              aria-checked={isCustom === mode.custom}
              accessibilityState={{ checked: isCustom === mode.custom, disabled: saving }}
              disabled={saving}
              onPress={() => {
                if (pending.current || isCustom === mode.custom) return;
                setCustom(mode.custom);
                setErrorIndex(-1);
                setStatus(null);
              }}
              style={[styles.choice, isCustom === mode.custom && styles.selected]}
            >
              <Text style={[styles.choiceText, isCustom === mode.custom && styles.selectedText]}>{tr(mode.label)}</Text>
            </Pressable>
          ))}
        </View>
        {isCustom ? (
          <>
            <Text style={styles.help}>{tr('Ứng dụng vẫn tự điều chỉnh khoảng chờ theo kết quả ôn.')}</Text>
            {rows.slice(0, 6).map(renderRow)}
            <Disclosure title={tr('Các bậc nhớ sâu sau mức 6')} expanded={deepOpen} onPress={() => setDeepOpen(!deepOpen)}>
              {rows.slice(6).map((row, index) => renderRow(row, index + 6))}
            </Disclosure>
          </>
        ) : null}
        <PrimaryButton label={tr('Lưu lịch ôn')} onPress={() => void save()} loading={saving} disabled={!dirty} />
        {errorIndex >= 0 ? (
          <Text accessibilityRole="alert" style={styles.error}>{levelLabel(errorIndex)} · {intervalError(errorIndex)}</Text>
        ) : null}
        {status === 'failed' ? (
          <Text accessibilityRole="alert" style={styles.error}>{tr('Chưa lưu được lịch ôn. Bấm Lưu lịch ôn để thử lại.')}</Text>
        ) : null}
        {status === 'saved' ? (
          <Text accessibilityLiveRegion="polite" role="status" style={styles.help}>{tr('Đã lưu lịch ôn.')}</Text>
        ) : null}
      </Disclosure>
      <Text style={styles.help}>{saved ? tr('Đang dùng lịch tùy chỉnh') : tr('Đang dùng lịch mặc định')}</Text>
    </View>
  );
}

const createStyles = (theme: ReturnType<typeof useTheme>) => StyleSheet.create({
  row: { gap: spacing.xs, borderTopWidth: 1, borderColor: theme.border, paddingTop: spacing.sm },
  label: { fontSize: 15, fontWeight: '700', color: theme.textPrimary },
  help: { fontSize: 14, lineHeight: 20, color: theme.textSecondary },
  error: { fontSize: 14, lineHeight: 20, color: theme.error },
  controls: { maxWidth: 340, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  input: {
    flexGrow: 1, flexBasis: 64, minWidth: 64, minHeight: 48, borderWidth: 1, borderColor: theme.border,
    borderRadius: radius.sm, paddingHorizontal: spacing.sm, fontSize: 16, color: theme.textPrimary,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  choice: {
    minHeight: 48, minWidth: 48, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderWidth: 1,
    borderColor: theme.border, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center',
  },
  choiceText: { fontSize: 14, color: theme.textSecondary, textAlign: 'center' },
  selected: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
  selectedText: { color: theme.primaryText, fontWeight: '700' },
});
