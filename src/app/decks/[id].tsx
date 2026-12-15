import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  type Href,
} from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { ChineseScreen as Screen } from "@/components/ChineseScreen";
import { EmptyState } from "@/components/EmptyState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { VocabularyCard } from "@/components/VocabularyCard";
import { Disclosure } from "@/components/chinese/Disclosure";
import { LearningGuide } from "@/components/visual/LearningGuide";
import { designColors, radius, spacing, themedCard } from "@/constants/design";
import { getDeckShareProgress, resetDeckProgress } from "@/db/deck-progress";
import { deletePersonalDeck, getDeckVocabulary, getDueVocabulary, listPersonalDecks, removeVocabularyFromDeck, renamePersonalDeck } from "@/db/repository";
import { useModalAnimationType } from "@/hooks/use-reduced-motion";
import { createSharedDeckPayload } from "@/services/decks/share-code";
import { publishShortDeck } from "@/services/decks/short-share";
import { useTranslate } from '@/services/i18n/use-translate';
import { normalizePinyinInput } from "@/services/pinyin/pinyin";
import { searchHanziCandidates, type PinyinHanziCandidate } from "@/services/pinyin-ime/candidateSearch";
import { useTheme, useThemeStyles } from "@/theme/ThemeProvider";
import type { Vocabulary } from "@/types/models";

const levelColors = [
  "#F6A134",
  "#F7D34A",
  "#9FD66D",
  "#35BE79",
  "#3BC0D9",
  "#3475EB",
] as const;

export default function DeckDetail() {
  const tr = useTranslate();
  const { id, celebrate } = useLocalSearchParams<{ id: string; celebrate?: string }>();
  const [celebrating, setCelebrating] = useState(celebrate === 'learn');
  useEffect(() => {
    if (celebrate === 'learn') router.setParams({ celebrate: undefined });
  }, [celebrate]);
  useFocusEffect(useCallback(() => () => setCelebrating(false), []));
  const db = useSQLiteContext();
  const theme = useTheme();
  const colors = designColors(theme);
  const card = themedCard(theme);
  const styles = useThemeStyles(createStyles);
  const [words, setWords] = useState<Vocabulary[]>([]);
  const [dueWords, setDueWords] = useState<Vocabulary[]>([]);
  const [name, setName] = useState("Bộ từ riêng");
  const [nameDraft, setNameDraft] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [learningLoading, setLearningLoading] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const modalAnimation = useModalAnimationType();
  const progressAction = useRef(false);
  const [shareVisible, setShareVisible] = useState(false);
  const [includeProgress, setIncludeProgress] = useState(true);
  const [sharedCode, setSharedCode] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const [shareError, setShareError] = useState("");
  const [resetVisible, setResetVisible] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  const [pinyinSearchInput, setPinyinSearchInput] = useState("");
  const [hanziCandidates, setHanziCandidates] = useState<PinyinHanziCandidate[]>([]);
  const [selectedSearchHanzi, setSelectedSearchHanzi] = useState("");
  const [appliedSearch, setAppliedSearch] = useState<{ pinyin: string; hanzi: string } | null>(null);
  const load = useCallback(() => {
    if (!id) return;
    Promise.all([
      getDeckVocabulary(db, id),
      listPersonalDecks(db),
      getDueVocabulary(db, 100, undefined, id),
    ]).then(([items, decks, due]) => {
        setWords(items);
        setDueWords(due);
        const deckName = decks.find((d) => d.id === id)?.name ?? "Bộ từ riêng";
        setName(deckName);
        setNameDraft(deckName);
      });
  }, [db, id]);
  useFocusEffect(load);
  useEffect(() => {
    const query = pinyinSearchInput.trim();
    if (!query) {
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchHanziCandidates(db, query, { limit: 8 })
        .then((candidates) => {
          if (!cancelled) setHanziCandidates(candidates);
        })
        .catch(() => {
          if (!cancelled) setHanziCandidates([]);
        });
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [db, pinyinSearchInput]);
  const unlearnedCount = words.filter(
    (word) => (word.status ?? "NEW") === "NEW",
  ).length;
  const learnedCount = words.filter(
    (word) => word.status === "LEARNING" && word.studied,
  ).length;
  const knownCount = words.filter((word) => word.status === "KNOWN").length;
  const skippedCount = words.filter((word) => word.status === "SKIPPED").length;
  const levelCounts = [1, 2, 3, 4, 5, 6].map(
    (level) =>
      words.filter(
        (word) =>
          word.status === "LEARNING" &&
          word.studied &&
          (word.masteryLevel ?? 0) === level,
      ).length,
  );
  const levelWords = selectedLevel
    ? words.filter((word) => word.status === "LEARNING" && word.studied && (word.masteryLevel ?? 0) === selectedLevel)
    : words;
  const visibleWords = !appliedSearch
    ? levelWords
    : levelWords.filter((word) => {
      if (appliedSearch.hanzi) {
        return word.simplified.includes(appliedSearch.hanzi) || word.traditional.includes(appliedSearch.hanzi);
      }
      const query = normalizePinyinInput(appliedSearch.pinyin);
      return Boolean(query) && normalizePinyinInput(word.pinyinNumeric || word.pinyin).includes(query);
    });
  const applyWordSearch = () => {
    const pinyin = pinyinSearchInput.trim();
    if (!pinyin && !selectedSearchHanzi) return;
    setAppliedSearch({ pinyin, hanzi: selectedSearchHanzi });
  };
  const clearWordSearch = () => {
    setPinyinSearchInput("");
    setSelectedSearchHanzi("");
    setHanziCandidates([]);
    setAppliedSearch(null);
  };
  const startReview = async () => {
    if (!id || !dueWords.length || reviewLoading) return;
    setReviewLoading(true);
    try {
      router.push({ pathname: "/review", params: { deckId: id, mode: "mixed" } } as Href);
    } finally {
      setReviewLoading(false);
    }
  };
  const startLearning = async () => {
    if (!id || !unlearnedCount || learningLoading) return;
    setLearningLoading(true);
    try {
      router.push({ pathname: "/learn/setup", params: { deckId: id } } as Href);
    } finally {
      setLearningLoading(false);
    }
  };
  const saveName = async () => {
    const nextName = nameDraft.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!id || !nextName || renaming) return;
    setRenaming(true);
    try {
      await renamePersonalDeck(db, id, nextName);
      setName(nextName);
      setNameDraft(nextName);
      setEditingName(false);
    } catch {
      Alert.alert(tr("Chưa thể đổi tên"), tr("Tên bộ từ không hợp lệ hoặc bộ từ không còn tồn tại."));
    } finally {
      setRenaming(false);
    }
  };
  const archive = async () => {
    if (!id || deleting) return;
    setDeleting(true);
    try {
      await deletePersonalDeck(db, id);
      router.replace("/decks");
    } catch {
      Alert.alert(tr("Chưa thể xóa bộ từ"), tr("Vui lòng thử lại sau."));
    } finally {
      setDeleting(false);
    }
  };
  const confirmArchive = () => {
    if (!id || deleting) return;
    Alert.alert(
      tr("Đưa bộ từ vào thùng rác?"),
      tr("Các từ, nghĩa đã chỉnh sửa và lịch ôn sẽ được giữ nguyên để bạn có thể khôi phục."),
      [
        { text: tr("Hủy"), style: "cancel" },
        {
          text: tr("Đưa vào thùng rác"),
          style: "destructive",
          onPress: () => void archive(),
        },
      ],
    );
  };
  const shareDeck = async () => {
    if (!id || !words.length) {
      Alert.alert(tr("Chưa có từ để chia sẻ"), tr("Hãy thêm ít nhất một từ vào bộ trước."));
      return;
    }
    if (progressAction.current) return;
    progressAction.current = true;
    setSharing(true);
    setShareError("");
    try {
      let code = sharedCode;
      if (!code) {
        const [currentWords, progress] = await Promise.all([
          getDeckVocabulary(db, id),
          includeProgress ? getDeckShareProgress(db, id) : Promise.resolve(undefined),
        ]);
        const payload = createSharedDeckPayload({ name }, currentWords, progress);
        code = await publishShortDeck(payload);
        setShareNotice("Mã 8 ký tự. Người nhận cần kết nối mạng để nhập.");
        setSharedCode(code);
      }
      await Share.share({
        title: tr("Bộ từ {value1}", { value1: (name) }),
        message: tr("Bộ từ {value1}{value2}. Nhập mã trong 4Chinese:\n{value3}", { value1: (name), value2: (includeProgress ? " kèm tiến độ học tại thời điểm chia sẻ (cần bản 4Chinese mới)" : " chỉ gồm từ vựng"), value3: (code) }),
      });
    } catch (error) {
      setShareError(error instanceof Error && error.name !== "AbortError" ? error.message
        : "Chưa tạo hoặc chia sẻ được mã 8 ký tự. Hãy kiểm tra kết nối rồi thử lại; tiến độ vẫn được giữ nguyên.");
    } finally {
      setSharing(false);
      progressAction.current = false;
    }
  };
  const resetProgress = async () => {
    if (!id || progressAction.current) return;
    progressAction.current = true;
    setResetting(true);
    setResetError("");
    try {
      await resetDeckProgress(db, id);
      setSelectedLevel(null);
      setSharedCode("");
      setResetVisible(false);
      load();
    } catch {
      setResetError("Chưa reset được. Thay đổi đã được hoàn tác; tiến độ vẫn được giữ nguyên.");
    } finally {
      setResetting(false);
      progressAction.current = false;
    }
  };
  const confirmRemoveWord = (word: Vocabulary) => {
    if (!id) return;
    Alert.alert(
      tr("Xóa từ này?"),
      tr("Bạn có chắc chắn muốn xóa “{value1}” khỏi bộ từ không?", { value1: word.simplified }),
      [
        { text: tr("Hủy"), style: "cancel" },
        {
          text: "OK",
          style: "destructive",
          onPress: () => {
            void removeVocabularyFromDeck(db, id, word.id).then((removed) => {
              if (!removed) return;
              setWords((current) => current.filter((item) => item.id !== word.id));
              setDueWords((current) => current.filter((item) => item.id !== word.id));
            });
          },
        },
      ],
    );
  };
  return (
    <Screen
      avoidKeyboard
      title={name}
      subtitle={tr("{value1} từ do bạn tự chọn", { value1: words.length })}
      right={(
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Đổi tên bộ từ")}
          onPress={() => setEditingName(true)}
          style={styles.renameTrigger}
        >
          <Text style={styles.renameTriggerIcon}>✎</Text>
          <Text style={styles.badge}>{tr("ĐỔI TÊN")}</Text>
        </Pressable>
      )}
    >
      {celebrating ? <View style={styles.celebration}>
        <LearningGuide mood="celebrate" size={92} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={styles.celebrationTitle}>{tr("Hoàn thành buổi học!")}</Text>
          <Text style={styles.celebrationCopy}>{tr("Thêm một bước trên hành trình tiếng Trung.")}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("Đóng lời chúc mừng")} onPress={() => setCelebrating(false)} style={styles.celebrationClose}>
          <Text style={{ color: theme.textSecondary, fontSize: 24 }}>{tr("×")}</Text>
        </Pressable>
      </View> : null}
      <View style={{ gap: spacing.sm }}>
        <PrimaryButton label={tr("Ôn tập từ đã học")} disabled={!dueWords.length} loading={reviewLoading} onPress={() => void startReview()} />
        <Text style={styles.reviewHint}>{dueWords.length ? tr("Ôn {value1} từ đến hạn", { value1: dueWords.length }) : tr("Chưa có từ đến hạn.")}</Text>
        <PrimaryButton variant="secondary" label={tr("Học thêm từ mới")} disabled={!unlearnedCount} loading={learningLoading} onPress={() => void startLearning()} />
        {!unlearnedCount ? <Text style={styles.learnHint}>{tr("Đã học hết từ mới trong bộ")}</Text> : null}
      </View>
      {editingName ? (
        <View style={[card, styles.renameCard]}>
          <Text style={styles.renameLabel}>{tr("TÊN BỘ TỪ")}</Text>
          <TextInput
            autoFocus
            maxLength={60}
            value={nameDraft}
            onChangeText={setNameDraft}
            onSubmitEditing={() => void saveName()}
            placeholder={tr("Nhập tên bộ từ")}
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            style={styles.renameInput}
          />
          <View style={styles.renameActions}>
            <PrimaryButton
              variant="secondary"
              label={tr("Hủy")}
              onPress={() => { setNameDraft(name); setEditingName(false); }}
              style={styles.renameButton}
            />
            <PrimaryButton
              label={tr("Lưu tên")}
              disabled={!nameDraft.trim() || nameDraft.trim() === name}
              loading={renaming}
              onPress={() => void saveName()}
              style={styles.renameButton}
            />
          </View>
        </View>
      ) : null}
      <Disclosure title={tr("Công cụ bộ từ")}>
      <PrimaryButton
        variant="secondary"
        icon="＋"
        label={tr("Thêm từ")}
        style={styles.addWordButton}
        onPress={() =>
          router.push({
            pathname: "/decks/bulk-add",
            params: { deckId: id },
          } as unknown as Href)
        }
      />
      <View style={styles.actionGrid}>
        <PrimaryButton
          variant="secondary"
          icon="↗"
          label={tr("Chia sẻ")}
          loading={sharing}
          style={styles.compactAction}
          disabled={!words.length || resetting}
          onPress={() => { setSharedCode(""); setShareNotice(""); setShareError(""); setShareVisible(true); }}
        />
        <PrimaryButton
          variant="secondary"
          icon="🎧"
          label={tr("Luyện nghe")}
          disabled={words.length < 2}
          style={styles.compactAction}
          onPress={() => router.push({ pathname: "/decks/listening", params: { deckId: id } } as Href)}
        />
        <PrimaryButton
          variant="secondary"
          icon="✎"
          label="Quiz"
          disabled={words.length < 2}
          style={styles.compactAction}
          onPress={() => router.push({ pathname: "/decks/quiz", params: { deckId: id } } as Href)}
        />
        <PrimaryButton
          variant="secondary"
          icon="🎙"
          label={tr("Phát âm AI")}
          disabled={!words.length}
          style={styles.compactAction}
          onPress={() => router.push({ pathname: "/decks/pronunciation", params: { deckId: id } } as Href)}
        />
      </View>
      <PrimaryButton variant="danger" label={tr("Đưa bộ từ vào thùng rác")} loading={deleting} onPress={confirmArchive} />
      </Disclosure>
      <View style={[card, styles.searchCard]}>
        <Text style={styles.searchTitle}>{tr("TÌM TRONG BỘ")}</Text>
        <View style={styles.searchInputRow}>
          <TextInput
            accessibilityLabel={tr("Nhập pinyin để tìm trong bộ từ")}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(value) => {
              setPinyinSearchInput(value);
              setSelectedSearchHanzi("");
              setAppliedSearch(null);
            }}
            onSubmitEditing={applyWordSearch}
            placeholder={tr("Ví dụ: xue, xué, xue2")}
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            style={styles.searchInput}
            value={pinyinSearchInput}
          />
          <Pressable
            accessibilityRole="button"
            disabled={!pinyinSearchInput.trim() && !selectedSearchHanzi}
            onPress={applyWordSearch}
            style={({ pressed }) => [styles.searchButton, (!pinyinSearchInput.trim() && !selectedSearchHanzi) && styles.searchButtonDisabled, pressed && styles.searchButtonPressed]}
          >
            <Text style={styles.searchButtonText}>{tr("Tìm")}</Text>
          </Pressable>
        </View>
        {pinyinSearchInput.trim() && hanziCandidates.length ? (
          <View style={styles.candidateArea}>
            <Text style={styles.candidateLabel}>{tr("GỢI Ý")}</Text>
            <View style={styles.candidateList}>
              {hanziCandidates.map((candidate) => {
                const hanzi = candidate.word.simplified;
                const selected = selectedSearchHanzi === hanzi;
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={candidate.word.id}
                    onPress={() => setSelectedSearchHanzi(hanzi)}
                    style={[styles.candidateChip, selected && styles.candidateChipSelected]}
                  >
                    <Text style={[styles.candidateHanzi, selected && styles.candidateHanziSelected]}>{hanzi}</Text>
                    <Text style={[styles.candidatePinyin, selected && styles.candidatePinyinSelected]}>{candidate.word.pinyin}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {appliedSearch ? (
          <View style={styles.searchResultRow}>
            <Text style={styles.searchResultText}>
                {appliedSearch.hanzi ? tr("{value1} · {value2} kết quả", { value1: appliedSearch.hanzi, value2: visibleWords.length }) : tr("{value1} · {value2} kết quả", { value1: appliedSearch.pinyin, value2: visibleWords.length })}
            </Text>
            <Pressable accessibilityRole="button" onPress={clearWordSearch}>
              <Text style={styles.clearSearch}>{tr("Xóa")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      <View style={[card, styles.progressCard]}>
        <View style={styles.progressHeader}>
          <View>
            <Text style={styles.progressEyebrow}>{tr("TIẾN ĐỘ")}</Text>
            <Text style={styles.progressTitle}>{tr("Đã học {value1}/{value2}", { value1: learnedCount, value2: words.length })}</Text>
          </View>
          <Text style={styles.progressPercent}>
            {words.length ? Math.round((learnedCount / words.length) * 100) : 0}%
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${words.length ? (learnedCount / words.length) * 100 : 0}%` },
            ]}
          />
        </View>
        <Text style={styles.progressMeta}>{tr("{value1} đã biết · {value2} bỏ qua · {value3} đến hạn", { value1: knownCount, value2: skippedCount, value3: dueWords.length })}</Text>
        <PrimaryButton variant="ghost" label={tr("Reset tiến độ bộ từ")} disabled={!words.length || sharing}
          onPress={() => { setResetError(""); setResetVisible(true); }} />
        <Disclosure title={tr("Mức nhớ · {value1} từ đã học", { value1: learnedCount })}>
        <View style={styles.levelChart}>
          {levelCounts.map((count, index) => (
            <Pressable accessibilityRole="button" accessibilityLabel={tr("{value1}: {value2} từ", { value1: index === 5 ? tr("Nhớ sâu") : tr("Cấp {value1}", { value1: (index + 1) }), value2: count })} accessibilityState={{ selected: selectedLevel === index + 1 }} key={index + 1} onPress={() => setSelectedLevel((level) => level === index + 1 ? null : index + 1)} style={[styles.levelColumn, selectedLevel === index + 1 && styles.levelColumnActive]}>
              <View style={styles.levelBarTrack}>
                <View
                  style={[
                    styles.levelBar,
                    {
                      backgroundColor: levelColors[index],
                      height: `${Math.max(
                        count ? 12 : 0,
                        words.length ? (count / words.length) * 100 : 0,
                      )}%`,
                    },
                  ]}
                />
              </View>
              <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.levelLabel}>{index + 1 === 6 ? tr("Sâu") : index + 1}</Text>
              <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.levelCount}>{count}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.chartHint}>{selectedLevel ? tr("Đang lọc: {value1}", { value1: selectedLevel === 6 ? tr("Nhớ sâu") : tr("Cấp {value1}", { value1: (selectedLevel) }) }) : tr("Chạm mức để lọc")}</Text>
        </Disclosure>
        {selectedLevel ? <PrimaryButton variant="ghost" label={tr("Bỏ lọc mức nhớ")} onPress={() => setSelectedLevel(null)} /> : null}
      </View>
      <Modal visible={shareVisible} transparent animationType={modalAnimation}
        onRequestClose={() => { if (!sharing) setShareVisible(false); }}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={[card, styles.modalContent]} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.progressTitle}>{tr("Chia sẻ bộ từ")}</Text>
            <View style={styles.shareToggle}>
              <Text style={[styles.progressMeta, { flex: 1 }]}>{tr("Kèm tiến độ học")}</Text>
              <Switch accessibilityLabel={tr("Kèm tiến độ học")} value={includeProgress} disabled={sharing}
                onValueChange={(value) => { setIncludeProgress(value); setSharedCode(""); setShareNotice(""); setShareError(""); }} />
            </View>
            <Text style={styles.progressMeta}>{includeProgress ? tr("Giữ từ đã học, mức nhớ và lịch ôn trên máy nhận. Tiến độ được chụp lúc tạo mã; hai máy tiếp tục học độc lập. Không chia sẻ ghi chú, XP hoặc lịch sử từng lượt ôn.") : tr("Chỉ gửi từ vựng. Người nhận giữ tiến độ riêng của họ.")}</Text>
            {sharedCode ? <>
              <Text style={styles.progressMeta}>{shareNotice}</Text>
              <TextInput accessibilityLabel={tr("Mã bộ từ đã tạo")} editable={false} selectTextOnFocus maxLength={8}
                value={sharedCode} style={[styles.renameInput, styles.shareCode]} />
              <Text style={styles.progressMeta}>{tr("Mã đã gửi không đổi khi bạn học thêm hoặc reset. Hãy tạo mã mới để chuyển tiến độ mới nhất.")}</Text>
            </> : null}
            {shareError ? <Text accessibilityRole="alert" style={{ color: theme.error }}>{shareError}</Text> : null}
            <PrimaryButton label={sharedCode ? tr("Chia sẻ lại mã") : tr("Tạo mã và chia sẻ")} loading={sharing} onPress={() => void shareDeck()} />
            <PrimaryButton variant="ghost" label={tr("Đóng")} disabled={sharing} onPress={() => setShareVisible(false)} />
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={resetVisible} transparent animationType={modalAnimation}
        onRequestClose={() => { if (!resetting) setResetVisible(false); }}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={[card, styles.modalContent]}>
            <Text accessibilityRole="header" style={styles.progressTitle}>{tr("Reset tiến độ bộ từ?")}</Text>
            <Text style={styles.progressMeta}>{tr("Đưa {value1} từ về chưa học, xóa lịch sử ôn và Sổ lỗi của các từ này. Nội dung, ghi chú, yêu thích, XP và thống kê tổng vẫn giữ nguyên.", { value1: words.length })}</Text>
            <Text style={[styles.progressMeta, { color: theme.error }]}>{tr("Từ dùng chung trong bộ khác cũng bị reset tiến độ. Thao tác này không có nút hoàn tác; nên tạo mã kèm tiến độ hoặc sao lưu trước.")}</Text>
            {resetError ? <Text accessibilityRole="alert" style={{ color: theme.error }}>{resetError}</Text> : null}
            <PrimaryButton variant="danger" label={tr("Xác nhận reset tiến độ")} loading={resetting} onPress={() => void resetProgress()} />
            <PrimaryButton variant="ghost" label={tr("Hủy")} disabled={resetting} onPress={() => setResetVisible(false)} />
          </ScrollView>
        </View>
      </Modal>
      <Disclosure title={tr("Học và ôn trong bộ")}>
      <View style={[card, styles.learnCard]}>
        <Text style={styles.learnEyebrow}>{tr("HỌC NGAY")}</Text>
        <Text style={styles.learnTitle}>
          {unlearnedCount ? tr("{value1} từ mới sẵn sàng", { value1: unlearnedCount }) : tr("Đã học hết từ mới trong bộ")}
        </Text>
        <Text style={styles.learnHint}>{tr("Số từ theo cài đặt phiên học và mục tiêu hôm nay.")}</Text>
        <PrimaryButton
          label={unlearnedCount ? tr("Chọn từ để học") : tr("Chưa có từ mới")}
          disabled={!unlearnedCount}
          loading={learningLoading}
          onPress={() => void startLearning()}
        />
      </View>
      <View style={[card, styles.reviewCard]}>
        <View style={styles.reviewHeader}>
          <View style={styles.reviewCopy}>
            <Text style={styles.reviewTitle}>{tr("Ôn tập")}</Text>
            <Text style={styles.reviewSubtitle}>
              {dueWords.length ? tr("{value1} từ đến hạn", { value1: dueWords.length }) : tr("Chưa có từ đến hạn")}
            </Text>
          </View>
          <Text style={styles.reviewIcon}>复</Text>
        </View>
        {dueWords.length ? (
          <>
            <View style={styles.reviewLevels}>
              {[1, 2, 3, 4, 5, 6].map((level) => {
                const count = dueWords.filter(
                  (word) => (word.masteryLevel ?? 0) === level,
                ).length;
                if (!count) return null;
                return (
                  <View key={level} style={styles.reviewLevel}>
                    <Text style={styles.reviewLevelLabel}>
                      {level === 6 ? tr("Nhớ sâu") : tr("Cấp {value1}", { value1: level })}
                    </Text>
                    <Text style={styles.reviewLevelCount}>{count}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.reviewHint}>{tr("Ôn theo lịch SRS của từng từ.")}</Text>
            <PrimaryButton
              label={tr("Ôn tập ngay ({value1})", { value1: dueWords.length })}
              loading={reviewLoading}
              onPress={() => void startReview()}
            />
          </>
        ) : (
          <Text style={styles.reviewEmptyText}>{tr("Chưa có từ đến hạn.")}</Text>
        )}
      </View>
      </Disclosure>
      <Text style={{ color: theme.textPrimary, fontSize: 18, fontWeight: "800" }}>{tr("Danh sách từ · {value1}", { value1: visibleWords.length })}</Text>
      {visibleWords.length ? (
        <View style={styles.list}>
          {visibleWords.map((word) => (
            <VocabularyCard
              key={word.id}
              word={word}
              onPress={() => router.push(`/word/${word.id}`)}
              onLongPress={() => confirmRemoveWord(word)}
            />
          ))}
        </View>
      ) : (
        <EmptyState
          icon="词"
          variant="vocabulary"
          scene="deck"
          title={words.length ? tr("Chưa có từ phù hợp bộ lọc") : tr("Bộ từ đang trống")}
          message={words.length ? "Xóa tìm kiếm hoặc bỏ lọc mức nhớ để xem toàn bộ từ." : "Thêm Hanzi bằng cách viết tay hoặc nhập bàn phím; app sẽ gợi ý Pinyin và nghĩa sẵn có."}
        />
      )}
    </Screen>
  );
}
function createStyles(theme: ReturnType<typeof useTheme>) { const colors = designColors(theme); return StyleSheet.create({
  celebration: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingLeft: spacing.xs, borderRadius: radius.lg, backgroundColor: theme.skillSurfaces.review },
  celebrationTitle: { color: theme.textPrimary, fontSize: 17, fontWeight: '900' },
  celebrationCopy: { color: theme.textSecondary, fontSize: 13, lineHeight: 19 },
  celebrationClose: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  renameTrigger: { flexDirection: "row", alignItems: "center", gap: 4 },
  renameTriggerIcon: { color: colors.primaryText, fontSize: 17, fontWeight: "900" },
  renameCard: { gap: spacing.sm },
  renameLabel: { color: colors.primaryText, fontSize: 10, fontWeight: "900", letterSpacing: 0.7 },
  renameInput: { minHeight: 50, borderWidth: 1.5, borderColor: colors.primary, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.text, backgroundColor: colors.background, fontSize: 17, fontWeight: "700" },
  renameActions: { flexDirection: "row", gap: spacing.sm },
  renameButton: { flex: 1 },
  addWordButton: { minHeight: 52 },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  compactAction: { width: "48%", minHeight: 44, paddingHorizontal: spacing.sm },
  searchCard: { gap: spacing.sm },
  searchTitle: { color: colors.primaryText, fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  searchHint: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
  searchInputRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  searchInput: { flex: 1, minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.background, color: colors.text, fontSize: 16, paddingHorizontal: spacing.md },
  searchButton: { minWidth: 72, minHeight: 50, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.primary },
  searchButtonDisabled: { opacity: 0.42 },
  searchButtonPressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  searchButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  candidateArea: { gap: spacing.xs },
  candidateLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  candidateList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  candidateChip: { minWidth: 64, alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingVertical: 7 },
  candidateChipSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  candidateHanzi: { color: colors.text, fontSize: 22, fontWeight: "900" },
  candidateHanziSelected: { color: colors.primaryText },
  candidatePinyin: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  candidatePinyinSelected: { color: colors.primaryText },
  searchResultRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  searchResultText: { flex: 1, color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  clearSearch: { color: colors.primaryText, fontSize: 12, fontWeight: "900" },
  progressCard: { gap: spacing.sm },
  progressHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progressEyebrow: { color: colors.primaryText, fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  progressTitle: { color: colors.text, fontSize: 21, fontWeight: "900", marginTop: 3 },
  progressPercent: { color: colors.primaryText, fontSize: 25, fontWeight: "900" },
  progressTrack: { height: 8, borderRadius: 99, overflow: "hidden", backgroundColor: colors.border },
  progressFill: { height: "100%", borderRadius: 99, backgroundColor: colors.primary },
  progressMeta: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  modalBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.lg, backgroundColor: theme.overlay },
  modalScroll: { width: "100%", maxWidth: 480, maxHeight: "90%", flexGrow: 0 },
  modalContent: { gap: spacing.md, backgroundColor: theme.surfaceElevated },
  shareToggle: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  shareCode: { minHeight: 64, fontSize: 25, letterSpacing: 4, textAlign: "center", fontWeight: "800" },
  chartTitle: { color: colors.text, fontSize: 16, fontWeight: "900", marginTop: spacing.xs },
  levelChart: { height: 76, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", gap: spacing.sm, paddingTop: spacing.xs },
  levelColumn: { flex: 1, height: "100%", alignItems: "center", justifyContent: "flex-end", gap: 2 },
  levelColumnActive: { backgroundColor: colors.primarySoft, borderRadius: radius.sm },
  levelBarTrack: { width: "100%", height: 48, justifyContent: "flex-end", backgroundColor: `${colors.primarySoft}66`, borderRadius: 7, overflow: "hidden" },
  levelBar: { width: "100%", backgroundColor: colors.primary, borderRadius: 7, minHeight: 0 },
  levelLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800" },
  levelCount: { color: colors.text, fontSize: 10, fontWeight: "800" },
  chartHint: { color: colors.textMuted, fontSize: 11, textAlign: "center" },
  learnCard: { gap: spacing.sm },
  learnEyebrow: { color: colors.primaryText, fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  learnTitle: { color: colors.text, fontSize: 19, fontWeight: "900" },
  learnHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  countChoices: { flexDirection: "row", gap: spacing.sm },
  countChoice: { minWidth: 72, paddingVertical: 10, borderRadius: radius.md, overflow: "hidden", textAlign: "center", color: colors.textMuted, fontWeight: "800", backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  countChoiceActive: { color: "#fff", backgroundColor: colors.primary, borderColor: colors.primary },
  reviewCard: { gap: spacing.md, backgroundColor: colors.primarySoft },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  reviewCopy: { flex: 1, gap: 3 },
  reviewTitle: { fontSize: 18, fontWeight: "900", color: colors.text },
  reviewSubtitle: { fontSize: 13, color: colors.textMuted },
  reviewIcon: { fontSize: 42, color: colors.primaryText, fontWeight: "900" },
  reviewLevels: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  reviewLevel: {
    minWidth: 74,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 2,
  },
  reviewLevelLabel: { fontSize: 10, color: colors.textMuted, fontWeight: "800" },
  reviewLevelCount: { fontSize: 19, color: colors.primaryText, fontWeight: "900" },
  reviewHint: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
  reviewEmptyText: { fontSize: 13, lineHeight: 20, color: colors.textMuted },
  badge: {
    fontSize: 10,
    fontWeight: "900",
    color: colors.primaryText,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 99,
  },
  list: { gap: spacing.md },
}); }
