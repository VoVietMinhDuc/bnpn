// Test tải: giả lập N người chơi chơi trọn 1 lượt thi + màn hình Host polling.
//
//   node loadtest/run.mjs [--players 150] [--profile realistic|stress|spam]
//                         [--wrong-rate 0.25] [--chaos 0.05] [--countdown 5]
//
// Profile (thời gian nghĩ giữa 2 lần bấm của mỗi người):
//   realistic : 1–6 giây   (giống người thật)
//   stress    : 100–400 ms (nhiều lần tải thật)
//   spam      : 0–20 ms    (bấm liên tục, mỗi máy chỉ 1 request đang chờ)
//
// --chaos p : với xác suất p, client "mất" phản hồi (timeout cực ngắn) rồi gửi lại
//             CÙNG request_id => kiểm tra chống chấm trùng khi mạng chập chờn.
//
// Kết thúc, script đối chiếu số đúng/sai mỗi người phía client với DB.
// CẢNH BÁO: gọi reset_game => xóa sạch người chơi. Không chạy trên DB đang thi thật.

import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rpc, loadHostKey, loadAnswers, sleep, REST_URL, root } from "./client.mjs";

// ---------------------------------------------------------------------------
// Tham số
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : def;
};
const PROFILES = {
  realistic: [1000, 6000],
  stress: [100, 400],
  spam: [0, 20],
};
const PLAYERS = Number(arg("players", 150));
const PROFILE = arg("profile", "realistic");
const [THINK_MIN, THINK_MAX] = PROFILES[PROFILE] ?? fail(`Profile không hợp lệ: ${PROFILE}`);
const WRONG_RATE = Number(arg("wrong-rate", 0.25));
const CHAOS = Number(arg("chaos", 0));
const COUNTDOWN = Number(arg("countdown", 5));
const LOBBY_POLL_MS = 2000;
const HOST_POLL_MS = 1000;
const P95_LIMIT_MS = Number(arg("p95-limit", 800));

function fail(msg) {
  console.error("✗ " + msg);
  process.exit(1);
}

const KEY = loadHostKey();
const ROOM = (await rpc("get_room_code", { p_key: KEY })).room_code ?? ""; // chỉ đọc
const A = loadAnswers();
const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------------------
// Đo đạc
// ---------------------------------------------------------------------------
const stats = new Map(); // fn -> { lat: [], errors: Map(code->n) }
const perSecond = new Map(); // giây -> số request
let retries = 0;
let chaosDrops = 0;
const t0 = Date.now();

function record(fn, ms, errCode) {
  if (!stats.has(fn)) stats.set(fn, { lat: [], errors: new Map() });
  const s = stats.get(fn);
  if (errCode) s.errors.set(errCode, (s.errors.get(errCode) || 0) + 1);
  else s.lat.push(ms);
  const sec = Math.floor((Date.now() - t0) / 1000);
  perSecond.set(sec, (perSecond.get(sec) || 0) + 1);
}

const isRetryable = (e) => !e.status || e.status >= 500 || e.status === 429 || e.status === 408;

/**
 * Gọi RPC giống client thật: lỗi mạng/5xx => gửi lại với backoff + jitter,
 * cùng tham số (cùng request_id). Mỗi người chơi chỉ gọi tuần tự (1 request đang chờ).
 */
async function call(fn, args, { chaos = false, maxAttempts = 8 } = {}) {
  for (let attempt = 1; ; attempt++) {
    const dropThis = chaos && Math.random() < CHAOS;
    const start = performance.now();
    try {
      const out = await rpc(fn, args, { timeoutMs: dropThis ? 1 : 10000 });
      record(fn, performance.now() - start);
      return out;
    } catch (e) {
      const code = dropThis ? "chaos_drop" : e.status ? `http_${e.status}` : e.name === "TimeoutError" ? "timeout" : "network";
      if (dropThis) chaosDrops++;
      else record(fn, 0, code);
      if (!dropThis && !isRetryable(e)) throw e;
      if (attempt >= maxAttempts) throw e;
      retries++;
      const backoff = Math.min(4000, 250 * 2 ** (attempt - 1));
      await sleep(Math.random() * backoff); // full jitter
    }
  }
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

// ---------------------------------------------------------------------------
// Người chơi ảo
// ---------------------------------------------------------------------------
const SCHOOLS = ["Greenwich", "FPT", "Swinburne"];

async function playerBot(i, ctx) {
  const me = { i, correct: 0, wrong: 0, finished: false, error: null };
  try {
    // Lệch thời điểm quét QR trong ~3 giây đầu
    await sleep(rand(0, 3000));
    const j = await call("join_game", {
      p_room_code: ROOM,
      p_name: `Bot ${String(i).padStart(3, "0")}`,
      p_school: SCHOOLS[i % 3],
      p_contact: `LT${String(i).padStart(5, "0")}`,
    });
    if (!j.ok) throw new Error(`join: ${j.code}`);
    me.token = j.token;
    ctx.joined++;

    // Lobby: poll trạng thái mỗi 2 giây (có jitter) tới khi biết started_at
    let startedAtMs, offset;
    while (true) {
      const s = await call("get_my_state", { p_token: me.token });
      if (s.game.started_at) {
        startedAtMs = Date.parse(s.game.started_at);
        offset = Date.parse(s.server_now) - Date.now(); // giờ server - giờ máy
        break;
      }
      await sleep(LOBBY_POLL_MS + rand(-300, 300));
    }

    // Lấy đề trong lúc đếm ngược, rồi chờ đúng started_at theo giờ server
    const c = await call("get_content", { p_token: me.token });
    if (!c.ok) throw new Error(`content: ${c.code}`);
    await sleep(Math.max(0, startedAtMs - (Date.now() + offset)));

    const submit = async (item, choice) => {
      await sleep(rand(THINK_MIN, THINK_MAX));
      const r = await call(
        "submit_answer",
        { p_token: me.token, p_item_id: item, p_choice: choice, p_request_id: randomUUID() },
        { chaos: true },
      );
      if (r.status === "correct") me.correct++;
      else if (r.status === "wrong") me.wrong++;
      else if (r.code === "ended") throw new Error("ended");
      else if (!r.ok) throw new Error(`submit ${item}: ${r.code}`);
      return r;
    };

    // Game 1
    for (const id of shuffle(A.stage1.errors)) {
      while (Math.random() < WRONG_RATE) await submit(Math.random() < 0.5 ? pick(A.stage1.decoys) : "blank", "tap");
      await submit(id, "tap");
    }
    // Game 2
    for (const card of shuffle(A.stage2)) {
      if (Math.random() < WRONG_RATE) await submit(card.id, card.wrong);
      await submit(card.id, card.answer);
    }
    // Game 3
    for (const sc of shuffle(A.stage3)) {
      for (const w of shuffle(sc.wrongs)) {
        if (Math.random() >= WRONG_RATE) break;
        await submit(sc.id, w);
      }
      const r = await submit(sc.id, sc.answer);
      if (r.finished) me.finished = true;
    }
  } catch (e) {
    me.error = e.message;
  }
  ctx.done++;
  return me;
}

// ---------------------------------------------------------------------------
// Màn hình Host ảo: poll dashboard mỗi giây (setTimeout nối tiếp)
// ---------------------------------------------------------------------------
async function hostPoller(ctx) {
  let since = 0;
  let maxFinished = 0;
  while (!ctx.stopHost) {
    const t = performance.now();
    try {
      const d = await call("get_host_dashboard", { p_key: KEY, p_since_event: since }, { maxAttempts: 1 });
      if (d.events?.length) since = d.events.at(-1).id;
      maxFinished = Math.max(maxFinished, d.by_stage?.["4"] ?? 0);
      ctx.hostLast = d;
    } catch {
      /* giữ dữ liệu cũ, như màn hình thật */
    }
    await sleep(Math.max(0, HOST_POLL_MS - (performance.now() - t)));
  }
  return maxFinished;
}

// ---------------------------------------------------------------------------
// Chạy
// ---------------------------------------------------------------------------
console.log(
  `Test tải trên ${REST_URL}\n` +
    `  ${PLAYERS} người chơi · profile ${PROFILE} (nghĩ ${THINK_MIN}–${THINK_MAX}ms) · ` +
    `tỉ lệ sai ${WRONG_RATE} · chaos ${CHAOS}\n`,
);

const reset = await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
if (!reset.ok) fail(`reset_game: ${reset.code}`);
// Ngày thi giới hạn 90 người; test tải cần nhiều hơn => tạm nới, cuối test trả về 90.
const setMax = (n) => rpc("set_max_players", { p_key: KEY, p_max: n }).catch(() => ({ ok: false }));
if (PLAYERS > 90 && !(await setMax(PLAYERS)).ok) fail("Không nới được giới hạn người chơi (DB chưa chạy migration 0004?)");

const ctx = { joined: 0, done: 0, stopHost: false, hostLast: null };
const hostDone = hostPoller(ctx);
const bots = Array.from({ length: PLAYERS }, (_, i) => playerBot(i + 1, ctx));

// Chờ đủ người vào phòng (tối đa 30 giây) rồi Host bấm Bắt đầu
for (let w = 0; ctx.joined < PLAYERS && w < 300; w++) await sleep(100);
console.log(`• ${ctx.joined}/${PLAYERS} người đã vào phòng sau ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await sleep(2500); // để vài vòng poll lobby diễn ra
const tStart = Date.now();
const st = await rpc("start_game", { p_key: KEY, p_countdown_sec: COUNTDOWN });
console.log(`• Host bấm Bắt đầu, đếm ngược ${COUNTDOWN}s (started_at ${st.game.started_at})`);

const progress = setInterval(() => {
  const d = ctx.hostLast;
  if (!d?.by_stage) return;
  const b = d.by_stage;
  console.log(
    `  [${((Date.now() - tStart) / 1000).toFixed(0).padStart(4)}s] ` +
      `G1:${b["1"] ?? 0} G2:${b["2"] ?? 0} G3:${b["3"] ?? 0} Về đích:${b["4"] ?? 0}`,
  );
}, 5000);

const results = await Promise.all(bots);
clearInterval(progress);
ctx.stopHost = true;
await hostDone;
const playMs = Date.now() - tStart;

// ---------------------------------------------------------------------------
// Đối chiếu với DB
// ---------------------------------------------------------------------------
const end = await rpc("end_game", { p_key: KEY });
const fin = await rpc("get_final_results", { p_key: KEY });
const byName = new Map(fin.results.map((r) => [r.name, r]));
let mismatches = 0;
const botErrors = results.filter((r) => r.error);
for (const me of results) {
  const db = byName.get(`Bot ${String(me.i).padStart(3, "0")}`);
  if (!db || db.correct_count !== me.correct || db.wrong_count !== me.wrong || db.finished !== me.finished) {
    mismatches++;
    if (mismatches <= 5)
      console.log(`  ✗ Lệch dữ liệu Bot ${me.i}: client ${me.correct}/${me.wrong}/${me.finished} · DB ${db?.correct_count}/${db?.wrong_count}/${db?.finished}`);
  }
}
const finishedCount = results.filter((r) => r.finished).length;

// Kiểm tra thứ tự BXH: người về đích xếp trước, rank_ms tăng dần
let rankOk = true;
for (let k = 1; k < fin.results.length; k++) {
  const a = fin.results[k - 1], b = fin.results[k];
  if (a.finished && b.finished && a.rank_ms > b.rank_ms) rankOk = false;
  if (!a.finished && b.finished) rankOk = false;
}

// ---------------------------------------------------------------------------
// Báo cáo
// ---------------------------------------------------------------------------
console.log(`\nKết quả (chơi ${(playMs / 1000).toFixed(1)}s)`);
console.log("  RPC                    số lần    p50     p95     p99     max   lỗi");
let totalErr = 0;
let p95Submit = 0;
for (const [fn, s] of [...stats.entries()].sort()) {
  const lat = s.lat.sort((a, b) => a - b);
  const errs = [...s.errors.entries()].map(([k, v]) => `${k}:${v}`).join(" ");
  totalErr += [...s.errors.values()].reduce((x, y) => x + y, 0);
  if (fn === "submit_answer") p95Submit = pct(lat, 95);
  console.log(
    `  ${fn.padEnd(22)} ${String(lat.length).padStart(6)} ${pct(lat, 50).toFixed(0).padStart(6)}ms ` +
      `${pct(lat, 95).toFixed(0).padStart(5)}ms ${pct(lat, 99).toFixed(0).padStart(5)}ms ` +
      `${(lat.at(-1) ?? 0).toFixed(0).padStart(5)}ms   ${errs || "0"}`,
  );
}
const peak = Math.max(...perSecond.values());
const totalReq = [...perSecond.values()].reduce((a, b) => a + b, 0);
console.log(`\n  Đỉnh: ${peak} request/giây · trung bình ${(totalReq / ((Date.now() - t0) / 1000)).toFixed(0)} request/giây`);
console.log(`  Gửi lại: ${retries} lần (trong đó ${chaosDrops} lần giả lập mất phản hồi)`);

const checks = [
  [`Cả ${PLAYERS} người về đích`, finishedCount === PLAYERS, `${finishedCount}/${PLAYERS}`],
  ["Không bot nào gặp lỗi không phục hồi được", botErrors.length === 0, botErrors.slice(0, 3).map((b) => `Bot ${b.i}: ${b.error}`).join("; ")],
  ["Số đúng/sai client khớp DB 100% (không chấm trùng, không mất)", mismatches === 0, `${mismatches} người lệch`],
  ["Thứ tự BXH đúng luật", rankOk, ""],
  [`p95 submit_answer < ${P95_LIMIT_MS}ms`, p95Submit < P95_LIMIT_MS, `${p95Submit.toFixed(0)}ms`],
  ["end_game ok", end.ok, ""],
];
console.log("");
let allOk = true;
for (const [name, ok, detail] of checks) {
  allOk &&= ok;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? `  (${detail})` : ""}`);
}

mkdirSync(join(root, "loadtest", "results"), { recursive: true });
const file = join(root, "loadtest", "results", `${new Date().toISOString().replace(/[:.]/g, "-")}-${PROFILE}-${PLAYERS}.json`);
writeFileSync(
  file,
  JSON.stringify(
    {
      target: REST_URL, players: PLAYERS, profile: PROFILE, wrongRate: WRONG_RATE, chaos: CHAOS,
      playMs, peakRps: peak, totalRequests: totalReq, retries, chaosDrops, totalErrors: totalErr,
      rpc: Object.fromEntries([...stats.entries()].map(([fn, s]) => {
        const lat = s.lat.sort((a, b) => a - b);
        return [fn, { n: lat.length, p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: lat.at(-1), errors: Object.fromEntries(s.errors) }];
      })),
      checks: checks.map(([name, ok, detail]) => ({ name, ok, detail })),
    },
    null,
    2,
  ),
);
console.log(`\n${allOk ? "✓ ĐẠT" : "✗ KHÔNG ĐẠT"} · chi tiết: ${file}`);
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
if (PLAYERS > 90) await setMax(90);
process.exit(allOk ? 0 : 1);
