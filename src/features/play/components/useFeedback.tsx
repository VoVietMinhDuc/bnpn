import { noOrphan } from "@/lib/text";
// Phản hồi sau mỗi lần chọn:
//   đúng → câu khen ngẫu nhiên (nền xanh lá)
//   sai  → rung nhẹ + câu khích lệ ngẫu nhiên + "+20s" (Game 3: "+40s") (nền vàng, KHÔNG dùng đỏ / chê bai)
import { useCallback, useEffect, useRef, useState } from "react";
import { pickRandom } from "@/lib/shuffle";
import type { GameContent } from "@/lib/api/types";
import type { SubmitOutcome } from "../session";

interface Toast {
  id: number;
  kind: "correct" | "wrong" | "error";
  text: string;
  /** Số giây vừa bị phạt (chỉ khi sai) */
  penaltyS?: number;
}

/** position "top" khi phần dưới màn hình là nơi người chơi đang bấm (vd. phương án Game 3). */
export function useFeedback(content: GameContent | null, position: "top" | "bottom" = "bottom") {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Gắn vào vùng chơi (ref={nudgeRef}) để rung khi sai mà không dựng lại component */
  const nudgeRef = useRef<HTMLElement | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback(
    (outcome: SubmitOutcome) => {
      let next: Omit<Toast, "id"> | null = null;
      if (outcome.kind === "correct") next = { kind: "correct", text: pickRandom(content?.messages.praise ?? []) ?? "Chuẩn!" };
      if (outcome.kind === "wrong") {
        next = {
          kind: "wrong",
          text: pickRandom(content?.messages.encourage ?? []) ?? "Thử lại nhé!",
          penaltyS: outcome.penaltyAddedMs !== undefined ? outcome.penaltyAddedMs / 1000 : undefined,
        };
        const el = nudgeRef.current;
        if (el) {
          el.classList.remove("animate-nudge");
          void el.offsetWidth; // ép trình duyệt chạy lại animation
          el.classList.add("animate-nudge");
        }
        navigator.vibrate?.(60); // rung nhẹ trên Android (iOS bỏ qua)
      }
      if (outcome.kind === "error") next = { kind: "error", text: "Chưa gửi được vì mạng yếu, bạn chạm lại nhé." };
      if (!next) return;
      setToast({ ...next, id: Date.now() });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(null), 1800);
    },
    [content],
  );

  const view = toast ? (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 ${
        position === "top" ? "top-[calc(max(0.5rem,env(safe-area-inset-top))+5.5rem)]" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"
      } z-40 mx-auto w-[min(92vw,28rem)] rounded-2xl border-2 border-ink px-4 py-3 text-center text-lg font-bold text-ink shadow-sticker ${
        toast.kind === "correct" ? "bg-lime" : "bg-sun"
      }`}
    >
      {noOrphan(toast.text)}
      {toast.kind === "wrong" && toast.penaltyS !== undefined && (
        <span className="ml-2 whitespace-nowrap rounded-lg bg-ink px-2 py-0.5 text-sm text-sun">+{toast.penaltyS}s</span>
      )}
    </div>
  ) : null;

  return { show, view, nudgeRef };
}
