import { ToolHub } from "@/components/ToolHub";
import { libraryGroups } from "@/services/app/tool-hubs";
import { useTranslate } from '@/services/i18n/use-translate';

export default function LibraryHub() {
  const tr = useTranslate();
  return (
    <ToolHub
      title={tr("Thư viện")}
      subtitle={tr("Đọc, lưu nội dung cá nhân và tra cứu trong kho offline.")}
      groups={libraryGroups}
    />
  );
}
