// Sinh supabase/seed.sql từ seed/*.json.
//   - Nội dung công khai (bảng content) được LỌC BỎ mọi trường đáp án.
//   - Đáp án đưa vào bảng answer_keys.
//   - Host key: lấy từ biến môi trường HOST_KEY; nếu không có thì tự sinh và
//     ghi vào .host-key.local (đã gitignore). DB chỉ lưu SHA-256 của key.
//
// Chạy: node scripts/build-seed.mjs

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(readFileSync(join(root, "seed", f), "utf8"));

const cv = read("game1-cv.json");
const cards = read("game2-cards.json");
const scen = read("game3-scenarios.json");
const messages = read("messages.json");

// ---- Kiểm tra dữ liệu -------------------------------------------------------
const fail = (msg) => {
  console.error("✗ " + msg);
  process.exit(1);
};
const segments = cv.sections.flatMap((s) => s.segments);
const ids = new Set();
const uniq = (id) => {
  if (ids.has(id)) fail(`Trùng id: ${id}`);
  if (id === "blank") fail(`id 'blank' được dành riêng cho chạm vào vùng trống`);
  ids.add(id);
};
segments.forEach((s) => uniq(s.id));
cards.cards.forEach((c) => uniq(c.id));
scen.scenarios.forEach((s) => {
  uniq(s.id);
  s.options.forEach((o) => uniq(o.id));
});

const errorCount = segments.filter((s) => s.isError).length;
if (errorCount !== 10) fail(`Game 1 cần 10 lỗi, đang có ${errorCount}`);
if (cards.cards.length !== 20) fail(`Game 2 cần 20 thẻ, đang có ${cards.cards.length}`);
const binIds = new Set(cards.bins.map((b) => b.id));
cards.cards.forEach((c) => {
  if (!binIds.has(c.answer)) fail(`Thẻ ${c.id} có answer không hợp lệ: ${c.answer}`);
});
if (scen.scenarios.length !== 5) fail(`Game 3 cần 5 tình huống, đang có ${scen.scenarios.length}`);
scen.scenarios.forEach((s) => {
  if (s.options.length !== 4) fail(`Tình huống ${s.id} cần 4 phương án`);
  if (s.options.filter((o) => o.correct).length !== 1)
    fail(`Tình huống ${s.id} phải có đúng 1 phương án đúng`);
});

// ---- Nội dung công khai (không đáp án) -------------------------------------
const publicContent = {
  game1: {
    title: cv.title,
    sections: cv.sections.map((s) => ({
      id: s.id,
      heading: s.heading,
      segments: s.segments.map(({ id, text }) => ({ id, text })),
    })),
    total: errorCount,
  },
  game2: {
    bins: cards.bins,
    cards: cards.cards.map(({ id, text }) => ({ id, text })),
    total: cards.cards.length,
  },
  game3: {
    scenarios: scen.scenarios.map((s) => ({
      id: s.id,
      sender: s.sender,
      messages: s.messages,
      options: s.options.map(({ id, text }) => ({ id, text })),
    })),
    total: scen.scenarios.length,
  },
  messages: { encourage: messages.encourage, praise: messages.praise },
};

// Chốt chặn: không trường đáp án nào lọt vào nội dung công khai.
const publicJson = JSON.stringify(publicContent);
for (const banned of ['"isError"', '"answer"', '"correct"', '"reason"']) {
  if (publicJson.includes(banned)) fail(`Nội dung công khai bị lộ trường ${banned}`);
}

// ---- Đáp án -----------------------------------------------------------------
const keys = [
  ...segments.filter((s) => s.isError).map((s) => [s.id, 1, "tap"]),
  ...cards.cards.map((c) => [c.id, 2, c.answer]),
  ...scen.scenarios.map((s) => [s.id, 3, s.options.find((o) => o.correct).id]),
];

// ---- Host key ---------------------------------------------------------------
const keyFile = join(root, ".host-key.local");
let hostKey = process.env.HOST_KEY;
if (!hostKey) {
  if (existsSync(keyFile)) hostKey = readFileSync(keyFile, "utf8").trim();
  else {
    hostKey = randomBytes(18).toString("base64url");
    writeFileSync(keyFile, hostKey + "\n");
    console.log(`• Đã sinh host key mới, lưu ở .host-key.local`);
  }
}
const hostHash = createHash("sha256").update(hostKey, "utf8").digest("hex");

// ---- Xuất SQL ---------------------------------------------------------------
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const lines = [
  "-- FILE SINH TỰ ĐỘNG bởi scripts/build-seed.mjs – đừng sửa tay, sửa seed/*.json rồi chạy lại.",
  "-- CẢNH BÁO: xóa toàn bộ tiến độ người chơi (player_progress) vì đáp án được nạp lại.",
  "begin;",
  "delete from public.player_progress where true;",
  "delete from public.answer_keys where true;",
  "delete from public.content where true;",
  ...Object.entries(publicContent).map(
    ([k, v]) => `insert into public.content (key, data) values (${q(k)}, ${q(JSON.stringify(v))}::jsonb);`,
  ),
  "insert into public.answer_keys (item_id, stage, correct) values",
  keys.map(([id, st, c]) => `  (${q(id)}, ${st}, ${q(c)})`).join(",\n") + ";",
  `insert into public.app_config (key, value) values ('host_key_sha256', ${q(hostHash)})`,
  "  on conflict (key) do update set value = excluded.value;",
  "commit;",
  "",
];
writeFileSync(join(root, "supabase", "seed.sql"), lines.join("\n"));

// File nhỏ CHỈ cập nhật câu khen / khích lệ: không đụng đáp án, không xóa tiến độ người chơi.
// Dùng khi BTC chỉ đổi câu chữ (chạy trong SQL Editor, chạy lại bao nhiêu lần cũng được).
writeFileSync(
  join(root, "supabase", "update_messages.sql"),
  [
    "-- FILE SINH TỰ ĐỘNG bởi scripts/build-seed.mjs từ seed/messages.json.",
    "-- CHỈ cập nhật câu khen / khích lệ. An toàn: không đụng đáp án, không xóa người chơi.",
    `insert into public.content (key, data) values ('messages', ${q(JSON.stringify(publicContent.messages))}::jsonb)`,
    "  on conflict (key) do update set data = excluded.data;",
    "",
  ].join("\n"),
);
console.log(
  `✓ supabase/seed.sql: ${keys.length} đáp án (10 + 20 + 5), ` +
    `${messages.encourage.length} câu khích lệ, ${messages.praise.length} câu khen`,
);
