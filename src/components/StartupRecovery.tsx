import type { ErrorBoundaryProps } from "expo-router";
import { ActivityIndicator, Platform, Text, View } from "react-native";

import { PrimaryButton } from "./PrimaryButton";
import { Screen } from "./Screen";

import { startupErrorMessage } from "@/services/app/startup-error";
import { useTranslate } from '@/services/i18n/use-translate';
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";

function RecoveryContent({ error, retry }: ErrorBoundaryProps) {
  const tr = useTranslate();
  const theme = useTheme();
  return (
    <Screen
      title={tr("Chưa mở được dữ liệu học")}
      subtitle={tr("App chưa sẵn sàng; dữ liệu của bạn không bị đặt lại.")}
    >
      <Text
        accessibilityRole="alert"
        style={{ color: theme.textPrimary, fontSize: 17, lineHeight: 26 }}
      >
        {tr(startupErrorMessage(error))}
      </Text>
      <PrimaryButton
        label={
          Platform.OS === "web" ? tr("Tải lại trang, giữ dữ liệu") : tr("Thử mở lại")
        }
        onPress={() => {
          if (Platform.OS === "web" && typeof window !== "undefined")
            window.location.reload();
          else void retry();
        }}
      />
      <Text style={{ color: theme.textMuted }}>{tr("Nếu thử lại vẫn lỗi trên điện thoại, hãy đóng và mở lại app. Không gỡ app hoặc xóa dữ liệu để xử lý lỗi này.")}</Text>
    </Screen>
  );
}
export function StartupErrorBoundary(props: ErrorBoundaryProps) {
  return (
    <ThemeProvider>
      <RecoveryContent {...props} />
    </ThemeProvider>
  );
}

function LoadingContent() {
  const tr = useTranslate();
  const theme = useTheme();
  return (
    <Screen title={tr("Đang mở dữ liệu học offline")}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={tr("Đang chuẩn bị dữ liệu học")}
        style={{ gap: 16 }}
      >
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.textSecondary }}>{tr("Lần mở đầu hoặc cập nhật dữ liệu có thể lâu hơn. Không đặt lại tiến độ.")}</Text>
      </View>
    </Screen>
  );
}
export function StartupLoading() {
  return (
    <ThemeProvider>
      <LoadingContent />
    </ThemeProvider>
  );
}
