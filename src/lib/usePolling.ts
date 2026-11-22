import { useEffect, useRef } from "react";

/**
 * Poll định kỳ bằng setTimeout NỐI TIẾP (không dùng setInterval): lần sau chỉ chạy khi
 * lần trước xong => mạng chậm cũng không dồn request. Lỗi thì bỏ qua, nhịp sau thử lại.
 * Đặt intervalMs = null để tạm dừng.
 */
export function usePolling(task: (signal: AbortSignal) => Promise<unknown>, intervalMs: number | null) {
  const taskRef = useRef(task);
  taskRef.current = task;

  useEffect(() => {
    if (intervalMs === null) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const loop = async () => {
      const started = Date.now();
      try {
        await taskRef.current(ctrl.signal);
      } catch {
        /* giữ dữ liệu cũ trên màn hình, thử lại ở nhịp sau */
      }
      if (ctrl.signal.aborted) return;
      timer = setTimeout(loop, Math.max(0, intervalMs - (Date.now() - started)));
    };
    void loop();

    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [intervalMs]);
}
