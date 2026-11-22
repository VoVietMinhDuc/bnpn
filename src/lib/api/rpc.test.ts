import { afterEach, describe, expect, it, vi } from "vitest";
import { backoffDelay, rpc, RpcError } from "./rpc";

vi.mock("@/lib/config", () => ({ config: { restUrl: "http://api.test", publishableKey: "sb_publishable_x" } }));

function respond(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("rpc", () => {
  it("gọi đúng endpoint, header publishable key, không gửi Authorization với key sb_", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(respond(200, { ok: true }));
    await rpc("join_game", { p_name: "A" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/rpc/join_game");
    const h = init!.headers as Record<string, string>;
    expect(h.apikey).toBe("sb_publishable_x");
    expect(h.Authorization).toBeUndefined();
    expect(init!.body).toBe(JSON.stringify({ p_name: "A" }));
  });

  it("lỗi mạng rồi 503 => tự gửi lại, với NGUYÊN body cũ (cùng request_id)", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0); // bỏ thời gian chờ
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(respond(503, {}))
      .mockResolvedValueOnce(respond(200, { ok: true, status: "correct" }));
    const onRetry = vi.fn();
    const out = await rpc("submit_answer", { p_request_id: "req-1" }, { onRetry });
    expect(out).toEqual({ ok: true, status: "correct" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const bodies = fetchMock.mock.calls.map((c) => c[1]!.body);
    expect(new Set(bodies).size).toBe(1);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("lỗi 4xx (không phải 408/429) => không gửi lại", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(respond(404, { message: "no" }));
    await expect(rpc("x")).rejects.toMatchObject({ kind: "http", status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("hết số lần gửi lại => ném lỗi", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(respond(500));
    await expect(rpc("x", {}, { retries: 2 })).rejects.toBeInstanceOf(RpcError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("không dùng AbortSignal.any / AbortSignal.timeout (iOS cũ không có)", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const anySpy = vi.spyOn(AbortSignal, "any");
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(respond(200, { ok: true }));
    await rpc("x", {}, { signal: new AbortController().signal });
    expect(anySpy).not.toHaveBeenCalled();
    expect(timeoutSpy).not.toHaveBeenCalled();
  });

  it("quá thời gian => lỗi timeout và được gửi lại", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      )
      .mockResolvedValueOnce(respond(200, { ok: true }));
    const onRetry = vi.fn();
    await expect(rpc("x", {}, { timeoutMs: 20, onRetry })).resolves.toEqual({ ok: true });
    expect(onRetry.mock.calls[0]![1]).toMatchObject({ kind: "timeout" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("hủy từ bên ngoài => dừng, không gửi lại", async () => {
    const ctrl = new AbortController();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      ctrl.abort();
      throw new DOMException("aborted", "AbortError");
    });
    await expect(rpc("x", {}, { signal: ctrl.signal })).rejects.toMatchObject({ kind: "aborted" });
  });
});

describe("backoffDelay", () => {
  it("tăng dần theo lũy thừa 2 và không vượt 4 giây", () => {
    const max = () => 0.999999;
    expect(backoffDelay(0, max)).toBeLessThan(300);
    expect(backoffDelay(2, max)).toBeLessThan(1200);
    expect(backoffDelay(10, max)).toBeLessThan(4000);
    expect(backoffDelay(3, () => 0)).toBe(0); // full jitter: có thể gửi lại ngay
  });
});
