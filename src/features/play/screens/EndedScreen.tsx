import { noOrphan } from "@/lib/text";
import { Logo } from "@/shared/components/Logo";
import { Mascot } from "@/shared/components/Mascot";
import { TOTAL_ITEMS, type PlayerSession } from "../session";

/** Host đã kết thúc khi người chơi chưa về đích. */
export function EndedScreen({ session }: { session: PlayerSession }) {
  const done = session.player?.correct_count ?? 0;
  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-md flex-col items-center justify-center gap-5 text-center">
      <div className="flex items-center justify-center gap-2">
        <Logo className="w-32 max-w-[42vw]" />
        <Mascot pose="joy" label="Đo Đỏ cười vui" className="w-28 max-w-[32vw]" />
      </div>
      <h1 className="font-display text-[clamp(2rem,10vw,3rem)] leading-none">HẾT GIỜ!</h1>
      <div className="w-full rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker">
        <p>Bạn đã hoàn thành</p>
        <p className="font-display text-5xl text-brand tabular-nums">
          {done}/{TOTAL_ITEMS}
        </p>
      </div>
      <p className="font-hand text-[clamp(1.25rem,5.5vw,1.5rem)] leading-snug">{noOrphan("Mỗi bản nháp đều đáng giá. Cảm ơn bạn đã dám thử!")}</p>
      <p className="opacity-90">{noOrphan("Chờ BTC công bố kết quả trên màn hình lớn nhé.")}</p>
    </main>
  );
}
