import { exerciseForReviewMode } from "@/services/review/exercise";
import { resolveReviewMode } from "@/services/review/review-mode";
import type { ReviewMode } from "@/types/models";

/** UI selection only: mixed is never written as a database review mode. */
export type ReviewSelection = ReviewMode | "mixed";

export const reviewSelections: readonly ReviewSelection[] = [
  "mixed", "meaning-hanzi", "meaning-hanzi-choice", "hanzi-meaning", "pinyin-hanzi", "audio-hanzi",
  "hanzi-pinyin", "audio-meaning", "cloze", "writing", "hanzi-recall-pinyin-compose",
];

const mixedModes: readonly ReviewMode[] = [
  "hanzi-meaning", "audio-meaning", "cloze", "hanzi-pinyin",
  "meaning-hanzi", "audio-hanzi", "pinyin-hanzi", "writing", "meaning-hanzi-choice",
];

export function resolveReviewSelection(value: string | string[] | undefined): ReviewSelection {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === "mixed" ? "mixed" : resolveReviewMode(candidate);
}

export function reviewSelectionLabel(selection: ReviewSelection): string {
  if (selection === "mixed") return "ÔN TRỘN NHIỀU DẠNG";
  if (selection === "hanzi-recall-pinyin-compose") return "GÕ PINYIN · GHÉP HÁN TỰ";
  return exerciseForReviewMode(selection).label;
}

export function reviewSelectionDescription(selection: ReviewSelection): string {
  if (selection === "mixed") return "Ôn xen kẽ các dạng chọn đáp án, nghe và viết. Mỗi từ cần 3 lượt đúng; chưa nhớ sẽ luyện lại trong phiên.";
  if (selection === "hanzi-recall-pinyin-compose") return "Nhìn Hán tự, nhớ cách đọc rồi gõ pinyin để ghép lại từ. Không hiện sẵn pinyin; bạn có thể dùng gợi ý khi cần.";
  if (selection === "cloze") return "Đọc câu tiếng Trung có chỗ trống rồi chọn 1 trong 4 đáp án. Sau khi chọn, xem câu hoàn chỉnh và nghe phát âm.";
  if (selection === "writing") return "Dựa vào nghĩa và pinyin để viết Hán tự. Bạn cũng có thể chuyển sang nhập bằng bàn phím.";
  return exerciseForReviewMode(selection).prompt;
}

/** Stable across rerenders and rotated interleaving rounds; varies per word/pass. */
export function reviewModeForTurn(selection: ReviewSelection, wordIndex: number, pass: number): ReviewMode {
  if (selection !== "mixed") return selection;
  const position = Math.max(0, Math.trunc(wordIndex)) + Math.max(0, Math.trunc(pass) - 1);
  return mixedModes[position % mixedModes.length]!;
}
