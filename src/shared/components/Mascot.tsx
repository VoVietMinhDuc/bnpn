import { useCallback, useEffect, useState, type CSSProperties } from "react";

/**
 * Mascot Đo Đỏ chuyển động bằng sprite sheet (public/mascot/<pose>.webp, 3 cột × 2 hàng).
 * - Chỉ hiện khi ảnh đã tải xong (không chớp ô trống); chỗ đã giữ sẵn bằng aspect-ratio nên không xô layout.
 * - Cuộn khỏi màn hình thì dừng animation cho đỡ tốn pin.
 * - Tải ảnh lỗi (mạng hội trường chập chờn) thì mascot chỉ ẩn đi, không ảnh hưởng game.
 */
export const MASCOT_POSES = {
  wave: 2.4, // vẫy tay chào
  cv: 3.2, // cầm CV
  interview: 2.8, // đeo tai nghe
  smile: 3.6, // nắm tay quyết tâm
  joy: 2.6, // cười híp mắt
  celebrate: 2.4, // ăn mừng
} as const;

export type MascotPose = keyof typeof MASCOT_POSES;

const sheetUrl = (pose: MascotPose) => `/mascot/${pose}.webp`;

/** Tải trước ảnh để màn sau hiện ngay (gọi lúc rảnh, vd. ở phòng chờ). */
export function preloadMascots(poses: MascotPose[]) {
  for (const p of poses) new Image().src = sheetUrl(p);
}

export function Mascot({ pose, label, className = "" }: { pose: MascotPose; label?: string; className?: string }) {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const url = sheetUrl(pose);

  useEffect(() => {
    let alive = true;
    setReady(false);
    const img = new Image();
    img.onload = () => alive && setReady(true);
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);

  // Khuất màn hình => dừng animation. Ref callback (React 19) gắn / gỡ observer cùng lúc phần tử
  // xuất hiện / biến mất. useCallback giữ hàm ổn định để không gắn lại observer mỗi lần render.
  const watchVisibility = useCallback((el: HTMLSpanElement | null) => {
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => e && setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const style = {
    "--mascot-sheet": `url("${url}")`,
    "--mascot-duration": `${MASCOT_POSES[pose]}s`,
    animationPlayState: visible ? "running" : "paused",
  } as CSSProperties;

  return (
    <span
      ref={watchVisibility}
      className={`mascot ${ready ? "is-ready" : ""} ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
    />
  );
}
