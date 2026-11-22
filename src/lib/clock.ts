// Đồng hồ theo giờ server. Đồng hồ điện thoại có thể lệch vài giây (hoặc bị chỉnh tay),
// nên mọi mốc (giờ bắt đầu, đồng hồ đếm lên) đều tính theo giờ server.
//
// Ước lượng: offset = server_now - (lúc gửi + lúc nhận) / 2. Giữ mẫu có độ trễ (RTT)
// thấp nhất trong các lần đo gần đây vì nó chính xác nhất.

interface Sample {
  offsetMs: number;
  rttMs: number;
  at: number;
}

const MAX_SAMPLE_AGE_MS = 5 * 60 * 1000;

export class ServerClock {
  private best: Sample | null = null;
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Ghi nhận 1 phản hồi có server_now. sentAt/receivedAt là giờ máy (ms). */
  observe(serverNowIso: string, sentAt: number, receivedAt: number) {
    const server = Date.parse(serverNowIso);
    if (Number.isNaN(server) || receivedAt < sentAt) return;
    const rttMs = receivedAt - sentAt;
    const sample: Sample = { offsetMs: server - (sentAt + receivedAt) / 2, rttMs, at: receivedAt };
    const stale = this.best && receivedAt - this.best.at > MAX_SAMPLE_AGE_MS;
    if (!this.best || stale || rttMs <= this.best.rttMs) this.best = sample;
  }

  get synced() {
    return this.best !== null;
  }

  /** Giờ server hiện tại (ms). Chưa đồng bộ thì dùng giờ máy. */
  serverNow() {
    return this.now() + (this.best?.offsetMs ?? 0);
  }

  /** Số ms còn lại tới một mốc giờ server (âm = đã qua). */
  msUntil(serverIso: string) {
    return Date.parse(serverIso) - this.serverNow();
  }
}

export const serverClock = new ServerClock();

/** Gọi một hàm trả về { server_now } và tự ghi nhận vào serverClock. */
export async function timed<T extends { server_now?: string } | { ok: false }>(call: () => Promise<T>): Promise<T> {
  const sentAt = Date.now();
  const res = await call();
  const receivedAt = Date.now();
  if ("server_now" in res && typeof res.server_now === "string") {
    serverClock.observe(res.server_now, sentAt, receivedAt);
  }
  return res;
}

/** mm:ss từ số ms. */
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
