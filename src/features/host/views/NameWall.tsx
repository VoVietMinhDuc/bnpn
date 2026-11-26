// "Bức tường tên" ở phòng chờ: tên tất cả người đã vào, theo thứ tự vào phòng (vị trí cố định,
// người mới thêm vào cuối). 3 người mới nhất được tô xanh + nảy lên để MC dễ gọi tên.
// Cỡ chữ tự co để vừa khung (màn LED không cuộn được). Nếu co tới cỡ nhỏ nhất vẫn không vừa
// (màn quá thấp / tỉ lệ lạ), ẩn bớt người vào SỚM NHẤT và hiện "+N người khác" ở đầu
// => người MỚI vào luôn được thấy, không ai bị ẩn mà không báo.

import { useCallback, useLayoutEffect, useRef } from "react";

const MAX_REM = 2.2;
const MIN_REM = 0.7;
const HIGHLIGHT = 3;

const fits = (el: HTMLElement) => el.scrollHeight <= el.clientHeight + 1;

/** Đo trực tiếp trên DOM: chọn cỡ chữ lớn nhất vừa khung; vẫn tràn thì ẩn bớt tên cũ nhất. */
function fit(el: HTMLElement | null) {
  if (!el) return;
  const more = el.querySelector<HTMLElement>("[data-more]");
  const items = [...el.querySelectorAll<HTMLElement>("[data-name]")];
  // Hiện lại tất cả trước khi đo
  for (const li of items) li.style.display = "";
  if (more) more.style.display = "none";

  // 1. Tìm cỡ chữ lớn nhất vừa khung (tìm nhị phân)
  let lo = MIN_REM;
  let hi = MAX_REM;
  let best = MIN_REM;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    el.style.fontSize = `${mid}rem`;
    if (fits(el)) {
      best = mid;
      lo = mid;
    } else hi = mid;
  }
  el.style.fontSize = `${best}rem`;
  if (fits(el) || !more) return;

  // 2. Cỡ nhỏ nhất vẫn tràn => giữ k người MỚI NHẤT lớn nhất có thể + ô "+N người khác"
  const show = (k: number) => {
    const hidden = items.length - k;
    items.forEach((li, i) => (li.style.display = i < hidden ? "none" : ""));
    more.style.display = hidden > 0 ? "" : "none";
    more.textContent = `+${hidden} người khác`;
  };
  let a = 1;
  let b = items.length;
  let k = 1;
  while (a <= b) {
    const mid = (a + b) >> 1;
    show(mid);
    if (fits(el)) {
      k = mid;
      a = mid + 1;
    } else b = mid - 1;
  }
  show(k);
}

export function NameWall({ names }: { names: { id: string; name: string }[] }) {
  const box = useRef<HTMLUListElement | null>(null);

  // Có người mới vào => đo lại ngay trước khi trình duyệt vẽ (không nháy chữ to rồi co lại).
  useLayoutEffect(() => fit(box.current), [names.length]);

  // Màn hình đổi kích thước / font thương hiệu tải xong => đo lại. Ref callback (React 19) tự gỡ
  // observer khi danh sách biến mất. useCallback giữ hàm ỔN ĐỊNH: nếu tạo mới mỗi lần render
  // (LED render lại mỗi giây), React sẽ gỡ rồi gắn lại observer liên tục.
  const attach = useCallback((el: HTMLUListElement | null) => {
    box.current = el;
    if (!el) return;
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit(el)); // lần đo đầu có thể chạy trước khi font tải xong
    if (typeof ResizeObserver === "undefined") return () => void (alive = false);
    const ro = new ResizeObserver(() => fit(el));
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
      box.current = null;
    };
  }, []);

  if (!names.length) {
    return <p className="flex h-full items-center justify-center text-[1.75rem] opacity-80">Chưa có ai vào phòng… quét QR để là người đầu tiên!</p>;
  }

  return (
    <ul ref={attach} className="flex h-full flex-wrap content-start gap-[0.4em] overflow-hidden" aria-label="Người đã vào phòng">
      {/* Chỉ hiện khi không đủ chỗ cho mọi tên (fit() bật / tắt) */}
      <li data-more style={{ display: "none" }} className="rounded-[0.6em] border-[0.12em] border-ink bg-sun px-[0.6em] py-[0.15em] font-bold leading-tight text-ink" />
      {names.map((n, i) => {
        const isNew = i >= names.length - HIGHLIGHT;
        return (
          <li
            key={n.id}
            data-name
            className={`max-w-full truncate rounded-[0.6em] border-[0.12em] border-ink px-[0.6em] py-[0.15em] font-bold leading-tight text-ink ${
              isNew ? "animate-pop bg-lime shadow-sticker" : "bg-paper"
            }`}
          >
            {n.name}
          </li>
        );
      })}
    </ul>
  );
}
