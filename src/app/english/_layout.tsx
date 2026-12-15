import { Stack } from "expo-router";

import { NavigationBackButton } from "@/components/NavigationBackButton";
import { useTranslate } from '@/services/i18n/use-translate';
import { EnglishAvailability } from "@/services/languages/LanguageRuntime";
import { useTheme } from "@/theme/ThemeProvider";

export { StartupErrorBoundary as ErrorBoundary } from "@/components/StartupRecovery";

export default function EnglishLayout() {
  const tr = useTranslate();
  const theme = useTheme();
  return (
    <EnglishAvailability>
      <Stack
        screenOptions={{
          headerBackVisible: false,
          headerLeft: () => <NavigationBackButton />,
          statusBarStyle: theme.mode === 'dark' ? 'light' : 'dark',
          headerTintColor: theme.textPrimary,
          headerStyle: { backgroundColor: theme.background },
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="library" options={{ title: tr("Thư viện bài đọc") }} />
        <Stack.Screen
          name="reader"
          options={{ title: tr("Đọc tiếng Anh cá nhân") }}
        />
        <Stack.Screen
          name="card-edit"
          options={{ title: tr("Chỉnh sửa thẻ tiếng Anh") }}
        />
        <Stack.Screen
          name="index"
          options={{ title: tr("Kho từ tiếng Anh") }}
        />
        <Stack.Screen name="word" options={{ title: tr("Chi tiết từ") }} />
        <Stack.Screen
          name="decks"
          options={{ title: tr("Bộ từ riêng") }}
        />
        <Stack.Screen name="deck-trash" options={{ title: tr("Thùng rác bộ từ") }} />
        <Stack.Screen name="decks/[id]" options={{ title: tr("Chi tiết bộ từ") }} />
        <Stack.Screen name="decks/[id]/learn" options={{ title: tr("Học từ mới") }} />
        <Stack.Screen
          name="bulk"
          options={{ title: tr("Thêm từ mới") }}
        />
        <Stack.Screen name="dictionary-source" options={{ title: tr("Nguồn từ điển") }} />
        <Stack.Screen name="profile" options={{ title: tr("Hồ sơ tiếng Anh") }} />
        <Stack.Screen name="onboarding" options={{ title: tr("Bắt đầu học tiếng Anh") }} />
        <Stack.Screen name="suspended" options={{ title: tr("Các từ đã bỏ qua") }} />
        <Stack.Screen
          name="activity"
          options={{ title: tr("Hoạt động tiếng Anh") }}
        />
        <Stack.Screen
          name="review"
          options={{ title: tr("Ôn tiếng Anh"), gestureEnabled: false }}
        />
      </Stack>
    </EnglishAvailability>
  );
}
