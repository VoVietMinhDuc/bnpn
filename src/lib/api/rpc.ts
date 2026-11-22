// Gọi RPC Supabase qua REST bằng fetch thuần (không cần supabase-js: game không dùng
// realtime hay auth của Supabase).
//
// Quy tắc chống nghẽn (đã kiểm chứng bằng test tải):
//   - Lỗi mạng / timeout / 5xx / 429 => gửi lại với backoff + full jitter.
//   - Gửi lại dùng NGUYÊN tham số cũ (vd. cùng request_id) => server không chấm trùng.
//   - Lỗi 4xx khác => không gửi lại (lỗi logic, gửi lại cũng vô ích).

import { config } from "@/lib/config";

export type RpcErrorKind = "network" | "timeout" | "http" | "aborted";

export class RpcError extends Error {
  readonly kind: RpcErrorKind;
  readonly status: number | undefined;
  constructor(kind: RpcErrorKind, message: string, status?: number) {
    super(message);
    this.name = "RpcError";
    this.kind = kind;
    this.status = status;
  }
  get retryable() {
    return (
      this.kind === "network" ||
      this.kind === "timeout" ||
      (this.kind === "http" && this.status !== undefined && (this.status >= 500 || this.status === 429 || this.status === 408))
    );
  }
}

export interface RpcOptions {
  /** Số lần gửi lại tối đa sau lần đầu (mặc định 6 ≈ tối đa ~15 giây). */
  retries?: number;
  /** Timeout mỗi lần gửi (ms). */
  timeoutMs?: number;
  /** Hủy từ bên ngoài (vd. component unmount). */
  signal?: AbortSignal;
  /** Gọi mỗi khi chuẩn bị gửi lại, để UI hiện "đang kết nối lại…". */
  onRetry?: (attempt: number, error: RpcError) => void;
}

const BASE_DELAY_MS = 300;
const MAX_DELAY_MS = 4000;

/** Full jitter: chờ ngẫu nhiên trong [0, min(cap, base * 2^n)] để các máy không gửi lại cùng lúc. */
export function backoffDelay(attempt: number, random: () => number = Math.random) {
  return random() * Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
}

function headers(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  const key = config.publishableKey;
  if (key) {
    h.apikey = key;
    // Key kiểu cũ (JWT) gửi kèm Authorization; key mới sb_publishable_ chỉ qua apikey.
    if (!key.startsWith("sb_")) h.Authorization = `Bearer ${key}`;
  }
  return h;
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new RpcError("aborted", "Đã hủy"));
      },
      { once: true },
    );
  });
}

async function once<T>(fn: string, body: string, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  // Không dùng AbortSignal.any / AbortSignal.timeout: chỉ có từ Safari 17.4 / 16.0,
  // điện thoại iOS cũ sẽ lỗi. Tự gộp bằng AbortController + setTimeout.
  if (signal?.aborted) throw new RpcError("aborted", "Đã hủy");
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    let res: Response;
    try {
      res = await fetch(`${config.restUrl}/rpc/${fn}`, { method: "POST", headers: headers(), body, signal: ctrl.signal });
    } catch (e) {
      if (signal?.aborted) throw new RpcError("aborted", "Đã hủy");
      if (timedOut) throw new RpcError("timeout", `${fn}: quá ${timeoutMs}ms không phản hồi`);
      throw new RpcError("network", `${fn}: lỗi mạng (${(e as Error).message})`);
    }
    const text = await res.text();
    if (!res.ok) throw new RpcError("http", `${fn}: HTTP ${res.status} ${text.slice(0, 200)}`, res.status);
    return (text ? JSON.parse(text) : null) as T;
  } catch (e) {
    // Đọc body bị cắt giữa chừng do timeout cũng tính là timeout
    if (!(e instanceof RpcError) && timedOut) throw new RpcError("timeout", `${fn}: quá ${timeoutMs}ms không phản hồi`);
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Gọi 1 RPC, tự gửi lại khi lỗi tạm thời. `args` được gửi y nguyên ở mọi lần thử. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}, opts: RpcOptions = {}): Promise<T> {
  const { retries = 6, timeoutMs = 8000, signal, onRetry } = opts;
  const body = JSON.stringify(args);
  for (let attempt = 0; ; attempt++) {
    try {
      return await once<T>(fn, body, timeoutMs, signal);
    } catch (e) {
      const err = e instanceof RpcError ? e : new RpcError("network", String(e));
      if (!err.retryable || attempt >= retries) throw err;
      onRetry?.(attempt + 1, err);
      await sleep(backoffDelay(attempt), signal);
    }
  }
}
