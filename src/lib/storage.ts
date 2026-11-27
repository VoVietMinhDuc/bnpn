// localStorage an toàn: trình duyệt ẩn danh / trình duyệt trong Zalo có thể chặn hoặc
// ném lỗi khi truy cập. Mọi lệnh đều bọc try/catch và không bao giờ làm sập app.

const PREFIX = "bnpn:v1:";

export const storage = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.localStorage.setItem(PREFIX + key, value);
    } catch {
      /* bỏ qua: chỉ mất khả năng khôi phục sau F5 */
    }
  },
  remove(key: string) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      /* bỏ qua */
    }
  },
};

export const KEYS = {
  playerToken: "player-token",
  /** Thông tin đã nhập lần gần nhất (JSON {name, school, studyYear, contact, roomCode}) – điền sẵn khi phải nhập lại */
  lastJoin: "last-join",
  hostKey: "host-key",
} as const;
