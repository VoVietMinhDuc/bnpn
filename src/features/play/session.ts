// Kiểu dùng chung giữa phiên chơi thật (usePlayerSession) và phiên xem trước (usePreviewSession).
import type { GameContent, GameInfo, PlayerState } from "@/lib/api/types";
import type { StudyYear } from "@/lib/studyYear";
import type { PlayPhase } from "./phase";

export type FeedbackKind = "correct" | "wrong";

export interface SubmitOutcome {
  /** ignored: đã giải rồi / không hợp lệ (không phạt); error: không gửi được sau nhiều lần thử */
  kind: FeedbackKind | "ignored" | "error";
  stageCompleted?: boolean;
  finished?: boolean;
  /** Khi sai: số ms vừa bị phạt (theo game đang chơi) để hiện "+20s" / "+40s" */
  penaltyAddedMs?: number;
}

export interface PlayerSession {
  /** "loading" khi đã có token nhưng chưa lấy được trạng thái từ server */
  phase: PlayPhase | "loading";
  player: PlayerState | null;
  game: GameInfo | null;
  content: GameContent | null;
  solved: ReadonlySet<string>;
  /** Seed xáo trộn riêng cho người chơi này (cố định qua F5) */
  seed: string;
  /** Đang gửi lại vì mạng chập chờn */
  reconnecting: boolean;
  /** ms còn lại tới lúc bắt đầu (theo giờ server), null nếu chưa bấm Bắt đầu */
  msToStart: number | null;
  /** Thời gian đã chơi (ms, theo giờ server) */
  elapsedMs: () => number;
  /** Thời gian về đích chính thức (ms) nếu đã về đích */
  finishMs: number | null;
  /** Trả về thông báo lỗi để hiện trên form, hoặc null nếu thành công */
  join: (name: string, school: string, studyYear: StudyYear, contact: string, roomCode: string) => Promise<string | null>;
  submit: (itemId: string, choice: string) => Promise<SubmitOutcome>;
  /** Chỉ xóa vé trên máy (vd. server báo token không còn hợp lệ) */
  leave: () => void;
  /** Thoát phòng ở phòng chờ: XÓA tài khoản trên server rồi quay về form (điền sẵn thông tin cũ).
   *  Trả về thông báo lỗi hoặc null. */
  exitRoom: () => Promise<string | null>;
  /** Thông tin đã nhập lần gần nhất trên máy này (để điền sẵn form) */
  lastJoin: LastJoin | null;
  /** Thông báo hiện ở form vào phòng (vd. BTC đã xóa bạn khỏi phòng) */
  notice: string | null;
}

export interface LastJoin {
  name: string;
  school: string;
  /** Năm học (máy cũ có thể chưa lưu) */
  studyYear?: string;
  contact: string;
  /** Mã phòng đã nhập (máy cũ có thể chưa lưu) */
  roomCode?: string;
}

export const TOTAL_ITEMS = 35;
/**
 * Phạt mỗi lần sai theo game (ms). Phải khớp private.penalty_ms_for_stage() trên server (migration 009).
 * Chỉ dùng để HIỆN "+Ns" lúc vừa sai; tổng phạt luôn lấy từ server (player.penalty_ms).
 */
export const PENALTY_MS_BY_STAGE: Readonly<Record<1 | 2 | 3, number>> = { 1: 20_000, 2: 20_000, 3: 40_000 };
export const penaltyForStage = (stage: number) => PENALTY_MS_BY_STAGE[stage as 1 | 2 | 3] ?? 20_000;

/** Tổng phạt của người chơi. DB chưa chạy migration 009 thì chưa có penalty_ms => tạm tính số lần sai × 20s. */
export const totalPenaltyMs = (p: PlayerState | null | undefined) => (p ? (p.penalty_ms ?? p.wrong_count * 20_000) : 0);
export const SCHOOLS = ["Greenwich", "FPT", "Swinburne"] as const;
