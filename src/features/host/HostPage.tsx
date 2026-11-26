// Màn hình Host chiếu lên LED.
//   lobby     : QR + link, số người theo trường, người vừa vào, nút BẮT ĐẦU (giữ 2s)
//   countdown : 5-4-3-2-1 cùng giờ server với điện thoại
//   running   : đồng hồ đếm lên, số người mỗi chặng, top 10, diễn biến, nút KẾT THÚC (giữ 2s)
//   ended     : công bố Top 3 lật 3 → 2 → 1, bảng đầy đủ, tải CSV
// /host?preview=lobby|countdown|running|ended: xem trước bằng dữ liệu giả.

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { config } from "@/lib/config";
import { FullScreenMessage } from "@/shared/components/FullScreenMessage";
import { useDialog } from "@/shared/components/DialogProvider";
import { confirmEnd, confirmReset, confirmStart } from "./confirmDialogs";
import { HostKeyGate } from "./HostKeyGate";
import { usePreviewHost } from "./preview";
import type { HostController, HostPhase } from "./types";
import { useHostController } from "./useHostController";
import { CountdownView } from "./views/CountdownView";
import { LobbyView } from "./views/LobbyView";
import { RevealView } from "./views/RevealView";
import { RunningView } from "./views/RunningView";

const PHASES: readonly HostPhase[] = ["lobby", "countdown", "running", "ended"];

export default function HostPage() {
  // Cỡ chữ co giãn theo màn hình LED: CSS `html:has(.led-root)` (không cần useEffect gắn class vào <html>).
  // display: contents => lớp bọc này không ảnh hưởng bố cục.
  return (
    <div className="led-root contents">
      <HostContent />
    </div>
  );
}

function HostContent() {
  const [params] = useSearchParams();
  const preview = params.get("preview");
  if (preview && (PHASES as readonly string[]).includes(preview)) return <PreviewHost phase={preview as HostPhase} />;
  if (!config.restUrl) return <FullScreenMessage title="Chưa cấu hình máy chủ">Thiếu VITE_SUPABASE_URL trong file .env</FullScreenMessage>;
  return <HostKeyGate title="Màn hình Host">{(key, logout) => <RealHost hostKey={key} logout={logout} />}</HostKeyGate>;
}

function RealHost({ hostKey, logout }: { hostKey: string; logout: () => void }) {
  return <HostScreens host={useHostController(hostKey, logout)} />;
}

function PreviewHost({ phase }: { phase: HostPhase }) {
  return <HostScreens host={usePreviewHost(phase)} />;
}

function HostScreens({ host }: { host: HostController }) {
  const [message, setMessage] = useState<string | null>(null);
  const dialog = useDialog();
  const run = async (action: () => Promise<string | null>) => {
    const err = await action();
    setMessage(err ? `Chưa thực hiện được: ${err}` : null);
  };

  let view;
  switch (host.phase) {
    case "loading":
      view = <FullScreenMessage title="Đang kết nối…" />;
      break;
    case "lobby":
      view = (
        <LobbyView
          host={host}
          onStart={async () => {
            if (await confirmStart(dialog, host.data?.total_players ?? 0)) await run(host.start);
          }}
        />
      );
      break;
    case "countdown":
      view = <CountdownView host={host} />;
      break;
    case "running":
      view = (
        <RunningView
          host={host}
          onEnd={async () => {
            if (await confirmEnd(dialog)) await run(host.end);
          }}
        />
      );
      break;
    case "ended":
      view = <RevealView host={host} />;
      break;
  }

  return (
    <main className="h-screen-safe relative overflow-hidden">
      {view}
      {message && (
        <p role="alert" className="absolute top-[1rem] left-1/2 z-40 -translate-x-1/2 rounded-xl border-2 border-ink bg-sun px-[1.25rem] py-[0.5rem] font-bold text-[1.25rem] text-ink shadow-sticker">
          {message}
        </p>
      )}
      <OperatorCorner host={host} onMessage={setMessage} />
    </main>
  );
}

/** Góc điều khiển cho người vận hành (mờ, ở góc dưới trái). Khán giả không cần thấy. */
function OperatorCorner({ host, onMessage }: { host: HostController; onMessage: (m: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const dialog = useDialog();
  const [code, setCode] = useState<string | null>(null);
  return (
    <div className="absolute bottom-[0.75rem] left-[0.75rem] z-40 flex items-end gap-[0.5rem]">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void host.roomCode().then(setCode);
        }}
        aria-label="Bảng điều khiển vận hành"
        className="flex size-[2.5rem] items-center justify-center rounded-full border-2 border-paper/40 text-[1.25rem] opacity-40 transition-opacity hover:opacity-100 focus:opacity-100"
      >
        ⚙
      </button>
      {host.stale && <span className="mb-[0.6rem] size-[0.9rem] rounded-full bg-sun ring-2 ring-ink" title="Mất kết nối máy chủ, đang thử lại" />}
      {open && (
        <div className="flex flex-col gap-[0.5rem] rounded-xl border-2 border-ink bg-paper p-[0.75rem] text-[1rem] text-ink shadow-sticker">
          <p>
            Máy chủ: <b>{host.stale ? "mất kết nối, đang thử lại…" : "ổn định"}</b>
          </p>
          <p>Người chơi: {host.data?.total_players ?? 0}</p>
          <p>
            Mã phòng: <b className="tabular-nums tracking-widest">{code === null ? "…" : code || "đang tắt"}</b>
          </p>
          <a href="/control" target="_blank" rel="noreferrer" className="underline">
            Mở trang điều khiển dự phòng
          </a>
          <button
            type="button"
            className="rounded-lg border-2 border-ink px-[0.75rem] py-[0.25rem] text-left"
            onClick={async () => {
              if (!(await confirmReset(dialog))) return;
              const err = await host.reset();
              onMessage(err ? `Reset lỗi: ${err}` : null);
              setOpen(false);
            }}
          >
            Reset (diễn tập)…
          </button>
          <button type="button" className="rounded-lg border-2 border-ink px-[0.75rem] py-[0.25rem] text-left" onClick={host.logout}>
            Đổi host key
          </button>
        </div>
      )}
    </div>
  );
}
