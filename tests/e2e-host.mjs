// Test đầu-cuối màn hình Host (LED 1920) + trang /control (điện thoại), server thật cục bộ.
// Người chơi được giả lập qua RPC (luồng điện thoại đã có tests/e2e-play.mjs).
// CẢNH BÁO: gọi reset_game. Chỉ chạy trên DB cục bộ.
//
// Chạy: npm run test:e2e:host

import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { rpc, loadHostKey, loadAnswers, REST_URL } from "../loadtest/client.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5182;
// E2E_BASE_URL=https://… => test trang đã deploy (frontend thật + Supabase thật qua BNPN_REST_URL)
const REMOTE = process.env.E2E_BASE_URL?.replace(/\/$/, "");
const BASE = REMOTE || `http://127.0.0.1:${PORT}`;
const KEY = loadHostKey();
const ROOM = (await rpc("get_room_code", { p_key: KEY })).room_code ?? "";
const A = loadAnswers();

if (!REST_URL.includes("127.0.0.1") && !REST_URL.includes("localhost") && process.env.E2E_ALLOW_REMOTE_RESET !== "1") {
  console.error("✗ Test này gọi reset_game — chỉ chạy trên DB cục bộ.");
  process.exit(1);
}

let passed = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${!ok && detail ? `  (${detail})` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const submit = (token, item, choice) => rpc("submit_answer", { p_token: token, p_item_id: item, p_choice: choice, p_request_id: randomUUID() });
const status = async () => (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).game.status;

const vite = REMOTE ? null : spawn(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"), "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: root,
  env: { ...process.env, VITE_REST_URL: REST_URL },
  stdio: "ignore",
});
for (let i = 0; !REMOTE && i < 60; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {}
  await sleep(500);
}

const browser = await chromium.launch();
let host;
try {
  console.log(`Test màn hình Host trên ${REST_URL}\n`);
  await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });

  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
  host = await ctx.newPage();
  host.on("pageerror", (e) => check("Không lỗi JS trên màn hình Host", false, e.message));

  // ---- Host key ---------------------------------------------------------------
  console.log("Host key");
  await host.goto(`${BASE}/host`);
  await host.locator("input[type=password]").fill("sai-key");
  await host.getByRole("button", { name: "Vào" }).click();
  await host.getByText("Sai host key.").waitFor({ timeout: 10000 });
  check("Nhập sai host key → bị từ chối", true);
  await host.locator("input[type=password]").fill(KEY);
  await host.getByRole("button", { name: "Vào" }).click();
  await host.getByText("Quét QR để vào phòng").waitFor({ timeout: 10000 });
  check("Đúng host key → vào phòng chờ, có QR", await host.locator("svg title", { hasText: "Mã QR vào phòng" }).count() === 1);
  check("Chưa ai vào → nút BẮT ĐẦU bị khóa", await host.getByRole("button", { name: /BẮT ĐẦU/ }).isDisabled());

  // ---- Người chơi vào phòng -----------------------------------------------------
  console.log("Phòng chờ");
  const players = [
    ["Host E2E Một", "FPT", "HE2E001", "4+"],
    ["Host E2E Hai", "Greenwich", "HE2E002", "1"],
    ["Host E2E Ba", "Swinburne", "HE2E003", "2"],
  ];
  const tokens = [];
  for (const [n, s, c, y] of players) tokens.push((await rpc("join_game", { p_name: n, p_school: s, p_contact: c, p_room_code: ROOM, p_study_year: y })).token);
  await host.getByText("3", { exact: true }).first().waitFor({ timeout: 5000 });
  const lobbyText = await host.locator("main").innerText();
  check("LED cập nhật 3 người trong ≤ 5s (poll 1s)", lobbyText.includes("người đã vào phòng"));
  check("Hiện TÊN tất cả người đã vào", ["Host E2E Một", "Host E2E Hai", "Host E2E Ba"].every((n) => lobbyText.includes(n)), lobbyText.slice(0, 300));
  check("KHÔNG hiện số lượng theo trường", !/Greenwich|Swinburne|FPT/.test(lobbyText), lobbyText.slice(0, 300));
  const wall = host.getByRole("list", { name: "Người đã vào phòng" });
  check("Thứ tự vào phòng: người vào trước đứng trước", (await wall.locator("[data-name]").first().innerText()) === "Host E2E Một");

  // Bức tường tên (90 tên giả = đúng giới hạn) tự đo lại khi màn hình ĐỔI KÍCH THƯỚC lúc đang chạy
  // (ResizeObserver qua ref callback): màn ghép dài vẫn đủ 90; màn quá thấp thì ẩn người cũ nhất + "+N";
  // trở lại kích thước cũ thì y như ban đầu.
  {
    const pv = await ctx.newPage();
    await pv.setViewportSize({ width: 1920, height: 1080 });
    await pv.goto(`${BASE}/host?preview=lobby`);
    const w = pv.getByRole("list", { name: "Người đã vào phòng" });
    await w.waitFor({ timeout: 10000 });
    await pv.evaluate(() => document.fonts.ready);
    await sleep(300);
    const measure = () =>
      w.evaluate((el) => {
        const items = [...el.querySelectorAll("[data-name]")];
        const vis = items.filter((li) => li.style.display !== "none");
        const more = el.querySelector("[data-more]");
        return {
          font: el.style.fontSize,
          fits: el.scrollHeight <= el.clientHeight + 1,
          shown: vis.length,
          hidden: more && more.style.display !== "none" ? Number((more.textContent || "").match(/\d+/)?.[0] ?? -1) : 0,
          newest: vis.at(-1) === items.at(-1),
        };
      });
    const before = await measure();
    check("LED 1920x1080: đủ 90 tên, vừa khung, không ô +N", before.fits && before.shown === 90 && before.hidden === 0, JSON.stringify(before));
    await pv.setViewportSize({ width: 1920, height: 800 });
    await sleep(500);
    const wide = await measure();
    check("Đổi sang màn ghép dài 1920x800 → vẫn đủ 90 tên, chữ tự co", wide.fits && wide.shown === 90 && wide.font !== before.font, `${before.font} → ${wide.font}`);
    await pv.setViewportSize({ width: 1280, height: 400 });
    await sleep(500);
    const low = await measure();
    check(
      'Màn quá thấp 1280x400 → ẩn người vào sớm nhất, hiện "+N người khác" đúng số, người mới nhất vẫn thấy',
      low.fits && low.hidden > 0 && low.shown + low.hidden === 90 && low.newest,
      JSON.stringify(low),
    );
    await pv.setViewportSize({ width: 1920, height: 1080 });
    await sleep(500);
    const back = await measure();
    check("Trở lại 1920x1080 → y như ban đầu (đủ 90 tên, cùng cỡ chữ)", back.shown === 90 && back.hidden === 0 && back.font === before.font, `${before.font} / ${back.font}`);
    await pv.close();
  }

  // ---- Bắt đầu: bấm → popup xác nhận (Hủy thì không bắt đầu) ----------------------
  console.log("Bắt đầu");
  const startBtn = host.getByRole("button", { name: "BẮT ĐẦU" });
  const dlg = (page) => page.getByRole("dialog");
  // Màu nút (yêu cầu BTC): BẮT ĐẦU vàng (sun), KẾT THÚC đỏ thương hiệu (dodo) chữ trắng
  const SUN = "rgb(251, 240, 80)";
  const DODO = "rgb(238, 27, 34)";
  const WHITE = "rgb(255, 255, 255)";
  const colors = (loc) => loc.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }));
  check("LED: nút BẮT ĐẦU màu vàng", (await colors(startBtn)).bg === SUN, JSON.stringify(await colors(startBtn)));
  await startBtn.click();
  await dlg(host).getByText("Bắt đầu cuộc thi?").waitFor({ timeout: 3000 });
  check("Popup Bắt đầu: nút xác nhận màu vàng", (await colors(dlg(host).getByRole("button", { name: "Bắt đầu" }))).bg === SUN);
  await dlg(host).getByRole("button", { name: "Hủy" }).click();
  await sleep(500);
  await startBtn.click();
  await dlg(host).getByText("Bắt đầu cuộc thi?").waitFor({ timeout: 3000 });
  check("Bấm BẮT ĐẦU → hiện popup xác nhận (có số người trong phòng)", (await dlg(host).innerText()).includes("3 người"));
  await dlg(host).getByRole("button", { name: "Hủy" }).click();
  await sleep(800);
  check("Bấm Hủy → KHÔNG bắt đầu (chống bấm nhầm)", (await status()) === "lobby" && (await dlg(host).count()) === 0);
  await startBtn.click();
  await dlg(host).getByRole("button", { name: "Bắt đầu" }).click();
  await host.getByText("Chuẩn bị…").waitFor({ timeout: 5000 });
  check("Xác nhận → bắt đầu, LED đếm ngược", (await status()) === "running");
  await host.getByText("Bảng tạm – Top 10").waitFor({ timeout: 10000 });
  check("Hết đếm ngược → màn hình đang thi", true);
  {
    const c = await colors(host.getByRole("button", { name: "KẾT THÚC" }));
    check("LED: nút KẾT THÚC đỏ, chữ trắng", c.bg === DODO && c.fg === WHITE, JSON.stringify(c));
  }

  // ---- Người chơi ghi điểm ------------------------------------------------------
  console.log("Đang thi");
  const [t1, t2] = tokens;
  await submit(t1, A.stage1.decoys[0], "tap"); // 1 lần sai
  for (const id of A.stage1.errors) await submit(t1, id, "tap");
  for (const c of A.stage2) await submit(t1, c.id, c.answer);
  for (const s of A.stage3) await submit(t1, s.id, s.answer);
  for (const id of A.stage1.errors) await submit(t2, id, "tap");
  for (const c of A.stage2.slice(0, 2)) await submit(t2, c.id, c.answer);

  await host.getByText("vừa về đích!").waitFor({ timeout: 5000 });
  check("Diễn biến hiện 'vừa về đích!' trong ≤ 5s", true);
  const runText = await host.locator("main").innerText();
  check("Top 1 là người đã về đích, kèm phạt +20s", /1\s*\n?\s*Host E2E Một[\s\S]*\+20s/.test(runText), runText.slice(0, 300));
  // LED poll mỗi giây: chờ tới khi tiến độ người chơi thứ 2 kịp cập nhật
  const shows12 = await host.getByText("12/35").waitFor({ timeout: 5000 }).then(() => true, () => false);
  check("Người chưa về đích hiện số ý (12/35)", shows12);

  // ---- Kết thúc từ trang /control trên điện thoại ---------------------------------
  console.log("Trang điều khiển dự phòng (điện thoại)");
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const ctl = await phone.newPage();
  await ctl.goto(`${BASE}/control`);
  await ctl.locator("input[type=password]").fill(KEY);
  await ctl.getByRole("button", { name: "Vào" }).click();
  await ctl.getByText("Đang thi").waitFor({ timeout: 10000 });
  check("/control: thấy trạng thái Đang thi", (await ctl.locator("main").innerText()).includes("Người chơi"));
  check("/control: nút BẮT ĐẦU bị khóa khi đang thi", await ctl.getByRole("button", { name: /BẮT ĐẦU/ }).isDisabled());
  // Đổi mã phòng bằng popup (kiểm tra báo lỗi khi gõ sai định dạng), rồi trả lại mã cũ
  await ctl.getByRole("button", { name: "Nhập mã khác…" }).click();
  const input = dlg(ctl).getByRole("textbox");
  await input.fill("ab");
  check("Popup nhập mã: gõ sai định dạng → báo lỗi, nút Tiếp tục bị khóa", (await dlg(ctl).innerText()).includes("4–8 chữ số") && (await dlg(ctl).getByRole("button", { name: "Tiếp tục" }).isDisabled()));
  await input.fill("7777");
  await dlg(ctl).getByRole("button", { name: "Tiếp tục" }).click();
  await dlg(ctl).getByText("Đổi mã phòng thành 7777?").waitFor({ timeout: 3000 });
  await dlg(ctl).getByRole("button", { name: "Đổi mã" }).click();
  await ctl.getByText("Đã đổi mã thành 7777").waitFor({ timeout: 5000 });
  check("Popup xác nhận → đổi mã thành công (7777)", (await rpc("get_room_code", { p_key: KEY })).room_code === "7777");
  await rpc("set_room_code", { p_key: KEY, p_code: ROOM }); // trả lại mã ban đầu

  {
    const s = await colors(ctl.getByRole("button", { name: /BẮT ĐẦU/ }));
    const e = await colors(ctl.getByRole("button", { name: "KẾT THÚC" }));
    check("/control: BẮT ĐẦU vàng · KẾT THÚC đỏ chữ trắng", s.bg === SUN && e.bg === DODO && e.fg === WHITE, JSON.stringify({ s, e }));
  }
  await ctl.getByRole("button", { name: "KẾT THÚC" }).click();
  await dlg(ctl).getByText("Kết thúc cuộc thi?").waitFor({ timeout: 3000 });
  {
    const c = await colors(dlg(ctl).getByRole("button", { name: "Kết thúc" }));
    check("Popup Kết thúc: nút xác nhận đỏ chữ trắng", c.bg === DODO && c.fg === WHITE, JSON.stringify(c));
  }
  await dlg(ctl).getByRole("button", { name: "Kết thúc" }).click();
  await ctl.getByText("Đã kết thúc.").waitFor({ timeout: 5000 });
  check("/control: bấm KẾT THÚC → popup → xác nhận → kết thúc", (await status()) === "ended");

  // ---- Công bố Top 3 trên LED ----------------------------------------------------
  console.log("Công bố kết quả");
  await host.getByText("KẾT QUẢ CHUNG CUỘC").waitFor({ timeout: 5000 });
  check("LED tự chuyển sang màn hình công bố", true);
  await host.getByRole("button", { name: /Lật hạng 3/ }).waitFor({ timeout: 5000 });
  check("Chưa lật: không lộ tên ai", !(await host.locator("main").innerText()).includes("Host E2E"));
  await host.keyboard.press("Space");
  await sleep(300);
  let t = await host.locator("main").innerText();
  check("Phím cách lần 1 → lộ hạng 3, chưa lộ hạng 1–2", t.includes("Host E2E Ba") && !t.includes("Host E2E Một") && !t.includes("Host E2E Hai"));
  await host.keyboard.press("Space");
  await host.keyboard.press("ArrowRight");
  await sleep(300);
  t = await host.locator("main").innerText();
  check("Lật đủ → hạng 1 là người về đích, hạng 2 là người làm nhiều ý hơn", t.includes("Host E2E Một") && t.includes("Host E2E Hai") && t.includes("12/35 ý"));

  const [dl] = await Promise.all([host.waitForEvent("download"), host.getByRole("button", { name: "Tải CSV kết quả" }).click()]);
  const csv = readFileSync(await dl.path(), "utf8");
  const lines = csv.replace(/^﻿/, "").split("\r\n");
  check("Tải CSV: có BOM, 1 dòng tiêu đề + 3 người", csv.startsWith("﻿") && lines.length === 4, `${lines.length} dòng`);
  check("CSV có cột 'Năm học' ngay sau 'Trường'", (lines[0] ?? "").startsWith("Hạng,Họ tên,Trường,Năm học,SĐT/MSSV,"), lines[0]);
  check("CSV dòng 1: Host E2E Một, Năm 4 trở lên, đủ 35 ý, 1 lần sai, có SĐT/MSSV", /^1,Host E2E Một,FPT,Năm 4 trở lên,HE2E001,Có,35,1,/.test(lines[1] ?? ""), lines[1]);

  await host.getByRole("button", { name: "Bảng đầy đủ" }).click();
  check("Bảng đầy đủ: đủ 3 người", (await host.locator("table tbody tr").count()) === 3);
  await host.keyboard.press("Escape");

  // ---- Reset (diễn tập) từ góc vận hành -------------------------------------------
  console.log("Reset sau diễn tập");
  await host.getByRole("button", { name: "Bảng điều khiển vận hành" }).click();
  // Mã phòng được tải sau khi mở bảng => chờ tới khi hiện
  const codeShown = await host
    .getByText(ROOM || "đang tắt", { exact: true })
    .waitFor({ timeout: 5000 })
    .then(() => true, () => false);
  check("Góc vận hành ⚙ hiện mã phòng cho người vận hành", codeShown);
  await host.getByRole("button", { name: "Reset (diễn tập)…" }).click();
  await dlg(host).getByText("Reset phòng?").waitFor({ timeout: 3000 });
  check("Popup mở → con trỏ tự vào ô nhập (autoFocus)", await dlg(host).getByRole("textbox").evaluate((el) => el === document.activeElement));
  await dlg(host).getByText("Reset phòng?").click(); // bấm chỗ trống trong popup (không phải nút / ô nhập)
  await host.keyboard.press("Escape");
  await sleep(300);
  check("Bấm chỗ trống trong popup rồi Esc → popup đóng, KHÔNG reset", (await dlg(host).count()) === 0 && (await status()) === "ended");
  await host.getByRole("button", { name: "Reset (diễn tập)…" }).click();
  await dlg(host).getByText("Reset phòng?").waitFor({ timeout: 3000 });
  check("Popup Reset: nút Reset bị khóa khi chưa gõ RESET", await dlg(host).getByRole("button", { name: "Reset" }).isDisabled());
  await dlg(host).getByRole("textbox").fill("reset"); // tự in hoa thành RESET
  await dlg(host).getByRole("button", { name: "Reset" }).click();
  await host.getByText("Quét QR để vào phòng").waitFor({ timeout: 5000 });
  check("Reset → LED quay về phòng chờ, 0 người", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 0);

  // ---- BTC xóa người chơi (trang /control) --------------------------------------
  console.log("BTC xóa người chơi khỏi phòng");
  const phone2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const pp = await phone2.newPage();
  await pp.goto(`${BASE}/play`);
  await pp.getByPlaceholder("••••").fill(ROOM);
  await pp.getByPlaceholder("Nguyễn Văn A").fill("Tên Bậy Bạ");
  await pp.getByRole("button", { name: "FPT", exact: true }).click();
  await pp.getByRole("button", { name: "Năm 3", exact: true }).click();
  await pp.getByPlaceholder("0912 345 678").fill("KICK777");
  await pp.getByRole("button", { name: "Vào phòng" }).click();
  await pp.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
  await host.getByText("Tên Bậy Bạ").waitFor({ timeout: 5000 });
  check("Tên bậy hiện trên LED", true);

  await ctl.reload();
  await ctl.getByPlaceholder("Tìm tên, trường, SĐT/MSSV…").fill("ten bay");
  const rows = ctl.getByRole("button", { name: /^Xóa / });
  await rows.first().waitFor({ timeout: 10000 });
  check("/control: tìm 'ten bay' (không dấu) ra đúng 1 người", (await rows.count()) === 1);
  const ctlRow = await ctl.locator("li", { hasText: "Tên Bậy Bạ" }).innerText();
  check("/control: dòng người chơi hiện năm học (FPT · Năm 3 · KICK777)", ctlRow.includes("FPT · Năm 3 · KICK777"), ctlRow);
  await ctl.getByRole("button", { name: "Xóa Tên Bậy Bạ" }).click();
  await ctl.getByRole("button", { name: "Hủy" }).click();
  check("Bấm Hủy → không xóa (có bước xác nhận)", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 1);
  await ctl.getByRole("button", { name: "Xóa Tên Bậy Bạ" }).click();
  await ctl.getByRole("button", { name: "Xóa khỏi phòng" }).click();
  await ctl.getByText('Đã xóa "Tên Bậy Bạ" khỏi phòng.').waitFor({ timeout: 5000 });
  check("/control: xác nhận xóa → báo đã xóa", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 0);

  await pp.getByText(/Bạn không còn trong phòng/).waitFor({ timeout: 8000 });
  check("Điện thoại người bị xóa: về form vào phòng KÈM thông báo (≤ 8s)", true);
  check("Form vẫn điền sẵn thông tin để vào lại", (await pp.getByPlaceholder("Nguyễn Văn A").inputValue()) === "Tên Bậy Bạ");
  await host.waitForFunction(() => !document.body.innerText.includes("Tên Bậy Bạ"), null, { timeout: 5000 });
  check("LED: tên bị xóa biến mất", true);
} catch (e) {
  check("Luồng Host chạy hết không bị kẹt", false, e.message.split("\n")[0]);
  if (host) await host.screenshot({ path: join(root, "tests", "e2e-fail.png") }).catch(() => {});
} finally {
  await browser.close();
  vite?.kill();
}

console.log(`\n${passed} đạt, ${failed} lỗi`);
process.exit(failed ? 1 : 0);
