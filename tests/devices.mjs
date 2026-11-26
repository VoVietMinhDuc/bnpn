// Kiểm tra hiển thị trên nhiều thiết bị bằng Playwright (WebKit = Safari/iPhone, Chromium = Android/Zalo).
// Chạy trên bản build (vite preview). Với mỗi thiết bị × mỗi màn hình:
//   - không tràn ngang (không có thanh cuộn ngang)
//   - không có lỗi JavaScript / console error
//   - font thương hiệu tải được
//   - nội dung chính nằm trọn trong màn hình theo chiều ngang
//   - chế độ tối của hệ điều hành không làm đổi màu nền
//   - (Host/LED) cỡ chữ co giãn theo màn hình
// Ảnh chụp lưu ở tests/screens/ để xem bằng mắt.
//
// Chạy: npm run test:devices

import { chromium, webkit } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4179;
// DEVICES_BASE_URL=https://… => test thẳng trang đã deploy (không build / không chạy server trên máy)
const REMOTE = process.env.DEVICES_BASE_URL?.replace(/\/$/, "");
const BASE = REMOTE || `http://127.0.0.1:${PORT}`;
const OUT = join(root, "tests", "screens");

const PHONE_SCREENS = ["join", "lobby", "countdown", "game1", "game2", "game3", "finished", "ended"];

// Kích cỡ CSS pixel thật của các máy phổ biến (kể cả máy nhỏ / cũ).
const DEVICES = [
  { name: "iPhone-SE-1-320", engine: "webkit", w: 320, h: 568, dpr: 2, mobile: true, pages: "phone" },
  { name: "iPhone-SE-375", engine: "webkit", w: 375, h: 667, dpr: 2, mobile: true, pages: "phone" },
  { name: "iPhone-15-393", engine: "webkit", w: 393, h: 852, dpr: 3, mobile: true, pages: "phone" },
  { name: "iPhone-Pro-Max-430", engine: "webkit", w: 430, h: 932, dpr: 3, mobile: true, pages: "phone" },
  { name: "Galaxy-A-360", engine: "chromium", w: 360, h: 780, dpr: 3, mobile: true, pages: "phone" },
  { name: "Pixel-412", engine: "chromium", w: 412, h: 915, dpr: 2.6, mobile: true, pages: "phone" },
  { name: "Phone-ngang-844x390", engine: "webkit", w: 844, h: 390, dpr: 3, mobile: true, pages: "phone" },
  { name: "iPad-768", engine: "webkit", w: 768, h: 1024, dpr: 2, mobile: true, pages: "phone" },
  { name: "Projector-1280", engine: "chromium", w: 1280, h: 720, dpr: 1, mobile: false, pages: "host" },
  { name: "Laptop-1366", engine: "chromium", w: 1366, h: 768, dpr: 1, mobile: false, pages: "all" },
  { name: "LED-1920", engine: "chromium", w: 1920, h: 1080, dpr: 1, mobile: false, pages: "host" },
  { name: "LED-4K", engine: "chromium", w: 3840, h: 2160, dpr: 1, mobile: false, pages: "host" },
  { name: "Projector-4x3-1024", engine: "chromium", w: 1024, h: 768, dpr: 1, mobile: false, pages: "host" },
  { name: "LED-ghep-1920x800", engine: "chromium", w: 1920, h: 800, dpr: 1, mobile: false, pages: "host" },
  { name: "LED-ghep-3840x1080", engine: "chromium", w: 3840, h: 1080, dpr: 1, mobile: false, pages: "host" },
];

function pagesFor(kind) {
  const phone = PHONE_SCREENS.map((s) => ({ id: `play-${s}`, path: s === "join" ? "/play" : `/play?preview=${s}` }));
  const host = [
    { id: "host-key", path: "/host" },
    ...["lobby", "countdown", "running", "ended"].map((p) => ({ id: `host-${p}`, path: `/host?preview=${p}`, led: true })),
  ];
  const control = { id: "control", path: "/control" };
  if (kind === "phone") return [...phone, control];
  if (kind === "host") return host;
  return [...phone, control, ...host];
}

async function startPreview() {
  const proc = spawn(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"), "preview", "--outDir", "dist-test", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
    cwd: root,
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return proc;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  proc.kill();
  throw new Error("vite preview không khởi động được (chạy bằng npm run test:devices để build dist-test trước)");
}

const results = [];
let flakyFontRetries = 0;
function record(device, page, check, ok, detail = "") {
  results.push({ device, page, check, ok, detail });
}

async function checkPage(browser, dev, pg, scheme = "light") {
  const ctx = await browser.newContext({
    viewport: { width: dev.w, height: dev.h },
    deviceScaleFactor: dev.dpr,
    isMobile: dev.engine === "chromium" ? dev.mobile : undefined,
    hasTouch: dev.mobile,
    colorScheme: scheme,
    locale: "vi-VN",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Ghi lại phản hồi của server cho file font (bằng chứng font thực sự tải được)
  const fontResponses = new Map();
  page.on("response", (r) => {
    const m = r.url().match(/\/fonts\/([^/?#]+)/);
    if (m) fontResponses.set(m[1], r.status());
  });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(BASE + pg.path, { waitUntil: "networkidle" });
  // Chờ trang thật hiện ra (code từng trang được tải riêng; trước đó chỉ là màn hình "Đang tải…").
  await page.waitForFunction(() => !document.querySelector("[data-suspense]") && document.querySelector("main"), null, { timeout: 15000 });
  // Yêu cầu tải rõ ràng rồi mới kiểm tra: document.fonts.ready có thể xong TRƯỚC khi WebKit kịp
  // bắt đầu tải font (gây kết quả chập chờn). fonts.load trả về danh sách rỗng nếu file lỗi/không tải được.
  await page.evaluate(() => Promise.all([document.fonts.load('16px "Grandstander"'), document.fonts.load('16px "Akina"')]));
  const waitFonts = () =>
    page
      .waitForFunction(
        () => {
          const ok = (family) => [...document.fonts].some((f) => f.family.replace(/"/g, "") === family && f.status === "loaded");
          return ok("Grandstander") && ok("Akina");
        },
        null,
        { timeout: 10000, polling: 100 },
      )
      .then(() => true)
      .catch(() => false);
  let fontsLoaded = await waitFonts();
  if (!fontsLoaded) {
    // WebKit trên Windows (Playwright) thỉnh thoảng không bắt đầu tải font khi máy đang bận
    // (chạy riêng 36 lần: 0 lỗi). Tải lại 1 lần: lỗi THẬT sẽ hỏng cả 2 lần nên vẫn bị bắt.
    flakyFontRetries++;
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("[data-suspense]") && document.querySelector("main"), null, { timeout: 15000 });
    await page.evaluate(() => Promise.all([document.fonts.load('16px "Grandstander"'), document.fonts.load('16px "Akina"')]));
    fontsLoaded = await waitFonts();
  }

  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const main = document.querySelector("main");
    const r = main?.getBoundingClientRect();
    return {
      scrollW: doc.scrollWidth,
      clientW: doc.clientWidth,
      mainLeft: r?.left ?? 0,
      mainRight: r?.right ?? 0,
      fontBody: document.fonts.check('16px "Grandstander"'),
      fontDisplay: document.fonts.check('16px "Akina"'),
      bg: getComputedStyle(document.body).backgroundColor,
      rootFont: parseFloat(getComputedStyle(doc).fontSize),
      scrollH: doc.scrollHeight,
      clientH: doc.clientHeight,
      h1: (() => {
        const h = document.querySelector("h1");
        return h ? parseFloat(getComputedStyle(h).fontSize) : 0;
      })(),
    };
  });

  const tag = `${pg.id}${scheme === "dark" ? " (hệ điều hành bật dark mode)" : ""}`;
  if (scheme === "light") {
    record(dev.name, tag, "Không tràn ngang", m.scrollW <= m.clientW + 1, `scrollWidth ${m.scrollW} / ${m.clientW}`);
    record(dev.name, tag, "Nội dung nằm trọn màn hình", m.mainLeft >= -1 && m.mainRight <= m.clientW + 1, `${m.mainLeft.toFixed(0)}..${m.mainRight.toFixed(0)}`);
    // Bắt lỗi kiểu đồng hồ "01:3" / "5" bị gãy dòng: các ô không được xuống dòng phải nằm trên 1 dòng
    const wrapped = await page.evaluate(() =>
      [...document.querySelectorAll(".whitespace-nowrap, [aria-label='Thời gian đã chơi']")]
        // Khối gồm nhiều dòng con (vd. "0/35" + "Sai 0") thì kiểm tra từng dòng con
        .flatMap((el) => (el.children.length ? [...el.children] : [el]))
        .filter((el) => {
          const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3;
          const padding = parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom);
          return el.getBoundingClientRect().height - padding > lh * 1.6;
        })
        .map((el) => el.textContent?.trim().slice(0, 20)),
    );
    record(dev.name, tag, "Đồng hồ / số liệu không bị gãy dòng", wrapped.length === 0, wrapped.join(" | "));

    // Chữ mồ côi: đoạn ≥ 2 dòng mà dòng cuối chỉ có ĐÚNG 1 chữ (vd. "… bạn đã dám" / "thử!")
    const orphans = await page.evaluate(() => {
      const out = [];
      const els = document.querySelectorAll("main h1, main h2, main h3, main p, main li, main dt, main dd, main button, main span, [role=status]");
      for (const el of els) {
        if ([...el.children].some((c) => getComputedStyle(c).display === "block")) continue; // chỉ xét đoạn chữ "lá"
        const nodes = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) if (walker.currentNode.textContent) nodes.push(walker.currentNode);
        // Danh sách vị trí từng ký tự không phải khoảng trắng THƯỜNG (U+00A0 nối 2 chữ thành 1 khối)
        const chars = [];
        for (const n of nodes) for (let i = 0; i < n.textContent.length; i++) chars.push({ n, i, ch: n.textContent[i] });
        const text = chars.map((c) => c.ch).join("").trimEnd();
        if (text.split(/[ \n\t]+/).filter(Boolean).length < 3) continue;
        const lastSpace = text.search(/[ \n\t](?=\S*$)/);
        if (lastSpace < 0) continue;
        const range = (a, b) => {
          const r = document.createRange();
          r.setStart(chars[a].n, chars[a].i);
          r.setEnd(chars[b].n, chars[b].i + 1);
          return r.getClientRects();
        };
        const lastRects = range(lastSpace + 1, text.length - 1);
        let prevEnd = lastSpace - 1;
        while (prevEnd > 0 && /\s/.test(text[prevEnd])) prevEnd--;
        const prevRects = range(prevEnd, prevEnd);
        if (!lastRects.length || !prevRects.length) continue;
        const lastTop = lastRects[lastRects.length - 1].top;
        const firstLastTop = lastRects[0].top;
        const prevTop = prevRects[0].top;
        // Khối chữ cuối nằm trọn trên 1 dòng riêng, khác dòng với chữ ngay trước nó
        if (Math.abs(lastTop - firstLastTop) < 2 && lastTop - prevTop > 4) out.push(text.slice(-30));
      }
      return out.slice(0, 3);
    });
    record(dev.name, tag, "Không có chữ mồ côi (1 chữ lẻ loi ở dòng cuối)", orphans.length === 0, orphans.join(" | "));
    // Lỗi thì thu bằng chứng: trạng thái font, có yêu cầu tải file font không, server trả gì
    const fontStatus = fontsLoaded
      ? ""
      : await page.evaluate(() => {
          const faces = [...document.fonts].map((f) => `${f.family.replace(/"/g, "")}=${f.status}`).join(", ");
          const res = performance
            .getEntriesByType("resource")
            .filter((e) => /\/fonts\/|\.css/.test(e.name))
            .map((e) => `${e.name.split("/").pop()}:${e.responseStatus ?? "?"}/${e.transferSize}B/${Math.round(e.duration)}ms`)
            .join(" ");
          return `${faces} · fonts.status=${document.fonts.status} · sheets=${document.styleSheets.length} · vis=${document.visibilityState} · tài nguyên: ${res || "KHÔNG có yêu cầu font nào"}`;
        });
    // WebKit trên Windows đôi khi báo từng FontFace "unloaded" dù file đã tải xong và
    // document.fonts.status = "loaded" (đã xác minh bằng log mạng). Khi đó dựa vào bằng chứng mạng:
    // server trả file font thành công + trình duyệt báo đã tải xong. Lỗi thật (thiếu file, sai đường dẫn)
    // vẫn bị bắt vì server sẽ trả 404 hoặc không có yêu cầu nào.
    const okStatus = (f) => [200, 304].includes(fontResponses.get(f));
    const networkOk = okStatus("akina.woff2") && okStatus("grandstander.woff2");
    const setLoaded = fontsLoaded ? true : await page.evaluate(() => document.fonts.status === "loaded");
    record(dev.name, tag, "Font thương hiệu tải được", fontsLoaded || (networkOk && setLoaded), fontStatus + (fontsLoaded ? "" : ` · mạng: ${JSON.stringify(Object.fromEntries(fontResponses))}`));
    record(dev.name, tag, "Không lỗi JavaScript", errors.length === 0, errors.slice(0, 2).join(" | "));
    if (pg.id.startsWith("host")) {
      // index.css: clamp(12px, min(1.15vw, 2.04vh), 56px) => theo chiều chật hơn
      const expected = Math.min(56, Math.max(12, Math.min(dev.w * 0.0115, dev.h * 0.0204)));
      record(dev.name, tag, "Chữ LED co giãn theo màn hình", Math.abs(m.rootFont - expected) < 1, `root ${m.rootFont}px, h1 ${m.h1}px`);
    }
    if (pg.led) {
      // Màn LED không cuộn được: mọi nội dung phải nằm trọn trong khung hình
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll("main *")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1);
          })
          .slice(0, 3)
          .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || "").trim().slice(0, 24)}" bottom=${Math.round(el.getBoundingClientRect().bottom)}`),
      );
      record(dev.name, tag, "Màn LED: không nội dung nào tràn khỏi khung hình", m.scrollH <= m.clientH + 1 && overflow.length === 0, `scrollH ${m.scrollH}/${m.clientH} ${overflow.join(" | ")}`);
    }
    if (pg.id === "host-lobby") {
      // Bức tường tên với 90 người (đúng giới hạn tối đa): vừa khung, người mới nhất luôn thấy được,
      // ai bị ẩn thì phải có ô "+N người khác" báo đúng số
      const wall = await page.evaluate(() => {
        const el = document.querySelector('[aria-label="Người đã vào phòng"]');
        if (!el) return null;
        const items = [...el.querySelectorAll("[data-name]")];
        const box = el.getBoundingClientRect();
        const visible = items.filter((li) => li.style.display !== "none" && li.getBoundingClientRect().bottom <= box.bottom + 1);
        const more = el.querySelector("[data-more]");
        const hidden = more && more.style.display !== "none" ? Number((more.textContent || "").match(/\d+/)?.[0] ?? -1) : 0;
        return { total: items.length, shown: visible.length, hidden, newest: visible.at(-1) === items.at(-1), fits: el.scrollHeight <= el.clientHeight + 1 };
      });
      record(
        dev.name,
        tag,
        "Bức tường 90 tên: vừa khung, người mới nhất thấy được, không ai bị ẩn mà không báo",
        !!wall && wall.total === 90 && wall.fits && wall.newest && wall.shown + wall.hidden === wall.total,
        JSON.stringify(wall),
      );
    }
    await page.screenshot({ path: join(OUT, `${dev.name}__${pg.id}.png`) });
  } else {
    record(dev.name, tag, "Màu nền giữ nguyên xanh thương hiệu", m.bg === "rgb(2, 85, 205)", m.bg);
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const preview = REMOTE ? null : await startPreview();
if (REMOTE) console.log(`Test trên trang đã deploy: ${REMOTE}`);
const ENGINES = { chromium, webkit };
let browser = null;
let browserRestarts = 0;

// Mỗi thiết bị dùng 1 tiến trình trình duyệt MỚI: chạy liền hơn 100 trang trên 1 tiến trình
// (WebKit/Chromium trên Windows) thỉnh thoảng làm tiến trình test sập. Đã kiểm chứng: mở lại
// cùng các trang 150 lần ở tiến trình mới không sập lần nào => là lỗi môi trường test, không phải app.
async function freshBrowser(engine) {
  try {
    await browser?.close();
  } catch {}
  browser = await ENGINES[engine].launch();
}

async function runPage(dev, pg, scheme) {
  try {
    await checkPage(browser, dev, pg, scheme);
  } catch (e) {
    if (!/crash|closed|Target/i.test(e.message)) throw e;
    // Trình duyệt test sập: mở tiến trình mới và thử lại trang này 1 lần (in ra số lần, không giấu)
    browserRestarts++;
    console.log(`  (trình duyệt test sập ở ${dev.name} · ${pg.id}, mở lại và thử lại)`);
    await freshBrowser(dev.engine);
    await checkPage(browser, dev, pg, scheme);
  }
}

try {
  for (const dev of DEVICES) {
    await freshBrowser(dev.engine);
    for (const pg of pagesFor(dev.pages)) await runPage(dev, pg);
  }
  // Dark mode của hệ điều hành: kiểm tra trên 1 iPhone + 1 Android
  for (const dev of [DEVICES[2], DEVICES[4]]) {
    await freshBrowser(dev.engine);
    await runPage(dev, { id: "play-join", path: "/play" }, "dark");
  }
} finally {
  try {
    await browser?.close();
  } catch {}
  preview?.kill();
}
if (browserRestarts) console.log(`\n(Trình duyệt test phải mở lại ${browserRestarts} lần do sập)`);

// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
const byDevice = new Map();
for (const r of results) {
  const d = byDevice.get(r.device) ?? { ok: 0, fail: 0 };
  r.ok ? d.ok++ : d.fail++;
  byDevice.set(r.device, d);
}
console.log("Thiết bị                    đạt   lỗi");
for (const [d, s] of byDevice) console.log(`  ${d.padEnd(26)} ${String(s.ok).padStart(3)}   ${s.fail}`);
if (failed.length) {
  console.log("\nLỗi:");
  for (const f of failed.slice(0, 30)) console.log(`  ✗ ${f.device} · ${f.page} · ${f.check}  (${f.detail})`);
}
if (flakyFontRetries) console.log(`\n(Font: ${flakyFontRetries} lần phải tải lại trang do WebKit chập chờn)`);
console.log(`\n${results.length - failed.length}/${results.length} kiểm tra đạt · ảnh chụp: tests/screens/`);
process.exit(failed.length ? 1 : 0);
