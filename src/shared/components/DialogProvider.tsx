// Popup thay cho window.confirm / window.prompt (hộp thoại mặc định của trình duyệt xấu và hiện
// địa chỉ "192.168… says"). Dùng: const dialog = useDialog();
//   if (await dialog.confirm({ title, message })) …
//   const v = await dialog.prompt({ title, validate, requireText: "RESET" })  // null = hủy
// Esc / bấm ra ngoài = hủy, Enter = đồng ý (khi hợp lệ). Dùng chung cho /control (điện thoại) và /host (LED).

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";

interface BaseOpts {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  /** Màu nút xác nhận, mặc định vàng ("primary"). "danger" = đỏ chữ trắng (vd. Kết thúc). */
  confirmVariant?: Extract<ButtonVariant, "primary" | "danger">;
  cancelLabel?: string;
}
export interface PromptOpts extends BaseOpts {
  placeholder?: string;
  defaultValue?: string;
  /** Biến đổi khi gõ (vd. bỏ khoảng trắng, in hoa) */
  transform?: (v: string) => string;
  /** Trả về thông báo lỗi, hoặc null nếu hợp lệ */
  validate?: (v: string) => string | null;
  /** Phải gõ đúng chữ này mới bấm được (vd. "RESET") */
  requireText?: string;
  inputMode?: "text" | "numeric";
}

type Request =
  | { kind: "confirm"; opts: BaseOpts; resolve: (v: boolean) => void }
  | { kind: "prompt"; opts: PromptOpts; resolve: (v: string | null) => void };

interface DialogApi {
  confirm: (opts: BaseOpts) => Promise<boolean>;
  prompt: (opts: PromptOpts) => Promise<string | null>;
}

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialog phải nằm trong <DialogProvider>");
  return ctx;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<Request | null>(null);

  const confirm = useCallback((opts: BaseOpts) => new Promise<boolean>((resolve) => setReq({ kind: "confirm", opts, resolve })), []);
  const prompt = useCallback((opts: PromptOpts) => new Promise<string | null>((resolve) => setReq({ kind: "prompt", opts, resolve })), []);

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {req && <DialogView req={req} close={() => setReq(null)} />}
    </DialogContext.Provider>
  );
}

function DialogView({ req, close }: { req: Request; close: () => void }) {
  const isPrompt = req.kind === "prompt";
  const p = isPrompt ? req.opts : null;
  const [value, setValue] = useState(p?.defaultValue ?? "");

  const error = p ? (p.validate?.(value) ?? null) : null;
  const textOk = !p?.requireText || value.trim() === p.requireText;
  const canConfirm = !error && textOk;

  const cancel = useCallback(() => {
    if (req.kind === "confirm") req.resolve(false);
    else req.resolve(null);
    close();
  }, [req, close]);

  const ok = () => {
    if (!canConfirm) return;
    if (req.kind === "confirm") req.resolve(true);
    else req.resolve(value);
    close();
  };

  // Không dùng useEffect: con trỏ đặt bằng autoFocus (ô nhập, hoặc nút xác nhận), phím Esc bắt ngay
  // trên popup (onKeyDown). Popup có tabIndex={-1} để bấm vào chỗ trống trong popup vẫn giữ con trỏ
  // ở trong popup => Esc luôn hoạt động.
  return (
    <div className="px-safe fixed inset-0 z-[100] flex items-center justify-center bg-ink/60 backdrop-blur-[2px]" onClick={cancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        tabIndex={-1}
        className="animate-pop w-full max-w-sm rounded-2xl border-2 border-ink bg-paper p-5 text-ink shadow-sticker outline-none"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
      >
        {/* font-black: ký tự Akina không có (vd. "?") mượn Grandstander với độ đậm tương đương */}
        <h2 id="dialog-title" className="font-display text-xl font-black leading-tight">
          {req.opts.title}
        </h2>
        {req.opts.message && <div className="mt-2 text-base leading-snug text-ink/80">{req.opts.message}</div>}

        {p && (
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              ok();
            }}
          >
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(p.transform ? p.transform(e.target.value) : e.target.value)}
              placeholder={p.placeholder}
              inputMode={p.inputMode}
              autoComplete="off"
              aria-invalid={!!error}
              className="w-full rounded-xl border-2 border-ink px-3 py-2.5 text-lg focus:outline-none focus:ring-4 focus:ring-sun"
            />
            {error && value !== "" && (
              <p role="alert" className="mt-1.5 text-sm font-bold text-ink">
                ⚠ {error}
              </p>
            )}
            {p.requireText && !textOk && (
              <p className="mt-1.5 text-sm text-ink/70">
                Gõ <b>{p.requireText}</b> để xác nhận.
              </p>
            )}
          </form>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="paper" onClick={cancel} className="min-h-11 py-2 text-base">
            {req.opts.cancelLabel ?? "Hủy"}
          </Button>
          <Button autoFocus={!isPrompt} variant={req.opts.confirmVariant ?? "primary"} onClick={ok} disabled={!canConfirm} className="min-h-11 py-2 text-base">
            {req.opts.confirmLabel ?? "Đồng ý"}
          </Button>
        </div>
      </div>
    </div>
  );
}
