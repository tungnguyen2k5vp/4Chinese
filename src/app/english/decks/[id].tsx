import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams, type Href } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { EnglishPersonalWordCard, ENGLISH_LEVEL_COLORS } from "@/components/english/EnglishPersonalVocabulary";
import { englishCardPage } from "@/db/english/card-editor";
import { renameEnglishDeck, setEnglishCardSuspended, setEnglishDeckTrashed } from "@/db/english/decks";
import {
  englishDeckShareSnapshot,
  type EnglishCard,
} from "@/db/english/learner";
import { englishDeckMemorySummary, englishMemoryLevel, type EnglishDeckMemorySummary } from "@/db/english/personal-vocabulary";
import { createEnglishSharedDeckPayload, EnglishDeckShareError, publishEnglishDeck } from "@/services/english/deck-share";
import { useTranslate } from '@/services/i18n/use-translate';
import { useEnglishDatabase } from "@/services/languages/LanguageRuntime";
import { useLanguageProtection } from "@/services/languages/use-language-protection";
import { useTheme } from "@/theme/ThemeProvider";
import { getEnglishPalette } from "@/theme/english-tokens";

const PAGE_SIZE = 30;
type CardFilter = "all" | "NEW" | "LEARNING" | "SUSPENDED";

export default function EnglishDeckDetail() {
  const tr = useTranslate();
  const { id = "" } = useLocalSearchParams<{ id?: string }>();
  const db = useEnglishDatabase();
  const theme = useTheme();
  const p = getEnglishPalette(theme.mode === "dark");
  const [summary, setSummary] = useState<EnglishDeckMemorySummary | null>(null);
  const [cards, setCards] = useState<EnglishCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [queryDraft, setQueryDraft] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);

  useLanguageProtection("DRAFT", editingName || saving || sharing || !!busyCard);

  const load = useCallback(async (forceRetry = false) => {
    if (!id) {
      setError("Không tìm thấy mã bộ từ.");
      setLoading(false);
      return;
    }
    if (forceRetry) setError("");
    setLoading(true);
    try {
      const [deckSummary, page] = await Promise.all([
        englishDeckMemorySummary(db, id),
        englishCardPage(db, id, null, PAGE_SIZE, query, filter),
      ]);
      setSummary(deckSummary);
      setNameDraft(deckSummary.name);
      setCards(page.cards);
      setNextCursor(page.next);
      setError("");
    } catch {
      setSummary(null);
      setError("Chưa tải được chi tiết bộ từ. Dữ liệu của bạn vẫn được giữ nguyên.");
    } finally {
      setLoading(false);
    }
  }, [db, filter, id, query]);

  useFocusEffect(useCallback(() => { void load(retry > 0); }, [load, retry]));

  const due = summary?.due ?? 0;
  const studied = summary?.studied ?? 0;
  const totalActive = Math.max(0, (summary?.total ?? 0) - (summary?.suspended ?? 0));
  const progress = totalActive ? Math.round((studied / totalActive) * 100) : 0;
  const visibleCards = selectedLevel
    ? cards.filter((card) => !card.suspended && englishMemoryLevel(card) === selectedLevel)
    : cards;

  const saveName = async () => {
    const clean = nameDraft.trim().replace(/\s+/gu, " ").slice(0, 60);
    if (!id || !clean || saving || lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      await renameEnglishDeck(db, id, clean);
      setEditingName(false);
      await load();
    } catch {
      setError("Chưa đổi được tên bộ từ. Hãy kiểm tra tên rồi thử lại.");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const share = async () => {
    if (!id || !summary || sharing) return;
    setSharing(true);
    try {
      const snapshot = await englishDeckShareSnapshot(db, id);
      const payload = createEnglishSharedDeckPayload(snapshot.name, snapshot.words.map((word) => ({
        headword: word.headword,
        meaningVi: word.meaning_vi,
        pos: word.pos,
        ipa: word.ipa,
      })));
      const code = await publishEnglishDeck(payload);
      await Share.share({ title: tr("Bộ từ tiếng Anh {value1}", { value1: (snapshot.name) }), message: tr("Mã thêm bộ từ “{value1}” trong 4Chinese: {value2}", { value1: (snapshot.name), value2: (code) }) });
    } catch (failure) {
      const message = failure instanceof EnglishDeckShareError
        ? failure.message
        : failure instanceof Error && failure.message === "ENGLISH_SHARE_EMPTY"
          ? "Hãy thêm ít nhất một từ vào bộ trước khi chia sẻ."
          : failure instanceof Error && failure.message === "ENGLISH_SHARE_LIMIT"
            ? "Mỗi mã chia sẻ hỗ trợ tối đa 500 từ. Hãy chia bộ thành các phần nhỏ hơn."
            : "Không tạo được mã chia sẻ. Hãy kiểm tra mạng rồi thử lại.";
      Alert.alert(tr("Chưa thể chia sẻ"), message);
    } finally {
      setSharing(false);
    }
  };

  const archive = () => {
    if (!id || !summary) return;
    Alert.alert(tr("Đưa bộ từ vào thùng rác?"), tr("Các thẻ, ghi chú và lịch ôn được giữ nguyên để bạn có thể khôi phục."), [
      { text: tr("Hủy"), style: "cancel" },
      { text: tr("Đưa vào thùng rác"), style: "destructive", onPress: () => {
        setSaving(true);
        void setEnglishDeckTrashed(db, id, true)
          .then(() => router.replace("/english/decks" as Href))
          .catch(() => setError(tr("Chưa thể chuyển bộ từ vào thùng rác. Hãy thử lại.")))
          .finally(() => setSaving(false));
      } },
    ]);
  };

  const cardAction = async (card: EnglishCard, action: "learn" | "skip" | "restore") => {
    if (busyCard) return;
    setBusyCard(card.id);
    try {
      if (action === "learn") {
        router.push({ pathname: "/english/review", params: { deckId: id, learn: JSON.stringify([card.id]) } } as Href);
        return;
      }
      else await setEnglishCardSuspended(db, card.id, action === "skip");
      await load();
    } catch {
      setError("Chưa lưu được trạng thái từ này. Hãy thử lại.");
    } finally {
      setBusyCard(null);
    }
  };

  const loadMore = async () => {
    if (!id || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await englishCardPage(db, id, nextCursor, PAGE_SIZE, query, filter);
      setCards((current) => [...current, ...page.cards]);
      setNextCursor(page.next);
    } catch {
      setError("Chưa tải thêm được các từ. Những từ đã tải vẫn giữ nguyên.");
    } finally {
      setLoadingMore(false);
    }
  };

  const applySearch = () => {
    setSelectedLevel(null);
    setQuery(queryDraft.trim().slice(0, 200));
  };

  return (
    <Screen hideHeader compact avoidKeyboard>
      {loading && !summary ? <View style={s.loading}><ActivityIndicator color={p.primary} /><Text style={{ color: p.textSecondary }}>{tr("Đang tải bộ từ…")}</Text></View> : null}
      {error ? (
        <View style={[s.alert, { backgroundColor: p.errorLight }]}>
          <Text accessibilityRole="alert" style={{ color: p.error }}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)} style={s.touch}><Text style={{ color: p.primary, fontWeight: "900" }}>{tr("Thử lại")}</Text></Pressable>
        </View>
      ) : null}
      {summary ? (
        <>
          <View style={s.heroRow}>
            <View style={s.heroCopy}>
              <Text style={[s.deckName, { color: p.textPrimary }]}>{summary.name}</Text>
              <Text style={[s.deckCount, { color: p.textSecondary }]}>{tr("{value1} từ do bạn tự chọn", { value1: summary.total })}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("Đổi tên bộ từ")} onPress={() => { setNameDraft(summary.name); setEditingName(true); }} style={[s.renameButton, { backgroundColor: p.primaryLight }]}>
              <Ionicons name="pencil-outline" size={16} color={p.primary} />
              <Text style={{ color: p.primary, fontWeight: "900" }}>{tr("ĐỔI TÊN")}</Text>
            </Pressable>
          </View>

          {editingName ? (
            <View style={[s.panel, { backgroundColor: p.surface, borderColor: p.border }]}>
              <Text style={[s.eyebrow, { color: p.primary }]}>{tr("TÊN BỘ TỪ")}</Text>
              <TextInput accessibilityLabel={tr("Tên mới của bộ từ")} autoFocus maxLength={60} value={nameDraft} onChangeText={setNameDraft} onSubmitEditing={() => void saveName()} returnKeyType="done" style={[s.input, { color: p.textPrimary, borderColor: p.border, backgroundColor: p.surfaceSubtle }]} />
              <View style={s.actionRow}>
                <PrimaryButton variant="secondary" label={tr("Hủy")} onPress={() => { setNameDraft(summary.name); setEditingName(false); }} style={s.flexButton} />
                <PrimaryButton label={tr("Lưu tên")} loading={saving} disabled={!nameDraft.trim() || nameDraft.trim() === summary.name} onPress={() => void saveName()} style={s.flexButton} />
              </View>
            </View>
          ) : null}

          <View style={s.actionRow}>
            <PrimaryButton label={tr("Học từ mới{value1}", { value1: summary.newCount ? ` (${summary.newCount})` : "" })} disabled={!summary.newCount} onPress={() => router.push({ pathname: "/english/decks/[id]/learn", params: { id } } as Href)} style={s.flexButton} />
            <PrimaryButton variant="secondary" label={tr("Ôn tập{value1}", { value1: due ? ` (${due})` : "" })} disabled={!due} onPress={() => router.push({ pathname: "/english/review", params: { deckId: id } } as Href)} style={s.flexButton} />
          </View>
          <View style={s.actionGrid}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("Thêm từ")} onPress={() => router.push({ pathname: "/english/bulk", params: { deck: id } } as Href)} style={s.toolAction}><Ionicons name="add-circle-outline" size={22} color={p.primary} /><Text style={{ color: p.primary, fontWeight: "700" }}>{tr("Thêm từ")}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("Chia sẻ bộ từ")} disabled={sharing} onPress={() => void share()} style={s.toolAction}><Ionicons name="share-social-outline" size={21} color={p.primary} /><Text style={{ color: p.primary, fontWeight: "700" }}>{sharing ? tr("Đang tạo mã…") : tr("Chia sẻ")}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("Luyện thêm")} accessibilityState={{ expanded: showTools }} onPress={() => setShowTools(value => !value)} style={s.toolAction}><Ionicons name="ellipsis-horizontal" size={22} color={p.primary} /><Text style={{ color: p.primary, fontWeight: "700" }}>{tr("Luyện thêm")}</Text></Pressable>
          </View>

          {showTools ? <View style={s.actionGrid}>
            <PrimaryButton variant="secondary" icon="♫" label={tr("Luyện nghe")} disabled={!due} onPress={() => router.push({ pathname: "/english/review", params: { deckId: id, mode: "LISTENING" } } as Href)} style={s.gridButton} />
            <PrimaryButton variant="secondary" icon="✎" label={tr("Quiz chính tả")} disabled={!due} onPress={() => router.push({ pathname: "/english/review", params: { deckId: id, mode: "SPELLING" } } as Href)} style={s.gridButton} />
            <PrimaryButton variant="secondary" icon="↻" label={tr("Ôn flashcard SRS")} disabled={!due} onPress={() => router.push({ pathname: "/english/review", params: { deckId: id, mode: "MEANING" } } as Href)} style={s.gridButton} />
          </View> : null}

          <View style={[s.panel, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View style={s.searchRow}>
              <Ionicons name="search-outline" size={22} color={p.textMuted} />
              <TextInput accessibilityLabel={tr("Tìm từ trong bộ tiếng Anh")} value={queryDraft} onChangeText={setQueryDraft} onSubmitEditing={applySearch} placeholder={tr("Ví dụ: achieve, đạt được")} placeholderTextColor={p.textMuted} returnKeyType="search" style={[s.input, s.searchInput, { color: p.textPrimary, borderColor: p.border, backgroundColor: p.surfaceSubtle }]} />
              <Pressable accessibilityRole="button" disabled={!queryDraft.trim()} onPress={applySearch} style={[s.searchButton, { backgroundColor: queryDraft.trim() ? p.primary : p.surfaceSubtle }]}><Text style={{ color: queryDraft.trim() ? "#fff" : p.textMuted, fontWeight: "900" }}>{tr("Tìm")}</Text></Pressable>
            </View>
            {query ? <Pressable accessibilityRole="button" onPress={() => { setQuery(""); setQueryDraft(""); }} style={s.clearSearch}><Text style={{ color: p.primary, fontWeight: "800" }}>{tr("Bỏ lọc “{value1}”", { value1: query })}</Text></Pressable> : null}
          </View>

          <View style={[s.panel, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View style={s.progressHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[s.eyebrow, { color: p.primary }]}>{tr("TIẾN ĐỘ")}</Text>
                <Text style={[s.progressTitle, { color: p.textPrimary }]}>{tr("Đã học {value1}/{value2}", { value1: studied, value2: totalActive })}</Text>
              </View>
              <Text style={[s.percent, { color: p.primary }]}>{progress}%</Text>
            </View>
            <View style={[s.progressTrack, { backgroundColor: p.surfaceSubtle }]}><View style={[s.progressFill, { backgroundColor: p.primary, width: `${progress}%` }]} /></View>
            <Text style={{ color: p.textSecondary }}>{tr("{value1} đã biết · {value2} bỏ qua · {value3} đến hạn · {value4} chưa học", { value1: summary.knownCount, value2: summary.suspended, value3: due, value4: summary.newCount })}</Text>
            <Text style={[s.chartTitle, { color: p.textPrimary }]}>{tr("Mức nhớ")}</Text>
            <View style={s.levelRow}>
              {summary.levels.map((count, index) => (
                <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: selectedLevel === index + 1 }} accessibilityLabel={tr("Lọc cấp {value1}: {value2} từ", { value1: index === 5 ? tr("nhớ sâu") : index + 1, value2: count })} onPress={() => setSelectedLevel((value) => value === index + 1 ? null : index + 1)} style={[s.levelColumn, selectedLevel === index + 1 && { backgroundColor: p.primaryLight }]}>
                  <View style={[s.levelTrack, { backgroundColor: p.surfaceSubtle }]}><View style={[s.levelBar, { height: `${count ? Math.max(12, count / Math.max(1, ...summary.levels) * 100) : 0}%`, backgroundColor: ENGLISH_LEVEL_COLORS[index] }]} /></View>
                  <Text style={{ color: p.textSecondary, fontWeight: "800", fontSize: 12 }}>{index === 5 ? tr("Sâu") : index + 1}</Text>
                  <Text style={{ color: p.textPrimary, fontWeight: "800", fontSize: 12 }}>{count}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: p.textMuted, textAlign: "center", fontSize: 12 }}>{selectedLevel ? tr("Đang lọc các từ cấp {value1}", { value1: selectedLevel }) : tr("Chạm vào mức nhớ để lọc danh sách từ đã tải")}</Text>
          </View>

          <View style={s.listHeading}>
            <Text style={[s.sectionTitle, { color: p.textPrimary }]}>{query || selectedLevel ? tr("Từ phù hợp") : tr("Từ trong bộ này")} ({visibleCards.length}{nextCursor ? "+" : ""})</Text>
            {selectedLevel ? <Pressable accessibilityRole="button" onPress={() => setSelectedLevel(null)} style={s.clearSearch}><Text style={{ color: p.primary, fontWeight: "800" }}>{tr("Xóa lọc")}</Text></Pressable> : null}
          </View>
          <View style={s.filterRow}>
            {([ ["all", "Tất cả"], ["NEW", "Chưa học"], ["LEARNING", "Đang học"], ["SUSPENDED", "Đã bỏ qua"] ] as const).map(([value, label]) => (
              <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: filter === value }} onPress={() => { setFilter(value); setSelectedLevel(null); }} style={[s.filter, { backgroundColor: filter === value ? p.primary : p.surface, borderColor: p.border }]}><Text style={{ color: filter === value ? "#fff" : p.textPrimary, fontWeight: "800" }}>{tr(label)}</Text></Pressable>
            ))}
          </View>
          {loading ? <ActivityIndicator color={p.primary} /> : visibleCards.length ? visibleCards.map((card) => (
            <EnglishPersonalWordCard key={card.id} card={card} compact showStartAction={false} busy={busyCard === card.id} onStart={() => void cardAction(card, "learn")} onSuspend={() => void cardAction(card, card.suspended ? "restore" : "skip")} />
          )) : <View style={[s.emptyCard, { backgroundColor: p.surface, borderColor: p.border }]}><Text style={{ color: p.textSecondary }}>{selectedLevel ? tr("Các từ cấp này chưa nằm trong phần đang tải.") : tr("Chưa có từ phù hợp. Hãy thêm từ hoặc đổi bộ lọc.")}</Text></View>}
          {nextCursor ? <PrimaryButton variant="secondary" label={loadingMore ? tr("Đang tải thêm…") : tr("Tải thêm từ")} loading={loadingMore} onPress={() => void loadMore()} /> : null}
          <Pressable accessibilityRole="button" disabled={saving} onPress={archive} style={s.toolAction}><Ionicons name="trash-outline" size={20} color={p.error} /><Text style={{ color: p.error }}>{tr("Đưa bộ từ vào thùng rác")}</Text></Pressable>
        </>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 90 },
  heroCopy: { flex: 1, gap: 5 },
  deckName: { fontSize: 31, fontWeight: "900" },
  deckCount: { fontSize: 17 },
  renameButton: { minHeight: 48, borderRadius: 30, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", gap: 7 },
  panel: { borderWidth: 1, borderRadius: 22, padding: 16, gap: 12 },
  eyebrow: { fontSize: 13, fontWeight: "900", letterSpacing: 0.8 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, fontSize: 16 },
  actionRow: { flexDirection: "row", gap: 8 },
  flexButton: { flex: 1 },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  toolAction: { minHeight: 44, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", gap: 6 },
  gridButton: { flexBasis: "48%", flexGrow: 1, minHeight: 48 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: { flex: 1, minWidth: 0 },
  searchButton: { minWidth: 76, minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingHorizontal: 12 },
  clearSearch: { minHeight: 40, justifyContent: "center", alignSelf: "flex-start" },
  progressHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  progressTitle: { fontSize: 24, fontWeight: "900" },
  percent: { fontSize: 30, fontWeight: "900" },
  progressTrack: { height: 9, borderRadius: 99, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  chartTitle: { fontSize: 19, fontWeight: "900", marginTop: 2 },
  levelRow: { flexDirection: "row", alignItems: "stretch", gap: 5, minHeight: 100 },
  levelColumn: { flex: 1, minWidth: 0, borderRadius: 12, padding: 4, alignItems: "center", justifyContent: "flex-end", gap: 4 },
  levelTrack: { height: 55, width: "100%", borderRadius: 9, overflow: "hidden", justifyContent: "flex-end" },
  levelBar: { width: "100%", minHeight: 0, borderRadius: 9 },
  learnPanel: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 12 },
  sectionTitle: { fontSize: 22, fontWeight: "900" },
  reviewPanel: { borderRadius: 22, padding: 18, gap: 13 },
  reviewHeading: { flexDirection: "row", alignItems: "center", gap: 10 },
  listHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  filter: { minHeight: 40, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, justifyContent: "center" },
  emptyCard: { borderWidth: 1, borderRadius: 18, minHeight: 100, padding: 16, alignItems: "center", justifyContent: "center" },
  loading: { minHeight: 160, alignItems: "center", justifyContent: "center", gap: 12 },
  alert: { padding: 14, borderRadius: 14, gap: 5 },
  touch: { minHeight: 44, justifyContent: "center" },
});
