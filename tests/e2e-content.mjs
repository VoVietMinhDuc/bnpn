// Test "trường hợp xấu nhất" với NỘI DUNG THẬT (seed/*.json) trên điện thoại nhỏ nhất.
// (devices.mjs chỉ dùng dữ liệu xem trước; test này chơi trọn ván bằng đề thật với server thật.)
// Mỗi thiết bị: vào phòng → Host bắt đầu → chơi hết 35 ý, kiểm tra:
//   - Bố cục: không tràn ngang, không chữ nào bị cắt (mọi dòng Profile, mọi thẻ, mọi phương án).
//   - Spam: chạm HẾT các dòng không lỗi + vùng trống, chọn sai HẾT các phương án sai của mọi tình huống,
//     bấm dồn dập cùng 1 nút → server chỉ chấm 1 lần, không kẹt, không lỗi JS.
//   - Phạt: số lần sai và "+Ns" trên máy khớp DB, mỗi lần sai đúng 20s, tổng thời gian xếp hạng khớp DB.
// CẢNH BÁO: gọi reset_game. Chỉ chạy trên DB cục bộ (npm run db:up).
//
// Chạy: npm run test:e2e:content

import { webkit, chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { rpc, loadHostKey, REST_URL } from "../loadtest/client.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5183;
const BASE = `http://127.0.0.1:${PORT}`;
const KEY = loadHostKey();
// Phạt mỗi lần sai theo game (giây) – khớp private.penalty_ms_for_stage (migration 009)
const PENALTY_S = { 1: 20, 2: 20, 3: 40 };
const shotDir = join(root, "tests", "screens-content");
mkdirSync(shotDir, { recursive: true });

if (!REST_URL.includes("127.0.0.1") && !REST_URL.includes("localhost")) {
  console.error("✗ Test này gọi reset_game — chỉ chạy trên DB cục bộ.");
  process.exit(1);
}

const read = (f) => JSON.parse(readFileSync(join(root, "seed", f), "utf8"));
const segs = read("game1-cv.json").sections.flatMap((s) => s.segments);
const cards = read("game2-cards.json").cards;
const scenarios = read("game3-scenarios.json").scenarios;
const shown = (t) => t.replace(/^\[|\]$/g, ""); // ảnh hiển thị không có dấu []
const norm = (t) => t.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

let passed = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${!ok && detail ? `  (${String(detail).slice(0, 300)})` : ""}`);
};

// ---- Kiểm tra dữ liệu đề trước khi chơi -------------------------------------------
console.log("Đề thi");
{
  const texts = segs.map((s) => norm(shown(s.text)));
  check("Game 1: không có 2 dòng trùng chữ (chạm dòng nào ra đúng dòng đó)", new Set(texts).size === texts.length);
  check("Game 1: chỉ dòng ảnh mới bắt đầu bằng '['", segs.filter((s) => s.text.startsWith("[")).every((s) => s.id === "cv-photo"));
  const ct = cards.map((c) => norm(c.text));
  check("Game 2: 20 thẻ không trùng chữ", new Set(ct).size === 20);
  for (const sc of scenarios) {
    const ot = sc.options.map((o) => norm(o.text));
    const contained = ot.some((a, i) => ot.some((b, j) => i !== j && b.includes(a)));
    check(`Game 3 ${sc.id}: 4 phương án khác nhau, không phương án nào nằm gọn trong phương án khác`, new Set(ot).size === 4 && !contained);
  }
  const visible = JSON.stringify([segs.map((s) => s.text), cards.map((c) => c.text), scenarios.map((s) => [s.messages, s.options.map((o) => o.text)])]);
  check("Không còn chữ 'CV' trong nội dung người chơi thấy", !/\bCV\b/.test(visible));
}

// ---- Server web ---------------------------------------------------------------------
const vite = spawn(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"), "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: root,
  env: { ...process.env, VITE_REST_URL: REST_URL },
  stdio: "ignore",
});
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

const DEVICES = [
  { name: "iPhone-SE-1-320", engine: webkit, ctx: { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "vi-VN" } },
  { name: "Galaxy-A-360", engine: chromium, ctx: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: "vi-VN" } },
];

const ROOM = (await rpc("get_room_code", { p_key: KEY })).room_code ?? "";

/** Phần tử (theo selector) bị cắt chữ / tràn khỏi màn hình. */
async function clipped(page, selector) {
  return page.evaluate((sel) => {
    const out = [];
    const vw = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      const cut = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      const off = r.left < -1 || r.right > vw + 1;
      if (cut || off) out.push(`${(el.textContent || "").trim().slice(0, 40)} [${cut ? "cắt chữ" : ""}${off ? " ra ngoài màn" : ""}]`);
    }
    return out;
  }, selector);
}
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const header = (page) => page.locator("header").innerText();

async function waitWrong(page, n) {
  await page.locator("header").getByText(new RegExp(`^Sai ${n}\\b`)).waitFor({ timeout: 10000 });
}
async function waitProgress(page, n) {
  await page.locator("header").getByText(new RegExp(`^${n}/35$`)).waitFor({ timeout: 10000 });
}

for (const dev of DEVICES) {
  console.log(`\n=== ${dev.name} ===`);
  const browser = await dev.engine.launch();
  const ctx = await browser.newContext(dev.ctx);
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on("pageerror", (e) => jsErrors.push(e.message));
  const name = `Content ${dev.name}`;
  let wrong = 0;
  let pen = 0; // tổng phạt dự kiến (giây), cộng theo game của từng lần sai
  let n = 0;
  try {
    await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
    await page.goto(`${BASE}/play`);
    await page.getByRole("heading", { name: 'ĐO ĐỎ "ĐỌ" NHÁP' }).waitFor({ timeout: 10000 });
    const titleOk = await page.locator('img[src="/brand/title.webp"]').evaluate((img) => img.complete && img.naturalWidth === 1000);
    check("Màn vào phòng: ảnh tiêu đề tải được, có tên cuộc thi cho trình đọc màn hình", titleOk);
    check("Màn vào phòng: không tràn ngang", await noHScroll(page));
    await page.screenshot({ path: join(shotDir, `${dev.name}__join.png`) });

    await page.getByPlaceholder("••••").fill(ROOM);
    await page.getByPlaceholder("Nguyễn Văn A").fill(name);
    await page.getByRole("button", { name: "FPT", exact: true }).click();
    // Nhãn dài nhất: không được tràn / bị cắt trên máy 320px
    const longYear = page.getByRole("button", { name: "Năm 4 trở lên", exact: true });
    await longYear.click();
    const fits = await longYear.evaluate((b) => b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight + 1);
    check("Nút 'Năm 4 trở lên' hiện đủ chữ, không bị cắt", fits);
    check("Form có năm học: không tràn ngang", await noHScroll(page));
    await page.getByPlaceholder("0912 345 678").fill(`CT${dev.ctx.viewport.width}`);
    await page.getByRole("button", { name: "Vào phòng" }).click();
    await page.getByText("Đã vào phòng! Chờ MC bắt đầu nhé…").waitFor({ timeout: 10000 });
    const lobby = await page.locator("main").innerText();
    check("Phòng chờ: luật ghi phạt 20 giây (Game 3: 40 giây), tên chặng 'Soi lỗi Profile'", lobby.includes("cộng thêm 20 giây") && lobby.includes("Game 3: 40 giây") && lobby.includes("Soi lỗi Profile"), lobby.slice(0, 400));
    check("Phòng chờ: không tràn ngang", await noHScroll(page));

    await rpc("start_game", { p_key: KEY, p_countdown_sec: 3 });
    // Chờ đúng tờ Profile (phòng chờ cũng có chữ "Soi lỗi Profile" trong phần luật chơi)
    await page.locator("article [data-seg]").first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(300); // ảnh / font ổn định trước khi đo

    // ---- Game 1 -------------------------------------------------------------------
    console.log("Game 1 – Soi lỗi Profile");
    check("Game 1: không tràn ngang", await noHScroll(page));
    const cutG1 = await clipped(page, "article [data-seg]");
    check(`Game 1: ${segs.length} dòng hiển thị trọn, không bị cắt`, cutG1.length === 0 && (await page.locator("article [data-seg]").count()) === segs.length, cutG1.join(" | "));
    await page.screenshot({ path: join(shotDir, `${dev.name}__game1.png`), fullPage: true });

    // Spam: chạm HẾT các dòng không lỗi
    for (const s of segs.filter((x) => !x.isError)) {
      await page.getByRole("button", { name: shown(s.text), exact: true }).click();
      await waitWrong(page, ++wrong);
      pen += PENALTY_S[1];
    }
    check(`Spam: chạm hết ${wrong} dòng không lỗi → Sai ${wrong} · +${pen}s (20s mỗi lần)`, (await header(page)).includes(`+${pen}s`), await header(page));
    // Chạm vùng trống trên tờ Profile
    // Chạm lề trống DƯỚI CÙNG giữa tờ Profile (Playwright tự cuộn tới). Không dùng góc trên: khi trang
    // đang cuộn, góc trên có thể nằm dưới thanh tiêu đề dính (sticky) => cú chạm rơi vào thanh tiêu đề.
    const box = await page.locator("article").boundingBox();
    await page.locator("article").click({ position: { x: box.width / 2, y: box.height - 6 } });
    await waitWrong(page, ++wrong);
    pen += PENALTY_S[1];
    check("Chạm vùng trống → cũng tính sai", true);

    for (const s of segs.filter((x) => x.isError)) {
      const btn = page.getByRole("button", { name: shown(s.text), exact: true });
      await btn.click();
      await waitProgress(page, ++n);
      if (n === 1) {
        // Bấm lại dòng đã tìm ra: không tính thêm gì
        await btn.click();
        await page.waitForTimeout(600);
        check("Bấm lại lỗi đã tìm ra → không tăng điểm, không bị phạt", (await header(page)).includes(`Sai ${wrong}`) && (await header(page)).includes("1/35"), await header(page));
      }
    }

    // ---- Game 2 -------------------------------------------------------------------
    console.log("Game 2 – Lọc thông tin");
    await page.getByText("Lọc thông tin").first().waitFor({ timeout: 10000 });
    const cardText = async () => norm(await page.locator("[role=group] p.font-bold").innerText());
    const cutCards = [];
    const sideScroll = [];
    let longest = { len: 0 };
    // Thẻ trượt về giữa (transition 0.25s) sau mỗi lần chọn: chờ đứng yên rồi mới đo bố cục
    const settled = () =>
      page.waitForFunction(() => {
        const el = document.querySelector("[role=group]");
        const t = el && getComputedStyle(el).transform;
        return t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)";
      }, null, { timeout: 5000 });
    const seen = [];
    for (let i = 0; i < 20; i++) {
      await settled();
      const t = await cardText();
      const c = cards.find((x) => norm(x.text) === t);
      if (!c) throw new Error(`Thẻ lạ: ${t}`);
      seen.push(c.id);
      cutCards.push(...(await clipped(page, "[role=group], [role=group] p")));
      if (!(await noHScroll(page))) cutCards.push(`tràn ngang: ${t.slice(0, 30)}`);
      if (t.length > longest.len) {
        longest = { len: t.length };
        await page.screenshot({ path: join(shotDir, `${dev.name}__game2-the-dai-nhat.png`) });
      }
      const right = c.answer === "chuan" ? "Chuẩn →" : "← Nhiễu";
      const wrongBtn = c.answer === "chuan" ? "← Nhiễu" : "Chuẩn →";
      if (i === 0) {
        // Ngón tay chạm dồn dập 5 lần vào nút sai, KHÔNG chờ (chạm thẳng tọa độ như người thật).
        // Nút khóa trong lúc chờ chấm => phần lớn cú chạm bị bỏ qua; cú nào lọt sau khi chấm xong
        // là lần chọn hợp lệ. Bất biến: không kẹt, thẻ giữ nguyên, số sai trên máy == DB (kiểm ở cuối).
        const bb = await page.getByRole("button", { name: wrongBtn }).boundingBox();
        for (let k = 0; k < 5; k++) await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await waitWrong(page, wrong + 1);
        await page.waitForTimeout(1200);
        const got = Number((await header(page)).match(/Sai (\d+)/)?.[1] ?? -1);
        check("Chạm dồn dập 5 lần vào nút sai → không kẹt, phần lớn cú chạm bị chặn", got >= wrong + 1 && got <= wrong + 3, `${got - wrong} lần bị tính`);
        pen += (got - wrong) * PENALTY_S[2];
        wrong = got;
        check(`Game 2: thanh trên khớp tổng phạt +${pen}s`, (await header(page)).includes(`+${pen}s`), await header(page));
        check("Thẻ vẫn giữ nguyên sau khi chọn sai", (await cardText()) === t);
      }
      if (i === 1) {
        // Vuốt GIỮ ngón tay: kéo thẻ ra xa 200px (lố khỏi mép màn hình) → trang KHÔNG được rộng ra
        const g = await page.locator("[role=group]").boundingBox();
        const cx = g.x + g.width / 2;
        const cy = g.y + g.height / 2;
        const dir = c.answer === "chuan" ? 1 : -1;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx + dir * 200, cy, { steps: 10 });
        if (!(await noHScroll(page))) sideScroll.push("đang giữ thẻ kéo ra ngoài");
        await page.mouse.up();
      } else {
        await page.getByRole("button", { name: right }).click();
        if (!(await noHScroll(page))) sideScroll.push(`thẻ đang bay ra (${t.slice(0, 20)})`);
      }
      await waitProgress(page, ++n);
    }
    // Mọi máy cùng 1 thứ tự = đúng thứ tự file đề (test chạy 2 máy, 2 trình duyệt, 2 tài khoản khác nhau)
    check("Game 2: 20 thẻ hiện ĐÚNG thứ tự file đề (giống nhau trên mọi máy)", seen.join() === cards.map((x) => x.id).join(), seen.join());
    check("Game 2: mọi thẻ hiển thị trọn trên màn hình nhỏ (khi thẻ đứng yên)", cutCards.length === 0, cutCards.join(" | "));
    check("Game 2: vuốt / thẻ bay ra KHÔNG làm trang rộng ra (không lắc ngang trên iPhone)", sideScroll.length === 0, sideScroll.join(" | "));

    // ---- Game 3 -------------------------------------------------------------------
    console.log("Game 3 – Xử lý tình huống");
    await page.getByText("Xử lý tình huống").first().waitFor({ timeout: 10000 });
    const options = page.locator("section[aria-label='Chọn câu trả lời'] button");
    const cut3 = [];
    const pen3 = []; // lệch phạt ở Game 3 (nếu có)
    for (let i = 0; i < scenarios.length; i++) {
      const sc = scenarios[i];
      await page.getByText(sc.messages[0]).waitFor({ timeout: 10000 });
      if ((await options.count()) !== 4) cut3.push(`${sc.id}: không đủ 4 phương án`);
      cut3.push(...(await clipped(page, "main p, section[aria-label='Chọn câu trả lời'] button")));
      if (!(await noHScroll(page))) cut3.push(`${sc.id}: tràn ngang`);
      if (i === 0) await page.screenshot({ path: join(shotDir, `${dev.name}__game3.png`), fullPage: true });
      // Spam: chọn HẾT 3 phương án sai trước
      for (const o of sc.options.filter((x) => !x.correct)) {
        const b = options.filter({ hasText: o.text.slice(0, 60) });
        await b.click();
        await waitWrong(page, ++wrong);
        pen += PENALTY_S[3];
        if (!(await b.isDisabled())) cut3.push(`${sc.id}: phương án sai chưa bị mờ`);
        const h = await header(page);
        if (!h.includes(`+${pen}s`)) pen3.push(`${sc.id}: thanh trên "${h.replace(/\s+/g, " ")}" ≠ +${pen}s`);
      }
      if (i === 0) {
        const toast = await page.getByRole("status").innerText().catch(() => "");
        if (!toast.includes("+40s")) pen3.push(`câu khích lệ Game 3 không ghi +40s: "${toast}"`);
      }
      await options.filter({ hasText: sc.options.find((o) => o.correct).text.slice(0, 60) }).click();
      n++;
      if (i < scenarios.length - 1) await waitProgress(page, n);
    }
    check("Game 3: tin nhắn + 4 phương án hiển thị trọn, phương án sai bị mờ sau khi chọn", cut3.length === 0, cut3.join(" | "));
    check("Game 3: mỗi lần sai +40s, câu khích lệ ghi +40s, thanh trên khớp tổng", pen3.length === 0, pen3.join(" | "));

    // ---- Về đích ------------------------------------------------------------------
    await page.getByRole("heading", { name: "VỀ ĐÍCH!", exact: true }).waitFor({ timeout: 10000 });
    const fin = await page.locator("main").innerText();
    check(`Màn về đích: "${wrong} lần sai" = +${pen}s`, fin.includes(`${wrong} lần sai`) && fin.includes(`+${pen}s`), fin.slice(0, 200));
    const res = (await rpc("get_final_results", { p_key: KEY })).results.find((r) => r.name === name);
    check(`DB: 35 đúng, ${wrong} sai, phạt ${pen}s (Game 1–2: 20s, Game 3: 40s mỗi lần)`, res?.correct_count === 35 && res?.wrong_count === wrong && res?.penalty_ms === pen * 1000, JSON.stringify(res));
    check("DB: thời gian xếp hạng = thời gian về đích + phạt", res && res.rank_ms === res.elapsed_ms + res.penalty_ms, JSON.stringify(res));
    const shownTotal = fin.match(/Tổng thời gian xếp hạng\s*(\d\d:\d\d)/)?.[1];
    const sec = shownTotal ? Number(shownTotal.slice(0, 2)) * 60 + Number(shownTotal.slice(3)) : -1;
    check("Tổng thời gian trên máy khớp DB", res && sec === Math.floor(res.rank_ms / 1000), `máy ${shownTotal} · DB ${res && Math.floor(res.rank_ms / 1000)}s`);
    check("Màn về đích: không tràn ngang", await noHScroll(page));
    check("Không có lỗi JavaScript suốt ván", jsErrors.length === 0, jsErrors.join(" | "));
  } catch (e) {
    check(`${dev.name}: chơi hết ván không bị kẹt`, false, e.message.split("\n")[0]);
    await page.screenshot({ path: join(shotDir, `${dev.name}__LOI.png`), fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
  }
}

await rpc("reset_game", { p_key: KEY, p_confirm: "RESET" });
vite.kill();
console.log(`\n${passed} đạt, ${failed} lỗi · ảnh chụp: tests/screens-content/`);
process.exit(failed ? 1 : 0);
