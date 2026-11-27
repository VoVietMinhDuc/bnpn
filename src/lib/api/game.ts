// Các RPC của game, có kiểu rõ ràng. Mọi lời gọi đi qua rpc() => tự gửi lại khi lỗi mạng.
import { rpc, RpcError, type RpcOptions } from "./rpc";
import type {
  ContentResult,
  DashboardResult,
  FinalResultsResult,
  GameControlResult,
  JoinResult,
  KickResult,
  MyStateResult,
  PlayerListResult,
  Result,
  SubmitResult,
} from "./types";

// ---- Người chơi -------------------------------------------------------------

export async function joinGame(name: string, school: string, studyYear: string, contact: string, roomCode: string, o?: RpcOptions) {
  const base = { p_name: name, p_school: school, p_contact: contact, p_room_code: roomCode };
  try {
    return await rpc<JoinResult>("join_game", { ...base, p_study_year: studyYear }, o);
  } catch (e) {
    // DB chưa chạy migration 010 => chưa có tham số p_study_year (PostgREST trả 404 PGRST202).
    // Vào phòng vẫn phải chạy được: gửi lại bản không có năm học thay vì chặn cả phòng.
    if (e instanceof RpcError && e.status === 404) return rpc<JoinResult>("join_game", base, o);
    throw e;
  }
}

export const getMyState = (token: string, o?: RpcOptions) =>
  rpc<MyStateResult>("get_my_state", { p_token: token }, o);

/** Thoát phòng (chỉ khi chưa bắt đầu): xóa hẳn tài khoản trên server. */
export const leaveGame = (token: string, o?: RpcOptions) => rpc<Result<object>>("leave_game", { p_token: token }, o);

export const getContent = (token: string, o?: RpcOptions) =>
  rpc<ContentResult>("get_content", { p_token: token }, o);

/**
 * Nộp 1 lần chọn. `requestId` phải được tạo MỘT lần cho mỗi lần bấm và giữ nguyên khi gửi lại.
 *   Game 1: itemId = id đoạn CV (hoặc "blank"), choice = "tap"
 *   Game 2: itemId = id thẻ, choice = "chuan" | "nhieu"
 *   Game 3: itemId = id tình huống, choice = id phương án
 */
export const submitAnswer = (token: string, itemId: string, choice: string, requestId: string, o?: RpcOptions) =>
  rpc<SubmitResult>(
    "submit_answer",
    { p_token: token, p_item_id: itemId, p_choice: choice, p_request_id: requestId },
    { retries: 8, ...o },
  );

// ---- Host -------------------------------------------------------------------

export const startGame = (key: string, countdownSec = 5) =>
  rpc<GameControlResult>("start_game", { p_key: key, p_countdown_sec: countdownSec });

export const endGame = (key: string) => rpc<GameControlResult>("end_game", { p_key: key });

export const resetGame = (key: string, confirm: "RESET") =>
  rpc<GameControlResult>("reset_game", { p_key: key, p_confirm: confirm });

/** Màn hình Host poll mỗi giây: không gửi lại (lần poll sau sẽ lấy dữ liệu mới). */
export const getHostDashboard = (key: string, sinceEvent: number, o?: RpcOptions) =>
  rpc<DashboardResult>("get_host_dashboard", { p_key: key, p_since_event: sinceEvent }, { retries: 0, timeoutMs: 5000, ...o });

export const getFinalResults = (key: string) => rpc<FinalResultsResult>("get_final_results", { p_key: key });

/** Danh sách đầy đủ người chơi cho BTC (tên, trường, SĐT/MSSV, tiến độ). */
export const listPlayers = (key: string, o?: RpcOptions) => rpc<PlayerListResult>("list_players", { p_key: key }, { retries: 1, ...o });

/** BTC xem / đổi mã vào phòng (rỗng = tắt kiểm tra). */
export const getRoomCode = (key: string) => rpc<Result<{ room_code: string }>>("get_room_code", { p_key: key });
export const setRoomCode = (key: string, code: string) => rpc<Result<{ room_code: string }>>("set_room_code", { p_key: key, p_code: code });

/** BTC xóa 1 người khỏi phòng. */
export const kickPlayer = (key: string, playerId: string) => rpc<KickResult>("kick_player", { p_key: key, p_player_id: playerId });
