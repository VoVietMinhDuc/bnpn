// Phiên XEM TRƯỚC (/play?preview=game1…): dữ liệu GIẢ, chấm điểm ngay trên máy, không gọi server.
// Dùng để thiết kế giao diện và chạy test thiết bị (tests/devices.mjs).
//
// ⚠️ KHÔNG đưa đề thật vào file này: file nằm trong bản build công khai => lộ đề trước giờ thi.

import { useCallback, useMemo, useState } from "react";
import type { GameContent, PlayerState, Stage } from "@/lib/api/types";
import type { PlayPhase } from "./phase";
import { penaltyForStage, type PlayerSession, type SubmitOutcome } from "./session";

const FAKE_CONTENT: GameContent = {
  game1: {
    title: "Profile mẫu (dữ liệu xem trước)",
    total: 3,
    sections: [
      {
        id: "h",
        heading: null,
        segments: [
          { id: "p-photo", text: "[Ảnh đại diện mẫu]" },
          { id: "p-name", text: "NGUYỄN VĂN MẪU" },
          { id: "p-mail", text: "Email: email.vi.du.rat.dai.de.thu.xuong.dong@example.com" },
        ],
      },
      {
        id: "x",
        heading: "KINH NGHIỆM",
        segments: [
          { id: "p-job", text: "Cộng tác viên – Công ty Mẫu" },
          { id: "p-time", text: "01/2025 – 12/2024" },
          { id: "p-desc", text: "Mô tả công việc mẫu để xem bố cục khi chữ dài và xuống nhiều dòng trên màn hình nhỏ." },
        ],
      },
      { id: "s", heading: "KỸ NĂNG", segments: [{ id: "p-skill", text: "Kỹ năng mẫu A, kỹ năng mẫu B" }] },
    ],
  },
  game2: {
    total: 3,
    bins: [
      { id: "chuan", label: "Chuẩn" },
      { id: "nhieu", label: "Nhiễu" },
    ],
    cards: [
      { id: "pc1", text: "Thẻ mẫu số 1 (đáp án: Chuẩn)" },
      { id: "pc2", text: "Thẻ mẫu số 2 có nội dung dài hơn một chút để xem chữ xuống dòng (đáp án: Nhiễu)" },
      { id: "pc3", text: "Thẻ mẫu số 3 (đáp án: Chuẩn)" },
    ],
  },
  game3: {
    total: 2,
    scenarios: [
      {
        id: "ps1",
        sender: { name: "Chị Mẫu – HR", role: "hr" },
        messages: ["Tin nhắn mẫu từ HR.", "Em chọn phương án A nhé (dữ liệu xem trước)."],
        options: [
          { id: "ps1a", text: "Phương án A (đúng)" },
          { id: "ps1b", text: "Phương án B" },
          { id: "ps1c", text: "Phương án C có câu trả lời dài hơn để xem nút xuống nhiều dòng trên điện thoại nhỏ" },
          { id: "ps1d", text: "Phương án D" },
        ],
      },
      {
        id: "ps2",
        sender: { name: "Anh Mẫu – Sếp", role: "boss" },
        messages: ["Tin nhắn mẫu từ Sếp. Chọn phương án B."],
        options: [
          { id: "ps2a", text: "Phương án A" },
          { id: "ps2b", text: "Phương án B (đúng)" },
          { id: "ps2c", text: "Phương án C" },
          { id: "ps2d", text: "Phương án D" },
        ],
      },
    ],
  },
  messages: {
    encourage: ["Nháp thôi mà, sửa lại là chuẩn!", "Gần lắm rồi, nhìn kỹ thêm chút nữa!"],
    praise: ["Chuẩn không cần chỉnh!", "Mắt tinh như nhà tuyển dụng!"],
  },
};

const FAKE_KEYS: Record<string, { stage: 1 | 2 | 3; correct: string }> = {
  "p-photo": { stage: 1, correct: "tap" },
  "p-mail": { stage: 1, correct: "tap" },
  "p-time": { stage: 1, correct: "tap" },
  pc1: { stage: 2, correct: "chuan" },
  pc2: { stage: 2, correct: "nhieu" },
  pc3: { stage: 2, correct: "chuan" },
  ps1: { stage: 3, correct: "ps1a" },
  ps2: { stage: 3, correct: "ps2b" },
};
const STAGE_SIZE = { 1: 3, 2: 3, 3: 2 } as const;

const STAGE_OF: Partial<Record<PlayPhase, Stage>> = { game1: 1, game2: 2, game3: 3, finished: 4 };

export function usePreviewSession(initial: PlayPhase): PlayerSession {
  const [startedAt] = useState(() => Date.now() - 95_000);
  const [player, setPlayer] = useState<PlayerState>(() => ({
    name: "Người Chơi Thử",
    school: "Swinburne",
    contact: "0912 345 678",
    stage: STAGE_OF[initial] ?? 1,
    correct_count: initial === "finished" ? 35 : 0,
    wrong_count: initial === "finished" ? 2 : 0,
    penalty_ms: initial === "finished" ? 60_000 : 0, // vd. 1 lần sai Game 1 (20s) + 1 lần sai Game 3 (40s)
    finished_at: initial === "finished" ? new Date().toISOString() : null,
  }));
  const [solved, setSolved] = useState<Set<string>>(() => new Set());

  const phase: PlayPhase =
    player.stage === 4 ? "finished" : initial.startsWith("game") ? (`game${player.stage}` as PlayPhase) : initial;

  const submit = useCallback(
    async (itemId: string, choice: string): Promise<SubmitOutcome> => {
      await new Promise((r) => setTimeout(r, 120)); // giả lập độ trễ mạng
      const key = FAKE_KEYS[itemId];
      if (solved.has(itemId)) return { kind: "ignored" };
      const correct = key !== undefined && key.stage === player.stage && key.correct === choice;
      if (!correct) {
        const added = penaltyForStage(player.stage);
        setPlayer((p) => ({ ...p, wrong_count: p.wrong_count + 1, penalty_ms: (p.penalty_ms ?? 0) + added }));
        return { kind: "wrong", penaltyAddedMs: added };
      }
      const next = new Set(solved).add(itemId);
      setSolved(next);
      const doneInStage = [...next].filter((id) => FAKE_KEYS[id]?.stage === player.stage).length;
      const stageCompleted = player.stage !== 4 && doneInStage >= STAGE_SIZE[player.stage as 1 | 2 | 3];
      const stage = (stageCompleted ? player.stage + 1 : player.stage) as Stage;
      setPlayer((p) => ({
        ...p,
        stage,
        correct_count: p.correct_count + 1,
        finished_at: stage === 4 ? new Date().toISOString() : null,
      }));
      return { kind: "correct", stageCompleted, finished: stage === 4 };
    },
    [player.stage, solved],
  );

  return useMemo(
    () => ({
      phase,
      player,
      game: { status: initial === "ended" ? "ended" : "running", started_at: new Date(startedAt).toISOString(), ended_at: null },
      content: FAKE_CONTENT,
      solved,
      seed: "preview",
      reconnecting: false,
      msToStart: initial === "countdown" ? 3400 : -95_000,
      elapsedMs: () => Date.now() - startedAt,
      finishMs: player.finished_at ? Date.parse(player.finished_at) - startedAt : null,
      join: async () => null, // xem trước: không kiểm tra mã phòng
      submit,
      leave: () => {},
      exitRoom: async () => null,
      lastJoin: null,
      notice: null,
    }),
    [phase, player, initial, startedAt, solved, submit],
  );
}
