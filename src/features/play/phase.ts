// Suy ra màn hình người chơi cần hiển thị từ trạng thái server.
// Hàm thuần (không gọi API) để dễ test và để F5 / rớt mạng luôn quay về đúng màn hình.

import type { MyStateResult } from "@/lib/api/types";

export type PlayPhase =
  | "join" // chưa có token / token không hợp lệ
  | "lobby" // đã vào phòng, Host chưa bấm Bắt đầu
  | "countdown" // Host đã bấm, đang đếm ngược tới started_at
  | "game1"
  | "game2"
  | "game3"
  | "finished" // đã về đích (đủ 35 ý)
  | "ended"; // Host đã kết thúc khi mình chưa về đích

/**
 * @param state       kết quả get_my_state (null nếu chưa có token)
 * @param msToStart   số ms còn lại tới started_at theo giờ server (null nếu chưa bắt đầu)
 */
export function derivePhase(state: MyStateResult | null, msToStart: number | null): PlayPhase {
  if (!state || !state.ok) return "join";
  const { game, player } = state;
  if (player.stage === 4) return "finished";
  if (game.status === "ended" || game.ended_at) return "ended";
  if (!game.started_at) return "lobby";
  if (msToStart !== null && msToStart > 0) return "countdown";
  switch (player.stage) {
    case 1:
      return "game1";
    case 2:
      return "game2";
    case 3:
      return "game3";
  }
}
