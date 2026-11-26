// Xem trước màn hình Host bằng dữ liệu GIẢ (/host?preview=lobby|countdown|running|ended).
// Không gọi server. Dùng cho thiết kế và test hiển thị trên màn LED.

import { useMemo, useState } from "react";
import type { FeedEvent, LeaderRow } from "@/lib/api/types";
import { useNow } from "@/shared/hooks/useNow";
import type { Dashboard, FinalRow, HostController, HostPhase } from "./types";

const NAMES = [
  ["Nguyễn Hoàng Nam", "Swinburne"],
  ["Trần Minh Anh", "FPT"],
  ["Lê Thu Hà", "Greenwich"],
  ["Phạm Quốc Bảo", "FPT"],
  ["Võ Ngọc Hân", "Swinburne"],
  ["Đặng Gia Huy", "Greenwich"],
  ["Bùi Khánh Linh", "FPT"],
  ["Hồ Thanh Tâm", "Swinburne"],
  ["Ngô Phương Thảo Nguyên Rất Dài Tên", "Greenwich"],
  ["Mai Đức Trí", "FPT"],
  ["Lý Bảo Ngọc", "Greenwich"],
] as const;

const FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương"];
const GIVEN = ["Minh Anh", "Gia Huy", "Thu Hà", "Quốc Bảo", "Ngọc Hân", "Khánh Linh", "Thanh Tâm", "Đức Trí", "Bảo Ngọc", "Hoàng Nam", "Phương Thảo", "Tuấn Kiệt"];
/** n tên giả, mới nhất trước (giống server) */
function fakeJoined(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `j${i}`, name: `${FAMILY[i % FAMILY.length]} ${GIVEN[(i * 5) % GIVEN.length]}` })).reverse();
}

function rows(finishedCount: number): FinalRow[] {
  return NAMES.map(([name, school], i): FinalRow => {
    const finished = i < finishedCount;
    const wrong = (i * 3) % 5;
    const elapsed = finished ? 330_000 + i * 21_500 : 280_000 + i * 4000;
    return {
      rank: i + 1,
      player_id: `p${i}`,
      contact: `09${String(10000000 + i * 7919).slice(0, 8)}`,
      name,
      school,
      stage: finished ? 4 : ((3 - (i % 3)) as 1 | 2 | 3),
      correct_count: finished ? 35 : 34 - i,
      wrong_count: wrong,
      finished,
      elapsed_ms: elapsed,
      penalty_ms: wrong * 20_000,
      rank_ms: elapsed + wrong * 20_000,
    };
  });
}

export function usePreviewHost(phase: HostPhase): HostController {
  const [startedAt] = useState(() => Date.now() - 412_000);
  useNow(500);
  const all = rows(phase === "ended" ? 5 : 3);
  const data: Dashboard = useMemo(
    () => ({
      ok: true,
      server_now: new Date().toISOString(),
      game: {
        status: phase === "ended" ? "ended" : phase === "lobby" ? "lobby" : "running",
        started_at: phase === "lobby" ? null : new Date(phase === "countdown" ? Date.now() + 3400 : startedAt).toISOString(),
        ended_at: phase === "ended" ? new Date().toISOString() : null,
      },
      total_players: phase === "lobby" ? 90 : 88,
      by_school: phase === "lobby" ? { Greenwich: 24, FPT: 28, Swinburne: 15 } : { Greenwich: 30, FPT: 33, Swinburne: 25 },
      by_stage: { "1": 21, "2": 38, "3": 19, "4": 10 },
      top: all.slice(0, 10) as LeaderRow[],
      recent_joins: NAMES.slice(0, 6).map(([name, school]) => ({ name, school })),
      joined: fakeJoined(90), // đúng giới hạn tối đa: trường hợp nặng nhất cho bức tường tên
      events: [],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, startedAt],
  );
  const feed: FeedEvent[] = [
    { id: 4, kind: "finish", stage: null, name: "Lê Thu Hà", school: "Greenwich", at: "" },
    { id: 3, kind: "stage", stage: 3, name: "Phạm Quốc Bảo", school: "FPT", at: "" },
    { id: 2, kind: "finish", stage: null, name: "Trần Minh Anh", school: "FPT", at: "" },
    { id: 1, kind: "finish", stage: null, name: "Nguyễn Hoàng Nam", school: "Swinburne", at: "" },
  ];
  return {
    data,
    phase,
    stale: false,
    feed,
    msToStart: phase === "countdown" ? 3400 : null,
    elapsedMs: () => Date.now() - startedAt,
    start: async () => null,
    end: async () => null,
    reset: async () => null,
    loadFinal: async () => all,
    logout: () => {},
    roomCode: async () => "4821",
  };
}
