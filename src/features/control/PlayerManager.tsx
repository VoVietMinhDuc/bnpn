// BTC quản lý người chơi trên trang /control (không hiện trên màn LED để khán giả không thấy).
// Danh sách + tìm theo tên / trường / SĐT-MSSV (không cần gõ dấu) + Xóa khỏi phòng (có xác nhận).
// Người bị xóa: biến khỏi LED + BXH, trả lại 1 chỗ; điện thoại họ về form vào phòng kèm thông báo.

import { useCallback, useMemo, useState } from "react";
import { kickPlayer, listPlayers } from "@/lib/api/game";
import type { PlayerListItem } from "@/lib/api/types";
import { studyYearLabel } from "@/lib/studyYear";
import { usePolling } from "@/lib/usePolling";
import { Button } from "@/shared/components/Button";

/** Bỏ dấu + chữ thường để tìm "nguyen" ra "Nguyễn" */
export function fold(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[\s.\-]+/g, " ")
    .trim();
}

function statusOf(p: PlayerListItem) {
  if (p.finished) return "🏁 Về đích";
  if (p.correct_count === 0 && p.wrong_count === 0) return "Chưa chơi";
  return `Game ${p.stage} · ${p.correct_count}/35`;
}

export function PlayerManager({ hostKey, onUnauthorized }: { hostKey: string; onUnauthorized: () => void }) {
  const [players, setPlayers] = useState<PlayerListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const r = await listPlayers(hostKey, { signal });
      if (r.ok) setPlayers(r.players);
      else if (r.code === "unauthorized") onUnauthorized();
    },
    [hostKey, onUnauthorized],
  );
  usePolling(load, 5000);

  const shown = useMemo(() => {
    const q = fold(query);
    const list = players ?? [];
    return q ? list.filter((p) => fold(`${p.name} ${p.school} ${p.contact}`).includes(q) || fold(p.contact).replace(/ /g, "").includes(q.replace(/ /g, ""))) : list;
  }, [players, query]);

  async function kick(p: PlayerListItem) {
    setBusy(true);
    try {
      const r = await kickPlayer(hostKey, p.id);
      if (r.ok) setMsg(`Đã xóa "${r.name}" khỏi phòng.`);
      else if (r.code === "not_found") setMsg(`"${p.name}" đã không còn trong phòng.`);
      else if (r.code === "unauthorized") onUnauthorized();
      else setMsg(`Chưa xóa được: ${r.code}`);
    } catch {
      setMsg("Mạng lỗi, chưa xóa được. Thử lại nhé.");
    } finally {
      setBusy(false);
      setConfirmId(null);
      void load();
    }
  }

  return (
    <section className="rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker" aria-label="Quản lý người chơi">
      <h2 className="font-display text-xl">Người chơi {players ? `(${players.length})` : ""}</h2>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm tên, trường, SĐT/MSSV…"
        className="mt-2 w-full rounded-xl border-2 border-ink px-3 py-2 focus:outline-none focus:ring-4 focus:ring-sun"
      />
      {msg && (
        <p role="status" className="mt-2 rounded-lg bg-sun px-3 py-1.5 text-sm font-bold">
          {msg}
        </p>
      )}

      <ul className="mt-2 max-h-[60vh] divide-y divide-ink/10 overflow-y-auto">
        {players === null && <li className="py-3 text-ink/60">Đang tải…</li>}
        {players !== null && shown.length === 0 && <li className="py-3 text-ink/60">{query ? "Không tìm thấy ai." : "Chưa có ai vào phòng."}</li>}
        {shown.map((p) => (
          <li key={p.id} className="py-2">
            {confirmId === p.id ? (
              <div className="rounded-xl bg-sun/60 p-2" role="alertdialog" aria-label={`Xác nhận xóa ${p.name}`}>
                <p className="text-sm">
                  Xóa <b>{p.name}</b> ({p.school}) khỏi phòng? Tiến độ của bạn ấy sẽ mất, nhưng bạn ấy vẫn có thể vào lại.
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button variant="paper" className="min-h-10 py-1 text-base" disabled={busy} onClick={() => setConfirmId(null)}>
                    Hủy
                  </Button>
                  <Button variant="sky" className="min-h-10 py-1 text-base" disabled={busy} onClick={() => void kick(p)}>
                    {busy ? "Đang xóa…" : "Xóa khỏi phòng"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.name}</p>
                  <p className="truncate text-xs text-ink/60">
                    {[p.school, studyYearLabel(p.study_year), p.contact, statusOf(p)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMsg(null);
                    setConfirmId(p.id);
                  }}
                  aria-label={`Xóa ${p.name}`}
                  className="min-h-10 shrink-0 rounded-lg border-2 border-ink px-3 text-sm font-bold"
                >
                  Xóa
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
