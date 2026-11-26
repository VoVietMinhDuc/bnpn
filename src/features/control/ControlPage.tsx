// Trang điều khiển dự phòng: mở trên điện thoại / laptop thứ 2 khi người bấm không đứng cạnh
// máy chiếu. Trạng thái game, số người, Bắt đầu, Kết thúc, Reset (diễn tập).

import { useState } from "react";
import { formatClock } from "@/lib/clock";
import { config } from "@/lib/config";
import { Button } from "@/shared/components/Button";
import { FullScreenMessage } from "@/shared/components/FullScreenMessage";
import { useDialog } from "@/shared/components/DialogProvider";
import { confirmEnd, confirmReset, confirmStart } from "@/features/host/confirmDialogs";
import { useNow } from "@/shared/hooks/useNow";
import { HostKeyGate } from "@/features/host/HostKeyGate";
import { useHostController } from "@/features/host/useHostController";
import { PlayerManager } from "./PlayerManager";
import { RoomCodeCard } from "./RoomCodeCard";

export default function ControlPage() {
  if (!config.restUrl) return <FullScreenMessage title="Chưa cấu hình máy chủ">Thiếu VITE_SUPABASE_URL trong file .env</FullScreenMessage>;
  return <HostKeyGate title="Điều khiển dự phòng">{(key, logout) => <Control hostKey={key} logout={logout} />}</HostKeyGate>;
}

const PHASE_LABEL = { loading: "Đang kết nối…", lobby: "Phòng chờ", countdown: "Đang đếm ngược", running: "Đang thi", ended: "Đã kết thúc" } as const;

function Control({ hostKey, logout }: { hostKey: string; logout: () => void }) {
  // Điện thoại: poll thưa hơn màn hình LED (2s) cho nhẹ
  const host = useHostController(hostKey, logout, 2000);
  const [msg, setMsg] = useState<string | null>(null);
  const dialog = useDialog();
  useNow(1000);
  const d = host.data;

  const run = async (action: () => Promise<string | null>, ok: string) => {
    const err = await action();
    setMsg(err ? `Chưa thực hiện được: ${err}` : ok);
  };

  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-md flex-col gap-4">
      <h1 className="font-display text-2xl">Điều khiển dự phòng</h1>

      <section className="rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker">
        <div className="flex items-center justify-between">
          <p className="font-display text-xl">{PHASE_LABEL[host.phase]}</p>
          {host.stale && <span className="rounded-lg bg-sun px-2 py-0.5 text-sm font-bold">Mất kết nối…</span>}
        </div>
        {host.phase === "running" && <p className="mt-1 font-display text-4xl tabular-nums">{formatClock(host.elapsedMs())}</p>}
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
          <Stat label="Người chơi" value={d?.total_players ?? 0} />
          <Stat label="Về đích" value={d?.by_stage["4"] ?? 0} />
        </dl>
      </section>

      <RoomCodeCard hostKey={hostKey} onUnauthorized={logout} />

      {msg && (
        <p role="status" className="rounded-xl bg-sun px-3 py-2 font-bold text-ink">
          {msg}
        </p>
      )}

      <div className="flex flex-col gap-3">
        <Button
          variant="primary"
          className="font-display text-xl"
          disabled={host.phase !== "lobby" || !d?.total_players}
          onClick={async () => {
            if (await confirmStart(dialog, d?.total_players ?? 0)) await run(host.start, "Đã bắt đầu!");
          }}
        >
          BẮT ĐẦU
        </Button>
        <Button
          variant="danger"
          className="font-display text-xl"
          disabled={host.phase !== "running" && host.phase !== "countdown"}
          onClick={async () => {
            if (await confirmEnd(dialog)) await run(host.end, "Đã kết thúc.");
          }}
        >
          KẾT THÚC
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            if (!(await confirmReset(dialog))) return;
            await run(host.reset, "Đã reset về phòng chờ.");
          }}
        >
          Reset (diễn tập)…
        </Button>
        <a href="/host" className="text-center underline">
          Mở màn hình Host
        </a>
        <button type="button" onClick={logout} className="min-h-11 text-sm underline opacity-80">
          Đổi host key
        </button>
      </div>

      <PlayerManager hostKey={hostKey} onUnauthorized={logout} />
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-sky/30 p-2">
      <dd className="font-display text-3xl tabular-nums">{value}</dd>
      <dt className="text-sm">{label}</dt>
    </div>
  );
}
