// Game 1 – Soi lỗi CV.
// CV dựng bằng HTML: mỗi dòng là 1 vùng chạm. Chạm đúng lỗi → tô xanh + ✓.
// Chạm vào dòng không có lỗi HOẶC khoảng trống trên tờ CV = chạm trượt (+20s).
// Cuộn trang không tính là chạm (trình duyệt không phát sự kiện click khi cuộn).

import { noOrphan } from "@/lib/text";
import { useState, type MouseEvent } from "react";
import type { CvSegment } from "@/lib/api/types";
import { GameHeader } from "../components/GameHeader";
import { useFeedback } from "../components/useFeedback";
import type { PlayerSession } from "../session";

export function Game1Cv({ session }: { session: PlayerSession }) {
  const cv = session.content?.game1;
  const { show, view, nudgeRef } = useFeedback(session.content);
  const [tried, setTried] = useState<Set<string>>(() => new Set()); // dòng đã chạm sai (chỉ để hiển thị)
  const [pending, setPending] = useState<string | null>(null);

  if (!cv) return null;
  const found = cv.sections.flatMap((s) => s.segments).filter((seg) => session.solved.has(seg.id)).length;

  async function tap(id: string) {
    if (session.solved.has(id) || pending) return; // đã tìm ra: không gửi lại
    setPending(id);
    const out = await session.submit(id, "tap");
    setPending(null);
    if (out.kind === "wrong") setTried((t) => new Set(t).add(id));
    show(out);
  }

  function onPaperClick(e: MouseEvent<HTMLElement>) {
    // Chỉ tính khi chạm vào khoảng trống của tờ CV (không phải vào một dòng)
    if ((e.target as HTMLElement).closest("[data-seg]")) return;
    void tap("blank");
  }

  return (
    <div className="min-h-screen-safe flex flex-col">
      <GameHeader session={session} stage={1} />
      <main className="px-safe mx-auto w-full max-w-xl flex-1 pt-3 pb-28">
        <p className="mb-3 text-center">
          Chạm vào điểm <b>chưa chuẩn</b> trên Profile ·{" "}
          <span className="rounded-lg bg-sun px-2 py-0.5 font-bold text-ink tabular-nums">
            {found}/{cv.total} lỗi
          </span>
        </p>

        <article
          ref={(el) => {
            nudgeRef.current = el;
          }}
          onClick={onPaperClick}
          className="touch-game rounded-2xl border-2 border-ink bg-paper p-4 text-ink shadow-sticker sm:p-6"
          aria-label={cv.title}
        >
          {cv.sections.map((section) => (
            <section key={section.id} className="mb-4 last:mb-0">
              {section.heading && <h3 className="mb-1.5 border-b-2 border-brand pb-1 font-display text-sm tracking-wide text-brand">{section.heading}</h3>}
              <div className="flex flex-col gap-1">
                {section.segments.map((seg) => (
                  <Segment key={seg.id} seg={seg} found={session.solved.has(seg.id)} tried={tried.has(seg.id)} pending={pending === seg.id} onTap={tap} />
                ))}
              </div>
            </section>
          ))}
        </article>
      </main>
      {view}
    </div>
  );
}

function Segment({
  seg,
  found,
  tried,
  pending,
  onTap,
}: {
  seg: CvSegment;
  found: boolean;
  tried: boolean;
  pending: boolean;
  onTap: (id: string) => void;
}) {
  const isPhoto = seg.text.startsWith("[");
  const state = found ? "border-ink bg-lime" : tried ? "border-transparent bg-blush/40" : "border-transparent active:bg-sky/40";
  return (
    <button
      type="button"
      data-seg
      onClick={() => onTap(seg.id)}
      aria-pressed={found}
      className={`relative flex min-h-11 w-full items-center gap-2 rounded-lg border-2 px-2 py-1.5 text-left leading-snug transition-colors ${state} ${pending ? "opacity-60" : ""}`}
    >
      {isPhoto ? (
        <span className="flex aspect-[3/4] w-20 shrink-0 items-center justify-center rounded-md border-2 border-dashed border-ink/40 bg-sky/30 p-1 text-center text-[11px] leading-tight text-ink/80">
          {noOrphan(seg.text.slice(1, -1))}
        </span>
      ) : (
        <span className="min-w-0 flex-1">{noOrphan(seg.text)}</span>
      )}
      {found && (
        <span aria-hidden className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-sm text-lime">
          ✓
        </span>
      )}
    </button>
  );
}
