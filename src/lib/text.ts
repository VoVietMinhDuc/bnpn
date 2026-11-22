// Chống "chữ mồ côi": 1 chữ lẻ loi rơi xuống dòng cuối (vd. "… bạn đã dám" / "thử!").
// Nối 2 chữ cuối bằng khoảng trắng KHÔNG ngắt dòng (U+00A0) => chữ cuối luôn đi kèm chữ trước nó.
// Chạy được trên mọi trình duyệt (CSS text-wrap: balance/pretty chỉ có ở trình duyệt mới).

const NBSP = " ";

export function noOrphan(text: string): string {
  const trimmed = text.trimEnd();
  const words = trimmed.split(" ");
  if (words.length < 3) return trimmed; // câu quá ngắn: để trình duyệt tự xử lý
  const last = words.pop()!;
  return `${words.join(" ")}${NBSP}${last}`;
}
