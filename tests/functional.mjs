// Test chức năng toàn bộ RPC trên DB (cục bộ hoặc Supabase).
// CẢNH BÁO: test gọi reset_game => xóa sạch người chơi. Không chạy trên DB đang thi thật.
//
// Chạy: npm run test:db

import { randomUUID } from "node:crypto";
import { rpc, rawGet, loadHostKey, loadAnswers, sleep, REST_URL } from "../loadtest/client.mjs";

const KEY = loadHostKey();
// Mã vào phòng hiện tại (chỉ ĐỌC, không đổi: trên Supabase thật đây là mã BTC đang dùng)
const ROOM = (await rpc("get_room_code", { p_key: KEY })).room_code ?? "";
const A = loadAnswers();
let passed = 0;
let failed = 0;

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail !== undefined ? "  →  " + JSON.stringify(detail) : ""}`);
  }
}
const section = (t) => console.log(`\n${t}`);
const submit = (token, item, choice, rid = randomUUID()) =>
  rpc("submit_answer", { p_token: token, p_item_id: item, p_choice: choice, p_request_id: rid });
const state = (token) => rpc("get_my_state", { p_token: token });

console.log(`Test chức năng trên ${REST_URL}`);

// ---------------------------------------------------------------------------
section("Bảo mật: client không đọc được bảng / helper");
for (const t of ["players", "answer_keys", "content", "attempts", "app_config", "games"]) {
  const r = await rawGet(`${t}?select=*`);
  check(`Không đọc được bảng ${t}`, r.status === 401 || r.status === 403 || r.status === 404, r);
}
{
  let denied = false;
  try {
    await rpc("_leaderboard");
  } catch (e) {
    denied = e.status >= 400;
  }
  check("Không gọi được helper nội bộ _leaderboard", denied);
}
check("Sai host key bị từ chối", (await rpc("start_game", { p_key: "sai" })).code === "unauthorized");
check(
  "reset_game cần xác nhận RESET",
  (await rpc("reset_game", { p_key: KEY, p_confirm: "ok" })).code === "confirm_required",
);

// ---------------------------------------------------------------------------
section("Giới hạn tối đa 90 người");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
check("Sai host key không đổi được giới hạn", (await rpc("set_max_players", { p_key: "sai", p_max: 3 })).code === "unauthorized");
const cap = [];
for (let i = 0; i < 3; i++) cap.push(await rpc("join_game", { p_room_code: ROOM, p_name: `Giới Hạn ${i}`, p_school: "FPT", p_contact: `CAP00${i}` }));
await rpc("set_max_players", { p_key: KEY, p_max: 3 });
const full = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Thứ Tư", p_school: "FPT", p_contact: "CAP999" });
check("Phòng đủ người => người MỚI bị từ chối (room_full)", full.code === "room_full", full);
const back = await rpc("join_game", { p_room_code: ROOM, p_name: "Giới Hạn 1", p_school: "FPT", p_contact: "CAP001" });
check("Phòng đủ người => người CŨ vẫn vào lại được (đổi máy)", back.ok && back.token === cap[1].token && back.resumed === true, back);
await rpc("set_max_players", { p_key: KEY, p_max: 5 });
const burst = await Promise.all(
  Array.from({ length: 20 }, (_, i) => rpc("join_game", { p_room_code: ROOM, p_name: `Cùng Lúc ${i}`, p_school: "FPT", p_contact: `BURST${String(i).padStart(3, "0")}` })),
);
check("20 người bấm CÙNG LÚC khi còn 2 chỗ => đúng 2 người vào được", burst.filter((r) => r.ok).length === 2, burst.filter((r) => r.ok).length);
check("Tổng số người không vượt giới hạn", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 5);
check("Trả giới hạn về 90", (await rpc("set_max_players", { p_key: KEY, p_max: 90 })).max === 90);

// ---------------------------------------------------------------------------
section("Thoát phòng để sửa thông tin");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
const lv = await rpc("join_game", { p_room_code: ROOM, p_name: "Nhập Sai Tên", p_school: "FPT", p_contact: "LEAVE001" });
const lvState = await rpc("get_my_state", { p_token: lv.token });
check("get_my_state trả về SĐT/MSSV đã nhập", lvState.player.contact === "LEAVE001", lvState.player);
const out = await rpc("leave_game", { p_token: lv.token });
check("Thoát phòng khi chưa bắt đầu => ok", out.ok === true, out);
check("Tài khoản bị xóa thật (token cũ không còn hợp lệ)", (await rpc("get_my_state", { p_token: lv.token })).code === "invalid_token");
check("Trả lại chỗ: tổng số người về 0", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 0);
const lv2 = await rpc("join_game", { p_room_code: ROOM, p_name: "Nhập Đúng Tên", p_school: "FPT", p_contact: "LEAVE001" });
check("Vào lại bằng cùng SĐT => tài khoản MỚI, tên đã sửa", lv2.ok && lv2.resumed === false && lv2.token !== lv.token, lv2);
await rpc("start_game", { p_key: KEY, p_countdown_sec: 0 });
check("Đã bắt đầu => KHÔNG thoát phòng được", (await rpc("leave_game", { p_token: lv2.token })).code === "started");
check("Token sai => invalid_token", (await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" })).ok && (await rpc("leave_game", { p_token: randomUUID() })).code === "invalid_token");

// ---------------------------------------------------------------------------
section("BTC xóa người chơi khỏi phòng");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
const k1 = await rpc("join_game", { p_room_code: ROOM, p_name: "Tên Bậy Bạ", p_school: "FPT", p_contact: "KICK001" });
const k2 = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Ngoan", p_school: "FPT", p_contact: "KICK002" });
check("Sai host key không xem được danh sách (không lộ SĐT)", (await rpc("list_players", { p_key: "sai" })).code === "unauthorized");
const lst = await rpc("list_players", { p_key: KEY });
check("BTC xem được danh sách đủ tên, trường, SĐT/MSSV", lst.ok && lst.players.length === 2 && lst.players[0].contact === "KICK001", lst.players?.[0]);
const victim = lst.players.find((x) => x.name === "Tên Bậy Bạ");
check("Sai host key không xóa được ai", (await rpc("kick_player", { p_key: "sai", p_player_id: victim.id })).code === "unauthorized");
await rpc("start_game", { p_key: KEY, p_countdown_sec: 0 });
await submit(k1.token, A.stage1.errors[0], "tap"); // đã có tiến độ / sự kiện
const kicked = await rpc("kick_player", { p_key: KEY, p_player_id: victim.id });
check("Xóa được cả khi ĐANG THI", kicked.ok && kicked.name === "Tên Bậy Bạ", kicked);
check("Người bị xóa: token hết hiệu lực", (await rpc("get_my_state", { p_token: k1.token })).code === "invalid_token");
check("Người bị xóa: không nộp bài được nữa", (await submit(k1.token, A.stage1.errors[1], "tap")).code === "invalid_token");
const dk = await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 });
check("Biến khỏi LED + BXH, người khác không ảnh hưởng", dk.total_players === 1 && dk.top.every((r) => r.name !== "Tên Bậy Bạ") && (await rpc("get_my_state", { p_token: k2.token })).ok);
check("Xóa lần 2 => not_found", (await rpc("kick_player", { p_key: KEY, p_player_id: victim.id })).code === "not_found");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
const again = await rpc("join_game", { p_room_code: ROOM, p_name: "Tên Đàng Hoàng", p_school: "FPT", p_contact: "KICK001" });
check("Người bị xóa vẫn vào lại được (tên mới)", again.ok && again.resumed === false, again);

// ---------------------------------------------------------------------------
section("Mã vào phòng");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
check("Sai host key không xem được mã phòng", (await rpc("get_room_code", { p_key: "sai" })).code === "unauthorized");
check("Sai host key không đổi được mã phòng", (await rpc("set_room_code", { p_key: "sai", p_code: "0000" })).code === "unauthorized");
const savedRoom = ROOM;
await rpc("set_room_code", { p_key: KEY, p_code: "4821" });
check("Sai mã => wrong_room_code", (await rpc("join_game", { p_name: "Không Vé", p_school: "FPT", p_contact: "NOTICKET1", p_room_code: "1111" })).code === "wrong_room_code");
check("Không nhập mã => wrong_room_code", (await rpc("join_game", { p_name: "Không Vé", p_school: "FPT", p_contact: "NOTICKET1", p_room_code: "" })).code === "wrong_room_code");
let oldBlocked = false;
try {
  const r = await rpc("join_game", { p_name: "Lách Luật", p_school: "FPT", p_contact: "NOTICKET2" });
  oldBlocked = r?.ok !== true;
} catch (e) {
  oldBlocked = e.status >= 400;
}
check("Gọi hàm join_game CŨ (không mã) => bị chặn, không lách được", oldBlocked);
const okCode = await rpc("join_game", { p_name: "Có Vé", p_school: "FPT", p_contact: "TICKET01", p_room_code: " 48 21 " });
check("Đúng mã (kể cả gõ thừa khoảng trắng) => vào được", okCode.ok === true, okCode);
check("Người cũ vào lại cũng phải đúng mã", (await rpc("join_game", { p_name: "Có Vé", p_school: "FPT", p_contact: "TICKET01", p_room_code: "0000" })).code === "wrong_room_code");
check("Mã sai định dạng bị từ chối", (await rpc("set_room_code", { p_key: KEY, p_code: "ab" })).code === "invalid_input");
await rpc("set_room_code", { p_key: KEY, p_code: "" });
check("Tắt mã (rỗng) => vào được không cần mã", (await rpc("join_game", { p_name: "Tự Do", p_school: "FPT", p_contact: "FREE0001", p_room_code: "" })).ok === true);
const restored = await rpc("set_room_code", { p_key: KEY, p_code: savedRoom });
check("Trả lại mã phòng ban đầu", restored.ok && restored.room_code === savedRoom, restored);

// ---------------------------------------------------------------------------
section("Năm học (Bạn là sinh viên năm mấy?)");
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
const yearOf = async (contact) => (await rpc("list_players", { p_key: KEY })).players.find((p) => p.contact === contact)?.study_year;
const jy = (contact, year, extra = {}) =>
  rpc("join_game", { p_room_code: ROOM, p_name: "Năm Học", p_school: "FPT", p_contact: contact, ...(year === undefined ? {} : { p_study_year: year }), ...extra });
for (const y of ["1", "2", "3", "4+"]) {
  const r = await jy(`YEAR${y}`, y);
  check(`Chọn năm '${y}' => vào được, server lưu đúng`, r.ok && (await yearOf(`YEAR${y}`)) === y, r);
}
for (const bad of ["5", "0", "4", "Năm 1", "1; drop table players", "x".repeat(200)]) {
  check(`Năm học lạ '${bad.slice(0, 20)}' => invalid_input, không tạo tài khoản`, (await jy("YEARBAD", bad)).code === "invalid_input" && (await yearOf("YEARBAD")) === undefined);
}
const oldWeb = await jy("YEAROLD", undefined);
check("Web cũ (không gửi năm học) vẫn vào được, năm học = null", oldWeb.ok && (await yearOf("YEAROLD")) === null, oldWeb);
check("Gửi năm học rỗng / null => coi như chưa có, vẫn vào được", (await jy("YEAREMPTY", "")).ok && (await jy("YEARNULL", null)).ok && (await yearOf("YEAREMPTY")) === null);
const reYear = await jy("YEAR2", "4+");
check("Vào lại, đổi năm học => cập nhật năm mới, cùng tài khoản", reYear.ok && reYear.resumed && (await yearOf("YEAR2")) === "4+", reYear);
const reOld = await jy("YEAR3", undefined);
check("Vào lại bằng web cũ (không gửi năm) => GIỮ năm học đã có", reOld.ok && reOld.resumed && (await yearOf("YEAR3")) === "3", await yearOf("YEAR3"));
check("Năm học lạ khi vào lại => từ chối, năm cũ không đổi", (await jy("YEAR1", "9")).code === "invalid_input" && (await yearOf("YEAR1")) === "1");
if (ROOM) check("Sai mã phòng vẫn bị chặn (kể cả có năm học)", (await jy("YEARX", "1", { p_room_code: ROOM === "0000" ? "1111" : "0000" })).code === "wrong_room_code");

// ---------------------------------------------------------------------------
section("Lobby");
check("Reset game", (await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" })).ok === true);

const j1 = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Chơi A", p_school: "FPT", p_contact: "0912 345 678" });
check("Vào phòng thành công", j1.ok && j1.token && j1.resumed === false, j1);
const j1b = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Chơi A", p_school: "FPT", p_contact: "0912.345.678" });
check("Nhập lại cùng SĐT (khác định dạng) => cùng token, resumed", j1b.token === j1.token && j1b.resumed === true, j1b);
check(
  "Thiếu tên bị từ chối",
  (await rpc("join_game", { p_room_code: ROOM, p_name: "  ", p_school: "FPT", p_contact: "123456" })).code === "invalid_input",
);
const j2 = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Chơi B", p_school: "Swinburne", p_contact: "SWS001", p_study_year: "3" });
const j3 = await rpc("join_game", { p_room_code: ROOM, p_name: "Người Chơi C", p_school: "Greenwich", p_contact: "GW777" });
const T1 = j1.token, T2 = j2.token, T3 = j3.token;


check("Token sai bị từ chối", (await state(randomUUID())).code === "invalid_token");
check("Chưa bắt đầu: không lấy được đề", (await rpc("get_content", { p_token: T1 })).code === "not_started");
check("Chưa bắt đầu: không nộp được", (await submit(T1, A.stage1.errors[0], "tap")).code === "not_started");

// ---------------------------------------------------------------------------
section("Bắt đầu (đếm ngược 2 giây)");
const st = await rpc("start_game", { p_key: KEY, p_countdown_sec: 2 });
check("start_game ok, trạng thái running", st.ok && st.game.status === "running", st);
const startedAt = st.game.started_at;
const st2 = await rpc("start_game", { p_key: KEY, p_countdown_sec: 2 });
check("Bấm Bắt đầu lần 2 không đổi started_at", st2.game.started_at === startedAt, st2);

const content = await rpc("get_content", { p_token: T1 });
check("Trong lúc đếm ngược đã lấy được đề", content.ok === true, content.code);
const cjson = JSON.stringify(content);
check(
  "Đề không chứa đáp án",
  !/"(isError|answer|correct|reason)"/.test(cjson) && !cjson.includes('"tap"'),
);
check("Đếm ngược chưa xong: chưa nộp được", (await submit(T1, A.stage1.errors[0], "tap")).code === "not_started");

const s0 = await state(T1);
const waitMs = Date.parse(startedAt) - Date.parse(s0.server_now) + 150;
await sleep(Math.max(0, waitMs));

// ---------------------------------------------------------------------------
section("Game 1 – Soi lỗi Profile");
let r = await submit(T1, A.stage1.decoys[0], "tap");
check("Chạm vào chỗ không lỗi => sai, +1 lần sai", r.status === "wrong" && r.wrong_count === 1, r);
r = await submit(T1, "blank", "tap");
check("Chạm vùng trống => sai", r.status === "wrong" && r.wrong_count === 2, r);
r = await submit(T1, A.stage2[0].id, A.stage2[0].answer);
check("Nộp thẻ Game 2 khi đang Game 1 => wrong_stage, không phạt", r.code === "wrong_stage", r);

const ridWrong = randomUUID();
r = await submit(T1, A.stage1.decoys[1], "tap", ridWrong);
const r2 = await submit(T1, A.stage1.decoys[1], "tap", ridWrong);
check("Gửi lại cùng request_id => cùng kết quả, không phạt 2 lần", JSON.stringify(r) === JSON.stringify(r2), [r, r2]);
check("Số lần sai = 3", (await state(T1)).player.wrong_count === 3);
check("Game 1: 3 lần sai × 20s = 60s phạt (gửi lại không cộng thêm)", r.penalty_ms === 60000 && (await state(T1)).player.penalty_ms === 60000, r);

r = await submit(T1, A.stage1.errors[0], "tap");
check("Chạm đúng lỗi => correct", r.status === "correct" && r.correct_count === 1, r);
r = await submit(T1, A.stage1.errors[0], "tap");
check("Chạm lại lỗi đã tìm => already_solved, không phạt", r.status === "already_solved" && r.wrong_count === 3, r);

for (const id of A.stage1.errors.slice(1)) r = await submit(T1, id, "tap");
check("Xong 10 lỗi => sang Game 2", r.stage_completed === true && r.stage === 2, r);

// ---------------------------------------------------------------------------
section("Game 2 – Lọc thông tin");
r = await submit(T1, A.stage2[0].id, A.stage2[0].wrong);
check("Bỏ sai rổ => sai", r.status === "wrong" && r.wrong_count === 4, r);
check("Game 2: sai +20s => tổng 80s", r.penalty_ms === 80000, r);
r = await submit(T1, A.stage1.errors[0], "tap");
check("Nộp lại Game 1 khi đang Game 2 => wrong_stage", r.code === "wrong_stage", r);
r = await submit(T1, "khong-ton-tai", "chuan");
check("Thẻ không tồn tại => invalid_item, không phạt", r.code === "invalid_item", r);
for (const c of A.stage2) r = await submit(T1, c.id, c.answer);
check("Xong 20 thẻ => sang Game 3", r.stage_completed === true && r.stage === 3, r);

// Người chơi B làm dở để kiểm tra xếp hạng
for (const id of A.stage1.errors) await submit(T2, id, "tap");
await submit(T2, A.stage2[0].id, A.stage2[0].answer);

// ---------------------------------------------------------------------------
section("Game 3 – Xử lý tình huống");
r = await submit(T1, A.stage3[0].id, A.stage3[0].wrongs[0]);
check("Chọn phương án chưa tối ưu => sai", r.status === "wrong" && r.wrong_count === 5, r);
check("Game 3: sai +40s => tổng 120s", r.penalty_ms === 120000, r);
for (const s of A.stage3) r = await submit(T1, s.id, s.answer);
check("Xong 5 tình huống => về đích", r.finished === true && r.stage === 4 && r.finish_ms > 0, r);
check("Phạt = 4 × 20s (Game 1–2) + 1 × 40s (Game 3) = 120s", r.penalty_ms === 120000, r);
r = await submit(T1, A.stage3[0].id, A.stage3[0].answer);
check("Đã về đích thì không nộp nữa", r.code === "finished", r);

const sT1 = await state(T1);
check("get_my_state khôi phục đúng: stage 4, 35 ý, 5 lần sai, phạt 120s", sT1.player.stage === 4 && sT1.player.correct_count === 35 && sT1.player.wrong_count === 5 && sT1.player.penalty_ms === 120000 && sT1.solved.length === 35, sT1.player);

// ---------------------------------------------------------------------------
section("Màn hình Host");
const d = await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 });
check("Dashboard ok", d.ok === true, d.code);
check("Tổng 3 người chơi", d.total_players === 3, d.total_players);
check("Theo trường đúng", d.by_school.FPT === 1 && d.by_school.Swinburne === 1 && d.by_school.Greenwich === 1, d.by_school);
check("Theo chặng: 1 về đích, 1 ở Game 2, 1 ở Game 1", d.by_stage["4"] === 1 && d.by_stage["2"] === 1 && d.by_stage["1"] === 1, d.by_stage);
check("Top 1 là người đã về đích", d.top[0].name === "Người Chơi A" && d.top[0].finished === true, d.top[0]);
check("Top 2 là người làm nhiều ý hơn", d.top[1].name === "Người Chơi B", d.top[1]);
check("rank_ms = thời gian + phạt (4 × 20s + 1 × 40s)", d.top[0].rank_ms === d.top[0].elapsed_ms + 120000 && d.top[0].penalty_ms === 120000, d.top[0]);
const kinds = d.events.map((e) => e.kind + (e.stage ?? ""));
check("Feed có các mốc sang chặng và về đích", kinds.includes("stage2") && kinds.includes("stage3") && kinds.includes("finish"), kinds);
const lastId = d.events.at(-1).id;
const d2 = await rpc("get_host_dashboard", { p_key: KEY, p_since_event: lastId });
check("Poll tiếp chỉ trả sự kiện mới (không trùng)", d2.events.length === 0, d2.events);

// ---------------------------------------------------------------------------
section("Kết thúc");
const e = await rpc("end_game", { p_key: KEY });
check("end_game ok", e.ok && e.game.status === "ended", e);
check("Sau khi kết thúc: không nộp được", (await submit(T2, A.stage2[1].id, A.stage2[1].answer)).code === "ended");
check("Sau khi kết thúc: không vào phòng được", (await rpc("join_game", { p_room_code: ROOM, p_name: "D", p_school: "FPT", p_contact: "999999" })).code === "ended");
const fr = await rpc("get_final_results", { p_key: KEY });
check("Kết quả cuối có đủ 3 người, đúng thứ tự", fr.results.length === 3 && fr.results.map((x) => x.name).join(",") === "Người Chơi A,Người Chơi B,Người Chơi C", fr.results.map((x) => x.name));
check("Kết quả cuối có SĐT/MSSV để BTC đối chiếu", fr.results[0].contact === "0912 345 678", fr.results[0].contact);
check(
  "Kết quả cuối có năm học (B = '3', A vào không gửi năm = null), vẫn đủ cột xếp hạng",
  fr.results[1].study_year === "3" && fr.results[0].study_year === null && fr.results.every((x, i) => x.rank === i + 1 && x.player_id && "rank_ms" in x && "penalty_ms" in x),
  fr.results.map((x) => [x.name, x.study_year]),
);

// Dọn dẹp
await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });

console.log(`\n${passed} đạt, ${failed} lỗi`);
process.exit(failed ? 1 : 0);
