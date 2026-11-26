import { formatClock } from "@/lib/clock";
import type { LeaderRow } from "@/lib/api/types";
import { Button } from "@/shared/components/Button";
import { Logo } from "@/shared/components/Logo";
import { TitleWordmark } from "@/shared/components/TitleWordmark";
import { useNow } from "@/shared/hooks/useNow";
import type { HostController } from "../types";

const STAGES = [
  { key: "1", label: "Game 1", sub: "Soi lỗi Profile", color: "bg-sky" },
  { key: "2", label: "Game 2", sub: "Lọc thông tin", color: "bg-blush" },
  { key: "3", label: "Game 3", sub: "Xử lý tình huống", color: "bg-sun" },
  { key: "4", label: "Về đích", sub: "🏁", color: "bg-lime" },
] as const;

export function RunningView({ host, onEnd }: { host: HostController; onEnd: () => void }) {
  useNow(500);
  const d = host.data;
  const total = Math.max(1, d?.total_players ?? 0);

  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr] gap-[1.5rem] p-[2rem]">
      {/* Đầu trang */}
      <header className="flex items-center justify-between gap-[2rem]">
        <div className="flex items-center gap-[1.25rem]">
          <Logo className="w-[8rem]" />
          <h1 className="leading-none">
            <TitleWordmark className="h-auto w-[12rem]" />
          </h1>
        </div>
        <p className="whitespace-nowrap rounded-[1.25rem] border-[0.2rem] border-ink bg-paper px-[1.5rem] py-[0.25rem] font-display text-[4rem] leading-tight tabular-nums text-ink shadow-sticker [overflow-wrap:normal]" aria-label="Thời gian đã thi">
          {formatClock(host.elapsedMs())}
        </p>
      </header>

      {/* Tiến độ theo chặng */}
      <section className="grid grid-cols-4 gap-[1.25rem]">
        {STAGES.map((s) => {
          const n = d?.by_stage[s.key] ?? 0;
          return (
            <div key={s.key} className="rounded-[1.25rem] border-[0.2rem] border-ink bg-paper p-[1rem] text-ink shadow-sticker">
              <div className="flex items-baseline justify-between gap-[0.5rem]">
                <div className="min-w-0">
                  <p className="font-display text-[1.5rem] leading-tight">{s.label}</p>
                  <p className="truncate text-[1rem] text-ink/70">{s.sub}</p>
                </div>
                <p className="font-display text-[3.25rem] leading-none tabular-nums">{n}</p>
              </div>
              <div className="mt-[0.75rem] h-[0.9rem] overflow-hidden rounded-full border-2 border-ink bg-ink/5">
                <div className={`h-full ${s.color} transition-[width] duration-500`} style={{ width: `${(n / total) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      {/* BXH tạm + feed */}
      <section className="grid min-h-0 grid-cols-[2fr_1fr] gap-[1.5rem]">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-[1.25rem] border-[0.2rem] border-ink bg-paper text-ink shadow-sticker">
          <h2 className="border-b-2 border-ink bg-sun px-[1.25rem] py-[0.5rem] font-display text-[1.5rem]">Bảng tạm – Top 10</h2>
          {/* Luôn chia đều đúng 10 dòng theo chiều cao còn lại => không bao giờ bị cắt hạng 8–10 */}
          <ol className="grid min-h-0 flex-1 grid-rows-[repeat(10,minmax(0,1fr))]">
            {(d?.top ?? []).map((r) => (
              <TopRow key={`${r.rank}-${r.name}`} r={r} />
            ))}
            {!d?.top.length && <li className="row-span-10 p-[1.25rem] text-[1.25rem] text-ink/60">Chưa có ai ghi điểm…</li>}
          </ol>
        </div>

        <div className="flex min-h-0 flex-col gap-[1rem]">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.25rem] border-[0.2rem] border-ink bg-paper text-ink shadow-sticker">
            <h2 className="border-b-2 border-ink bg-lime px-[1.25rem] py-[0.5rem] font-display text-[1.5rem]">Diễn biến</h2>
            <ul className="flex-1 overflow-hidden">
              {host.feed.map((e) => (
                <li key={e.id} className="border-b border-ink/10 px-[1.25rem] py-[0.6rem] text-[1.2rem] leading-snug">
                  {e.kind === "finish" ? "🏁 " : "➡️ "}
                  <b>{e.name}</b> <span className="text-ink/60">({e.school})</span> {e.kind === "finish" ? "vừa về đích!" : `sang Game ${e.stage}`}
                </li>
              ))}
              {!host.feed.length && <li className="px-[1.25rem] py-[0.75rem] text-[1.2rem] text-ink/60">Đang chờ diễn biến…</li>}
            </ul>
          </div>
          <div className="flex items-center justify-between gap-[1rem]">
            <p className="text-[1.25rem]">{d?.total_players ?? 0} người chơi</p>
            <Button variant="danger" onClick={onEnd} className="font-display text-[1.25rem]">
              KẾT THÚC
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function TopRow({ r }: { r: LeaderRow }) {
  return (
    <li className="grid min-h-0 grid-cols-[3rem_1fr_auto] items-center gap-[1rem] overflow-hidden border-b border-ink/10 px-[1.25rem] text-[clamp(0.9rem,2.4vh,1.3rem)] leading-tight even:bg-sky/15">
      <span className="font-display tabular-nums">{r.rank}</span>
      <span className="min-w-0 truncate">
        <b>{r.name}</b> <span className="text-ink/60">· {r.school}</span>
      </span>
      <span className="whitespace-nowrap text-right font-bold tabular-nums">
        {r.finished && r.rank_ms !== null ? (
          <>
            🏁 {formatClock(r.rank_ms)}
            {r.penalty_ms > 0 && <span className="ml-[0.4rem] text-[0.9rem] font-normal text-ink/60">(+{r.penalty_ms / 1000}s)</span>}
          </>
        ) : (
          <span className="text-ink/70">{r.correct_count}/35</span>
        )}
      </span>
    </li>
  );
}
