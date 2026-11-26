import { formatClock } from "@/lib/clock";
import { useNow } from "@/shared/hooks/useNow";
import { TOTAL_ITEMS, totalPenaltyMs, type PlayerSession } from "../session";

const STAGE_NAMES = { 1: "Soi lỗi Profile", 2: "Lọc thông tin", 3: "Xử lý tình huống" } as const;

/** Thanh trên cùng khi chơi: chặng, đồng hồ đếm lên, tiến độ 35 ý, số lần sai + tổng phạt (theo server). */
export function GameHeader({ session, stage }: { session: PlayerSession; stage: 1 | 2 | 3 }) {
  useNow(500);
  const p = session.player;
  const correct = p?.correct_count ?? 0;
  const wrong = p?.wrong_count ?? 0;
  const penaltyS = totalPenaltyMs(p) / 1000;
  return (
    <header className="px-safe sticky top-0 z-20 border-b-2 border-ink bg-brand/95 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs opacity-80">Chặng {stage}/3</p>
          <p className="truncate font-display text-base leading-tight">{STAGE_NAMES[stage]}</p>
        </div>
        <p className="shrink-0 whitespace-nowrap rounded-xl border-2 border-ink bg-paper px-3 py-1 font-display text-xl tabular-nums text-ink [overflow-wrap:normal]" aria-label="Thời gian đã chơi">
          {formatClock(session.elapsedMs())}
        </p>
        <div className="shrink-0 whitespace-nowrap text-right [overflow-wrap:normal]">
          <p className="font-display text-base tabular-nums">
            {correct}/{TOTAL_ITEMS}
          </p>
          <p className={`text-xs tabular-nums ${wrong ? "text-blush" : "opacity-70"}`}>
            Sai {wrong}
            {wrong ? ` · +${penaltyS}s` : ""}
          </p>
        </div>
      </div>
      <div className="mx-auto mt-2 h-2 max-w-xl overflow-hidden rounded-full border border-ink bg-paper/30" role="progressbar" aria-valuenow={correct} aria-valuemax={TOTAL_ITEMS}>
        <div className="h-full bg-lime transition-[width] duration-300" style={{ width: `${(correct / TOTAL_ITEMS) * 100}%` }} />
      </div>
    </header>
  );
}
