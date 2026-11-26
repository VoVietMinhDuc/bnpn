import { noOrphan } from "@/lib/text";
import { formatClock } from "@/lib/clock";
import { Logo } from "@/shared/components/Logo";
import { Mascot } from "@/shared/components/Mascot";
import { totalPenaltyMs, type PlayerSession } from "../session";

export function FinishedScreen({ session }: { session: PlayerSession }) {
  const wrong = session.player?.wrong_count ?? 0;
  const raw = session.finishMs;
  const penalty = totalPenaltyMs(session.player); // tổng phạt theo server (Game 1–2: 20s, Game 3: 40s mỗi lần sai)
  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-md flex-col items-center justify-center gap-5 text-center">
      <div className="flex items-center justify-center gap-2">
        <Logo className="w-32 max-w-[42vw]" />
        <Mascot pose="celebrate" label="Đo Đỏ ăn mừng" className="w-28 max-w-[32vw]" />
      </div>
      <h1 className="font-display text-[clamp(2.25rem,12vw,3.5rem)] leading-none">VỀ ĐÍCH!</h1>
      <p className="font-hand text-[clamp(1.25rem,5.5vw,1.5rem)] leading-snug">{noOrphan("Bản nháp đã thành bản chính 🎉")}</p>

      <dl className="w-full rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker">
        <Row label="Thời gian làm bài" value={raw !== null ? formatClock(raw) : "--:--"} />
        <Row label={`Phạt (${wrong} lần sai)`} value={`+${penalty / 1000}s`} />
        <div className="mt-3 border-t-2 border-dashed border-ink/30 pt-3">
          <Row label="Tổng thời gian xếp hạng" value={raw !== null ? formatClock(raw + penalty) : "--:--"} big />
        </div>
      </dl>

      <p className="opacity-90">{noOrphan("Kết quả chính thức sẽ được BTC công bố trên màn hình lớn. Giữ máy và chờ nhé!")}</p>
    </main>
  );
}

function Row({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className={big ? "font-bold" : ""}>{label}</dt>
      <dd className={`whitespace-nowrap tabular-nums ${big ? "font-display text-3xl text-brand" : "font-bold"}`}>{value}</dd>
    </div>
  );
}
