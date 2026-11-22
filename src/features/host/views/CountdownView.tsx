import type { HostController } from "../types";

/** Đếm ngược trên LED, cùng giờ server với điện thoại (MC đếm theo). */
export function CountdownView({ host }: { host: HostController }) {
  const n = Math.max(1, Math.ceil((host.msToStart ?? 0) / 1000));
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[2rem]">
      <p className="font-hand text-[3rem]">Chuẩn bị…</p>
      <p key={n} className="flex size-[22rem] animate-pop items-center justify-center rounded-full border-[0.4rem] border-ink bg-sun font-display text-[14rem] leading-none text-ink shadow-sticker" aria-live="assertive">
        {n}
      </p>
      <p className="text-[1.75rem]">{host.data?.total_players ?? 0} người chơi đã sẵn sàng</p>
    </div>
  );
}
