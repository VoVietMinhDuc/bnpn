import { describe, expect, it } from "vitest";
import type { MyStateResult, PlayerState, Stage } from "@/lib/api/types";
import { derivePhase } from "./phase";

function state(opts: { stage?: Stage; started?: boolean; ended?: boolean }): MyStateResult {
  const player: PlayerState = {
    name: "A",
    school: "FPT",
    stage: opts.stage ?? 1,
    correct_count: 0,
    wrong_count: 0,
    finished_at: opts.stage === 4 ? "2026-11-22T10:00:00Z" : null,
  };
  return {
    ok: true,
    server_now: "2026-11-22T10:00:00Z",
    game: {
      status: opts.ended ? "ended" : opts.started ? "running" : "lobby",
      started_at: opts.started || opts.ended ? "2026-11-22T09:59:00Z" : null,
      ended_at: opts.ended ? "2026-11-22T10:10:00Z" : null,
    },
    player,
    solved: [],
  };
}

describe("derivePhase", () => {
  it("chưa có token hoặc token sai => join", () => {
    expect(derivePhase(null, null)).toBe("join");
    expect(derivePhase({ ok: false, code: "invalid_token" }, null)).toBe("join");
  });
  it("chưa bắt đầu => lobby", () => {
    expect(derivePhase(state({}), null)).toBe("lobby");
  });
  it("đã bấm Bắt đầu nhưng còn đếm ngược => countdown", () => {
    expect(derivePhase(state({ started: true }), 3000)).toBe("countdown");
  });
  it("đang chơi => đúng chặng", () => {
    expect(derivePhase(state({ started: true, stage: 1 }), -10)).toBe("game1");
    expect(derivePhase(state({ started: true, stage: 2 }), -10)).toBe("game2");
    expect(derivePhase(state({ started: true, stage: 3 }), -10)).toBe("game3");
  });
  it("về đích => finished, kể cả sau khi Host kết thúc", () => {
    expect(derivePhase(state({ started: true, stage: 4 }), -10)).toBe("finished");
    expect(derivePhase(state({ ended: true, stage: 4 }), -10)).toBe("finished");
  });
  it("Host kết thúc khi chưa về đích => ended", () => {
    expect(derivePhase(state({ ended: true, stage: 2 }), -10)).toBe("ended");
  });
});
