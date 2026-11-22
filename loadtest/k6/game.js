// Test tải bằng k6, độc lập với loadtest/run.mjs, dùng để kiểm chứng chéo.
// Chạy qua: node scripts/k6.mjs [--target local|supabase] [--players 150] [--profile realistic] [--chaos 0.05]
//
// Kịch bản:
//   players    : mỗi VU = 1 người chơi, chơi trọn 1 lượt rồi tự đối chiếu với DB.
//   host_start : Host bấm Bắt đầu sau khi mọi người đã vào phòng.
//   host_poll  : màn hình Host poll dashboard mỗi giây tới khi tất cả về đích.
// setup() reset game, teardown() kết thúc game và kiểm tra thứ tự BXH.
// CẢNH BÁO: gọi reset_game => xóa sạch người chơi.

import http from "k6/http";
import { check, sleep } from "k6";
import exec from "k6/execution";
import { Counter, Trend } from "k6/metrics";

// ---------------------------------------------------------------------------
// Cấu hình
// ---------------------------------------------------------------------------
const REST_URL = (__ENV.REST_URL || "http://host.docker.internal:54321").replace(/\/$/, "");
const ANON_KEY = __ENV.ANON_KEY || "";
const HOST_KEY = __ENV.HOST_KEY;
const PLAYERS = Number(__ENV.PLAYERS || 150);
const PROFILE = __ENV.PROFILE || "realistic";
const WRONG_RATE = Number(__ENV.WRONG_RATE || 0.25);
const CHAOS = Number(__ENV.CHAOS || 0);
const COUNTDOWN = 5;
const JOIN_WINDOW_S = Number(__ENV.JOIN_WINDOW || 3); // giây; 0.5 = mọi người quét QR gần như cùng lúc
const THINK = { realistic: [1, 6], stress: [0.1, 0.4], spam: [0, 0.02] }[PROFILE];
if (!THINK) throw new Error(`Profile không hợp lệ: ${PROFILE}`);
if (!HOST_KEY) throw new Error("Thiếu HOST_KEY");

const HEADERS = { "Content-Type": "application/json" };
if (ANON_KEY) {
  HEADERS.apikey = ANON_KEY;
  if (!ANON_KEY.startsWith("sb_")) HEADERS.Authorization = `Bearer ${ANON_KEY}`;
}

// Đáp án đọc từ seed (thư mục project được mount vào /work)
const cv = JSON.parse(open("/work/seed/game1-cv.json"));
const cardsJson = JSON.parse(open("/work/seed/game2-cards.json"));
const scenJson = JSON.parse(open("/work/seed/game3-scenarios.json"));
const SEGS = cv.sections.flatMap((s) => s.segments);
const ERRORS = SEGS.filter((s) => s.isError).map((s) => s.id);
const DECOYS = SEGS.filter((s) => !s.isError).map((s) => s.id);
const CARDS = cardsJson.cards.map((c) => ({ id: c.id, answer: c.answer, wrong: c.answer === "chuan" ? "nhieu" : "chuan" }));
const SCENS = scenJson.scenarios.map((s) => ({
  id: s.id,
  answer: s.options.find((o) => o.correct).id,
  wrongs: s.options.filter((o) => !o.correct).map((o) => o.id),
}));

// ---------------------------------------------------------------------------
// Metric riêng
// ---------------------------------------------------------------------------
const mismatches = new Counter("consistency_mismatch");
const finished = new Counter("players_finished");
const retries = new Counter("client_retries");
const chaosDrops = new Counter("chaos_drops");
const finishSeconds = new Trend("finish_seconds");

// Mỗi RPC có ngưỡng riêng để k6 in số liệu theo từng RPC trong bảng tổng kết.
const RPCS = ["join_game", "get_my_state", "get_content", "submit_answer", "get_host_dashboard"];
const thresholds = {
  checks: ["rate==1"],
  consistency_mismatch: ["count==0"],
  players_finished: [`count==${PLAYERS}`],
  // Chỉ tính lỗi HTTP thật, không tính request bị cắt có chủ đích (chaos)
  "http_req_failed{chaos:no}": ["rate==0"],
  "http_req_duration{name:submit_answer,chaos:no}": ["p(95)<800"],
};
for (const fn of RPCS) {
  if (fn !== "submit_answer") thresholds[`http_req_duration{name:${fn},chaos:no}`] = ["p(95)<3000"];
}

export const options = {
  setupTimeout: "60s",
  teardownTimeout: "60s",
  summaryTrendStats: ["p(50)", "p(95)", "p(99)", "max", "count"],
  thresholds,
  scenarios: {
    players: {
      executor: "per-vu-iterations",
      exec: "player",
      vus: PLAYERS,
      iterations: 1,
      maxDuration: "15m",
    },
    host_start: {
      executor: "shared-iterations",
      exec: "hostStart",
      vus: 1,
      iterations: 1,
      startTime: `${JOIN_WINDOW_S + 5}s`,
    },
    host_poll: {
      executor: "per-vu-iterations",
      exec: "hostPoll",
      vus: 1,
      iterations: 1,
      maxDuration: "15m",
    },
  },
};

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Gọi RPC như client thật: lỗi mạng/5xx/timeout => gửi lại cùng tham số
 * với backoff + jitter. Với chaos, cố ý cắt request (timeout 1ms) rồi gửi lại.
 */
function call(fn, args, useChaos = false, maxAttempts = 8) {
  const body = JSON.stringify(args);
  for (let attempt = 1; ; attempt++) {
    const drop = useChaos && Math.random() < CHAOS;
    const res = http.post(`${REST_URL}/rpc/${fn}`, body, {
      headers: HEADERS,
      timeout: drop ? "1ms" : "10s",
      tags: { name: fn, chaos: drop ? "drop" : "no" },
    });
    if (res.status === 200) return res.json();
    if (drop) chaosDrops.add(1);
    const retryable = res.status === 0 || res.status >= 500 || res.status === 429;
    if (!retryable || attempt >= maxAttempts) {
      throw new Error(`${fn} thất bại: HTTP ${res.status} ${String(res.body).slice(0, 120)}`);
    }
    retries.add(1);
    sleep(Math.random() * Math.min(4, 0.25 * 2 ** (attempt - 1)));
  }
}

// ---------------------------------------------------------------------------
// Vòng đời
// ---------------------------------------------------------------------------
export function setup() {
  const r = call("reset_game", { p_key: HOST_KEY, p_confirm: "RESET" });
  if (!r.ok) throw new Error(`reset_game: ${r.code}`);
  // Ngày thi giới hạn 90 người; test tải cần nhiều hơn => tạm nới, teardown trả về 90.
  const room = call("get_room_code", { p_key: HOST_KEY }).room_code || ""; // chỉ đọc, truyền cho các VU
  if (PLAYERS > 90 && !call("set_max_players", { p_key: HOST_KEY, p_max: PLAYERS }).ok) throw new Error("Không nới được giới hạn người chơi (DB chưa chạy migration 0004?)");
  return { room };
}

export function player(data) {
  const i = exec.vu.idInTest;
  const me = { correct: 0, wrong: 0 };
  sleep(rand(0, JOIN_WINDOW_S));

  const j = call("join_game", {
    p_room_code: data.room,
    p_name: `K6 ${String(i).padStart(3, "0")}`,
    p_school: ["Greenwich", "FPT", "Swinburne"][i % 3],
    p_contact: `K6${String(i).padStart(5, "0")}`,
  });
  if (!check(j, { "vào phòng ok": (x) => x.ok === true })) return;
  const token = j.token;

  // Phòng chờ: poll mỗi ~2 giây tới khi biết started_at
  let st;
  for (;;) {
    st = call("get_my_state", { p_token: token });
    if (st.game.started_at) break;
    sleep(rand(1.7, 2.3));
  }
  const startedAt = Date.parse(st.game.started_at);
  const offset = Date.parse(st.server_now) - Date.now();

  const c = call("get_content", { p_token: token });
  check(c, { "lấy được đề": (x) => x.ok === true });
  sleep(Math.max(0, (startedAt - (Date.now() + offset)) / 1000));

  const submit = (item, choice) => {
    sleep(rand(THINK[0], THINK[1]));
    const r = call("submit_answer", { p_token: token, p_item_id: item, p_choice: choice, p_request_id: uuid() }, true);
    if (r.status === "correct") me.correct++;
    else if (r.status === "wrong") me.wrong++;
    else throw new Error(`submit ${item}: ${r.code || r.status}`);
    return r;
  };

  for (const id of shuffle(ERRORS)) {
    while (Math.random() < WRONG_RATE) submit(Math.random() < 0.5 ? pick(DECOYS) : "blank", "tap");
    submit(id, "tap");
  }
  for (const card of shuffle(CARDS)) {
    if (Math.random() < WRONG_RATE) submit(card.id, card.wrong);
    submit(card.id, card.answer);
  }
  let last;
  for (const sc of shuffle(SCENS)) {
    for (const w of shuffle(sc.wrongs)) {
      if (Math.random() >= WRONG_RATE) break;
      submit(sc.id, w);
    }
    last = submit(sc.id, sc.answer);
  }

  if (last && last.finished) {
    finished.add(1);
    finishSeconds.add(last.finish_ms / 1000);
  }

  // Tự đối chiếu: số đúng/sai mình đếm được phải khớp DB
  const s = call("get_my_state", { p_token: token });
  const ok = check(s, {
    "DB: đủ 35 ý": (x) => x.player.correct_count === 35 && me.correct === 35,
    "DB: số lần sai khớp client": (x) => x.player.wrong_count === me.wrong,
    "DB: đã về đích": (x) => x.player.stage === 4 && x.player.finished_at !== null,
  });
  if (!ok) mismatches.add(1);
}

export function hostStart() {
  const r = call("start_game", { p_key: HOST_KEY, p_countdown_sec: COUNTDOWN });
  check(r, { "Host bấm Bắt đầu ok": (x) => x.ok === true && x.game.status === "running" });
}

export function hostPoll() {
  let since = 0;
  for (;;) {
    const t = Date.now();
    let d;
    try {
      d = call("get_host_dashboard", { p_key: HOST_KEY, p_since_event: since }, false, 1);
    } catch (e) {
      // Màn hình thật giữ dữ liệu cũ, thử lại ở nhịp sau
    }
    if (d && d.ok) {
      if (d.events.length) since = d.events[d.events.length - 1].id;
      if ((d.by_stage["4"] || 0) >= PLAYERS) return;
    }
    sleep(Math.max(0, 1 - (Date.now() - t) / 1000));
  }
}

export function teardown() {
  call("end_game", { p_key: HOST_KEY });
  const fin = call("get_final_results", { p_key: HOST_KEY });
  let rankOk = true;
  for (let k = 1; k < fin.results.length; k++) {
    const a = fin.results[k - 1];
    const b = fin.results[k];
    if ((a.finished && b.finished && a.rank_ms > b.rank_ms) || (!a.finished && b.finished)) rankOk = false;
  }
  check(fin, {
    "BXH cuối đủ người": (x) => x.results.length === PLAYERS,
    "BXH cuối đúng thứ tự luật": () => rankOk,
  });
  call("reset_game", { p_key: HOST_KEY, p_confirm: "RESET" });
  if (PLAYERS > 90) call("set_max_players", { p_key: HOST_KEY, p_max: 90 });
}
