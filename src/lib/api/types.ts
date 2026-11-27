// Kiểu dữ liệu khớp với JSON mà các RPC trong supabase/migrations trả về.

export type GameStatus = "lobby" | "running" | "ended";

export interface GameInfo {
  status: GameStatus;
  started_at: string | null;
  ended_at: string | null;
}

/** Lỗi nghiệp vụ trả về dạng { ok: false, code } (HTTP vẫn 200). */
export type ErrorCode =
  | "invalid_input"
  | "invalid_token"
  | "invalid_item"
  | "wrong_stage"
  | "not_started"
  | "ended"
  | "finished"
  | "unauthorized"
  | "confirm_required"
  | "room_full"
  | "started"
  | "not_found"
  | "wrong_room_code";

export interface Fail {
  ok: false;
  code: ErrorCode;
  [k: string]: unknown;
}

export type Result<T> = ({ ok: true } & T) | Fail;

// ---- Người chơi -------------------------------------------------------------

export type JoinResult = Result<{ token: string; resumed: boolean }>;

/** stage: 1..3 đang chơi chặng đó, 4 = đã về đích. */
export type Stage = 1 | 2 | 3 | 4;

export interface PlayerState {
  name: string;
  school: string;
  /** SĐT/MSSV đã nhập (migration 0005; DB cũ chưa có thì undefined) */
  contact?: string;
  stage: Stage;
  correct_count: number;
  wrong_count: number;
  /** Tổng phạt (ms), cộng dồn theo game lúc sai (migration 0009; DB cũ chưa có thì undefined) */
  penalty_ms?: number;
  finished_at: string | null;
}

export type MyStateResult = Result<{
  server_now: string;
  game: GameInfo;
  player: PlayerState;
  solved: string[];
}>;

export interface CvSegment {
  id: string;
  text: string;
}
export interface CvSection {
  id: string;
  heading: string | null;
  segments: CvSegment[];
}
export interface Game1Content {
  title: string;
  sections: CvSection[];
  total: number;
}
export interface Game2Content {
  bins: { id: "chuan" | "nhieu"; label: string }[];
  cards: { id: string; text: string }[];
  total: number;
}
export interface Scenario {
  id: string;
  sender: { name: string; role: "hr" | "boss" };
  messages: string[];
  options: { id: string; text: string }[];
}
export interface Game3Content {
  scenarios: Scenario[];
  total: number;
}
export interface GameContent {
  game1: Game1Content;
  game2: Game2Content;
  game3: Game3Content;
  messages: { encourage: string[]; praise: string[] };
}

export type ContentResult = Result<{ content: GameContent }>;

export type SubmitResult =
  | {
      ok: true;
      status: "correct" | "wrong";
      stage: Stage;
      correct_count: number;
      wrong_count: number;
      stage_completed: boolean;
      finished: boolean;
      finish_ms: number | null;
      penalty_ms: number;
    }
  | { ok: true; status: "already_solved"; stage: Stage; correct_count: number; wrong_count: number; penalty_ms?: number }
  | Fail;

// ---- Host -------------------------------------------------------------------

export interface LeaderRow {
  rank: number;
  name: string;
  school: string;
  stage: Stage;
  correct_count: number;
  wrong_count: number;
  finished: boolean;
  elapsed_ms: number | null;
  penalty_ms: number;
  rank_ms: number | null;
}

export interface FeedEvent {
  id: number;
  kind: "stage" | "finish";
  stage: number | null;
  name: string;
  school: string;
  at: string;
}

export type DashboardResult = Result<{
  server_now: string;
  game: GameInfo;
  total_players: number;
  by_school: Record<string, number>;
  by_stage: Partial<Record<"1" | "2" | "3" | "4", number>>;
  top: LeaderRow[];
  recent_joins: { name: string; school: string }[];
  /** Tất cả người đã vào phòng, mới nhất trước (migration 0003; DB cũ chưa có thì undefined) */
  joined?: { id: string; name: string }[];
  events: FeedEvent[];
}>;

export type GameControlResult = Result<{ server_now?: string; game: GameInfo }>;

export interface PlayerListItem {
  id: string;
  name: string;
  school: string;
  /** '1' | '2' | '3' | '4+'; null = vào bằng web cũ. DB chưa chạy migration 010 thì undefined. */
  study_year?: string | null;
  contact: string;
  stage: Stage;
  correct_count: number;
  wrong_count: number;
  finished: boolean;
  joined_at: string;
}

export type PlayerListResult = Result<{ players: PlayerListItem[] }>;
export type KickResult = Result<{ name: string }>;

export type FinalResultsResult = Result<{
  server_now: string;
  game: GameInfo;
  results: (LeaderRow & { player_id: string; contact: string; study_year?: string | null })[];
}>;
