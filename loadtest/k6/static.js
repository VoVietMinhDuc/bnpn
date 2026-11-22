// Test tải TRANG (Vercel CDN): N điện thoại mở /play CÙNG LÚC (lúc MC nói "quét QR").
// Mỗi điện thoại tải song song đủ những gì trình duyệt cần cho màn vào phòng:
// HTML, JS (file chính + các phần tải sau), CSS, font, logo, mascot.
//
// Chạy (Docker, không cần cài k6):
//   docker run --rm -i -v "<thư mục bnpn>:/work" -e BASE=https://… -e PHONES=90 grafana/k6:1.3.0 run /work/loadtest/k6/static.js

import http from "k6/http";
import { check } from "k6";
import { Trend, Counter } from "k6/metrics";

const BASE = (__ENV.BASE || "").replace(/\/$/, "");
const PHONES = Number(__ENV.PHONES || 90);
if (!BASE) throw new Error("Thiếu BASE (vd. https://ban-nhap-phac-nghe.vercel.app)");

const pageLoad = new Trend("page_full_load_ms", true);
const bytes = new Counter("page_bytes");

export const options = {
  summaryTrendStats: ["p(50)", "p(95)", "p(99)", "max", "count"],
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate==0"],
    page_full_load_ms: ["p(95)<3000"],
  },
  scenarios: {
    qr_rush: { executor: "per-vu-iterations", vus: PHONES, iterations: 1, maxDuration: "2m" },
  },
};

/** Tìm danh sách file giống như trình duyệt sẽ tải (chạy 1 lần trước khi test). */
export function setup() {
  const html = http.get(`${BASE}/play`).body;
  const main = html.match(/\/assets\/index-[^"]+\.js/)[0];
  const css = html.match(/\/assets\/index-[^"]+\.css/)[0];
  const mainJs = http.get(`${BASE}${main}`).body;
  const chunks = [...new Set(mainJs.match(/[A-Za-z]+-[A-Za-z0-9_-]{8}\.js/g) || [])]
    .filter((c) => !c.startsWith("index-") && !/^(Host|Control|useHost)/.test(c)) // điện thoại không tải phần của Host
    .map((c) => `/assets/${c}`);
  const assets = [main, css, ...chunks, "/fonts/grandstander.woff2", "/fonts/akina.woff2", "/fonts/purenotes.woff2", "/brand/logo-white.png", "/brand/logo-blue.png", "/mascot/wave.webp"];
  console.log(`Mỗi điện thoại tải: /play + ${assets.length} file: ${assets.join(", ")}`);
  return { assets };
}

export default function (data) {
  const t0 = Date.now();
  const page = http.get(`${BASE}/play`, { tags: { kind: "html" } });
  // Trình duyệt tải song song các file => http.batch
  const res = http.batch(data.assets.map((a) => ["GET", `${BASE}${a}`, null, { tags: { kind: a.split("/")[1] } }]));
  pageLoad.add(Date.now() - t0);
  const all = [page, ...res];
  for (const r of all) bytes.add(r.body ? r.body.length : 0);
  check(all, { "mọi file trả 200": (rs) => rs.every((r) => r.status === 200) });
}
