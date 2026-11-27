// Test đầu-cuối: 1 người chơi thật trên iPhone giả lập (WebKit) chơi trọn luồng với server thật
// (DB cục bộ: npm run db:up). Kiểm tra:
//   vào phòng → phòng chờ → Host bấm Bắt đầu → đếm ngược → Game 1 (chạm trượt dòng + vùng trống)
//   → Game 2 (sai 1 lần, có vuốt) → F5 giữa chừng → Game 3 (sai 1 lần) → về đích
//   → số lần sai / phạt trên màn hình khớp DB → người chơi thứ 2 chưa xong thấy "HẾT GIỜ" khi Host kết thúc.
// CẢNH BÁO: gọi reset_game. Chỉ chạy trên DB cục bộ.
//
// Chạy: npm run test:e2e

import { webkit } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { rpc, loadHostKey, REST_URL } from "../loadtest/client.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5181;
// E2E_BASE_URL=https://… => test trang đã deploy (frontend thật + Supabase thật qua BNPN_REST_URL)
const REMOTE = process.env.E2E_BASE_URL?.replace(/\/$/, "");
const BASE = REMOTE || `http://127.0.0.1:${PORT}`;
const KEY = loadHostKey();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOM = (await rpc("get_room_code", { p_key: KEY })).room_code ?? "";

if (!REST_URL.includes("127.0.0.1") && !REST_URL.includes("localhost") && process.env.E2E_ALLOW_REMOTE_RESET !== "1") {
  console.error("✗ Test này gọi reset_game — chỉ chạy trên DB cục bộ.");
  process.exit(1);
}

// Đáp án lấy từ seed (chỉ dùng trong test)
const read = (f) => JSON.parse(readFileSync(join(root, "seed", f), "utf8"));
const segs = read("game1-cv.json").sections.flatMap((s) => s.segments);
const cards = read("game2-cards.json").cards;
const scenarios = read("game3-scenarios.json").scenarios;

let passed = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${!ok && detail ? `  (${detail})` : ""}`);
};

// ---------------------------------------------------------------------------
const vite = REMOTE ? null : spawn(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"), "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: root,
  env: { ...process.env, VITE_REST_URL: REST_URL },
  stdio: "ignore",
});
for (let i = 0; !REMOTE && i < 60; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

const browser = await webkit.launch();
const iphone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, locale: "vi-VN" };

async function joinAs(ctx, name, school, contact, year = "Năm 2") {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(`Không lỗi JS (${name})`, false, e.message));
  await page.goto(`${BASE}/play`);
  await page.getByPlaceholder("••••").fill(ROOM);
  await page.getByPlaceholder("Nguyễn Văn A").fill(name);
  await page.getByRole("button", { name: school, exact: true }).click();
  await page.getByPlaceholder("0912 345 678").fill(contact);
  // Chưa chọn năm học => chưa vào được (bắt buộc)
  check(`Chưa chọn năm học → nút "Vào phòng" còn khóa (${name})`, await page.getByRole("button", { name: "Vào phòng" }).isDisabled());
  await page.getByRole("button", { name: year, exact: true }).click();
  await page.getByRole("button", { name: "Vào phòng" }).click();
  return page;
}

/** Năm học server đã lưu cho 1 SĐT/MSSV (qua list_players, cần host key) */
async function storedYear(contact) {
  const r = await rpc("list_players", { p_key: KEY });
  return r.players.find((p) => p.contact === contact)?.study_year;
}

const progress = (page) => page.locator("header").getByText(/^\d+\/35$/).innerText();
async function waitProgress(page, n) {
  await page.locator("header").getByText(new RegExp(`^${n}/35$`)).waitFor({ timeout: 10000 });
}
async function waitWrong(page, n) {
  await page.locator("header").getByText(new RegExp(`^Sai ${n}\\b`)).waitFor({ timeout: 10000 });
}

let page;
try {
  console.log(`Test đầu-cuối trên ${REST_URL}\n`);
  await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });

  const ctxA = await browser.newContext(iphone);
  const ctxB = await browser.newContext(iphone);

  // ---- Vào phòng --------------------------------------------------------------
  console.log("Vào phòng");
  // Không có vé (sai mã phòng) → không vào được
  {
    const wrong = ROOM === "0000" ? "1111" : "0000";
    const p0 = await ctxA.newPage();
    await p0.goto(`${BASE}/play`);
    await p0.getByPlaceholder("••••").fill(wrong);
    await p0.getByPlaceholder("Nguyễn Văn A").fill("Không Có Vé");
    await p0.getByRole("button", { name: "FPT", exact: true }).click();
    await p0.getByRole("button", { name: "Năm 1", exact: true }).click();
    await p0.getByPlaceholder("0912 345 678").fill("NOVE0001");
    await p0.getByRole("button", { name: "Vào phòng" }).click();
    await p0.getByText("Mã phòng chưa đúng. Hỏi lại quầy check-in nhé.").waitFor({ timeout: 10000 });
    check("Sai mã phòng → báo lỗi, KHÔNG vào được", (await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 })).total_players === 0);
    await p0.close();
  }

  // Cố ý gõ SAI tên lần đầu
  page = await joinAs(ctxA, "E2E Người Choi Sai", "FPT", "E2E0001", "Năm 1");
  await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
  check("Phòng chờ hiện đủ thông tin đã nhập (tên + SĐT/MSSV) để tự kiểm tra", (await page.locator("main").innerText()).includes("E2E0001"));
  check("Server lưu đúng năm học đã chọn (Năm 1 → '1')", (await storedYear("E2E0001")) === "1", await storedYear("E2E0001"));

  // Nhập sai → Thoát phòng để sửa
  await page.getByRole("button", { name: "Nhập sai thông tin? Thoát phòng để sửa" }).click();
  await page.getByRole("button", { name: "Ở lại" }).click();
  check("Bấm 'Ở lại' → vẫn ở phòng chờ (có bước xác nhận, không thoát nhầm)", await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").isVisible());
  await page.getByRole("button", { name: "Nhập sai thông tin? Thoát phòng để sửa" }).click();
  await page.getByRole("button", { name: "Thoát phòng" }).click();
  await page.getByRole("button", { name: "Vào phòng" }).waitFor({ timeout: 10000 });
  const nameInput = page.getByPlaceholder("Nguyễn Văn A");
  check(
    "Thoát phòng → về form, thông tin cũ được ĐIỀN SẴN",
    (await nameInput.inputValue()) === "E2E Người Choi Sai" && (await page.getByPlaceholder("0912 345 678").inputValue()) === "E2E0001",
  );
  const afterExit = await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 });
  check("Thoát phòng → tài khoản bị xóa trên server (0 người)", afterExit.total_players === 0, afterExit.total_players);

  check(
    "Thoát phòng → năm học cũ cũng được CHỌN SẴN",
    (await page.getByRole("button", { name: "Năm 1", exact: true }).getAttribute("aria-pressed")) === "true",
  );

  // Sửa tên + đổi năm học (chọn nhầm năm) rồi vào lại
  await nameInput.fill("E2E Người Chơi");
  await page.getByRole("button", { name: "Năm 4 trở lên", exact: true }).click();
  check(
    "Chỉ 1 năm học được chọn tại 1 thời điểm",
    (await page.locator('fieldset:has(legend:text("năm mấy")) button[aria-pressed="true"]').count()) === 1,
  );
  await page.getByRole("button", { name: "Vào phòng" }).click();
  await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
  check("Sửa tên rồi vào lại → phòng chờ với tên đúng", await page.getByRole("heading", { name: "E2E Người Chơi" }).isVisible());
  check("Đổi năm học → server lưu năm mới ('4+')", (await storedYear("E2E0001")) === "4+", await storedYear("E2E0001"));
  const afterFix = await rpc("get_host_dashboard", { p_key: KEY, p_since_event: 0 });
  check("Chỉ có 1 tài khoản (không thành 2), tên đúng", afterFix.total_players === 1 && afterFix.joined?.[0]?.name === "E2E Người Chơi", afterFix.joined);

  // Đóng hẳn trang rồi mở lại trên CÙNG máy → về đúng tài khoản cũ
  await page.close();
  page = await ctxA.newPage();
  await page.goto(`${BASE}/play`);
  await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
  check("Đóng trang rồi mở lại trên cùng máy → vào thẳng tài khoản cũ, không phải nhập", await page.getByRole("heading", { name: "E2E Người Chơi" }).isVisible());
  const pageB = await joinAs(ctxB, "E2E Người Chơi B", "Greenwich", "E2E0002");
  await pageB.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });

  await page.reload();
  await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
  check("F5 ở phòng chờ → vẫn ở phòng chờ (không phải nhập lại)", true);

  // Mascot dừng animation khi cuộn khuất màn hình, chạy lại khi hiện ra (IntersectionObserver qua ref callback)
  {
    await page.setViewportSize({ width: 390, height: 420 });
    const mascot = page.locator(".mascot").first();
    await mascot.waitFor({ timeout: 10000 });
    const state = () => mascot.evaluate((el) => el.style.animationPlayState);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(400);
    const atTop = await state();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(400);
    const scrolledAway = await state();
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(400);
    const back = await state();
    check("Mascot: hiện → chạy, cuộn khuất → dừng, hiện lại → chạy", atTop === "running" && scrolledAway === "paused" && back === "running", `${atTop} / ${scrolledAway} / ${back}`);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // ---- Bắt đầu ----------------------------------------------------------------
  console.log("Bắt đầu");
  await rpc("start_game", { p_key: KEY, p_countdown_sec: 4 });
  await page.getByText("Chuẩn bị…").waitFor({ timeout: 6000 });
  check("Host bấm Bắt đầu → điện thoại thấy đếm ngược (poll 2s)", true);
  await page.getByText("Soi lỗi Profile").first().waitFor({ timeout: 10000 });
  check("Hết đếm ngược → vào Game 1", true);

  // ---- Game 1 -----------------------------------------------------------------
  console.log("Game 1 – Soi lỗi Profile");
  const decoy = segs.find((s) => !s.isError);
  await page.getByRole("button", { name: decoy.text.replace(/^\[|\]$/g, ""), exact: true }).click(); // ảnh hiển thị không có dấu []
  await waitWrong(page, 1);
  check("Chạm dòng không có lỗi → Sai 1 · +20s", (await page.locator("header").innerText()).includes("+20s"));
  check("Hiện câu khích lệ kèm +20s", await page.getByRole("status").filter({ hasText: "+20s" }).isVisible());

  const paper = page.locator("article");
  const box = await paper.boundingBox();
  await page.mouse.click(box.x + box.width - 6, box.y + 6); // góc trên phải: lề trống của tờ CV
  await waitWrong(page, 2);
  check("Chạm vùng trống trên Profile → Sai 2", true);

  let n = 0;
  for (const seg of segs.filter((s) => s.isError)) {
    await page.getByRole("button", { name: seg.text.replace(/^\[|\]$/g, ""), exact: true }).click(); // ảnh hiển thị không có dấu []
    await waitProgress(page, ++n);
  }
  check("Chạm đủ 10 lỗi → 10/35", (await progress(page)) === "10/35");

  // ---- Game 2 -----------------------------------------------------------------
  console.log("Game 2 – Lọc thông tin");
  await page.getByText("Lọc thông tin").first().waitFor({ timeout: 10000 });
  check("Tự sang Game 2", true);

  // Màn hình nối 2 chữ cuối bằng khoảng trắng không ngắt dòng (chống chữ mồ côi) => chuẩn hóa trước khi so
  const cardText = async () => (await page.locator("[role=group] p.font-bold").innerText()).replace(/ /g, " ");
  const answerOf = (text) => cards.find((c) => c.text === text);

  // Thẻ đầu: cố ý chọn sai
  let first = answerOf(await cardText());
  await page.getByRole("button", { name: first.answer === "chuan" ? "← Nhiễu" : "Chuẩn →" }).click();
  await waitWrong(page, 3);
  check("Chọn sai rổ → Sai 3, thẻ vẫn giữ nguyên", (await cardText()) === first.text);

  // Thẻ kế: dùng thao tác VUỐT
  const card = answerOf(await cardText());
  const cb = await page.locator("[role=group]").boundingBox();
  const cx = cb.x + cb.width / 2;
  const cy = cb.y + cb.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + (card.answer === "chuan" ? 160 : -160), cy, { steps: 8 });
  await page.mouse.up();
  await waitProgress(page, ++n);
  check(`Vuốt ${card.answer === "chuan" ? "phải → Chuẩn" : "trái → Nhiễu"} được chấm đúng`, true);

  // F5 giữa Game 2
  await page.reload();
  await page.getByText("Lọc thông tin").first().waitFor({ timeout: 10000 });
  check("F5 giữa Game 2 → quay lại đúng Game 2, giữ tiến độ", (await progress(page)) === `${n}/35`);

  for (let i = 0; i < 25 && n < 30; i++) {
    const c = answerOf(await cardText());
    await page.getByRole("button", { name: c.answer === "chuan" ? "Chuẩn →" : "← Nhiễu" }).click();
    await waitProgress(page, ++n);
  }
  check("Xong 20 thẻ → 30/35", (await progress(page)) === "30/35");

  // ---- Game 3 -----------------------------------------------------------------
  console.log("Game 3 – Xử lý tình huống");
  await page.getByText("Xử lý tình huống").first().waitFor({ timeout: 10000 });
  check("Tự sang Game 3", true);
  const options = page.locator("section[aria-label='Chọn câu trả lời'] button");

  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i];
    try {
      await page.getByText(sc.messages[0]).waitFor({ timeout: 10000 });
    } catch (e) {
      await page.screenshot({ path: join(root, "tests", "e2e-fail.png"), fullPage: true });
      console.log("    [debug] đang chờ tình huống", i + 1, "· nội dung trang:", (await page.locator("body").innerText()).slice(0, 400).replace(/\n+/g, " | "));
      throw e;
    }
    if (i === 0) {
      const wrong = sc.options.find((o) => !o.correct);
      await options.filter({ hasText: wrong.text }).click();
      await waitWrong(page, 4);
      check("Chọn phương án chưa tối ưu → Sai 4, phương án đó bị mờ", await options.filter({ hasText: wrong.text }).isDisabled());
      check("Game 3: câu khích lệ kèm +40s (phạt Game 3)", await page.getByRole("status").filter({ hasText: "+40s" }).isVisible());
      check("Thanh trên: Sai 4 · +100s (3 × 20s + 40s)", (await page.locator("header").first().innerText()).includes("+100s"), await page.locator("header").first().innerText());
    }
    await options.filter({ hasText: sc.options.find((o) => o.correct).text }).click();
    n++;
    // Câu cuối: app chuyển thẳng sang màn hình VỀ ĐÍCH (không còn thanh tiến độ)
    if (i < scenarios.length - 1) await waitProgress(page, n);
  }

  // ---- Về đích ----------------------------------------------------------------
  await page.getByRole("heading", { name: "VỀ ĐÍCH!", exact: true }).waitFor({ timeout: 10000 });
  check("Đủ 35 ý → màn hình VỀ ĐÍCH", true);
  const finishedText = await page.locator("main").innerText();
  check("Hiện phạt 4 lần sai = +100s (3 × 20s + 1 × 40s)", finishedText.includes("4 lần sai") && finishedText.includes("+100s"), finishedText.slice(0, 200));

  const fin = await rpc("get_final_results", { p_key: KEY });
  const me = fin.results.find((r) => r.name === "E2E Người Chơi");
  check("DB: 35 ý đúng, 4 lần sai, đã về đích", me?.correct_count === 35 && me?.wrong_count === 4 && me?.finished, JSON.stringify(me));
  const shown = finishedText.match(/Tổng thời gian xếp hạng\s*(\d\d:\d\d)/)?.[1];
  const dbTotal = me ? Math.floor(me.rank_ms / 1000) : -1;
  const shownSec = shown ? Number(shown.slice(0, 2)) * 60 + Number(shown.slice(3)) : -2;
  check("Tổng thời gian trên máy khớp CHÍNH XÁC với DB", shownSec === dbTotal, `máy ${shown} · DB ${dbTotal}s`);
  // Sau F5 (lấy lại từ server) vẫn phải đúng y như vậy
  await page.reload();
  await page.getByRole("heading", { name: "VỀ ĐÍCH!", exact: true }).waitFor({ timeout: 10000 });
  const shownAfter = (await page.locator("main").innerText()).match(/Tổng thời gian xếp hạng\s*(\d\d:\d\d)/)?.[1];
  check("Sau F5: thời gian về đích vẫn khớp chính xác", shownAfter === shown, `trước ${shown} · sau F5 ${shownAfter}`);

  // ---- Host kết thúc: người chơi B chưa xong thấy HẾT GIỜ ----------------------
  console.log("Kết thúc");
  await rpc("end_game", { p_key: KEY });
  await pageB.getByRole("heading", { name: "HẾT GIỜ!", exact: true }).waitFor({ timeout: 20000 });
  check("Host kết thúc → người chưa về đích thấy HẾT GIỜ (≤ 15s)", true);
  await page.reload();
  await page.getByRole("heading", { name: "VỀ ĐÍCH!", exact: true }).waitFor({ timeout: 10000 });
  check("Người đã về đích vẫn thấy kết quả của mình sau khi kết thúc", true);

  // ---- Reset sau diễn tập: máy quay về màn hình vào phòng ----------------------
  await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
  await page.reload();
  await page.getByRole("button", { name: "Vào phòng" }).waitFor({ timeout: 10000 });
  check("BTC reset sau diễn tập → điện thoại tự quay về màn hình vào phòng", true);
} catch (e) {
  check("Luồng chơi chạy hết không bị kẹt", false, e.message.split("\n")[0]);
  if (page) {
    await page.screenshot({ path: join(root, "tests", "e2e-fail.png"), fullPage: true }).catch(() => {});
    console.log("    [debug] nội dung trang:", (await page.locator("body").innerText().catch(() => "")).slice(0, 500).replace(/\n+/g, " | "));
  }
} finally {
  await browser.close();
  vite?.kill();
}

console.log(`\n${passed} đạt, ${failed} lỗi`);
process.exit(failed ? 1 : 0);
