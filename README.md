# BNPN – ĐO ĐỎ "ĐỌ" NHÁP

Web game chung kết Unitour *Bản Nháp Phác Nghề*.

- Luật game: [docs/RULES.md](docs/RULES.md)
- Kế hoạch & kiến trúc: [docs/PLAN.md](docs/PLAN.md)
- Đặc tả gốc: [resources/requirements/](resources/requirements/)

## Cấu trúc

```
src/                   Frontend (Vite + React 19 + TypeScript 7 + Tailwind 4)
  app/                 Router: /play (điện thoại), /host (LED), /control (dự phòng)
  features/play/       Màn hình người chơi: phase.ts (chọn màn hình từ trạng thái server),
                       screens/ (vào phòng, phòng chờ, đếm ngược, về đích), games/ (3 chặng)
  features/host/       Màn hình Host chiếu LED
  features/control/    Trang điều khiển dự phòng
  lib/api/             rpc.ts (fetch + gửi lại có backoff/jitter), game.ts (các RPC), types.ts
  lib/                 clock.ts (giờ server), shuffle.ts (xáo theo token), serialQueue.ts
                       (1 request nộp bài/máy), usePolling.ts (poll nối tiếp), storage.ts
  shared/components/   Thành phần dùng chung
  styles/index.css     Màu + font theo bộ nhận diện
public/fonts, brand/   Font (đủ dấu tiếng Việt) và logo
seed/                  Đề thi (JSON). Sửa đề ở đây.
supabase/migrations/   Schema + RPC (chạy trên Supabase).
supabase/seed.sql      SINH TỰ ĐỘNG từ seed/*.json – không sửa tay.
scripts/               build-seed (sinh seed.sql), db-local (DB giả lập bằng Docker).
tests/functional.mjs   Test chức năng toàn bộ RPC.
loadtest/              Test tải (giả lập người chơi + màn hình Host).
dev/                   Docker compose: Postgres + PostgREST giả lập Supabase.
```

## Frontend

```bash
npm run dev          # http://localhost:5173 (mở được từ điện thoại cùng Wi-Fi)
npm run typecheck    # TypeScript 7
npm test             # unit test (vitest)
npm run test:devices # giao diện trên 11 thiết bị (WebKit + Chromium)
npm run test:e2e     # 1 người chơi chơi trọn luồng trên DB cục bộ (cần npm run db:up)
npm run test:e2e:host # màn hình Host + /control: bắt đầu, theo dõi, kết thúc, công bố Top 3, CSV, reset
npm run build        # bản build tĩnh trong dist/
```

### Thiết bị hỗ trợ

| Nền tảng | Tối thiểu |
|---|---|
| iPhone / iPad (Safari, cả trình duyệt trong Zalo, Messenger, Facebook trên iOS) | iOS 15 (từ iPhone 6s trở lên) |
| Android (Chrome, WebView trong Zalo / Messenger) | Chrome 90 |
| Samsung Internet | 15 |
| Máy tính / màn LED | Chrome, Edge, Firefox bản gần đây; 1280px tới 4K |

`npm run test:devices` chạy giao diện trên **WebKit** (lõi Safari) và **Chromium** (lõi Android/Zalo) ở 11 kích cỡ, từ iPhone SE 320px tới màn LED 4K. Mỗi lần chạy kiểm tra:
- không tràn ngang;
- không lỗi JavaScript;
- font tải được;
- dark mode của máy không làm đổi màu;
- chữ trên LED co giãn theo màn hình.

Ảnh chụp lưu ở `tests/screens/`.

Quy ước khi viết giao diện:
- `min-h-screen-safe` thay cho `min-h-dvh` (có dự phòng cho iOS cũ);
- `px-safe` / `py-safe` để chừa tai thỏ;
- `touch-game` cho vùng chơi (chặn bôi đen chữ và menu nhấn giữ);
- `uuidv4()` thay cho `crypto.randomUUID()`;
- không dùng `AbortSignal.any` / `AbortSignal.timeout`.

Cần file `.env` có URL + publishable key (xem `.env.example`). Xem trước bằng dữ liệu giả (không gọi server):
- `/play?preview=lobby|countdown|game1|game2|game3|finished|ended`
- `/host?preview=lobby|countdown|running|ended`

Khi deploy, nếu máy chiếu mở trang bằng địa chỉ khác link người chơi, đặt `VITE_PUBLIC_PLAY_URL` (link in trên QR).

## Chạy DB cục bộ (cần Docker Desktop đang bật)

```bash
npm run db:up        # bật Postgres + PostgREST, dựng schema + seed
npm run test:db      # test chức năng
npm run loadtest -- --players 150 --profile realistic --chaos 0.05
npm run db:reset     # dựng lại DB từ đầu (sau khi sửa migration hoặc đề)
npm run db:down      # tắt
```

Host key (mật khẩu màn hình Host) được sinh tự động và lưu ở `.host-key.local`.
Muốn đặt key riêng: `HOST_KEY=... npm run seed:build`.

### Profile test tải

| Profile | Thời gian nghĩ giữa 2 lần bấm | Ý nghĩa |
|---|---|---|
| `realistic` | 1–6 giây | Giống người chơi thật |
| `stress` | 100–400 ms | Gấp nhiều lần tải thật |
| `spam` | 0–20 ms | Ai cũng bấm liên tục, mức tệ nhất có thể |

`--chaos 0.05`: 5% request bị giả lập mất phản hồi rồi gửi lại, để kiểm tra chống chấm trùng.

### Kiểm chứng chéo bằng k6 (chạy qua Docker, không cần cài k6)

```bash
npm run loadtest:k6 -- --target local    --players 200 --profile stress    --chaos 0.05
npm run loadtest:k6 -- --target supabase --players 150 --profile realistic --chaos 0.05
```

Kịch bản k6 ([loadtest/k6/game.js](loadtest/k6/game.js)) viết độc lập với `loadtest/run.mjs`. Mỗi người chơi ảo tự đối chiếu số đúng/sai với DB, và k6 báo **không đạt** nếu có lỗi HTTP thật, dữ liệu lệch, thiếu người về đích, hoặc p95 `submit_answer` ≥ 800ms.

> ⚠️ `test:db` và `loadtest` gọi `reset_game`, tức là **xóa sạch người chơi**. Không chạy khi đang thi thật.

## CI/CD (GitHub Actions + Vercel)

File: [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml).

| Job | Khi nào | Làm gì |
|---|---|---|
| `quality` | Mọi PR / push | Typecheck, unit test, kiểm tra đề (đủ 35 đáp án, không lộ đáp án), build |
| `database` | Sau `quality` | Postgres + PostgREST thật (Docker): test chức năng RPC, E2E người chơi, E2E Host + `/control`, test tải 120 người |
| `devices` | Sau `quality` | Giao diện 11 thiết bị (WebKit + Chromium); ảnh chụp lưu ở mục Artifacts |
| `deploy-preview` | PR (sau `quality`) | Deploy bản xem trước lên Vercel, comment link vào PR |
| `deploy-production` | Push `main`, **chỉ khi cả 3 job test đạt** | Deploy production. Chặn nếu bản build thiếu URL Supabase. Sau deploy kiểm tra lại các trang + font |

`vercel.json` tắt tự deploy theo Git của Vercel, nên **chỉ GitHub Actions được deploy** (bản lỗi không thể lên production).

### Cài đặt một lần

1. **Vercel**
   - Tạo project từ repo này (Framework: Vite).
   - Vào **Settings → Environment Variables**, thêm cho cả **Production** và **Preview**:
     - `VITE_SUPABASE_URL` = `https://<project>.supabase.co`
     - `VITE_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_…` (**không** dùng secret key)
     - `VITE_PUBLIC_PLAY_URL` = link production + `/play` (link in trên QR). Chỉ cần cho Production.
2. **Vercel token:** vào **Account Settings → Tokens**, tạo token.
3. **Org ID + Project ID:** vào **Project Settings → General** (hoặc chạy `npx vercel link` → file `.vercel/project.json`).
4. **GitHub:** vào **repo → Settings → Secrets and variables → Actions**, thêm `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
5. (Khuyên dùng) **GitHub → Settings → Branches**: bảo vệ `main`, bắt buộc 3 job `quality`, `database`, `devices` đạt mới được merge.
6. (Tuỳ chọn) **GitHub → Settings → Environments → production**: thêm người duyệt để mỗi lần deploy production phải bấm duyệt.

Chưa thêm secret thì 2 job deploy tự bỏ qua (cảnh báo vàng), các job test vẫn chạy bình thường.

> ⚠️ Bản xem trước (Preview) dùng chung Supabase nếu đặt cùng biến môi trường. Đừng bấm **Reset** trên bản xem trước khi đang có dữ liệu thật.

> ⚠️ **Repo phải để Private**: thư mục `seed/` chứa **đáp án**. Khi thay đề chính thức mà repo công khai thì lộ đề.

## Đổi câu khen / câu khích lệ (không ảnh hưởng người chơi)

1. Sửa `seed/messages.json`.
2. Chạy `npm run seed:build`.
3. Dán **nội dung** file `supabase/update_messages.sql` vào SQL Editor của Supabase rồi Run.
   - File này chỉ thay câu chữ, không đụng đáp án, không xóa người chơi; chạy lại bao nhiêu lần cũng được.
   - Điện thoại sẽ nhận câu mới ở lượt tải đề tiếp theo.

## Đưa lên Supabase

1. Tạo project (region Singapore).
2. Vào **SQL Editor**, chạy lần lượt từng file trong `supabase/migrations/` theo thứ tự tên file (`…001_init`, `…002_hardening`, `…003_lobby_names`, `…004_max_players`, `…005_leave_game`, `…006_kick_player`, `…007_room_code`).
3. Chạy `npm run seed:build`, rồi dán nội dung `supabase/seed.sql` vào SQL Editor và chạy.
4. Test trên project thật:
   ```bash
   BNPN_REST_URL=https://<project>.supabase.co/rest/v1 \
   BNPN_ANON_KEY=<anon key> \
   npm run test:db
   # rồi chạy loadtest với cùng biến môi trường
   ```
