// "Bức tường tên" ở phòng chờ: tên tất cả người đã vào, theo thứ tự vào phòng (vị trí cố định,
// người mới thêm vào cuối). 3 người mới nhất được tô xanh + nảy lên để MC dễ gọi tên.
// Cỡ chữ tự co để LUÔN vừa khung (màn LED không cuộn được), dù 5 hay 150 người.

import { useEffect, useLayoutEffect, useRef } from "react";

const MAX_REM = 2.2;
const MIN_REM = 0.7;
const HIGHLIGHT = 3;

export function NameWall({ names }: { names: { id: string; name: string }[] }) {
  const box = useRef<HTMLUListElement>(null);

  // Tìm cỡ chữ lớn nhất mà toàn bộ tên vẫn nằm trong khung (tìm nhị phân, đo trực tiếp).
  const fit = () => {
    const el = box.current;
    if (!el) return;
    let lo = MIN_REM;
    let hi = MAX_REM;
    let best = MIN_REM;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      el.style.fontSize = `${mid}rem`;
      if (el.scrollHeight <= el.clientHeight + 1) {
        best = mid;
        lo = mid;
      } else hi = mid;
    }
    el.style.fontSize = `${best}rem`;
  };

  useLayoutEffect(fit, [names.length]);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!names.length) {
    return <p className="flex h-full items-center justify-center text-[1.75rem] opacity-80">Chưa có ai vào phòng… quét QR để là người đầu tiên!</p>;
  }

  return (
    <ul ref={box} className="flex h-full flex-wrap content-start gap-[0.4em] overflow-hidden" aria-label="Người đã vào phòng">
      {names.map((n, i) => {
        const isNew = i >= names.length - HIGHLIGHT;
        return (
          <li
            key={n.id}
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
