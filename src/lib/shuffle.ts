// Xáo trộn "chống nhìn bài": mỗi máy một thứ tự khác nhau, nhưng CỐ ĐỊNH với từng người
// (seed từ token) => F5 lại vẫn thấy đúng thứ tự cũ, không bị đảo lộn giữa chừng.

/** Hash chuỗi -> số 32-bit (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** PRNG mulberry32: cùng seed => cùng dãy số. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates với seed. `salt` để mỗi danh sách (thẻ, phương án…) xáo khác nhau. */
export function seededShuffle<T>(items: readonly T[], seed: string, salt = ""): T[] {
  const rand = mulberry32(hashString(`${seed}:${salt}`));
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Chọn ngẫu nhiên 1 phần tử (dùng cho câu khích lệ / câu khen). */
export function pickRandom<T>(items: readonly T[], random: () => number = Math.random): T | undefined {
  return items.length ? items[Math.floor(random() * items.length)] : undefined;
}
