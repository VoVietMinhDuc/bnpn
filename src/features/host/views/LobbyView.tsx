import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/shared/components/Button";
import { Logo } from "@/shared/components/Logo";
import { TitleWordmark } from "@/shared/components/TitleWordmark";
import { Mascot } from "@/shared/components/Mascot";
import { noOrphan } from "@/lib/text";
import type { HostController } from "../types";
import { NameWall } from "./NameWall";

/** Khớp app_config('max_players') trong DB (migration 0004). */
const MAX_PLAYERS = 90;

/** Link in trên QR. Đặt VITE_PUBLIC_PLAY_URL khi deploy nếu tên miền khác với máy đang chiếu. */
export function playUrl() {
  const fromEnv: string | undefined = import.meta.env.VITE_PUBLIC_PLAY_URL;
  return fromEnv ?? `${window.location.origin}/play`;
}

export function LobbyView({ host, onStart }: { host: HostController; onStart: () => void }) {
  const d = host.data;
  const url = playUrl();
  // Server trả mới nhất trước; hiển thị theo thứ tự vào phòng để vị trí tên không nhảy.
  // DB chưa chạy migration 0003 thì chỉ có 8 người gần nhất (recent_joins).
  const names = d?.joined
    ? [...d.joined].reverse()
    : [...(d?.recent_joins ?? [])].reverse().map((j, i) => ({ id: `${i}-${j.name}`, name: j.name }));

  return (
    <div className="grid h-full grid-cols-[auto_1fr] gap-[3rem] p-[3rem]">
      {/* QR */}
      <section className="flex flex-col items-center justify-center gap-[1.25rem]">
        <div className="rounded-[1.5rem] border-[0.25rem] border-ink bg-paper p-[1.25rem] shadow-sticker">
          <QRCodeSVG value={url} size={512} level="M" marginSize={0} className="h-[min(26rem,55vh)] w-auto" title="Mã QR vào phòng" />
        </div>
        <p className="font-display text-[1.6rem]">Quét QR để vào phòng</p>
        <p className="rounded-xl bg-paper px-[1rem] py-[0.25rem] font-bold text-[1.25rem] text-ink">{url.replace(/^https?:\/\//, "")}</p>
      </section>

      {/* Thông tin phòng */}
      <section className="flex min-h-0 min-w-0 flex-col gap-[1.5rem]">
        {/* Một hàng thấp (~6rem, bằng bố cục chữ cũ) để chừa đủ chỗ cho tường tên 90 người */}
        <div className="flex items-center gap-[1.5rem]">
          <Logo className="w-[10rem] shrink-0" />
          <h1 className="shrink-0 leading-none">
            <TitleWordmark className="h-[6rem] w-auto" />
          </h1>
          <p className="min-w-0 -rotate-2 rounded-md bg-sun px-[0.75rem] py-[0.25rem] font-hand text-[1.6rem] leading-tight text-brand">{noOrphan("chấp nhận draft, dám apply!")}</p>
        </div>

        <div className="flex items-baseline gap-[1rem]">
          <span className="font-display text-[4.5rem] leading-none tabular-nums" aria-live="polite">
            {d?.total_players ?? 0}
          </span>
          <span className="text-[1.75rem]">/ {MAX_PLAYERS} người đã vào phòng</span>
        </div>

        <div className="min-h-0 flex-1">
          <NameWall names={names} />
        </div>

        <div className="flex items-end justify-between">
          <Mascot pose="wave" label="Đo Đỏ vẫy tay chào" className="-my-[1rem] w-[8rem]" />
          <Button variant="primary" onClick={onStart} disabled={!d?.total_players} className="px-[2rem] py-[0.75rem] font-display text-[1.75rem]">
            BẮT ĐẦU
          </Button>
        </div>
      </section>
    </div>
  );
}
