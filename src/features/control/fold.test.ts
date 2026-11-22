import { describe, expect, it } from "vitest";
import { fold } from "./PlayerManager";

describe("fold (tìm người chơi không cần gõ dấu)", () => {
  it("bỏ dấu tiếng Việt, đ → d, chữ thường", () => {
    expect(fold("Nguyễn Đức Trí")).toBe("nguyen duc tri");
    expect(fold("ĐẶNG THỊ HẠNH")).toBe("dang thi hanh");
  });
  it("chuẩn hóa SĐT có dấu chấm / gạch / khoảng trắng", () => {
    expect(fold("0912.345-678")).toBe("0912 345 678");
  });
});
