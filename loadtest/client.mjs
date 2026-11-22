// Client gọi RPC qua REST, dùng chung cho test chức năng và test tải.
//
// Biến môi trường:
//   BNPN_REST_URL  – cục bộ: http://127.0.0.1:54321
//                    Supabase: https://<project>.supabase.co/rest/v1
//   BNPN_ANON_KEY  – anon key của Supabase (cục bộ không cần)
//   HOST_KEY       – host key (mặc định đọc từ .host-key.local)

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export const REST_URL = (process.env.BNPN_REST_URL || "http://127.0.0.1:54321").replace(/\/$/, "");
const ANON_KEY = process.env.BNPN_ANON_KEY || "";

export function loadHostKey() {
  if (process.env.HOST_KEY) return process.env.HOST_KEY;
  const f = join(root, ".host-key.local");
  if (existsSync(f)) return readFileSync(f, "utf8").trim();
  throw new Error("Thiếu HOST_KEY (đặt biến môi trường hoặc chạy npm run seed:build)");
}

const headers = { "Content-Type": "application/json" };
if (ANON_KEY) {
  headers.apikey = ANON_KEY;
  // Key kiểu cũ (anon, dạng JWT) gửi kèm Authorization. Key mới (sb_publishable_...)
  // không phải JWT nên chỉ gửi qua header apikey.
  if (!ANON_KEY.startsWith("sb_")) headers.Authorization = `Bearer ${ANON_KEY}`;
}

export class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}: ${body.slice(0, 200)}`);
    this.status = status;
    this.body = body;
  }
}

/** Gọi 1 RPC. Ném HttpError nếu HTTP lỗi, ném lỗi mạng nếu không kết nối được. */
export async function rpc(fn, args = {}, { timeoutMs = 10000 } = {}) {
  const res = await fetch(`${REST_URL}/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text);
  return text ? JSON.parse(text) : null;
}

/** GET thô (dùng để kiểm tra client KHÔNG đọc được bảng trực tiếp). */
export async function rawGet(path) {
  const res = await fetch(`${REST_URL}/${path}`, { headers });
  return { status: res.status, body: await res.text() };
}

/** Đọc seed để biết đáp án (chỉ dùng trong test). */
export function loadAnswers() {
  const read = (f) => JSON.parse(readFileSync(join(root, "seed", f), "utf8"));
  const cv = read("game1-cv.json");
  const cards = read("game2-cards.json");
  const scen = read("game3-scenarios.json");
  const segs = cv.sections.flatMap((s) => s.segments);
  return {
    stage1: {
      errors: segs.filter((s) => s.isError).map((s) => s.id),
      decoys: segs.filter((s) => !s.isError).map((s) => s.id),
    },
    stage2: cards.cards.map((c) => ({ id: c.id, answer: c.answer, wrong: c.answer === "chuan" ? "nhieu" : "chuan" })),
    stage3: scen.scenarios.map((s) => ({
      id: s.id,
      answer: s.options.find((o) => o.correct).id,
      wrongs: s.options.filter((o) => !o.correct).map((o) => o.id),
    })),
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
