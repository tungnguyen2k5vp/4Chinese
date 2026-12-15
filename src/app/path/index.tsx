import { router, useIsFocused, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ChineseScreen as Screen } from '@/components/ChineseScreen';
import { PrimaryButton } from '@/components/PrimaryButton';
import { AnimatedProgressBar } from '@/components/ui/AnimatedProgressBar';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { StudyTransition } from '@/components/ui/StudyTransition';
import { LearningLandscape } from '@/components/visual/LearningLandscape';
import { radius, spacing } from '@/constants/design';
import { listLearningCourses, type LearningCourse } from '@/db/learning-path';
import { getIntlLocale, useTranslate } from '@/services/i18n/use-translate';
import { hskPathVocabulary } from '@/services/learning/lesson-path-presentation';
import { useTheme } from '@/theme/ThemeProvider';

function courseLevel(course: LearningCourse, index: number) { return course.hsk_band || String(index + 1); }

export default function LearningPathScreen() {
  const tr = useTranslate();
  const db = useSQLiteContext();
  const theme = useTheme();
  const focused = useIsFocused();
  const styles = createStyles(theme);
  const [courses, setCourses] = useState<LearningCourse[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  useEffect(() => { if (!focused) return; let active = true; void listLearningCourses(db).then((rows) => { if (active) { setCourses(rows); setLoadState('ready'); } }).catch(() => { if (active) setLoadState('error'); }); return () => { active = false; }; }, [db, focused, retry]);

  const activeIndex = courses.findIndex((course) => course.completed_lessons < course.total_lessons);
  const activeCourse = courses[activeIndex >= 0 ? activeIndex : 0];
  const remainingCourses = courses.filter((course) => course.id !== activeCourse?.id);

  return <Screen title={tr("Lộ trình học")} hideTitle>
    <View style={{ gap: 5 }}><Text style={[styles.eyebrow, { color: theme.primaryText }]}>{tr("HỌC TỪNG BƯỚC")}</Text><Text style={styles.worldTitle}>{tr("Lộ trình tiếng Trung")}</Text><Text style={styles.note}>{tr("HSK 1–6 và 7–9 · 11.000 mục từ theo đề cương 3.0")}</Text></View>
    {loadState === 'loading' ? <ActivityIndicator accessibilityLabel={tr("Đang tải khóa học")} color={theme.primary} /> : null}
    {loadState === 'error' ? <PrimaryButton label={tr("Thử tải lại khóa học")} onPress={() => { setLoadState('loading'); setRetry(value => value + 1); }} /> : null}
    {activeCourse ? (() => {
      const index = courses.findIndex((item) => item.id === activeCourse.id);
      const color = theme.hsk[index % theme.hsk.length] ?? theme.primary;
      const progress = activeCourse.total_lessons > 0 ? activeCourse.completed_lessons / activeCourse.total_lessons : 0;
      const isComplete = activeCourse.completed_lessons >= activeCourse.total_lessons && activeCourse.total_lessons > 0;
      const syllabus = hskPathVocabulary(activeCourse.hsk_band);
      return <StudyTransition active={focused} turnKey={activeCourse.id} effect="reveal" durationMs={240} animateOnMount><MotionPressable haptic accessibilityLabel={tr("Tiếp tục {value1}, {value2} trên {value3} bài", { value1: activeCourse.title, value2: activeCourse.completed_lessons, value3: activeCourse.total_lessons })} style={styles.activeWorld} onPress={() => router.push(`/path/${activeCourse.id}` as Href)}>
        <View style={styles.worldArt}><LearningLandscape mood="journey" scene="hsk" height={84} /><View style={[styles.worldLevel, { backgroundColor: color }]}><Text style={styles.levelTop}>HSK</Text><Text style={styles.levelNumber}>{courseLevel(activeCourse, index)}</Text></View><Text style={styles.worldChinese}>山 · 路 · 学</Text></View>
        <View style={styles.worldBody}>
          <Text style={[styles.eyebrow, { color }]}>{tr("CHẶNG ĐANG MỞ")}</Text>
          <Text style={styles.worldTitle}>{activeCourse.title}</Text>
          {syllabus ? <Text style={styles.note}>{tr("{value1} mục mới · {value2} lũy kế theo đề cương", { value1: syllabus.added.toLocaleString(getIntlLocale()), value2: syllabus.cumulative.toLocaleString(getIntlLocale()) })}</Text> : <Text style={styles.note}>{activeCourse.description}</Text>}
          <AnimatedProgressBar progress={progress} color={color} trackColor={theme.border} accessibilityLabel={tr("{value1}: {value2} phần trăm", { value1: activeCourse.title, value2: Math.round(progress * 100) })} />
          <View style={styles.metaRow}><Text style={styles.meta}>{tr("{value1}/{value2} bài", { value1: activeCourse.completed_lessons, value2: activeCourse.total_lessons })}</Text><Text style={[styles.meta, { color }]}>{isComplete ? tr("Hoàn thành") : tr("{value1} XP đã nhận", { value1: activeCourse.earned_xp })}</Text><Text style={[styles.continue, { color }]}>{tr("MỞ CHẶNG →")}</Text></View>
        </View>
      </MotionPressable></StudyTransition>;
    })() : loadState === 'ready' ? <View style={styles.empty}><Text style={styles.emptyTitle}>{tr("Chưa có lộ trình học")}</Text><Text style={styles.note}>{tr("Các chặng sẽ xuất hiện khi nội dung học được chuẩn bị trên thiết bị.")}</Text></View> : null}
    {remainingCourses.length ? <View style={styles.otherWorlds}>
      <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{tr("CÁC CHẶNG KHÁC")}</Text><Text style={styles.sectionHint}>{tr("Chọn cấp độ phù hợp")}</Text></View>
      <View style={styles.courseGrid}>{remainingCourses.map((course) => {
        const index = courses.findIndex((item) => item.id === course.id);
        const color = theme.hsk[index % theme.hsk.length] ?? theme.primary;
        const progress = course.total_lessons > 0 ? course.completed_lessons / course.total_lessons : 0;
        const syllabus = hskPathVocabulary(course.hsk_band);
        return <MotionPressable key={course.id} haptic accessibilityLabel={tr("Mở {value1}, {value2} trên {value3} bài", { value1: course.title, value2: course.completed_lessons, value3: course.total_lessons })} style={styles.courseTile} onPress={() => router.push(`/path/${course.id}` as Href)}>
          <View style={[styles.tileSeal, { borderColor: color }]}><Text style={[styles.tileBand, { color }]}>HSK</Text><Text style={[styles.tileLevel, { color }]}>{courseLevel(course, index)}</Text></View>
          <View style={styles.tileCopy}><Text style={styles.tileTitle}>{course.title}</Text>{syllabus ? <Text style={styles.tileMeta}>{tr("{value1} mục mới · {value2} lũy kế", { value1: syllabus.added.toLocaleString(getIntlLocale()), value2: syllabus.cumulative.toLocaleString(getIntlLocale()) })}</Text> : null}<Text style={styles.tileMeta}>{tr("{value1}/{value2} bài · {value3} XP", { value1: course.completed_lessons, value2: course.total_lessons, value3: course.earned_xp })}</Text><View style={styles.track}><View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: color }]} /></View></View>
        </MotionPressable>;
      })}</View>
    </View> : null}
    <Text style={styles.note}>{tr("Số mục từ theo đề cương 11/2025. HSK 7–9 dùng chung danh sách nâng cao; tiến độ bài học được hiển thị riêng.")}</Text>
  </Screen>;
}

function createStyles(theme: ReturnType<typeof useTheme>) { return StyleSheet.create({
  activeWorld: { backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: theme.border, shadowColor: theme.shadow, shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 7 }, elevation: 3 },
  worldArt: { position: 'relative' }, worldLevel: { position: 'absolute', left: spacing.md, top: spacing.md, minWidth: 58, minHeight: 66, padding: spacing.xs, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }, levelTop: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }, levelNumber: { color: '#FFFFFF', fontSize: 25, fontWeight: '900', lineHeight: 32 }, worldChinese: { position: 'absolute', right: spacing.md, bottom: spacing.md, color: '#FFFFFF', backgroundColor: '#253B31CC', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, fontSize: 12, fontWeight: '800' },
  worldBody: { padding: spacing.lg, gap: spacing.sm }, eyebrow: { fontWeight: '900', fontSize: 11, letterSpacing: 1 }, worldTitle: { color: theme.textPrimary, fontWeight: '900', fontSize: 23, lineHeight: 29 }, note: { color: theme.textMuted, fontSize: 14, lineHeight: 21 }, metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }, meta: { color: theme.textMuted, fontSize: 12, fontWeight: '800' }, continue: { marginLeft: 'auto', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  otherWorlds: { gap: spacing.md, paddingTop: spacing.md }, sectionHead: { gap: 3 }, sectionTitle: { color: theme.textPrimary, fontWeight: '900', fontSize: 13, letterSpacing: 1 }, sectionHint: { color: theme.textMuted, fontSize: 13 }, courseGrid: { gap: spacing.sm }, courseTile: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: theme.backgroundSecondary, borderWidth: 1, borderColor: theme.border }, tileSeal: { width: 44, height: 44, borderWidth: 1.5, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, tileBand: { fontSize: 9, fontWeight: '900' }, tileLevel: { fontSize: 17, fontWeight: '900', lineHeight: 20 }, tileCopy: { flex: 1, gap: 4 }, tileTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' }, tileMeta: { color: theme.textMuted, fontSize: 11 }, track: { height: 4, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden' }, fill: { height: '100%', borderRadius: 2 }, empty: { padding: spacing.xl, borderRadius: radius.lg, backgroundColor: theme.surface, gap: spacing.sm }, emptyTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '800' },
}); }
