import { ToolHub } from "@/components/ToolHub";
import { practiceGroups } from "@/services/app/tool-hubs";
import { useTranslate } from '@/services/i18n/use-translate';

export default function PracticeHub() {
  const tr = useTranslate();
  return (
    <ToolHub
      title={tr("Luyện tập")}
      subtitle={tr("Chọn kỹ năng cần luyện. Các công cụ và tiến độ cũ được giữ nguyên.")}
      groups={practiceGroups}
      scene="practice"
    />
  );
}
