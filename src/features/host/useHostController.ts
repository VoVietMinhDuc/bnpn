// Điều khiển + dữ liệu cho màn hình Host và trang /control.
// Poll get_host_dashboard mỗi giây (setTimeout nối tiếp). Lỗi thì GIỮ dữ liệu cũ trên màn hình,
// chỉ bật cờ `stale` sau 5 giây để người điều khiển biết (khán giả không thấy màn hình lỗi).

import { useCallback, useMemo, useRef, useState } from "react";
import { endGame, getFinalResults, getHostDashboard, getRoomCode, resetGame, startGame } from "@/lib/api/game";
import type { FeedEvent } from "@/lib/api/types";
import { serverClock, timed } from "@/lib/clock";
import { usePolling } from "@/lib/usePolling";
import { useNow } from "@/shared/hooks/useNow";
import { hostPhase, type Dashboard, type FinalRow, type HostController } from "./types";

const FEED_SIZE = 6;
const STALE_MS = 5000;

export function useHostController(key: string, onUnauthorized: () => void, pollMs = 1000): HostController {
  const [data, setData] = useState<Dashboard | null>(null);
  const [feed, setFeed] = useState<FeedEvent[]>([]);
  const [lastOk, setLastOk] = useState(() => Date.now());
  const since = useRef(0);

  usePolling(async (signal) => {
    const r = await timed(() => getHostDashboard(key, since.current, { signal }));
    if (!r.ok) {
      if (r.code === "unauthorized") onUnauthorized();
      return;
    }
    if (r.events.length) {
      since.current = r.events[r.events.length - 1]!.id;
      setFeed((f) => [...r.events].reverse().concat(f).slice(0, FEED_SIZE));
    }
    setData(r);
    setLastOk(Date.now());
  }, pollMs);

  const now = useNow(250);
  const startedAt = data?.game.started_at ?? null;
  const msToStart = startedAt ? serverClock.msUntil(startedAt) : null;
  const phase = hostPhase(data?.game, msToStart);

  const control = useCallback(
    async (call: () => Promise<{ ok: boolean; code?: string }>) => {
      try {
        const r = await call();
        if (!r.ok) {
          if (r.code === "unauthorized") onUnauthorized();
          return r.code ?? "Lỗi không xác định";
        }
        return null;
      } catch {
        return "Mạng lỗi, thử lại.";
      }
    },
    [onUnauthorized],
  );

  return useMemo(
    () => ({
      data,
      phase,
      stale: now - lastOk > STALE_MS,
      feed,
      msToStart,
      elapsedMs: () => (startedAt ? serverClock.serverNow() - Date.parse(startedAt) : 0),
      start: () => control(() => timed(() => startGame(key, 5))),
      end: () => control(() => endGame(key)),
      reset: async () => {
        const err = await control(() => resetGame(key, "RESET"));
        if (!err) {
          since.current = 0;
          setFeed([]);
        }
        return err;
      },
      loadFinal: async (): Promise<FinalRow[] | null> => {
        try {
          const r = await getFinalResults(key);
          return r.ok ? r.results : null;
        } catch {
          return null;
        }
      },
      logout: onUnauthorized,
      roomCode: async () => {
        try {
          const r = await getRoomCode(key);
          return r.ok ? r.room_code : null;
        } catch {
          return null;
        }
      },
    }),
    [data, phase, now, lastOk, feed, msToStart, startedAt, control, key, onUnauthorized],
  );
}
