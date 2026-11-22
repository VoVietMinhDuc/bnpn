// Công bố kết quả: lật lần lượt hạng 3 → 2 → 1 (phím Space / → / Enter hoặc nút "Lật tiếp")
// để MC tạo hồi hộp. Sau đó xem bảng đầy đủ (Hạng | Họ tên & Trường | Thời gian) và tải CSV.

import { useCallback, useEffect, useState } from "react";
import { formatClock } from "@/lib/clock";
import { downloadText, resultsToCsv } from "@/lib/csv";
import { Button } from "@/shared/components/Button";
import { Logo } from "@/shared/components/Logo";
import { Mascot } from "@/shared/components/Mascot";
import type { FinalRow, HostController } from "../types";

const PODIUM = [
  { rank: 2, order: 2, height: "h-[15rem]", color: "bg-sky" },
  { rank: 1, order: 3, height: "h-[19rem]", color: "bg-sun" },
  { rank: 3, order: 1, height: "h-[12rem]", color: "bg-blush" },
] as const; // order = thứ tự lật (3 trước, 1 sau cùng)

function timeOf(r: FinalRow) {
  return r.finished && r.rank_ms !== null ? formatClock(r.rank_ms) : `${r.correct_count}/35 ý`;
}

export function RevealView({ host }: { host: HostController }) {
  const [rows, setRows] = useState<FinalRow[] | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [full, setFull] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    const r = await host.loadFinal();
    if (r) setRows(r);
    else setLoadError(true);
  }, [host]);

  useEffect(() => {
    void load();
    // chỉ tải 1 lần khi vào màn hình công bố
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = useCallback(() => setRevealed((n) => Math.min(3, n + 1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        next();
      }
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next]);

  const exportCsv = () => {
    if (!rows) return;
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    downloadText(`ket-qua-do-do-do-nhap-${stamp}.csv`, resultsToCsv(rows));
  };

  return (
    <div className="relative grid h-full grid-rows-[auto_1fr_auto] gap-[1.5rem] p-[2rem]">
      <header className="flex items-center justify-center gap-[1.25rem]">
        <Logo className="w-[8rem]" />
        <h1 className="font-display text-[3.5rem] leading-none">KẾT QUẢ CHUNG CUỘC</h1>
        <Mascot pose="celebrate" label="Đo Đỏ ăn mừng" className="-my-[1.5rem] w-[6.5rem]" />
      </header>

      {!rows ? (
        <div className="flex flex-col items-center justify-center gap-[1rem] text-[1.75rem]">
          {loadError ? (
            <>
              <p>Chưa tải được kết quả.</p>
              <Button onClick={() => void load()}>Thử lại</Button>
            </>
          ) : (
            <p>Đang tổng hợp kết quả…</p>
          )}
        </div>
      ) : (
        <section className="flex items-end justify-center gap-[2rem]" aria-live="polite">
          {PODIUM.map((slot) => {
            const r = rows[slot.rank - 1];
            const shown = revealed >= slot.order;
            return (
              <div key={slot.rank} className="flex w-[22rem] flex-col items-center gap-[1rem]">
                <div className={`min-h-[9rem] w-full rounded-[1.25rem] border-[0.2rem] border-ink bg-paper p-[1rem] text-center text-ink shadow-sticker transition-all duration-500 ${shown ? "scale-100 opacity-100" : "scale-95 opacity-40"}`}>
                  {shown && r ? (
                    <>
                      <p className="font-display text-[1.75rem] leading-tight">{r.name}</p>
                      <p className="text-[1.25rem] text-ink/70">{r.school}</p>
                      <p className="mt-[0.5rem] font-display text-[2.5rem] leading-none tabular-nums text-brand">{timeOf(r)}</p>
                      {r.finished && r.penalty_ms > 0 && <p className="text-[1rem] text-ink/60">(đã gồm +{r.penalty_ms / 1000}s phạt)</p>}
                    </>
                  ) : (
                    <p className="flex h-full items-center justify-center font-display text-[4rem] text-ink/30">{shown ? "—" : "?"}</p>
                  )}
                </div>
                <div className={`flex w-full ${slot.height} items-start justify-center rounded-t-[1.25rem] border-[0.2rem] border-b-0 border-ink ${slot.color} pt-[1rem]`}>
                  <span className="font-display text-[5rem] leading-none text-ink">{slot.rank}</span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <footer className="flex items-center justify-center gap-[1rem]">
        {revealed < 3 ? (
          <Button onClick={next} disabled={!rows} className="text-[1.5rem]">
            Lật hạng {3 - revealed} → <span className="text-[0.8em] opacity-70">(phím cách)</span>
          </Button>
        ) : (
          <>
            <Button variant="paper" onClick={() => setFull(true)} className="text-[1.25rem]">
              Bảng đầy đủ
            </Button>
            <Button variant="lime" onClick={exportCsv} className="text-[1.25rem]">
              Tải CSV kết quả
            </Button>
          </>
        )}
      </footer>

      {full && rows && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink/60 p-[2rem]" onClick={() => setFull(false)}>
          <div className="flex max-h-full w-[min(70rem,100%)] flex-col overflow-hidden rounded-[1.25rem] border-[0.2rem] border-ink bg-paper text-ink shadow-sticker" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b-2 border-ink bg-sun px-[1.25rem] py-[0.75rem]">
              <h2 className="font-display text-[1.75rem]">Bảng xếp hạng đầy đủ ({rows.length} người)</h2>
              <Button variant="paper" onClick={() => setFull(false)} className="text-[1rem]">
                Đóng (Esc)
              </Button>
            </div>
            <table className="w-full text-left text-[1.25rem]">
              <thead className="bg-ink/5">
                <tr>
                  <th className="w-[6rem] px-[1.25rem] py-[0.5rem]">Hạng</th>
                  <th className="px-[1.25rem] py-[0.5rem]">Họ tên &amp; Trường</th>
                  <th className="w-[12rem] px-[1.25rem] py-[0.5rem] text-right">Thời gian</th>
                </tr>
              </thead>
            </table>
            <div className="overflow-auto">
              <table className="w-full text-left text-[1.25rem]">
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.player_id} className="border-b border-ink/10 even:bg-sky/15">
                      <td className="w-[6rem] px-[1.25rem] py-[0.4rem] font-display tabular-nums">{r.rank}</td>
                      <td className="px-[1.25rem] py-[0.4rem]">
                        <b>{r.name}</b> <span className="text-ink/60">· {r.school}</span>
                      </td>
                      <td className="w-[12rem] px-[1.25rem] py-[0.4rem] text-right font-bold tabular-nums">{timeOf(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
