import { useEffect, useState } from "react";

/** Render lại mỗi `intervalMs` (cho đồng hồ / đếm ngược). null = dừng. */
export function useNow(intervalMs: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (intervalMs === null) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
