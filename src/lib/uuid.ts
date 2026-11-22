// Tạo request_id (UUID v4).
// crypto.randomUUID() chỉ có trong "secure context" (HTTPS hoặc localhost) và từ Safari 15.4.
// Khi test bằng điện thoại qua http://192.168.x.x nó KHÔNG tồn tại => dùng getRandomValues
// (có ở mọi trình duyệt, kể cả không HTTPS).

export function uuidv4(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") {
    try {
      return c.randomUUID();
    } catch {
      /* rơi xuống phương án dự phòng */
    }
  }
  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40; // version 4
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80; // variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
