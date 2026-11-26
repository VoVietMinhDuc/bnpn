import { describe, expect, it } from "vitest";
import type { PlayerState } from "@/lib/api/types";
import { penaltyForStage, totalPenaltyMs } from "./session";

const player = (p: Partial<PlayerState>): PlayerState => ({
  name: "A",
  school: "FPT",
  stage: 1,
  correct_count: 0,
  wrong_count: 0,
  finished_at: null,
  ...p,
});

describe("phạt theo game (khớp private.penalty_ms_for_stage, migration 009)", () => {
  it("Game 1 và Game 2: 20 giây, Game 3: 40 giây", () => {
    expect(penaltyForStage(1)).toBe(20_000);
    expect(penaltyForStage(2)).toBe(20_000);
    expect(penaltyForStage(3)).toBe(40_000);
  });

  it("tổng phạt lấy từ server (penalty_ms), không tự nhân số lần sai", () => {
    // 2 lần sai Game 1 + 1 lần sai Game 3 = 20 + 20 + 40
    expect(totalPenaltyMs(player({ wrong_count: 3, penalty_ms: 80_000 }))).toBe(80_000);
  });

  it("DB chưa chạy migration 009 (chưa có penalty_ms) => tạm tính số lần sai × 20s", () => {
    expect(totalPenaltyMs(player({ wrong_count: 3 }))).toBe(60_000);
  });

  it("chưa có người chơi => 0", () => {
    expect(totalPenaltyMs(null)).toBe(0);
  });
});
