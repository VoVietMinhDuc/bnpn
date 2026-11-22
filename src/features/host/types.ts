import type { DashboardResult, FeedEvent, FinalResultsResult, GameInfo } from "@/lib/api/types";

export type Dashboard = Extract<DashboardResult, { ok: true }>;
export type FinalRow = Extract<FinalResultsResult, { ok: true }>["results"][number];
export type HostPhase = "lobby" | "countdown" | "running" | "ended";

export interface HostController {
  data: Dashboard | null;
  phase: HostPhase | "loading";
  /** Nhịp poll gần nhất bị lỗi quá 5 giây (chỉ hiện cho người điều khiển) */
  stale: boolean;
  feed: FeedEvent[];
  msToStart: number | null;
  elapsedMs: () => number;
  start: () => Promise<string | null>;
  end: () => Promise<string | null>;
  reset: () => Promise<string | null>;
  loadFinal: () => Promise<FinalRow[] | null>;
  logout: () => void;
  /** Mã vào phòng hiện tại (chỉ cho người vận hành, KHÔNG hiện trên LED) */
  roomCode: () => Promise<string | null>;
}

export function hostPhase(game: GameInfo | undefined, msToStart: number | null): HostPhase | "loading" {
  if (!game) return "loading";
  if (game.status === "ended") return "ended";
  if (!game.started_at) return "lobby";
  if (msToStart !== null && msToStart > 0) return "countdown";
  return "running";
}
