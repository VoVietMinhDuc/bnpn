import { noOrphan } from "@/lib/text";
import { Logo } from "@/shared/components/Logo";
import { Mascot, preloadMascots } from "@/shared/components/Mascot";
import { useEffect, useState } from "react";
import { Button } from "@/shared/components/Button";
import type { PlayerSession } from "../session";

const RULES = [
  { n: "1", title: "Soi lỗi Profile", text: "Chạm vào 10 điểm chưa chuẩn trên Profile." },
  { n: "2", title: "Lọc thông tin", text: "Đưa 20 thẻ vào rổ Chuẩn hoặc Nhiễu." },
  { n: "3", title: "Xử lý tình huống", text: "Chat với HR / Sếp, chọn cách trả lời tối ưu." },
];

export function LobbyScreen({ session }: { session: PlayerSession }) {
  const p = session.player;
  // Tải sẵn mascot màn kết thúc lúc đang rảnh chờ MC, để lúc về đích hiện ngay.
  useEffect(() => preloadMascots(["celebrate", "joy"]), []);
  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-md flex-col justify-center gap-5">
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex items-center justify-center gap-2">
          <Logo className="w-32 max-w-[42vw]" />
          <Mascot pose="smile" label="Đo Đỏ đang chờ cùng bạn" className="w-24 max-w-[28vw]" />
        </div>
        <p className="text-lg">Xin chào</p>
        <h1 className="font-display text-[clamp(1.5rem,7vw,2.25rem)] leading-tight">{p?.name}</h1>
        <p className="rounded-full border-2 border-ink bg-paper px-3 py-0.5 font-bold text-ink">{p?.school}</p>
        {p?.contact && (
          <p className="text-sm opacity-90">
            SĐT/MSSV: <b className="tabular-nums">{p.contact}</b>
          </p>
        )}
      </div>

      <div className="flex items-center justify-center gap-3 rounded-2xl border-2 border-ink bg-sun px-4 py-3 text-ink shadow-sticker">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" />
          <span className="relative inline-flex size-3 rounded-full bg-brand" />
        </span>
        <p className="font-bold">{noOrphan("Đã vào phòng! Chờ MC bắt đầu nhé…")}</p>
      </div>

      <section className="rounded-2xl border-2 border-ink bg-paper p-4 text-ink">
        <h2 className="mb-3 font-display text-xl text-brand">Luật chơi</h2>
        <ol className="flex flex-col gap-3">
          {RULES.map((r) => (
            <li key={r.n} className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-display text-paper">{r.n}</span>
              <p>
                <b>{r.title}:</b> {noOrphan(r.text)}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-xl bg-sky/40 px-3 py-2 text-sm">
          Chọn sai vẫn sửa lại được, nhưng mỗi lần sai bị <b>cộng thêm 20 giây</b> (Game 3: <b>40 giây</b>), nên đọc kỹ rồi hẵng chọn! Ai làm đúng đủ 35 ý với thời gian ngắn nhất sẽ thắng.
        </p>
      </section>

      <ExitRoom session={session} />
    </main>
  );
}

/** Nhập sai tên / trường / SĐT? Thoát phòng (xóa tài khoản trên server) rồi nhập lại – có bước xác nhận. */
function ExitRoom({ session }: { session: PlayerSession }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="mx-auto min-h-11 px-3 text-sm underline opacity-90">
        Nhập sai thông tin? Thoát phòng để sửa
      </button>
    );
  }

  return (
    <div role="alertdialog" aria-label="Xác nhận thoát phòng" className="rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker">
      <p className="font-bold">Thoát phòng để nhập lại?</p>
      <p className="mt-1 text-sm">{noOrphan("Tên bạn sẽ bị xóa khỏi danh sách trên màn hình lớn. Thông tin cũ được điền sẵn, bạn chỉ cần sửa chỗ sai rồi vào lại.")}</p>
      {error && <p className="mt-2 rounded-lg bg-sun px-2 py-1 text-sm font-bold">{error}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="paper" onClick={() => setConfirming(false)} disabled={busy} className="text-base">
          Ở lại
        </Button>
        <Button
          variant="sky"
          disabled={busy}
          className="text-base"
          onClick={async () => {
            setBusy(true);
            setError(await session.exitRoom());
            setBusy(false);
          }}
        >
          {busy ? "Đang thoát…" : "Thoát phòng"}
        </Button>
      </div>
    </div>
  );
}
