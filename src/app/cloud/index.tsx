import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { card as baseCard, spacing } from '@/constants/design';
import { exportLocalBackup, importLocalBackup } from '@/db/backup-repository';
import { getSettings } from '@/db/repository';
import { getSyncCursorState } from '@/db/sync-state';
import { getAppVersion } from '@/services/app/app-version';
import { type ParsedBackupArchive } from '@/services/backup/archive';
import { createDeviceBackupArchive, materializeArchiveImages, writeRestorePointArchive } from '@/services/backup/device-archive';
import { deleteCloudBackup, downloadCloudBackup, listCloudBackups, uploadCloudBackup,
  type CloudBackupItem } from '@/services/cloud/backup';
import { getCloudClient, getCloudDeviceId, getCommunityClient, connectPrimaryAccountForCloud, disconnectPrimaryAccountFromCloud } from '@/services/cloud/client';
import { runManualSync, type InitialSyncMode } from '@/services/cloud/manual-sync';
import { translateNow, getIntlLocale, useTranslate } from '@/services/i18n/use-translate';
import { useAppStore } from '@/stores/app-store';
import { useTheme, useThemeStyles } from '@/theme/ThemeProvider';
import type { ThemeTokens } from '@/theme/tokens';

export default function CloudBackupScreen() {
  const tr = useTranslate();
  const [client, setClient] = useState(getCloudClient);
  const [primaryEmail, setPrimaryEmail] = useState('');
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const db = useSQLiteContext();
  const setSettings = useAppStore((state) => state.setSettings);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<CloudBackupItem[]>([]);

  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.auth.getUser().then(({ data }) => { if (live) { setSignedIn(!!data.user); setSignedInEmail(data.user?.email ?? ''); } });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (live) { setSignedIn(!!session?.user); setSignedInEmail(session?.user.email ?? ''); }
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, [client]);
  useEffect(() => {
    let live = true;
    void getCommunityClient()?.auth.getSession().then(({ data }) => { if (live && data.session?.user.email_confirmed_at) setPrimaryEmail(data.session.user.email ?? ''); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!client || !signedIn) return;
    let live = true;
    void listCloudBackups(client).then((backups) => { if (live) setItems(backups); })
      .catch(() => { /* The manual refresh button exposes retry without blocking offline use. */ });
    return () => { live = false; };
  }, [client, signedIn]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); }
    catch (error) { Alert.alert(tr("Chưa thực hiện được"), error instanceof Error ? error.message : tr("Vui lòng thử lại.")); }
    finally { setBusy(false); }
  };

  const refresh = () => run(async () => { if (client) setItems(await listCloudBackups(client)); });
  const syncNow = (initialMode: InitialSyncMode) => run(async () => {
    if (!client) return;
    const result = await runManualSync(db, client, await getCloudDeviceId(), initialMode);
    setSettings(await getSettings(db));
    if (result.pushed.errorCode) Alert.alert(tr("Đồng bộ sẽ thử lại"), tr("Đã gửi {value1}/{value2} thay đổi · còn {value3} đang chờ. Mã: {value4}", { value1: result.pushed.completed, value2: result.pushed.attempted, value3: result.pushed.deferred, value4: result.pushed.errorCode }));
    else Alert.alert(tr("Đã đồng bộ"), tr("Đã gửi {value1}/{value2} thay đổi · nhận {value3} thay đổi.", { value1: result.pushed.completed, value2: result.pushed.attempted, value3: result.pulled }));
  });
  const requestSync = () => run(async () => {
    if (!client) return;
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new Error('Cần đăng nhập trước khi đồng bộ.');
    const state = await getSyncCursorState(db, data.user.id);
    if (state.initialSyncCompletedAt) { syncNow('PREFER_LOCAL'); return; }
    Alert.alert(tr("Lần đồng bộ đầu tiên"), tr("Nếu tài khoản này đã dùng trên máy khác, chọn “Dùng cloud”. Nếu bạn muốn đưa dữ liệu máy này lên tài khoản, chọn “Giữ máy này”."), [
      { text: tr("Hủy"), style: 'cancel' },
      { text: tr("Dùng cloud"), onPress: () => syncNow('PREFER_REMOTE') },
      { text: tr("Giữ máy này"), onPress: () => syncNow('PREFER_LOCAL') },
    ]);
  });
  const signIn = (register: boolean) => run(async () => {
    if (!client) return;
    if (!email.trim() || password.length < 6) throw new Error('Nhập email và mật khẩu ít nhất 6 ký tự.');
    const result = register
      ? await client.auth.signUp({ email: email.trim(), password })
      : await client.auth.signInWithPassword({ email: email.trim(), password });
    if (result.error) throw result.error;
    setPassword('');
    if (register && !result.data.session) Alert.alert(tr("Kiểm tra email"), tr("Xác nhận email trước khi đăng nhập."));
    else setItems(await listCloudBackups(client));
  });

  const restore = (parsed: ParsedBackupArchive) => run(async () => {
    const before = await exportLocalBackup(db, getAppVersion());
    await writeRestorePointArchive(await createDeviceBackupArchive(before));
    const backup = await materializeArchiveImages(parsed);
    await importLocalBackup(db, backup);
    setSettings(await getSettings(db));
    Alert.alert(tr("Đã khôi phục"), tr("Dữ liệu cục bộ đã được thay bằng bản sao lưu. Có thể hoàn tác trong Cài đặt."));
  });

  const confirmRestore = (name: string) => run(async () => {
    if (!client) return;
    const parsed = await downloadCloudBackup(client, name);
    Alert.alert(tr("Khôi phục bản sao lưu?"), tr("Bản {value1} sẽ thay dữ liệu học trên máy.", { value1: new Date(parsed.backup.createdAt).toLocaleString(getIntlLocale()) }), [
      { text: tr("Hủy"), style: 'cancel' },
      { text: tr("Khôi phục"), style: 'destructive', onPress: () => void restore(parsed) },
    ]);
  });

  return <Screen title={tr("Sao lưu đám mây")} subtitle={tr("Tự chọn tải lên hoặc khôi phục; dữ liệu trên máy vẫn dùng được offline.")}>
    {!client ? <View style={styles.card}><Text style={styles.note}>{tr("Chưa cấu hình Supabase. Sao lưu ZIP cục bộ vẫn hoạt động.")}</Text></View> : !signedIn ?
      <View style={[styles.card, styles.block]}>
        {primaryEmail ? <><Text style={styles.heading}>{tr("Tài khoản 4Chinese của bạn")}</Text><Text selectable style={styles.note}>{primaryEmail}</Text><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} style={styles.button} disabled={busy} onPress={() => void run(async () => { setClient(await connectPrimaryAccountForCloud()); setSignedIn(true); })}><Text style={styles.buttonText}>{tr("Tiếp tục với tài khoản này")}</Text></Pressable><Text style={styles.note}>{tr("Chỉ kết nối đăng nhập. Không tự đồng bộ, tải bản sao lưu hoặc thay tiến độ trên máy.")}</Text></> : null}
        <Text style={styles.heading}>{tr("Đăng nhập")}</Text>
        <TextInput style={styles.input} placeholder="Email" placeholderTextColor={theme.textMuted} selectionColor={theme.primary} autoCapitalize="none" keyboardType="email-address"
          value={email} onChangeText={setEmail} editable={!busy} />
        <TextInput style={styles.input} placeholder={tr("Mật khẩu")} placeholderTextColor={theme.textMuted} selectionColor={theme.primary} secureTextEntry value={password}
          onChangeText={setPassword} editable={!busy} />
        <Pressable style={styles.button} disabled={busy} onPress={() => void signIn(false)}><Text style={styles.buttonText}>{tr("Đăng nhập")}</Text></Pressable>
        <Pressable disabled={busy} onPress={() => void signIn(true)}><Text style={styles.link}>{tr("Tạo tài khoản bằng email")}</Text></Pressable>
      </View> : <>
        <View style={[styles.card, styles.block]}>
          <Text style={styles.heading}>{tr("Đồng bộ giữa thiết bị")}</Text>
          <Text selectable style={styles.note}>{tr("Tài khoản Cloud: {value1}", { value1: signedInEmail || tr("Đã đăng nhập") })}</Text>
          {primaryEmail && client !== getCommunityClient() ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} style={styles.button} disabled={busy} onPress={() => void run(async () => { setClient(await connectPrimaryAccountForCloud()); })}><Text style={styles.buttonText}>{tr("Kết nối với tài khoản 4Chinese")}</Text></Pressable> : null}
          <Text style={styles.note}>{tr("Đồng bộ cài đặt và bộ từ theo tài khoản đang đăng nhập. Lịch sử ôn SRS vẫn ở máy này để không làm sai lịch ôn.")}</Text>
          <Pressable style={styles.button} disabled={busy} onPress={() => void requestSync()}><Text style={styles.buttonText}>{busy ? tr("Đang xử lý…") : tr("Đồng bộ ngay")}</Text></Pressable>
        </View>
        <View style={[styles.card, styles.block]}>
          <Text style={styles.heading}>{tr("Bản sao lưu của bạn")}</Text>
          <Text style={styles.note}>{tr("Chỉ tải lên khi bạn bấm nút. Khôi phục sẽ thay dữ liệu trên máy sau khi tạo điểm hoàn tác.")}</Text>
          <Pressable style={styles.button} disabled={busy} onPress={() => void run(async () => {
            const backup = await exportLocalBackup(db, getAppVersion());
            await uploadCloudBackup(client, await createDeviceBackupArchive(backup));
            setItems(await listCloudBackups(client));
            Alert.alert(translateNow("Đã tải lên"), translateNow("Bản sao lưu ZIP đã được lưu vào tài khoản của bạn."));
          })}><Text style={styles.buttonText}>{busy ? tr("Đang xử lý…") : tr("Sao lưu lên cloud")}</Text></Pressable>
          <Pressable disabled={busy} onPress={() => void refresh()}><Text style={styles.link}>{tr("Làm mới danh sách")}</Text></Pressable>
          {items.map((item) => <View key={item.name} style={styles.item}>
            <Text style={styles.itemTitle}>{item.createdAt ? new Date(item.createdAt).toLocaleString(getIntlLocale()) : item.name}</Text>
            <View style={styles.actions}>
              <Pressable disabled={busy} onPress={() => void confirmRestore(item.name)}><Text style={styles.link}>{tr("Khôi phục")}</Text></Pressable>
              <Pressable disabled={busy} onPress={() => Alert.alert(translateNow("Xóa bản sao lưu?"), translateNow("Tệp này sẽ bị xóa vĩnh viễn khỏi cloud."), [
                { text: translateNow("Hủy"), style: 'cancel' },
                { text: translateNow("Xóa"), style: 'destructive', onPress: () => void run(async () => {
                  await deleteCloudBackup(client, item.name);
                  setItems(await listCloudBackups(client));
                }) },
              ])}><Text style={styles.delete}>{tr("Xóa")}</Text></Pressable>
            </View>
          </View>)}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void run(async () => {
            if (client === getCommunityClient()) setClient(await disconnectPrimaryAccountFromCloud());
            else {
              const { error } = await client.auth.signOut({ scope: 'local' });
              if (error) throw error;
            }
            setItems([]);
          })}><Text style={styles.link}>{client === getCommunityClient() ? tr("Ngắt Cloud · giữ tài khoản 4Chinese") : tr("Đăng xuất")}</Text></Pressable>
        </View>
      </>}
  </Screen>;
}

function createStyles(theme: ThemeTokens) { return StyleSheet.create({
  card: { ...baseCard, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, shadowColor: theme.shadow },
  block: { gap: spacing.md },
  heading: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  note: { color: theme.textSecondary, lineHeight: 20 },
  input: { minHeight: 48, backgroundColor: theme.surfaceElevated, borderWidth: 1, borderColor: theme.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, color: theme.textPrimary },
  button: { minHeight: 48, backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: theme.onPrimary, fontWeight: '800' },
  link: { color: theme.primaryText, fontWeight: '700' },
  delete: { color: theme.error, fontWeight: '700' },
  item: { borderTopWidth: 1, borderTopColor: theme.divider, paddingTop: spacing.md, gap: spacing.sm },
  itemTitle: { color: theme.textPrimary, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.lg },
}); }
