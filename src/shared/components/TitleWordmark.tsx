/**
 * Chữ tiêu đề "ĐO ĐỎ ĐỌ NHÁP" do BTC thiết kế (resources/TYPO ĐO ĐỎ ĐỌ NHÁP.png),
 * đã cắt sát viền + nén WebP nền trong suốt (public/brand/title.webp, 1000×470).
 * Đặt trong thẻ h1 của màn hình để trình đọc màn hình vẫn đọc được tên cuộc thi.
 * Nơi dùng PHẢI tự đặt đủ cả 2 chiều, vd. "w-72 h-auto" hoặc "h-[6rem] w-auto"
 * (thẻ img có sẵn width/height 1000×470 để giữ chỗ khi tải => chỉ đặt 1 chiều thì chiều kia giữ 470px).
 */
export function TitleWordmark({ className = "" }: { className?: string }) {
  return (
    <img
      src="/brand/title.webp"
      alt='ĐO ĐỎ "ĐỌ" NHÁP'
      width={1000}
      height={470}
      className={`select-none ${className}`}
      draggable={false}
    />
  );
}
