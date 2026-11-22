import { noOrphan } from "@/lib/text";
// Game 3 – Xử lý tình huống (giao diện chat).
// Tình huống đi theo thứ tự cố định (có mạch truyện), 4 phương án được xáo theo người chơi.
// Chọn sai → phương án đó mờ đi (không bấm lại được, tránh bị phạt 2 lần) + rung + khích lệ.
// Chọn đúng → câu trả lời hiện thành bong bóng "đã gửi", rồi sang tình huống kế.

import { useEffect, useMemo, useRef, useState } from "react";
import type { Scenario } from "@/lib/api/types";
import { seededShuffle } from "@/lib/shuffle";
import { GameHeader } from "../components/GameHeader";
import { useFeedback } from "../components/useFeedback";
import type { PlayerSession } from "../session";

const NEXT_DELAY_MS = 900;

export function Game3Chat({ session }: { session: PlayerSession }) {
  const g = session.content?.game3;
  const { show, view, nudgeRef } = useFeedback(session.content, "top");
  const [tried, setTried] = useState<Set<string>>(() => new Set());
  const [sent, setSent] = useState<{ scenarioId: string; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Tình huống hiện tại = tình huống đầu tiên chưa giải (giữ lại tình huống vừa trả lời đúng
  // thêm một chút để người chơi thấy câu trả lời của mình được "gửi đi").
  const current: Scenario | undefined = useMemo(() => {
    if (!g) return undefined;
    if (sent) return g.scenarios.find((s) => s.id === sent.scenarioId);
    return g.scenarios.find((s) => !session.solved.has(s.id));
  }, [g, sent, session.solved]);

  const options = useMemo(() => (current ? seededShuffle(current.options, session.seed, current.id) : []), [current, session.seed]);

  // Tình huống mới: cuộn lên đầu để đọc tin nhắn trước; vừa gửi trả lời: cuộn tới bong bóng đã gửi
  useEffect(() => {
    if (sent) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    else window.scrollTo({ top: 0 });
  }, [current?.id, sent]);

  if (!g || !current) return null;
  const index = g.scenarios.findIndex((s) => s.id === current.id);

  async function choose(optionId: string, text: string) {
    if (pending || sent || tried.has(optionId) || !current) return;
    setPending(true);
    const out = await session.submit(current.id, optionId);
    setPending(false);
    show(out);
    if (out.kind === "wrong") setTried((t) => new Set(t).add(optionId));
    if (out.kind === "correct") {
      setSent({ scenarioId: current.id, text });
      setTimeout(() => {
        setSent(null);
        setTried(new Set());
      }, NEXT_DELAY_MS);
    }
  }

  const initial = current.sender.name.trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen-safe flex flex-col">
      <GameHeader session={session} stage={3} />

      <div className="px-safe border-b-2 border-ink bg-paper py-2 text-ink">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-ink font-display text-lg ${current.sender.role === "hr" ? "bg-blush" : "bg-sky"}`}>
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate font-bold">{current.sender.name}</p>
            <p className="text-xs text-ink/60">
              Tình huống {index + 1}/{g.total} · đang hoạt động
            </p>
          </div>
        </div>
      </div>

      <main className="px-safe mx-auto flex w-full max-w-xl flex-1 flex-col gap-2 pt-4 pb-4">
        {current.messages.map((m, i) => (
          <p key={`${current.id}-${i}`} className="max-w-[85%] self-start rounded-2xl rounded-bl-md border-2 border-ink bg-paper px-4 py-2.5 leading-snug text-ink">
            {noOrphan(m)}
          </p>
        ))}
        {sent && (
          <p className="max-w-[85%] self-end rounded-2xl rounded-br-md border-2 border-ink bg-sun px-4 py-2.5 leading-snug text-ink">
            {noOrphan(sent.text)}
            <span className="mt-1 block text-right text-xs text-ink/60">Đã gửi ✓</span>
          </p>
        )}
        <div ref={bottomRef} />
      </main>

      <section
        ref={(el) => {
          nudgeRef.current = el;
        }}
        // Không dính đáy (sticky): trên máy thấp sẽ che mất tin nhắn. Đi theo luồng trang, cuộn xuống để chọn.
        className="px-safe border-t-2 border-ink bg-brand/95 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        aria-label="Chọn câu trả lời"
      >
        <p className="mx-auto mb-2 max-w-xl text-sm opacity-90">Chọn cách trả lời tối ưu nhất:</p>
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {options.map((o) => {
            const isTried = tried.has(o.id);
            return (
              <button
                key={o.id}
                type="button"
                disabled={isTried || pending || sent !== null}
                onClick={() => void choose(o.id, o.text)}
                className={`touch-game min-h-12 rounded-2xl border-2 border-ink px-4 py-2.5 text-left leading-snug text-ink transition-transform active:translate-y-[2px] ${
                  isTried ? "bg-paper/40 line-through opacity-60" : "bg-paper shadow-sticker"
                }`}
              >
                {noOrphan(o.text)}
              </button>
            );
          })}
        </div>
      </section>
      {view}
    </div>
  );
}
