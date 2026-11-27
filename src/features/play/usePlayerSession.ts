// Phiên chơi thật: lưu token, đồng bộ trạng thái với server, nộp bài.
//
// Tải lên server được giữ ở mức tối thiểu (xem docs/PLAN.md):
//   - lobby    : poll get_my_state mỗi 2 giây (để biết lúc Host bấm Bắt đầu)
//   - countdown: không gọi gì, chỉ đếm theo giờ server; tải đề 1 lần
//   - đang chơi: chỉ gọi submit_answer khi người chơi bấm (+ poll rất thưa 15 giây để biết Host kết thúc)
//   - về đích  : poll 10 giây
// Mọi lỗi mạng tự gửi lại (rpc.ts). Mỗi máy chỉ 1 request nộp bài đang chờ (serialQueue).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getContent, getMyState, joinGame, leaveGame, submitAnswer } from "@/lib/api/game";
import type { GameContent, MyStateResult } from "@/lib/api/types";
import { serverClock, timed } from "@/lib/clock";
import { createSerialQueue } from "@/lib/serialQueue";
import { KEYS, storage } from "@/lib/storage";
import { usePolling } from "@/lib/usePolling";
import { uuidv4 } from "@/lib/uuid";
import { useNow } from "@/shared/hooks/useNow";
import { derivePhase, type PlayPhase } from "./phase";
import { penaltyForStage, type LastJoin, type PlayerSession, type SubmitOutcome } from "./session";

function readLastJoin(): LastJoin | null {
  try {
    const v = JSON.parse(storage.get(KEYS.lastJoin) ?? "null") as LastJoin | null;
    return v && typeof v.name === "string" && typeof v.contact === "string" ? v : null;
  } catch {
    return null;
  }
}

type OkState = Extract<MyStateResult, { ok: true }>;

const JOIN_ERRORS: Record<string, string> = {
  invalid_input: "Bạn nhập đủ Họ tên, Trường và SĐT/MSSV (ít nhất 3 ký tự) nhé.",
  ended: "Cuộc thi đã kết thúc.",
  wrong_room_code: "Mã phòng chưa đúng. Hỏi lại quầy check-in nhé.",
  room_full: "Phòng đã đủ 90 người. Nếu bạn đã vào trước đó, hãy nhập lại đúng SĐT/MSSV cũ.",
};

const POLL_MS: Partial<Record<PlayPhase | "loading", number>> = {
  loading: 1500,
  lobby: 2000,
  game1: 15000,
  game2: 15000,
  game3: 15000,
  finished: 10000,
};

export function usePlayerSession(): PlayerSession {
  const [token, setToken] = useState<string | null>(() => storage.get(KEYS.playerToken));
  const [state, setState] = useState<OkState | null>(null);
  const [content, setContent] = useState<GameContent | null>(null);
  const [solved, setSolved] = useState<Set<string>>(() => new Set());
  const [reconnecting, setReconnecting] = useState(false);
  const [lastJoin, setLastJoin] = useState<LastJoin | null>(readLastJoin);
  const [notice, setNotice] = useState<string | null>(null);
  const queue = useRef(createSerialQueue()).current;

  const leave = useCallback(() => {
    storage.remove(KEYS.playerToken);
    setToken(null);
    setState(null);
    setContent(null);
    setSolved(new Set());
  }, []);

  /** Tài khoản không còn trên server (BTC xóa khỏi phòng, hoặc reset sau diễn tập) */
  const removedByServer = useCallback(() => {
    leave();
    setNotice("Bạn không còn trong phòng (BTC đã xóa tài khoản hoặc làm mới phòng). Kiểm tra lại thông tin rồi vào lại nhé.");
  }, [leave]);

  const applyState = useCallback(
    (r: MyStateResult) => {
      if (!r.ok) {
        if (r.code === "invalid_token") removedByServer();
        return;
      }
      setState(r);
      setSolved(new Set(r.solved));
    },
    [removedByServer],
  );

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      applyState(await timed(() => getMyState(token, { signal, retries: 2 })));
    },
    [token, applyState],
  );

  // Đếm ngược: render lại 4 lần/giây cho tới khi qua giờ bắt đầu
  const startedAt = state?.game.started_at ?? null;
  const countingDown = startedAt !== null && serverClock.msUntil(startedAt) > -1000;
  useNow(countingDown ? 250 : null);
  const msToStart = startedAt ? serverClock.msUntil(startedAt) : null;

  const phase: PlayerSession["phase"] = token && !state ? "loading" : derivePhase(state, msToStart);

  usePolling(refresh, token ? (POLL_MS[phase] ?? null) : null);

  // Tải đề ngay khi Host bấm Bắt đầu (trong 5 giây đếm ngược). Thử tới khi được.
  useEffect(() => {
    if (!token || !startedAt || content) return;
    const ctrl = new AbortController();
    void (async () => {
      while (!ctrl.signal.aborted) {
        try {
          const r = await getContent(token, { signal: ctrl.signal, onRetry: () => setReconnecting(true) });
          setReconnecting(false);
          if (r.ok) {
            setContent(r.content);
            return;
          }
          if (r.code === "invalid_token") return removedByServer();
        } catch {
          /* hết lượt gửi lại: thử vòng mới */
        }
        await new Promise((res) => setTimeout(res, 1000));
      }
    })();
    return () => ctrl.abort();
  }, [token, startedAt, content, removedByServer]);

  // Thời gian về đích: TÍNH THẲNG từ mốc server (finished_at - started_at), không dùng effect.
  // (Trước đây một useEffect ghi đè giá trị chính xác từ server bằng giờ ước lượng của máy.)
  const finishedAt = state?.player.finished_at ?? null;
  const finishMs = finishedAt && startedAt ? Date.parse(finishedAt) - Date.parse(startedAt) : null;

  const join = useCallback<PlayerSession["join"]>(
    async (name, school, studyYear, contact, roomCode) => {
      try {
        const r = await joinGame(name.trim(), school.trim(), studyYear, contact.trim(), roomCode.trim(), { onRetry: () => setReconnecting(true) });
        setReconnecting(false);
        if (!r.ok) return JOIN_ERRORS[r.code] ?? "Không vào được phòng, thử lại nhé.";
        const info: LastJoin = { name: name.trim(), school: school.trim(), studyYear, contact: contact.trim(), roomCode: roomCode.trim() };
        storage.set(KEYS.lastJoin, JSON.stringify(info));
        setLastJoin(info);
        setNotice(null);
        storage.set(KEYS.playerToken, r.token);
        setToken(r.token);
        applyState(await timed(() => getMyState(r.token)));
        return null;
      } catch {
        setReconnecting(false);
        return "Mạng đang chập chờn, bạn thử lại nhé.";
      }
    },
    [applyState],
  );

  const submit = useCallback<PlayerSession["submit"]>(
    (itemId, choice) =>
      queue.run(async (): Promise<SubmitOutcome> => {
        if (!token) return { kind: "ignored" };
        const requestId = uuidv4(); // tạo 1 lần, giữ nguyên khi gửi lại
        try {
          const r = await submitAnswer(token, itemId, choice, requestId, { onRetry: () => setReconnecting(true) });
          setReconnecting(false);
          if (!r.ok) {
            if (r.code === "invalid_token") removedByServer();
            else void refresh(); // ended / finished / wrong_stage…: đồng bộ lại với server
            return { kind: "ignored" };
          }
          if (r.status === "already_solved") return { kind: "ignored" };

          setState((s) =>
            s
              ? {
                  ...s,
                  player: {
                    ...s.player,
                    stage: r.stage,
                    correct_count: r.correct_count,
                    wrong_count: r.wrong_count,
                    penalty_ms: r.penalty_ms,
                    // Mốc về đích CHÍNH XÁC theo server: started_at + finish_ms (server tính tới mili-giây)
                    finished_at:
                      r.finished && r.finish_ms !== null && s.game.started_at
                        ? new Date(Date.parse(s.game.started_at) + r.finish_ms).toISOString()
                        : s.player.finished_at,
                  },
                }
              : s,
          );
          if (r.status === "correct") setSolved((prev) => new Set(prev).add(itemId));
          // Chọn sai không làm chuyển chặng => r.stage là game vừa bị phạt
          return {
            kind: r.status,
            stageCompleted: r.stage_completed,
            finished: r.finished,
            penaltyAddedMs: r.status === "wrong" ? penaltyForStage(r.stage) : undefined,
          };
        } catch {
          setReconnecting(false);
          return { kind: "error" };
        }
      }),
    [token, queue, removedByServer, refresh],
  );

  const exitRoom = useCallback<PlayerSession["exitRoom"]>(async () => {
    if (!token) return null;
    try {
      const r = await leaveGame(token, { onRetry: () => setReconnecting(true) });
      setReconnecting(false);
      if (!r.ok && r.code === "started") {
        void refresh();
        return "MC đã bắt đầu rồi, không thoát phòng được nữa. Chơi luôn nhé!";
      }
      // ok, hoặc tài khoản đã không còn trên server: đều quay về form (lastJoin vẫn giữ để điền sẵn)
      leave();
      return null;
    } catch {
      setReconnecting(false);
      return "Mạng đang chập chờn, bạn thử lại nhé.";
    }
  }, [token, leave, refresh]);

  const elapsedMs = useCallback(() => (startedAt ? serverClock.serverNow() - Date.parse(startedAt) : 0), [startedAt]);

  return useMemo(
    () => ({
      phase,
      player: state?.player ?? null,
      game: state?.game ?? null,
      content,
      solved,
      seed: token ?? "preview",
      reconnecting,
      msToStart,
      elapsedMs,
      finishMs,
      join,
      submit,
      leave,
      exitRoom,
      lastJoin,
      notice,
    }),
    [phase, state, content, solved, token, reconnecting, msToStart, elapsedMs, finishMs, join, submit, leave, exitRoom, lastJoin, notice],
  );
}
