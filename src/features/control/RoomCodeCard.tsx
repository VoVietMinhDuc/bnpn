// Mã vào phòng (phát tại quầy check-in). Chỉ hiện ở /control và góc vận hành, KHÔNG hiện trên LED.

import { useCallback, useEffect, useState } from "react";
import { getRoomCode, setRoomCode } from "@/lib/api/game";
import { Button } from "@/shared/components/Button";
import { useDialog } from "@/shared/components/DialogProvider";

/** Mã 4 chữ số ngẫu nhiên (0000–9999). */
export function randomRoomCode() {
  const n = new Uint32Array(1);
  if (typeof globalThis.crypto?.getRandomValues === "function") globalThis.crypto.getRandomValues(n);
  else n[0] = Math.floor(Math.random() * 1e9);
  return String((n[0] ?? 0) % 10000).padStart(4, "0");
}

export function RoomCodeCard({ hostKey, onUnauthorized }: { hostKey: string; onUnauthorized: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useDialog();

  const load = useCallback(async () => {
    try {
      const r = await getRoomCode(hostKey);
      if (r.ok) setCode(r.room_code);
      else if (r.code === "unauthorized") onUnauthorized();
    } catch {
      setMsg("Chưa tải được mã phòng, kiểm tra mạng.");
    }
  }, [hostKey, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(next: string) {
    const ok = await dialog.confirm(
      next
        ? {
            title: `Đổi mã phòng thành ${next}?`,
            message: "Người đang trong phòng không bị ảnh hưởng; ai vào mới hoặc vào lại phải dùng mã mới. Nhớ báo quầy check-in.",
            confirmLabel: "Đổi mã",
          }
        : { title: "TẮT mã phòng?", message: "Ai thấy QR trên màn hình cũng vào được phòng.", confirmLabel: "Tắt mã" },
    );
    if (!ok) return;
    setBusy(true);
    try {
      const r = await setRoomCode(hostKey, next);
      if (r.ok) {
        setCode(r.room_code);
        setMsg(r.room_code ? `Đã đổi mã thành ${r.room_code}. Báo quầy check-in mã mới!` : "Đã TẮT mã phòng.");
      } else if (r.code === "invalid_input") setMsg("Mã phải gồm 4–8 chữ số / chữ cái.");
      else if (r.code === "unauthorized") onUnauthorized();
    } catch {
      setMsg("Mạng lỗi, chưa đổi được mã.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker" aria-label="Mã vào phòng">
      <h2 className="font-display text-xl">Mã vào phòng</h2>
      <p className="text-sm text-ink/70">Phát tại quầy check-in. Không hiện trên màn LED.</p>
      {code === null ? (
        <p className="py-3 text-ink/60">Đang tải…</p>
      ) : code ? (
        <p className="my-2 text-center font-display text-5xl tracking-[0.3em] tabular-nums" aria-live="polite">
          {code}
        </p>
      ) : (
        <p className="my-2 rounded-xl bg-sun px-3 py-2 font-bold">Đang TẮT mã: ai thấy QR cũng vào được.</p>
      )}
      {msg && (
        <p role="status" className="mb-2 rounded-lg bg-sky/40 px-3 py-1.5 text-sm font-bold">
          {msg}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="paper"
          className="min-h-10 py-1 text-base"
          disabled={busy}
          onClick={() => void save(randomRoomCode())}
        >
          Đổi mã ngẫu nhiên
        </Button>
        <Button
          variant="paper"
          className="min-h-10 py-1 text-base"
          disabled={busy}
          onClick={async () => {
            const next = await dialog.prompt({
              title: "Nhập mã phòng mới",
              message: "4–8 chữ số hoặc chữ cái. Để trống nếu muốn TẮT mã (ai thấy QR cũng vào được).",
              defaultValue: code ?? "",
              placeholder: "Ví dụ 4821",
              inputMode: "numeric",
              transform: (v) => v.replace(/\s/g, "").toUpperCase(),
              validate: (v) => (v === "" || /^[A-Z0-9]{4,8}$/.test(v) ? null : "Mã phải gồm 4–8 chữ số / chữ cái."),
              confirmLabel: "Tiếp tục",
            });
            if (next !== null) void save(next);
          }}
        >
          Nhập mã khác…
        </Button>
      </div>
    </section>
  );
}
