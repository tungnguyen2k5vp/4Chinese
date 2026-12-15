import { router, type Href } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { AppLanguageSettings } from '@/components/AppLanguageSettings';
import { ChineseAIEntry } from "@/components/ChineseAIEntry";
import { LanguageSettings } from "@/components/LanguageSettings";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ReviewScheduleSettings } from '@/components/ReviewScheduleSettings';
import { Screen } from "@/components/Screen";
import { AccountIdentityCard } from '@/components/community/SocialUI';
import { designColors, radius, spacing, themedCard } from "@/constants/design";
import { exportLocalBackup, importLocalBackup } from "@/db/backup-repository";
import { getSettings, saveReviewSchedule, saveSettings } from "@/db/repository";
import { usePathAccess } from "@/hooks/use-path-access";
import { AnalyticsEvent, track } from "@/services/analytics/analytics-service";
import { getAppVersion, getAppVersionLabel } from '@/services/app/app-version';
import { createDeviceBackupArchive, hasArchiveRestorePoint, materializeArchiveImages, pickBackup, readRestorePointArchive,
  shareBackupArchive, validateLegacyImageUris, writeBackupArchiveFile, writeRestorePointArchive,
  type PickedBackup } from "@/services/backup/device-archive";
import { hasRestorePoint, readRestorePointText } from "@/services/backup/file";
import { parseLocalBackup } from "@/services/backup/format";
import { getIntlLocale, useTranslate } from '@/services/i18n/use-translate';
import { useLearningLanguage } from "@/services/languages/LanguageProvider";
import { getDailyStudyReminderPermission, syncDailyStudyReminder, type ReminderPermissionState } from "@/services/notifications/daily-study-reminder";
import type { ReviewSchedule } from '@/services/srs/review-schedule';
import { useAppStore } from "@/stores/app-store";
import { useTheme, useThemeStyles } from "@/theme/ThemeProvider";
import type { UserSettings } from "@/types/models";

export default function ProfileScreen() {
  const tr = useTranslate();
  const pathAccess = usePathAccess();
  const { preferences } = useLearningLanguage();
  const isEnglish = preferences.learningLanguage === "en";
  const db = useSQLiteContext();
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const global = useAppStore((s) => s.settings);
  const setGlobal = useAppStore((s) => s.setSettings);
  const [settings, setSettings] = useState<UserSettings | null>(global);
  const settingsWrites = useRef<Promise<unknown>>(Promise.resolve());
  const [backupAction, setBackupAction] = useState<"export" | "import" | null>(null);
  const [reminderPermission, setReminderPermission] = useState<ReminderPermissionState>("checking");
  const [restorePointAvailable, setRestorePointAvailable] = useState(() => Platform.OS !== 'web' && (hasArchiveRestorePoint() || hasRestorePoint()));
  useEffect(() => {
    if (!settings)
      getSettings(db).then((value) => {
        setSettings(value);
        setGlobal(value);
      });
  }, [db, setGlobal, settings]);
  useEffect(() => {
    let live = true;
    void getDailyStudyReminderPermission().then((permission) => { if (live) setReminderPermission(permission); });
    return () => { live = false; };
  }, []);
  const persistSettings = (write: () => Promise<UserSettings>) => {
    const pending = settingsWrites.current.catch(() => undefined).then(write);
    settingsWrites.current = pending;
    return pending.then(next => {
      setSettings(next);
      setGlobal(next);
      return next;
    });
  };
  const update = (patch: Partial<UserSettings>) => persistSettings(async () => {
    const next = { ...await getSettings(db), ...patch };
    await saveSettings(db, next);
    return next;
  });
  const updateReviewSchedule = async (schedule: ReviewSchedule | null) => {
    await persistSettings(() => saveReviewSchedule(db, schedule));
  };
  const updateReminder = async (
    patch: Partial<Pick<UserSettings, "dailyReminderEnabled" | "dailyReminderHour" | "dailyReminderMinute">>,
    requestPermission = false,
  ) => {
    if (!settings) return;
    try {
      const next = await update(patch);
      const result = await syncDailyStudyReminder(next, { requestPermission });
      if (result.status === "scheduled") {
        setReminderPermission("granted");
        if (patch.dailyReminderEnabled === true) track(AnalyticsEvent.DAILY_REMINDER_ENABLED);
        return;
      }
      if (result.status === "disabled") {
        if (patch.dailyReminderEnabled === false) track(AnalyticsEvent.DAILY_REMINDER_DISABLED);
        setReminderPermission(await getDailyStudyReminderPermission());
        return;
      }
      if (requestPermission) {
        await update({ dailyReminderEnabled: false });
      }
      setReminderPermission(result.status === "permission-required" ? "denied" : "unavailable");
      const message = result.status === "permission-required"
        ? "Bạn chưa cấp quyền thông báo. Hãy cho phép 4Chinese trong Cài đặt hệ thống rồi bật lại nhắc học."
        : result.status === "unsupported"
          ? "Nhắc học cục bộ hiện chỉ hỗ trợ trên Android và iOS."
          : "Chưa thể lên lịch nhắc học. Hãy thử lại sau.";
      Alert.alert(tr("Chưa bật được nhắc học"), message);
    } catch {
      if (requestPermission) {
        await update({ dailyReminderEnabled: false }).catch(() => undefined);
      }
      setReminderPermission("unavailable");
      Alert.alert(tr("Chưa bật được nhắc học"), tr("Đã có lỗi khi cập nhật lịch thông báo. Bạn có thể tiếp tục học bình thường."));
    }
  };
  const exportBackup = async () => {
    setBackupAction("export");
    try {
      const backup = await exportLocalBackup(db, getAppVersion());
      const bytes = await createDeviceBackupArchive(backup);
      const file = writeBackupArchiveFile(bytes);
      await shareBackupArchive(file);
    } catch (error) {
      Alert.alert(tr("Chưa thể sao lưu"), error instanceof Error ? error.message : tr("Đã có lỗi khi tạo tệp sao lưu."));
    } finally {
      setBackupAction(null);
    }
  };
  const restoreBackup = async (picked: PickedBackup) => {
    setBackupAction("import");
    try {
      const currentState = await exportLocalBackup(db, getAppVersion());
      const pointBytes = await createDeviceBackupArchive(currentState);
      await writeRestorePointArchive(pointBytes);
      setRestorePointAvailable(true);
      const backup = picked.kind === 'archive' ? await materializeArchiveImages(picked.value) : picked.value;
      if (picked.kind === 'legacy') validateLegacyImageUris(backup);
      await importLocalBackup(db, backup);
      const restoredSettings = await getSettings(db);
      setSettings(restoredSettings);
      setGlobal(restoredSettings);
      Alert.alert(tr("Đã khôi phục"), tr("Dữ liệu học đã được khôi phục toàn vẹn từ bản sao lưu."));
    } catch (error) {
      Alert.alert(tr("Không thể khôi phục"), error instanceof Error ? error.message : tr("Tệp sao lưu không hợp lệ."));
    } finally {
      setBackupAction(null);
    }
  };
  const chooseBackup = async () => {
    try {
      const picked = await pickBackup();
      if (!picked) return;
      const backup = picked.kind === 'archive' ? picked.value.backup : picked.value;
      Alert.alert(
        tr("Khôi phục bản sao lưu?"),
        tr("Bản sao lưu tạo lúc {value1}. Dữ liệu học cục bộ hiện tại sẽ được thay thế.", { value1: new Date(backup.createdAt).toLocaleString(getIntlLocale()) }),
        [
          { text: tr("Hủy"), style: "cancel" },
          { text: tr("Khôi phục"), style: "destructive", onPress: () => void restoreBackup(picked) },
        ],
      );
    } catch (error) {
      Alert.alert(tr("Không thể mở tệp"), error instanceof Error ? error.message : tr("Tệp sao lưu không hợp lệ."));
    }
  };
  const undoLastRestore = async () => {
    try {
      const archived = await readRestorePointArchive();
      const legacyText = archived ? null : await readRestorePointText();
      const picked: PickedBackup | null = archived ? { kind: 'archive', value: archived } :
        legacyText ? { kind: 'legacy', value: parseLocalBackup(legacyText) } : null;
      if (!picked) throw new Error('Không tìm thấy điểm khôi phục.');
      Alert.alert(tr("Hoàn tác lần khôi phục?"), tr("Dữ liệu hiện tại sẽ được lưu lại thành điểm khôi phục trước khi hoàn tác."), [
        { text: tr("Hủy"), style: 'cancel' },
        { text: tr("Hoàn tác"), onPress: () => void restoreBackup(picked) },
      ]);
    } catch (error) {
      Alert.alert(tr("Không thể hoàn tác"), error instanceof Error ? error.message : tr("Điểm khôi phục không hợp lệ."));
    }
  };
  if (!settings) return <Screen title={tr("Cài đặt")} />;
  return (
    <Screen
      title={tr("Cài đặt")}
      subtitle={tr("Dữ liệu học đang được lưu cục bộ trên thiết bị.")}
      safeAreaEdges={isEnglish ? ["top"] : ["bottom"]}
      compact={!isEnglish}
      avoidKeyboard={!isEnglish}
    >
      <AccountIdentityCard />
      <AppLanguageSettings />
      <LanguageSettings />
      {!isEnglish && settings ? <ReviewScheduleSettings settings={settings} onSave={updateReviewSchedule} /> : null}
      <PrimaryButton label={tr("Cộng đồng · bạn bè & tin nhắn")} variant="secondary" onPress={() => router.push('/community' as Href)} />
      {!isEnglish ? <View style={{ gap: 10 }}><ChineseAIEntry /><PrimaryButton label={tr("Cài đặt AI & quyền riêng tư")} variant="ghost" onPress={() => router.push('/ai/settings' as Href)} /></View> : null}
      {!isEnglish ? <View style={themedCard(theme)}>
        <Text style={styles.section}>{tr("Chế độ lộ trình")}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.label}>{tr("Mở khóa tất cả bài học")}</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20 }}>{pathAccess.allOpen ? tr("Học tự do · có thể mở mọi bài để trải nghiệm.") : tr("Học tuần tự · hoàn thành bài trước để mở bài sau.")}</Text>
          </View>
          <Switch accessibilityLabel={tr("Mở khóa tất cả bài học")} value={pathAccess.allOpen} disabled={!pathAccess.ready || pathAccess.saving} onValueChange={value => void pathAccess.change(value)} />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, lineHeight: 18, marginTop: 8 }}>{tr("Tắt để trở lại thứ tự cũ. Bật/tắt không đánh dấu hoàn thành hoặc đổi tiến độ học và lịch ôn.")}</Text>
        {pathAccess.error ? <View><Text accessibilityRole="alert" style={{ color: theme.error }}>{tr(pathAccess.error)}</Text><PrimaryButton label={tr("Thử lại chế độ lộ trình")} variant="secondary" onPress={() => void pathAccess.load()} /></View> : null}
      </View> : null}
      {!isEnglish ? <View style={themedCard(theme)}>
        {__DEV__ ? <PrimaryButton label={tr("Kiểm thử bộ từ tiếng Anh · V7")} variant="secondary" onPress={() => router.push('/english' as Href)} /> : null}
        <Text style={styles.section}>{tr("Mục tiêu tiếng Trung mỗi ngày")}</Text>
        <Text style={styles.label}>{tr("Từ mới mỗi ngày")}</Text>
        <View style={styles.choiceRow}>
          {[5, 10, 15, 20, 30, 50, 75, 100].map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              aria-checked={settings.dailyNewWordGoal === value}
              accessibilityState={{ checked: settings.dailyNewWordGoal === value }}
              onPress={() => void update({ dailyNewWordGoal: value })}
              style={[
                styles.choice,
                settings.dailyNewWordGoal === value && styles.choiceActive,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  settings.dailyNewWordGoal === value &&
                    styles.choiceTextActive,
                ]}
              >
                {value}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>{tr("Từ tối đa mỗi buổi học")}</Text>
        <View style={styles.choiceRow}>
          {([5, 10, 15, 20, 30, 50, 75, 100] as const).map((value) => (
            <Pressable key={value} accessibilityRole="radio" aria-checked={settings.learnSessionSize === value} accessibilityState={{ checked: settings.learnSessionSize === value }} onPress={() => void update({ learnSessionSize: value })} style={[styles.choice, settings.learnSessionSize === value && styles.choiceActive]}>
              <Text style={[styles.choiceText, settings.learnSessionSize === value && styles.choiceTextActive]}>{value}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>{tr("Thời lượng học mỗi ngày")}</Text>
        <View style={styles.choiceRow}>
          {[15, 30, 45, 60].map((value) => (
            <Pressable
              key={value}
              onPress={() => void update({ dailyStudyMinutes: value })}
              style={[
                styles.choice,
                settings.dailyStudyMinutes === value && styles.choiceActive,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  settings.dailyStudyMinutes === value && styles.choiceTextActive,
                ]}
              >{tr("{value1} phút", { value1: value })}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>{tr("Cách tự đánh giá khi ôn")}</Text>
        <View style={styles.choiceRow}>
          <Pressable
            onPress={() => void update({ reviewStyle: "automatic" })}
            style={[
              styles.choice,
              settings.reviewStyle === "automatic" && styles.choiceActive,
            ]}
          >
            <Text
              style={[
                styles.choiceText,
                settings.reviewStyle === "automatic" && styles.choiceTextActive,
              ]}
            >{tr("Tự động · 2 nút")}</Text>
          </Pressable>
          <Pressable
            onPress={() => void update({ reviewStyle: "self-rating" })}
            style={[
              styles.choice,
              settings.reviewStyle === "self-rating" && styles.choiceActive,
            ]}
          >
            <Text
              style={[
                styles.choiceText,
                settings.reviewStyle === "self-rating" && styles.choiceTextActive,
              ]}
            >{tr("Tự chấm · 4 mức")}</Text>
          </Pressable>
        </View>
      </View> : null}
      <View style={themedCard(theme)}>
        <Text style={styles.section}>{tr("Nhắc học hằng ngày")}</Text>
        <Setting
          label={tr("Nhắc tôi học mỗi ngày")}
          value={settings.dailyReminderEnabled}
          onChange={(value) => void updateReminder({ dailyReminderEnabled: value }, value)}
        />
        <Text style={styles.copy}>
          {reminderPermission === "denied" ? tr("Quyền thông báo đang tắt trong cài đặt hệ thống.") : tr("Thông báo được lên lịch ngay trên thiết bị; không gửi giờ học hay dữ liệu từ vựng lên máy chủ.")}
        </Text>
        {settings.dailyReminderEnabled ? <>
          <Text style={styles.label}>{tr("Giờ nhắc mỗi ngày")}</Text>
          <View style={styles.choiceRow} accessibilityRole="radiogroup" accessibilityLabel={tr("Chọn giờ nhắc học")}>
            {[18, 19, 20, 21].map((hour) => {
              const selected = settings.dailyReminderHour === hour && settings.dailyReminderMinute === 0;
              return <Pressable
                key={hour}
                accessibilityRole="radio"
                accessibilityLabel={tr("Nhắc lúc {value1}:00", { value1: String(hour).padStart(2, "0") })}
                accessibilityState={{ selected }}
                onPress={() => void updateReminder({ dailyReminderHour: hour, dailyReminderMinute: 0 })}
                style={[styles.choice, selected && styles.choiceActive]}
              >
                <Text style={[styles.choiceText, selected && styles.choiceTextActive]}>{String(hour).padStart(2, "0")}:00</Text>
              </Pressable>;
            })}
          </View>
          <Text style={styles.copy}>{tr("Android có thể giao thông báo trễ khi bật chế độ tiết kiệm pin.")}</Text>
        </> : null}
      </View>
      <View style={themedCard(theme)}>
        <Text style={styles.section}>{isEnglish ? tr("Trải nghiệm chung") : tr("Trải nghiệm học tiếng Trung")}</Text>
        {!isEnglish ? (
          <>
            <Setting
              label={tr("Hiện Pinyin")}
              value={settings.pinyinVisibility}
              onChange={(value) => void update({ pinyinVisibility: value })}
            />
            <Setting
              label={tr("Màu thanh điệu")}
              value={settings.toneColorEnabled}
              onChange={(value) => void update({ toneColorEnabled: value })}
            />
          </>
        ) : null}
        {!isEnglish ? (
          <>
            <Setting
              label={tr("Âm thanh")}
              value={settings.soundEnabled}
              onChange={(value) => void update({ soundEnabled: value })}
            />
            <Setting
              label={tr("Tự phát âm khi ôn")}
              value={settings.autoPlayAudio}
              onChange={(value) => void update({ autoPlayAudio: value })}
            />
            <Text style={styles.copy}>{tr("Khi học từ mới, mỗi từ phát âm một lần lúc xuất hiện nếu Âm thanh đang bật. Chạm loa để nghe lại.")}</Text>
            <Text style={styles.label}>{tr("Tốc độ phát âm")}</Text>
            <View style={styles.choiceRow}>
              {[0.6, 0.8, 1, 1.2].map((value) => (
                <Pressable
                  key={value}
                  onPress={() => void update({ speechRate: value })}
                  style={[styles.choice, settings.speechRate === value && styles.choiceActive]}
                >
                  <Text style={[styles.choiceText, settings.speechRate === value && styles.choiceTextActive]}>{tr("{value1}×", { value1: value.toFixed(1) })}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        <Setting
          label={tr("Rung phản hồi")}
          value={settings.hapticEnabled}
          onChange={(value) => void update({ hapticEnabled: value })}
        />
        <Text style={styles.label}>{tr("Giao diện")}</Text>
        <View style={styles.choiceRow} accessibilityRole="radiogroup">
          {([
            ["system", "Theo hệ thống"],
            ["light", "Sáng"],
            ["dark", "Tối"],
          ] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: settings.themeMode === value }}
            onPress={() => void update({ themeMode: value })} style={[styles.choice, settings.themeMode === value && styles.choiceActive]}>
            <Text style={[styles.choiceText, settings.themeMode === value && styles.choiceTextActive]}>{tr(label)}</Text>
          </Pressable>)}
        </View>
        <Text style={styles.label}>{tr("Hiệu ứng động")}</Text>
        <View style={styles.choiceRow} accessibilityRole="radiogroup">
          {([
            ["full", "Đầy đủ"],
            ["reduced", "Giảm"],
            ["off", "Tắt"],
          ] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: settings.motionMode === value }}
            onPress={() => void update({ motionMode: value })} style={[styles.choice, settings.motionMode === value && styles.choiceActive]}>
            <Text style={[styles.choiceText, settings.motionMode === value && styles.choiceTextActive]}>{tr(label)}</Text>
          </Pressable>)}
        </View>
      </View>
      <View style={themedCard(theme)}>
        <Text style={styles.section}>{isEnglish ? tr("Dữ liệu tiếng Trung & ứng dụng") : tr("Dữ liệu & nguồn")}</Text>
        <Text style={styles.copy}>{tr("SQLite lưu từ vựng, lịch cấp nhớ, ghi chú và thống kê. Chỉ tải bản sao lưu lên máy chủ khi bạn chủ động chọn.")}</Text>
        <Text style={styles.version}>{getAppVersionLabel()}</Text>
      </View>
      <View style={[themedCard(theme), styles.backupCard]}>
        <Text style={styles.section}>{isEnglish ? tr("Sao lưu dữ liệu tiếng Trung") : tr("Sao lưu dữ liệu")}</Text>
        <Text style={styles.copy}>{tr("Xuất bộ từ riêng, ảnh, tiến độ, lịch ôn, ghi chú và thống kê vào một tệp ZIP.")}</Text>
        {isEnglish ? <Text style={styles.copy}>{tr("Dữ liệu tiếng Anh được sao lưu riêng trong Bộ từ tiếng Anh; hiện chưa có tệp gộp hai ngôn ngữ.")}</Text> : null}
        <View style={styles.backupActions}>
          <Pressable
            accessibilityRole="button"
            disabled={backupAction !== null}
            onPress={() => void exportBackup()}
            style={[styles.backupButton, backupAction !== null && styles.backupButtonDisabled]}
          >
            <Text style={styles.backupButtonText}>{backupAction === "export" ? tr("Đang tạo…") : tr("Xuất sao lưu")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={backupAction !== null}
            onPress={() => void chooseBackup()}
            style={[styles.restoreButton, backupAction !== null && styles.backupButtonDisabled]}
          >
            <Text style={styles.restoreButtonText}>{backupAction === "import" ? tr("Đang khôi phục…") : tr("Khôi phục")}</Text>
          </Pressable>
        </View>
        {restorePointAvailable ? <Pressable accessibilityRole="button" disabled={backupAction !== null}
          onPress={() => void undoLastRestore()} style={[styles.restoreButton, backupAction !== null && styles.backupButtonDisabled]}>
          <Text style={styles.restoreButtonText}>{tr("Hoàn tác lần khôi phục gần nhất")}</Text>
        </Pressable> : null}
        <Pressable accessibilityRole="button" onPress={() => router.push('/cloud' as Href)}
          style={styles.restoreButton}>
          <Text style={styles.restoreButtonText}>{tr("Sao lưu đám mây (tự chọn)")}</Text>
        </Pressable>
        <Text style={styles.backupHint}>{tr("App lưu điểm khôi phục ZIP trước khi nhập. Nếu nhập lỗi, dữ liệu cũ được giữ nguyên.")}</Text>
      </View>
    </Screen>
  );
}
function Setting({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const tr = useTranslate();
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.setting}>
      <Text style={styles.settingText}>{tr(label)}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        trackColor={{ true: theme.primarySoft }}
        thumbColor={value ? theme.primary : undefined}
      />
    </View>
  );
}
function createStyles(theme: ReturnType<typeof useTheme>) {
  const colors = designColors(theme);
  return StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontSize: 30, fontWeight: "800" },
  name: { color: colors.text, fontSize: 17, fontWeight: "800" },
  offline: { color: colors.success, fontSize: 11, marginTop: 5 },
  section: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    marginVertical: spacing.sm,
  },
  choiceRow: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  choice: {
    minWidth: 50,
    minHeight: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceText: { color: colors.textMuted, fontWeight: "700" },
  choiceTextActive: { color: "#fff" },
  setting: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  settingText: { color: colors.text, fontSize: 15 },
  copy: { color: colors.textMuted, lineHeight: 21 },
  version: {
    color: colors.primaryText,
    fontWeight: "700",
    fontSize: 12,
    marginTop: spacing.md,
  },
  backupCard: { gap: spacing.sm },
  backupActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  backupButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  restoreButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  backupButtonDisabled: { opacity: 0.55 },
  backupButtonText: { color: "#fff", fontWeight: "800" },
  restoreButtonText: { color: colors.primaryText, fontWeight: "800" },
  backupHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
}); }
