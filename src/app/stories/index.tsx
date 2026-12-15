import { router, useFocusEffect, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ChineseScreen as Screen } from '@/components/ChineseScreen';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { LearningLandscape } from '@/components/visual/LearningLandscape';
import { StoryCover } from '@/components/visual/StoryCover';
import { card as baseCard, spacing } from '@/constants/design';
import { storiesV5Drafts } from '@/data/stories-v5';
import { listStories, type Story } from '@/db/stories';
import { useTranslate } from '@/services/i18n/use-translate';
import { useThemeStyles } from '@/theme/ThemeProvider';
import type { ThemeTokens } from '@/theme/tokens';

export default function StoriesScreen() {
  const tr = useTranslate();
  const styles = useThemeStyles(createStyles);
  const db = useSQLiteContext();
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [showDrafts, setShowDrafts] = useState(false);
  useFocusEffect(useCallback(() => {
    let live = true;
    setLoading(true); setError(false);
    void listStories(db).then((rows) => { if (live) setStories(rows); })
      .catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  // Retry is an intentional reload trigger for this focus-scoped request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, retry]));
  return <Screen title={tr("Truyện theo cấp độ")} subtitle={tr("Chọn một câu chuyện vừa sức — đọc trên nền giấy, tra từ trong ngữ cảnh.")}>
    {loading ? <Text style={styles.note} accessibilityLiveRegion="polite">{tr("Đang tải truyện…")}</Text> : null}
    {error ? <><Text accessibilityRole="alert" style={styles.note}>{tr("Chưa tải được truyện. Dữ liệu cũ được giữ nguyên.")}</Text>
      <PrimaryButton label={tr("Thử tải lại truyện")} onPress={() => setRetry((value) => value + 1)} /></> : null}
    {!loading && !error && !stories.length ? <EmptyState variant="reading" scene="stories" title={tr("Thư viện truyện đang trống")} message="Thêm nội dung đã được kiểm duyệt hoặc quay lại sau để chọn bài đọc vừa sức." /> : null}
    {stories.map((story) => <MotionPressable key={story.id} haptic style={[styles.card, styles.storyCard]}
      accessibilityLabel={tr("{value1}. Mức ước tính {value2}, {value3} phút", { value1: story.title, value2: story.hsk_level, value3: story.estimated_minutes })}
      onPress={() => router.push(`/stories/${story.id}` as Href)}>
      <View style={styles.cover}><StoryCover storyId={story.id} level={story.hsk_level} /></View>
      <View style={styles.storyCopy}><View style={styles.tagRow}><Text style={styles.levelTag}>{tr("HSK ƯỚC TÍNH {value1}", { value1: story.hsk_level })}</Text>{story.attempts > 0 ? <Text style={styles.readTag}>{tr("{value1}% tốt nhất", { value1: story.best_score })}</Text> : null}</View><Text style={styles.title}>{story.title}</Text><Text numberOfLines={3} style={styles.note}>{story.description}</Text><View style={styles.metaRow}><Text style={styles.meta}>{tr("{value1} phút", { value1: story.estimated_minutes })}</Text><Text style={styles.metaDot}>·</Text><Text style={styles.meta}>{story.attempts ? tr("{value1} lượt đọc hiểu", { value1: story.attempts }) : tr("Có câu hỏi đọc hiểu")}</Text></View></View>
    </MotionPressable>)}
    {__DEV__ ? <>
      <View style={styles.draftControl}><Text style={styles.draftEyebrow}>{tr("NỘI DUNG BIÊN TẬP")}</Text><Text style={styles.note}>{tr("Bản nháp chỉ dành cho kiểm tra nội bộ; chưa xuất bản vào kho đọc.")}</Text><PrimaryButton variant="secondary" label={showDrafts ? tr("Ẩn bản nháp V5") : tr("Xem 14 bản nháp chưa thẩm định")} onPress={() => setShowDrafts((value) => !value)} /></View>
      {showDrafts ? <><Text style={styles.note}>{tr("AI hỗ trợ · DRAFT / UNREVIEWED. Mức học chỉ là ước tính biên tập, không phải phân loại HSK chính thức. Xem trước không lưu tiến độ hay nhận XP.")}</Text>
        {storiesV5Drafts.map((draft, index) => <MotionPressable key={draft.id} style={[styles.card, styles.storyCard]}
          accessibilityLabel={tr("Xem trước bản nháp {value1}, chưa thẩm định", { value1: draft.title })}
          onPress={() => router.push(`/stories/${draft.id}?preview=1` as Href)}>
          <View style={styles.cover}><LearningLandscape mood={index % 2 ? 'reading' : 'journey'} height={120} /></View><View style={styles.storyCopy}><Text style={styles.draftTag}>DRAFT · UNREVIEWED</Text><Text style={styles.title}>{draft.title}</Text><Text numberOfLines={3} style={styles.note}>{draft.description}</Text><Text style={styles.meta}>{tr("HSK ước tính {value1} · 3 câu hỏi", { value1: draft.level })}</Text></View>
        </MotionPressable>)}</> : null}
    </> : null}
  </Screen>;
}

function createStyles(theme: ThemeTokens) { return StyleSheet.create({
  card: { ...baseCard, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, shadowColor: theme.shadow },
  storyCard: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md, padding: spacing.sm }, cover: { width: 82, minHeight: 120, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: theme.border }, storyCopy: { flex: 1, justifyContent: 'center', gap: 6 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }, levelTag: { color: theme.success, fontSize: 9, fontWeight: '900', letterSpacing: 0.3 }, readTag: { color: theme.primaryText, fontSize: 9, fontWeight: '800' }, title: { color: theme.textPrimary, fontSize: 17, lineHeight: 22, fontWeight: '900' }, note: { color: theme.textSecondary, fontSize: 12, lineHeight: 18 }, metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, meta: { color: theme.textMuted, fontSize: 10, fontWeight: '700' }, metaDot: { color: theme.textMuted },
  draftControl: { borderRadius: 16, padding: spacing.md, backgroundColor: theme.warningSoft, borderWidth: 1, borderColor: theme.warning, gap: spacing.sm }, draftEyebrow: { color: theme.warning, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }, draftTag: { color: theme.warning, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
}); }
