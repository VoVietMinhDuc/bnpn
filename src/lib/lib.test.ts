import { describe, expect, it } from "vitest";
import { formatClock, ServerClock } from "./clock";
import { createSerialQueue } from "./serialQueue";
import { hashString, pickRandom, seededShuffle } from "./shuffle";
import { uuidv4 } from "./uuid";
import { noOrphan } from "./text";

describe("noOrphan", () => {
  it("nối 2 chữ cuối bằng khoảng trắng không ngắt dòng", () => {
    expect(noOrphan("Cảm ơn bạn đã dám thử!")).toBe("Cảm ơn bạn đã dám thử!");
  });
  it("câu ngắn (< 3 chữ) giữ nguyên", () => {
    expect(noOrphan("Về đích!")).toBe("Về đích!");
  });
});

describe("uuidv4", () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("dùng crypto.randomUUID khi có", () => {
    expect(uuidv4()).toMatch(UUID);
  });

  it("vẫn tạo được UUID hợp lệ khi KHÔNG có randomUUID (http://192.168… trên điện thoại)", () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 200 }, () => uuidv4()));
      expect(ids.size).toBe(200);
      for (const id of ids) expect(id).toMatch(UUID);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});

describe("ServerClock", () => {
  it("tính lệch giờ từ điểm giữa lúc gửi và lúc nhận", () => {
    let now = 1_000_000;
    const c = new ServerClock(() => now);
    // Máy gửi lúc 1_000_000, nhận lúc 1_000_200 (RTT 200ms), server báo giờ = máy + 5s
    c.observe(new Date(1_000_100 + 5000).toISOString(), 1_000_000, 1_000_200);
    now = 1_000_200;
    expect(c.serverNow()).toBe(1_000_200 + 5000);
  });

  it("giữ mẫu có RTT thấp nhất (chính xác hơn)", () => {
    const c = new ServerClock(() => 0);
    c.observe(new Date(500 + 1000).toISOString(), 0, 1000); // RTT 1000ms, offset 1000
    c.observe(new Date(2050 + 3000).toISOString(), 2000, 2100); // RTT 100ms, offset 3000
    c.observe(new Date(5500 + 9999).toISOString(), 5000, 6000); // RTT 1000ms: bỏ qua
    expect(c.serverNow()).toBe(3000);
  });

  it("msUntil tính theo giờ server", () => {
    const c = new ServerClock(() => 10_000);
    c.observe(new Date(10_000 + 2000).toISOString(), 10_000, 10_000);
    expect(c.msUntil(new Date(15_000).toISOString())).toBe(3000);
  });

  it("formatClock", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65_400)).toBe("01:05");
    expect(formatClock(-5)).toBe("00:00");
  });
});

describe("seededShuffle", () => {
  const items = Array.from({ length: 20 }, (_, i) => `c${i}`);

  it("cùng token => cùng thứ tự (F5 không bị đảo)", () => {
    expect(seededShuffle(items, "token-a", "cards")).toEqual(seededShuffle(items, "token-a", "cards"));
  });

  it("khác token => khác thứ tự (chống nhìn bài)", () => {
    expect(seededShuffle(items, "token-a", "cards")).not.toEqual(seededShuffle(items, "token-b", "cards"));
  });

  it("không mất / thêm phần tử, không sửa mảng gốc", () => {
    const copy = [...items];
    const out = seededShuffle(items, "t");
    expect([...out].sort()).toEqual([...items].sort());
    expect(items).toEqual(copy);
  });

  it("hashString ổn định", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(pickRandom([], () => 0)).toBeUndefined();
  });
});

describe("createSerialQueue", () => {
  it("chạy tuần tự: việc sau chỉ bắt đầu khi việc trước xong, kể cả khi việc trước lỗi", async () => {
    const q = createSerialQueue();
    const log: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const task = (name: string, fail = false) => async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 5));
      log.push(name);
      running--;
      if (fail) throw new Error(name);
      return name;
    };
    const results = await Promise.allSettled([q.run(task("a")), q.run(task("b", true)), q.run(task("c"))]);
    expect(log).toEqual(["a", "b", "c"]);
    expect(maxRunning).toBe(1);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(q.pending).toBe(0);
  });
});
