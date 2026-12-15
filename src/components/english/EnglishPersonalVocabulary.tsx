import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { EnglishAudioButton } from "@/components/EnglishAudioButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import type { EnglishCard } from "@/db/english/learner";
import {
  englishMemoryLevel,
  type EnglishMemorySummary,
} from "@/db/english/personal-vocabulary";
import { getIntlLocale, useTranslate } from '@/services/i18n/use-translate';
import { useTheme } from "@/theme/ThemeProvider";
import { getEnglishPalette } from "@/theme/english-tokens";

export const ENGLISH_LEVEL_COLORS = [
  "#E5484D",
  "#EA7800",
  "#B88700",
  "#5E9D23",
  "#099B72",
  "#5146D8",
];
export function EnglishMemoryChart({
  summary,
}: {
  summary: EnglishMemorySummary;
}) {
  const tr = useTranslate();
  const p = getEnglishPalette(useTheme().mode === "dark");
  const maximum = Math.max(1, ...summary.levels);
  return (
    <View
      testID="english-memory-chart"
      style={[s.panel, { backgroundColor: p.surface, borderColor: p.border }]}
    >
      <Text style={[s.heading, { color: p.textPrimary }]}>{tr("Thống kê từ vựng của bạn")}</Text>
      <Text style={{ color: p.textSecondary }}>{tr("Đã bắt đầu học")}</Text>
      <Text style={[s.total, { color: p.textPrimary }]}>
        {summary.studied}
        <Text style={{ fontSize: 20, color: p.textMuted }}>{tr("/{value1} từ", { value1: summary.total - summary.suspended })}</Text>
      </Text>
      <View style={s.bars}>
        {summary.levels.map((count, index) => (
          <View
            key={index}
            accessibilityLabel={tr("{value1}: {value2} từ", { value1: index === 5 ? tr("Nhớ sâu") : `LV${index + 1}`, value2: count })}
            style={s.column}
          >
            <Text style={{ color: p.textSecondary, fontWeight: "700" }}>
              {count}
            </Text>
            <View
              style={[
                s.bar,
                {
                  height: Math.max(4, (count / maximum) * 110),
                  backgroundColor: ENGLISH_LEVEL_COLORS[index],
                },
              ]}
            />
            <Text
              style={{
                color: p.textSecondary,
                fontSize: 11,
                textAlign: "center",
              }}
            >
              {index === 5 ? tr("Nhớ sâu") : `LV${index + 1}`}
            </Text>
          </View>
        ))}
      </View>
      <Text style={{ color: p.textSecondary }}>{tr("{value1} từ chưa học · {value2} đã biết · {value3} từ đến hạn ôn", { value1: summary.newCount, value2: summary.knownCount, value3: summary.due })}</Text>
      <Text style={{ color: p.textMuted, lineHeight: 20 }}>{tr("Mỗi lần ôn giúp cập nhật mức độ ghi nhớ dựa trên kết quả của bạn.")}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr("Xem các từ tiếng Anh đã bỏ qua")}
        onPress={() => router.push("/english/suspended" as Href)}
        style={s.touch}
      >
        <Text style={{ color: p.primary }}>{tr("Các từ đã bỏ qua ({value1}) ›", { value1: summary.suspended })}</Text>
      </Pressable>
      <PrimaryButton
        label={
          summary.due ? tr("Ôn tập ngay · {value1} từ", { value1: summary.due }) : tr("Chưa có từ đến hạn ôn")
        }
        disabled={!summary.due}
        onPress={() => router.push("/english/review" as Href)}
      />
    </View>
  );
}
export function EnglishPersonalWordCard({
  card,
  busy,
  onStart,
  onSuspend,
  compact = false,
  showStartAction = true,
}: {
  card: EnglishCard;
  busy: boolean;
  onStart: () => void;
  onSuspend: () => void;
  compact?: boolean;
  showStartAction?: boolean;
}) {
  const tr = useTranslate();
  const p = getEnglishPalette(useTheme().mode === "dark");
  const level = englishMemoryLevel(card);
  const isKnown = card.status !== "NEW" && JSON.parse(card.progress_json).isKnown === true;
  const label = card.suspended
    ? "Đã bỏ qua"
    : isKnown
      ? "Đã biết"
    : level === 0
      ? "Chưa học"
      : level === 6
        ? "Nhớ tốt"
        : "Đang học";
  const color = level ? ENGLISH_LEVEL_COLORS[level - 1] : p.textMuted;
  if (compact) {
    const learnerLabel = card.suspended
      ? "Đã bỏ qua"
      : isKnown
        ? "Đã biết"
      : level === 0
        ? "Chưa học"
        : level === 6
          ? "Nhớ tốt"
          : "Đang học";
    return (
      <View
        testID={`english-personal-card-${card.id}`}
        style={[s.compactPanel, { backgroundColor: p.surface, borderColor: p.border }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Xem chi tiết từ {value1}", { value1: card.headword })}
          onPress={() => router.push(`/english/word?cardId=${encodeURIComponent(card.id)}` as Href)}
          style={s.compactMain}
        >
          <View style={s.row}>
            <Text style={[s.compactWord, { color: p.primary }]}>{card.headword}</Text>
            <Text style={[s.compactLevel, { color, borderColor: color }]}>{learnerLabel}</Text>
          </View>
          <Text numberOfLines={2} style={{ color: p.textPrimary, lineHeight: 21 }}>{card.meaning_vi}</Text>
          <Text numberOfLines={1} style={{ color: p.textMuted, fontSize: 13 }}>
            {[card.pos, card.ipa].filter(Boolean).join(" · ") || tr("Chạm để xem phát âm và chi tiết")}
          </Text>
        </Pressable>
        <View style={s.compactActions}>
          {showStartAction && card.status === "NEW" && !card.suspended ? (
            <PrimaryButton label={tr("Học ngay")} disabled={busy} onPress={onStart} />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("{value1} từ {value2}", { value1: card.suspended ? tr("Khôi phục") : tr("Bỏ qua"), value2: card.headword })}
            disabled={busy}
            onPress={onSuspend}
            style={s.iconAction}
          >
            <Ionicons name={card.suspended ? "refresh-outline" : "pause-circle-outline"} size={19} color={p.textSecondary} />
            <Text style={{ color: p.textSecondary, fontSize: 13 }}>{card.suspended ? tr("Khôi phục") : tr("Bỏ qua")}</Text>
          </Pressable>
        </View>
        {card.next_review_at && !card.suspended ? (
          <Text style={{ color: p.textMuted, fontSize: 12 }}>{tr("Ôn tiếp {value1}", { value1: new Date(card.next_review_at).toLocaleString(getIntlLocale(), { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) })}</Text>
        ) : null}
      </View>
    );
  }
  return (
    <View
      testID={`english-personal-card-${card.id}`}
      style={[s.panel, { backgroundColor: p.surface, borderColor: p.border }]}
    >
      <View style={s.row}>
        <Text style={[s.word, { color: p.primary }]}>{card.headword}</Text>
        <Text style={[s.level, { color, borderColor: color }]}>{tr(label)}</Text>
      </View>
      {card.pos ? (
        <Text style={{ color: p.textSecondary }}>{card.pos}</Text>
      ) : null}
      {card.ipa ? (
        <Text style={{ color: p.textSecondary }}>IPA: {card.ipa}</Text>
      ) : null}
      <EnglishAudioButton text={card.headword} />
      <Text style={[s.meaning, { color: p.textPrimary }]}>
        {card.meaning_vi}
      </Text>
      {card.notes ? (
        <Text style={{ color: p.textSecondary, lineHeight: 22 }}>
          {card.notes}
        </Text>
      ) : null}
      {card.next_review_at && !card.suspended ? (
        <Text style={{ color: p.textMuted }}>{tr("Ôn tiếp: {value1}", { value1: new Date(card.next_review_at).toLocaleString(getIntlLocale()) })}</Text>
      ) : null}
      {showStartAction && card.status === "NEW" && !card.suspended ? (
        <PrimaryButton
          label={tr("Bắt đầu học")}
          disabled={busy}
          onPress={onStart}
        />
      ) : null}
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Sửa từ {value1}", { value1: card.headword })}
          disabled={busy}
          onPress={() =>
            router.push(
              `/english/card-edit?id=${encodeURIComponent(card.id)}` as Href,
            )
          }
          style={s.touch}
        >
          <Text style={{ color: p.primary }}>{tr("Sửa từ")}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("{value1} từ {value2}", { value1: card.suspended ? tr("Khôi phục") : tr("Bỏ qua"), value2: card.headword })}
          disabled={busy}
          onPress={onSuspend}
          style={s.touch}
        >
          <Text style={{ color: p.primary }}>
            {card.suspended ? tr("Khôi phục lịch học") : tr("Bỏ qua từ này")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  compactPanel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 7,
    marginBottom: 8,
  },
  compactMain: { gap: 4 },
  compactWord: { flex: 1, minWidth: 0, fontSize: 19, fontWeight: "800" },
  compactLevel: { flexShrink: 0, fontSize: 12, fontWeight: "700", borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  compactActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  iconAction: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, gap: 6, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: "#D8E0EE" },
  panel: {
    padding: 18,
    borderWidth: 1,
    borderRadius: 22,
    gap: 12,
    marginBottom: 16,
  },
  heading: { fontSize: 20, fontWeight: "800" },
  total: { fontSize: 42, fontWeight: "800" },
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    minHeight: 156,
  },
  column: { flex: 1, minWidth: 0, gap: 7, alignItems: "center" },
  bar: { width: "100%", borderRadius: 8 },
  touch: { minHeight: 44, justifyContent: "center", paddingVertical: 10 },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    justifyContent: "space-between",
  },
  word: { fontSize: 27, fontWeight: "800", flexShrink: 1 },
  level: {
    fontSize: 13,
    fontWeight: "700",
    borderWidth: 1,
    borderRadius: 12,
    padding: 7,
  },
  meaning: { fontSize: 20, lineHeight: 28, fontWeight: "600" },
});
