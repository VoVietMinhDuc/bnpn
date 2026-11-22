import type { PlayerSession } from "../session";

export function CountdownScreen({ session }: { session: PlayerSession }) {
  const n = Math.max(1, Math.ceil((session.msToStart ?? 0) / 1000));
  return (
    <main className="min-h-screen-safe px-safe py-safe flex flex-col items-center justify-center gap-6 text-center">
      <p className="font-hand text-3xl">Chuẩn bị…</p>
      <p key={n} className="flex size-[min(60vw,16rem)] animate-pop items-center justify-center rounded-full border-4 border-ink bg-sun font-display text-[min(36vw,9rem)] leading-none text-ink shadow-sticker" aria-live="assertive">
        {n}
      </p>
      <p className="opacity-80">{session.content ? "Đề đã sẵn sàng" : "Đang tải đề…"}</p>
    </main>
  );
}
