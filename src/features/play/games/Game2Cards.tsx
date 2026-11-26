import { noOrphan } from "@/lib/text";
// Game 2 – Lọc thông tin.
// Mỗi lần 1 thẻ (thứ tự xáo theo người chơi, cố định qua F5).
// Vuốt PHẢI = Chuẩn, vuốt TRÁI = Nhiễu, hoặc bấm 2 nút bên dưới.
// Sai → thẻ bật về chỗ cũ + rung + câu khích lệ; chọn lại tới khi đúng.

import { useMemo, useRef, useState, type PointerEvent } from "react";
import { seededShuffle } from "@/lib/shuffle";
import { Button } from "@/shared/components/Button";
import { GameHeader } from "../components/GameHeader";
import { useFeedback } from "../components/useFeedback";
import type { PlayerSession } from "../session";

const SWIPE_PX = 90;

export function Game2Cards({ session }: { session: PlayerSession }) {
  const g = session.content?.game2;
  const { show, view, nudgeRef } = useFeedback(session.content);
  const order = useMemo(() => (g ? seededShuffle(g.cards, session.seed, "game2") : []), [g, session.seed]);
  const remaining = order.filter((c) => !session.solved.has(c.id));
  const card = remaining[0];

  const [dx, setDx] = useState(0);
  const [pending, setPending] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  if (!g) return null;
  const done = g.total - remaining.length;
  const label = (id: "chuan" | "nhieu") => g.bins.find((b) => b.id === id)?.label ?? id;

  async function choose(bin: "chuan" | "nhieu") {
    if (!card || pending) return;
    setPending(true);
    setDx(bin === "chuan" ? 160 : -160); // trượt theo hướng đã chọn trong lúc chờ chấm
    const out = await session.submit(card.id, bin);
    setPending(false);
    setDx(0);
    show(out);
  }

  // ---- Vuốt (pointer events: chạy được cả chạm lẫn chuột, không cần thư viện) ----
  function onDown(e: PointerEvent<HTMLDivElement>) {
    if (pending) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    setDx(e.clientX - s.x);
  }
  function onUp(e: PointerEvent<HTMLDivElement>) {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const moved = e.clientX - s.x;
    if (moved > SWIPE_PX) void choose("chuan");
    else if (moved < -SWIPE_PX) void choose("nhieu");
    else setDx(0);
  }

  const hint = dx > 30 ? "chuan" : dx < -30 ? "nhieu" : null;

  return (
    <div className="min-h-screen-safe flex flex-col">
      <GameHeader session={session} stage={2} />
      {/* overflow-x-clip: thẻ trượt ra ngoài (khi vuốt / sau khi chọn) không làm trang rộng ra
          => trên iPhone trang không bị lắc / cuộn ngang. "clip" (không phải "hidden") nên không tạo khung cuộn dọc. */}
      <main className="px-safe mx-auto flex w-full max-w-md flex-1 flex-col overflow-x-clip pt-3 pb-28">
        <p className="mb-3 text-center">
          Thông tin này <b>Chuẩn</b> hay <b>Nhiễu</b>? ·{" "}
          <span className="rounded-lg bg-sun px-2 py-0.5 font-bold text-ink tabular-nums">
            {done}/{g.total} thẻ
          </span>
        </p>

        <div className="relative flex flex-1 items-center justify-center py-4">
          {/* Thẻ kế tiếp phía sau, tạo cảm giác chồng thẻ */}
          {remaining[1] && <div aria-hidden className="absolute inset-x-6 top-1/2 h-48 -translate-y-1/2 rotate-3 rounded-3xl border-2 border-ink bg-paper/60" />}
          {card && (
            <div
              ref={(el) => {
                nudgeRef.current = el;
              }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => {
                start.current = null;
                setDx(0);
              }}
              style={{
                transform: `translateX(${dx}px) rotate(${dx / 18}deg)`,
                transition: start.current ? "none" : "transform 0.25s ease",
                touchAction: "pan-y", // vẫn cuộn dọc được, vuốt ngang thì game xử lý
              }}
              className={`touch-game relative z-10 flex min-h-56 w-full cursor-grab flex-col items-center justify-center gap-4 rounded-3xl border-2 border-ink bg-paper p-6 text-center text-ink shadow-sticker active:cursor-grabbing ${
                hint === "chuan" ? "ring-4 ring-lime" : hint === "nhieu" ? "ring-4 ring-sky" : ""
              }`}
              role="group"
              aria-label={`Thẻ ${done + 1}/${g.total}`}
            >
              <span className="text-sm opacity-60">
                Thẻ {done + 1}/{g.total}
              </span>
              <p className="text-[clamp(1.15rem,5vw,1.5rem)] font-bold leading-snug">{noOrphan(card.text)}</p>
              {hint && (
                <span className={`absolute top-3 rounded-lg border-2 border-ink px-2 py-0.5 font-display ${hint === "chuan" ? "right-3 bg-lime" : "left-3 bg-sky"}`}>
                  {label(hint)}
                </span>
              )}
            </div>
          )}
        </div>

        <p className="mb-3 text-center text-sm opacity-80">← vuốt trái: {label("nhieu")} · vuốt phải: {label("chuan")} →</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="sky" onClick={() => void choose("nhieu")} disabled={pending || !card} className="min-h-14">
            ← {label("nhieu")}
          </Button>
          <Button variant="lime" onClick={() => void choose("chuan")} disabled={pending || !card} className="min-h-14">
            {label("chuan")} →
          </Button>
        </div>
      </main>
      {view}
    </div>
  );
}
