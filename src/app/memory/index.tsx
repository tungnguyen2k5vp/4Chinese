import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { ChineseScreen as Screen } from "@/components/ChineseScreen";
import {
  ChineseMemoryOnly,
  MemoryLink,
  MemoryLoadState,
  useMemoryResource,
} from "@/components/memory/MemoryPrimitives";
import { themedCard } from "@/constants/design";
import { memoryOverview } from "@/db/hanzi-memory";
import { useTranslate } from '@/services/i18n/use-translate';
import { useTheme } from "@/theme/ThemeProvider";

export default function MemoryHub() {
  return (
    <ChineseMemoryOnly>
      <Hub />
    </ChineseMemoryOnly>
  );
}
function Hub() {
  const tr = useTranslate();
  const db = useSQLiteContext(),
    theme = useTheme();
  const [size, setSize] = useState(5);
  const resource = useMemoryResource(
    useCallback(() => memoryOverview(db), [db]),
    true,
  );
  const data = resource.data;
  const items: readonly [
    string,
    string,
    keyof typeof Ionicons.glyphMap,
    string,
  ][] = [
    [
      "Chữ hay quên",
      "Từ quên lặp lại và bài cứu hộ theo bằng chứng.",
      "bandage-outline",
      "/memory/words?mode=weak",
    ],
    [
      "Nhớ rồi viết",
      "Che chữ, tự viết rồi đối chiếu.",
      "brush-outline",
      "/memory/session?mode=writing",
    ],
    [
      "Phân biệt chữ",
      "Đối chiếu các phần khác nhau của chữ gần giống.",
      "git-compare-outline",
      "/memory/confusables",
    ],
    [
      "Ôn chữ cũ",
      "Bạn còn nhớ những từ đã học từ 30 ngày trước?",
      "time-outline",
      "/memory/words?mode=old",
    ],
    [
      "Học cấu tạo chữ",
      "Thành phần đã có nguồn và mẹo nhớ của bạn.",
      "grid-outline",
      "/memory/words?mode=structure",
    ],
  ];
  return (
    <Screen
      title={tr("Củng cố trí nhớ")}
      subtitle={tr("Luyện nhớ chủ động ngoài phiên SRS. Lịch ôn và cấp nhớ giữ nguyên.")}
    >
      <MemoryLink label={tr("Study Coach & quiz cá nhân")} onPress={() => router.push('/ai/coach' as Href)} />
      <MemoryLoadState {...resource} />
      {data ? (
        <View style={[themedCard(theme), { gap: 8 }]}>
          <Text
            style={{
              color: theme.textPrimary,
              fontWeight: "800",
              fontSize: 18,
            }}
          >{tr("Gợi ý hôm nay")}</Text>
          <Text style={{ color: theme.textSecondary }}>{tr("{value1} từ đến hạn · {value2} từ có lịch sử quên", { value1: data.due, value2: data.weak })}</Text>
          <Text style={{ color: theme.textPrimary }}>{data.plan.reason}</Text>
          <Text style={{ color: theme.textSecondary }}>{tr("Gợi ý {value1} từ ôn và {value2} từ mới · ước tính {value3} phút.", { value1: data.plan.reviewWords, value2: data.plan.newWords, value3: data.plan.estimatedMinutes })}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>{tr("{value1} Mục tiêu đã chọn của bạn không tự đổi.", { value1: data.plan.assumptions })}</Text>
          <MemoryLink
            label={tr("Mở ôn đến hạn")}
            onPress={() => router.push("/review")}
          />
        </View>
      ) : null}
      <Text style={{ color: theme.textPrimary, fontWeight: "800" }}>{tr("Số từ trong phiên bổ trợ")}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={tr("Số từ trong phiên bổ trợ")}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {[5, 10, 15, 20].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: size === value }}
            onPress={() => setSize(value)}
            style={{
              minWidth: 52,
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
              borderRadius: 14,
              borderWidth: 1,
              borderColor: size === value ? theme.primary : theme.border,
              backgroundColor:
                size === value ? theme.primarySoft : theme.surface,
            }}
          >
            <Text style={{ color: theme.textPrimary, fontWeight: "800" }}>
              {value}
            </Text>
          </Pressable>
        ))}
      </View>
      <MemoryLink
        label={tr("Luyện xen kẽ theo kỹ năng")}
        onPress={() =>
          router.push(`/memory/session?mode=mixed&size=${size}` as Href)
        }
      />
      {items.map(([title, detail, icon, href]) => (
        <Pressable
          key={title}
          accessibilityRole="button"
          accessibilityLabel={`${title}. ${detail}`}
          onPress={() =>
            router.push(
              `${href}${href.includes("?") ? "&" : "?"}size=${size}` as Href,
            )
          }
          style={[
            themedCard(theme),
            {
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              minHeight: 80,
              padding: 16,
            },
          ]}
        >
          <Ionicons name={icon} size={26} color={theme.primaryText} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              style={{
                color: theme.textPrimary,
                fontSize: 17,
                fontWeight: "800",
              }}
            >
              {title}
            </Text>
            <Text style={{ color: theme.textMuted, lineHeight: 20 }}>
              {detail}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
        </Pressable>
      ))}
    </Screen>
  );
}
