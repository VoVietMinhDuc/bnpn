import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** Màn hình thông báo toàn trang (đang tải, lỗi, hết giờ…). */
export function FullScreenMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="min-h-screen-safe px-safe py-safe flex flex-col items-center justify-center gap-6 text-center">
      <Logo className="w-48 max-w-[60vw]" />
      <h1 className="font-display text-2xl">{title}</h1>
      {children}
    </main>
  );
}
