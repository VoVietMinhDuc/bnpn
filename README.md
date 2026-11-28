<div align="center">

<img src="public/brand/logo-blue.png" alt="Bản Nháp Phác Nghề" height="72" />

# ĐO ĐỎ "ĐỌ" NHÁP

**Web game thi đấu thời gian thực cho chung kết Unitour _Bản Nháp Phác Nghề_**

~90 sinh viên · 3 chặng · 35 ý · xếp hạng theo thời gian về đích tính đến mili-giây

[Trang chính thức](https://bannhapphacnghe.com/) · [Bản đang chạy](https://ban-nhap-phac-nghe.vercel.app) · [Luật game](docs/RULES.md) · [Báo cáo kiểm thử](docs/TEST-REPORT.md)

![Node](https://img.shields.io/badge/node-22.x-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)

</div>

---

## Mục lục

1. [Giới thiệu](#1-giới-thiệu)
2. [Tính năng](#2-tính-năng)
3. [Kiến trúc](#3-kiến-trúc)
4. [Bắt đầu nhanh](#4-bắt-đầu-nhanh)
5. [Cơ sở dữ liệu](#5-cơ-sở-dữ-liệu)
6. [Kiểm thử](#6-kiểm-thử)
7. [CI/CD và triển khai](#7-cicd-và-triển-khai)
8. [Vận hành ngày thi](#8-vận-hành-ngày-thi)
9. [Cấu trúc thư mục](#9-cấu-trúc-thư-mục)
10. [Tài liệu liên quan](#10-tài-liệu-liên-quan)

---

## 1. Giới thiệu

Dự án phục vụ phần thi chung kết của Unitour _Bản Nháp Phác Nghề_ tại Swinburne. Khoảng 90 sinh viên có **Thẻ Bản Lĩnh** của 3 trường (Greenwich, FPT, Swinburne) thi cùng lúc trên điện thoại. Màn hình LED hiển thị phòng chờ, tiến độ trực tiếp và bảng xếp hạng.

Mỗi người chơi đi lần lượt qua 3 chặng, tổng cộng **35 ý**:

| Chặng | Nội dung | Quy mô | Thao tác |
|---|---|---|---|
| **Game 1** | Soi lỗi Profile | 10 lỗi | Chạm vào các điểm chưa chuẩn trên mẫu Profile |
| **Game 2** | Lọc thông tin | 20 thẻ | Phân loại từng thẻ vào đúng rổ (Chuẩn / Nhiễu) |
| **Game 3** | Xử lý tình huống | 5 câu | Giao diện chat với HR / sếp, chọn 1 trong 4 phương án |

Ai làm đúng đủ 35 ý nhanh nhất thì thắng. Chọn sai không bị reset, chỉ bị **cộng giây phạt** vào thời gian xếp hạng.

> Dự án chỉ phục vụ cuộc thi mô tả trong [`resources/requirements/`](resources/requirements/). Các quyết định đã chốt sau đó (phạt thay vì khóa, mã phòng, không đếm ngược…) được ghi ở [docs/RULES.md](docs/RULES.md) và **ghi đè** đặc tả gốc.

## 2. Tính năng

**Người chơi (`/play`, điện thoại)**
- Vào phòng bằng mã phòng, họ tên, trường, năm học, SĐT/MSSV. Tự khôi phục sau F5 hoặc rớt mạng.
- Mọi máy mở đề và chạy đồng hồ **cùng một thời điểm** theo giờ server.
- Chọn sai: rung nhẹ, câu khích lệ ngẫu nhiên, cộng giây phạt, được chọn lại ngay (không khóa thao tác).
- Thoát phòng để sửa thông tin trước khi MC bấm Bắt đầu.

**Màn hình LED (`/host`)**
- Phòng chờ có mã QR và bảng tên người đã vào.
- Đếm ngược xuất phát, tiến độ từng chặng, Top 10 và diễn biến trực tiếp.
- Công bố Top 3 lần lượt 3 → 2 → 1, bảng xếp hạng đầy đủ, xuất CSV.

**Điều khiển dự phòng (`/control`)**
- Bắt đầu / Kết thúc / Reset từ điện thoại của BTC.
- Xem, tìm (gõ không dấu cũng được) và xóa người chơi. Xem và đổi mã phòng.

**Độ tin cậy**
- Mỗi máy chỉ có tối đa 1 request nộp bài đang chờ. Gửi lại có backoff + jitter, chống chấm trùng bằng `request_id`.
- Đáp án **không bao giờ** gửi xuống client.
- Chạy ổn trên iOS 15+, Android Chrome 90+, trình duyệt trong Zalo / Messenger / Facebook, và màn LED từ 1280px tới 4K.

## 3. Kiến trúc

Dự án dùng Supabase theo hướng **HTTP-first**: mọi thao tác ghi đi qua RPC của Postgres, trạng thái được poll, **không dùng Realtime / Postgres Changes**. Lý do: đơn giản, dễ kiểm soát tải, và gói Free giới hạn Broadcast ở 100 tin/giây.

```mermaid
flowchart LR
    P["Điện thoại người chơi<br/>/play"] -- "join_game · get_my_state<br/>get_content · submit_answer" --> API
    H["Màn LED<br/>/host"] -- "get_host_dashboard (poll 1s)<br/>get_final_results" --> API
    C["Điều khiển<br/>/control"] -- "start_game · end_game<br/>list_players · kick_player" --> API
    API["PostgREST<br/>(Supabase, Singapore)"] --> DB[("Postgres<br/>RPC security definer<br/>RLS khóa mọi bảng")]
```

Các quyết định chính:

| Vấn đề | Cách xử lý |
|---|---|
| Danh tính người chơi | `join_game` trả về **token bí mật** lưu trong localStorage. Không dùng Supabase Auth vì giới hạn 30 lượt đăng nhập ẩn danh/giờ/IP, trong khi Wi-Fi hội trường khiến mọi điện thoại chung một IP. |
| Quyền Host | Host key (băm SHA-256 trên server), nhập một lần ở `/host` hoặc `/control`. |
| Bắt đầu đồng loạt | `start_game` đặt `started_at = now() + 5s`. Điện thoại poll nhẹ ở phòng chờ và tự mở đề đúng giờ server (đã bù độ lệch đồng hồ). |
| Kết thúc | Không có đồng hồ đếm ngược. 15 phút chỉ là thời lượng dự kiến, Host bấm **Kết thúc** thì mọi máy khóa và kết quả được chốt. |
| Đồng hồ chuẩn | `now()` của DB. Mọi mốc thời gian tính đến mili-giây trên server. |
| Chống chấm trùng | `submit_answer` idempotent theo `request_id`; khóa dòng chỉ trên dòng của chính người chơi. |
| Bảo mật đáp án | Trường `isError`, `answer`, `correct`, `reason` chỉ tồn tại trên server. |

Chi tiết RPC, thứ tự triển khai và lý do chọn kiến trúc: [docs/PLAN.md](docs/PLAN.md).

### Công nghệ

| Lớp | Công nghệ |
|---|---|
| Frontend | React 19, React Router 7, TypeScript 7, Vite 8, Tailwind CSS 4 |
| Backend | Supabase (Postgres + PostgREST), RPC `security definer`, gói Free, region Singapore |
| Kiểm thử | Vitest, Playwright (WebKit + Chromium), k6, script tải riêng |
| Hạ tầng | GitHub Actions, Vercel (deploy bằng CLI) |

## 4. Bắt đầu nhanh

### Yêu cầu

- Node.js **22.x** (xem [.nvmrc](.nvmrc))
- Docker Desktop (chỉ cần khi chạy DB cục bộ, test E2E, test tải)

### Cài đặt và chạy

```bash
npm ci
cp .env.example .env     # điền URL + publishable key của Supabase
npm run dev              # http://localhost:5173 (mở được từ điện thoại cùng Wi-Fi)
```

Biến môi trường:

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | `https://<project>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | ✅ | `sb_publishable_…`. **Không** dùng secret / service_role key. |
| `VITE_REST_URL` | | Trỏ thẳng vào PostgREST cục bộ (`http://127.0.0.1:54321`) thay vì Supabase |
| `VITE_PUBLIC_PLAY_URL` | | Link in trên mã QR, đặt khi máy chiếu mở trang bằng địa chỉ khác link người chơi |

### Xem giao diện bằng dữ liệu giả (không gọi server)

| Trang | Tham số `?preview=` |
|---|---|
| `/play` | `lobby` · `countdown` · `game1` · `game2` · `game3` · `finished` · `ended` |
| `/host` | `lobby` · `countdown` · `running` · `ended` |

### Các lệnh thường dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy dev server |
| `npm run build` | Typecheck + build tĩnh vào `dist/` |
| `npm run typecheck` | Kiểm tra kiểu (TypeScript 7) |
| `npm test` | Unit test (Vitest) |
| `npm run seed:build` | Sinh `supabase/seed.sql` và `update_messages.sql` từ `seed/*.json` |

## 5. Cơ sở dữ liệu

### Chạy cục bộ (Docker: Postgres + PostgREST giả lập Supabase)

```bash
npm run db:up        # bật DB, dựng schema + seed
npm run db:reset     # dựng lại từ đầu (sau khi sửa migration hoặc đề)
npm run db:down      # tắt
```

Host key được sinh tự động và lưu ở `.host-key.local` (đã gitignore). Muốn đặt key riêng: `HOST_KEY=... npm run seed:build`.

### Migration

Các file trong [`supabase/migrations/`](supabase/migrations/) phải chạy **lần lượt theo tên file**:

| # | File | Nội dung |
|---|---|---|
| 001 | `init` | Schema, RPC, RLS |
| 002 | `hardening` | Index khóa ngoại, helper chuyển sang schema `private` |
| 003 | `lobby_names` | Tên người chơi ở phòng chờ |
| 004 | `max_players` | Giới hạn 90 người |
| 005 | `leave_game` | Thoát phòng trước khi bắt đầu |
| 006 | `kick_player` | BTC xóa người chơi |
| 007 | `room_code` | Mã phòng (**chạy sau 004**) |
| 008 | `penalty_20s` | Phạt 20 giây mỗi lần sai |
| 009 | `penalty_by_stage` | Phạt theo chặng (Game 1–2: 20s, Game 3: 40s) |
| 010 | `study_year` | Cột năm học, `join_game(..., p_study_year)` |

### Đưa lên Supabase

1. Tạo project (region **Singapore**).
2. Vào **SQL Editor**, dán **nội dung** từng file migration (không phải tên file) và chạy theo thứ tự trên.
3. `npm run seed:build`, dán nội dung `supabase/seed.sql` vào SQL Editor và chạy.
4. Kiểm tra trên project thật:
   ```bash
   BNPN_REST_URL=https://<project>.supabase.co/rest/v1 \
   BNPN_ANON_KEY=<publishable key> \
   npm run test:db
   ```

### Sửa đề và câu khen / khích lệ

Đề nằm trong [`seed/`](seed/) (`game1-cv.json`, `game2-cards.json`, `game3-scenarios.json`, `messages.json`). **Không sửa tay** `supabase/seed.sql` vì file này được sinh tự động.

| Muốn đổi | Làm |
|---|---|
| Chỉ đổi câu chữ (khen, khích lệ) | Sửa `seed/messages.json` → `npm run seed:build` → dán `supabase/update_messages.sql` vào SQL Editor. An toàn: không đụng đáp án, không xóa người chơi, chạy lại bao nhiêu lần cũng được. |
| Đổi đề / đáp án | Sửa `seed/*.json` → `npm run seed:build` → chạy `supabase/seed.sql`. |

> ⚠️ `seed.sql` **xóa sạch tiến độ và người chơi**. Chỉ chạy khi chưa thi thật.
> Khi đổi nội dung, nhớ cập nhật [docs/NOI-DUNG-GAME-BTC.md](docs/NOI-DUNG-GAME-BTC.md) cho khớp.

## 6. Kiểm thử

| Lệnh | Phạm vi | Cần DB cục bộ |
|---|---|:---:|
| `npm test` | Unit test | |
| `npm run test:db` | Chức năng toàn bộ RPC: bảo mật, mã phòng, giới hạn 90, chấm điểm, xếp hạng | ✅ |
| `npm run test:e2e` | 1 người chơi chơi trọn luồng `/play` | ✅ |
| `npm run test:e2e:host` | `/host` + `/control`: bắt đầu, theo dõi, kết thúc, Top 3, CSV, reset | ✅ |
| `npm run test:e2e:content` | Đề thật trên điện thoại nhỏ nhất: bố cục, bấm liên tục, phạt khớp DB | ✅ |
| `npm run test:devices` | Giao diện trên 11 thiết bị (WebKit + Chromium) | |
| `npm run loadtest` | Test tải giả lập người chơi + màn Host | ✅ |
| `npm run loadtest:k6` | Kiểm chứng chéo bằng k6 (chạy qua Docker, không cần cài k6) | ✅ |

> ⚠️ `test:db`, các test E2E và `loadtest` gọi `reset_game`, tức là **xóa sạch người chơi**. Không chạy khi đang thi thật.

### Test thiết bị

Chạy ở 11 kích cỡ, từ iPhone SE 320px tới màn LED 4K, và kiểm tra: không tràn ngang, không lỗi JavaScript, font tải được, dark mode của máy không đổi màu, chữ trên LED co giãn theo màn hình. Ảnh chụp lưu ở `tests/screens/`.

| Nền tảng | Tối thiểu |
|---|---|
| iPhone / iPad (Safari, trình duyệt trong Zalo, Messenger, Facebook) | iOS 15 (từ iPhone 6s) |
| Android (Chrome, WebView trong Zalo / Messenger) | Chrome 90 |
| Samsung Internet | 15 |
| Máy tính / màn LED | Chrome, Edge, Firefox bản gần đây; 1280px tới 4K |

### Test tải

```bash
# Script riêng
node loadtest/run.mjs --players 150 --profile realistic --chaos 0.05

# k6, kịch bản viết độc lập
npm run loadtest:k6 -- --target local    --players 200 --profile stress    --chaos 0.05
npm run loadtest:k6 -- --target supabase --players 150 --profile realistic --chaos 0.05
```

| Profile | Thời gian nghĩ giữa 2 lần bấm | Ý nghĩa |
|---|---|---|
| `realistic` | 1–6 giây | Giống người chơi thật |
| `stress` | 100–400 ms | Gấp nhiều lần tải thật |
| `spam` | 0–20 ms | Ai cũng bấm liên tục, mức tệ nhất có thể |

`--chaos 0.05` giả lập 5% request mất phản hồi rồi gửi lại, để kiểm tra chống chấm trùng. k6 báo **không đạt** nếu có lỗi HTTP thật, dữ liệu lệch, thiếu người về đích hoặc p95 `submit_answer` ≥ 800 ms.

> Trên PowerShell, `npm run x -- --flag` làm rơi tham số. Hãy chạy thẳng `node loadtest/run.mjs ...`.

### Kết quả trên Supabase Free thật

| Kịch bản | Người chơi | Nộp bài p95 | Lỗi | Lệch dữ liệu |
|---|---:|---:|---:|---:|
| Đúng ngày thi (nghĩ 1–6s, mạng rớt 5%) | 90 | 108 ms | 0 | 0 |
| Xấu nhất (bấm liên tục, mạng rớt 10%) | 90 | 116 ms | 0 | 0 |
| Stress | 200 | 125 ms | 0 | 0 |
| Vượt giới hạn | 300 | 963 ms | 0 | 0 |

Trần của Supabase Free khoảng **450–500 request/giây**, gấp ~1,7 lần kịch bản xấu nhất có thể xảy ra. Vượt trần thì app chỉ chậm lại, không lỗi, không mất hay trùng dữ liệu. Chi tiết và cách chạy lại: [docs/TEST-REPORT.md](docs/TEST-REPORT.md).

## 7. CI/CD và triển khai

Pipeline: [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml).

```
PR / push ─▶ quality ──┬─▶ database        (Postgres + PostgREST thật, E2E, test tải)
                       ├─▶ devices         (11 thiết bị, WebKit + Chromium)
                       └─▶ deploy-preview  (chỉ PR)
push main ─▶ quality + database + devices ĐỀU đạt ─▶ deploy-production ─▶ kiểm tra sau deploy
```

| Job | Khi nào | Làm gì |
|---|---|---|
| `quality` | Mọi PR / push | Typecheck, unit test, kiểm tra đề (đủ 10 + 20 + 5 đáp án, không lộ đáp án), build |
| `database` | Sau `quality` | Test RPC, E2E người chơi, E2E Host + `/control`, E2E nội dung, test tải 120 người |
| `devices` | Sau `quality` | Giao diện 11 thiết bị; ảnh chụp lưu ở Artifacts |
| `deploy-preview` | PR | Deploy bản xem trước lên Vercel, comment link vào PR |
| `deploy-production` | Push `main`, **chỉ khi cả 3 job test đạt** | Deploy production, chặn nếu build thiếu URL Supabase, kiểm tra lại các trang + font sau deploy |

[`vercel.json`](vercel.json) tắt tự deploy theo Git của Vercel, nên **chỉ GitHub Actions được deploy**: bản lỗi không thể lên production.

### Cài đặt một lần

1. **Vercel:** tạo project từ repo (Framework: Vite). Trong **Settings → Environment Variables**, thêm cho **Production** và **Preview**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key, **không** dùng secret key)
   - `VITE_PUBLIC_PLAY_URL` = link production + `/play` (chỉ cần cho Production)
2. **Token và ID:** tạo token ở **Account Settings → Tokens**; lấy Org ID + Project ID ở **Project Settings → General** (hoặc `npx vercel link` → `.vercel/project.json`).
3. **GitHub Secrets** (**Settings → Secrets and variables → Actions**): `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
4. _(Khuyên dùng)_ Bảo vệ nhánh `main`, bắt buộc 3 job `quality`, `database`, `devices` đạt mới được merge.
5. _(Tuỳ chọn)_ Environment `production` có người duyệt, để mỗi lần deploy production phải bấm xác nhận.

Chưa thêm secret thì 2 job deploy tự bỏ qua (cảnh báo vàng), các job test vẫn chạy bình thường.

> ⚠️ **Repo phải để Private.** Thư mục `seed/` chứa **đáp án**; repo công khai sẽ lộ đề.
> ⚠️ Bản Preview dùng chung Supabase nếu đặt cùng biến môi trường. Đừng bấm **Reset** trên Preview khi đang có dữ liệu thật.

## 8. Vận hành ngày thi

**Trước sự kiện**
- [ ] Mở dashboard Supabase vài ngày trước và vài giờ trước giờ thi (gói Free tự tạm dừng sau ~7 ngày không dùng).
- [ ] Đã chạy đủ migration 001–010 và `seed.sql` mới nhất; chạy `npm run test:db` trên project thật (nhớ **Reset** lại phòng sau test).
- [ ] Xác nhận Max players = 90 và mã phòng 4 chữ số đã đặt ở `/control`.
- [ ] Diễn tập tại hội trường với 20–30 điện thoại thật, gồm iPhone, Android và trình duyệt trong Zalo.
- [ ] Chuẩn bị 4G dự phòng: Wi-Fi hội trường là điểm nghẽn thật, không phải server.
- [ ] Đóng băng code, không deploy trong ngày.

**Trong sự kiện**
1. Check-in: nhân sự kiểm Thẻ Bản Lĩnh và phát mã phòng.
2. Màn LED mở `/host`, quét QR để vào phòng chờ.
3. MC đếm ngược, Host bấm **Bắt đầu** (game mở sau 5 giây).
4. Theo dõi tiến độ trên LED. Cần xử lý người chơi thì dùng `/control`.
5. Hết giờ hoặc đủ người về đích, Host bấm **Kết thúc**, công bố Top 3 (3 → 2 → 1) và xuất CSV.

Quy tắc xếp hạng, giới hạn người chơi và xử lý nhập sai thông tin: xem [docs/RULES.md](docs/RULES.md).

## 9. Cấu trúc thư mục

```
src/
  app/                  Router: /play, /host, /control (mỗi trang một bundle riêng)
  features/
    play/               Màn hình người chơi
      phase.ts            chọn màn hình từ trạng thái server
      screens/            vào phòng, phòng chờ, đếm ngược, về đích, kết thúc
      games/              3 chặng: Game1Cv, Game2Cards, Game3Chat
    host/               Màn hình LED (lobby, countdown, running, reveal)
    control/            Trang điều khiển dự phòng, quản lý người chơi, mã phòng
  lib/
    api/                rpc.ts (fetch + gửi lại backoff/jitter), game.ts (các RPC), types.ts
    clock.ts            Giờ server        serialQueue.ts   1 request nộp bài / máy
    shuffle.ts          Xáo theo token    usePolling.ts    Poll nối tiếp
  shared/components/    Button, DialogProvider, Logo, Mascot, TitleWordmark…
  styles/index.css      Màu và font theo bộ nhận diện
public/                 fonts (WOFF2, đủ dấu tiếng Việt), brand, mascot
seed/                   Đề thi (JSON) — nơi sửa đề
supabase/
  migrations/           Schema + RPC (chạy trên Supabase)
  seed.sql              SINH TỰ ĐỘNG từ seed/*.json — không sửa tay
  update_messages.sql   Chỉ cập nhật câu khen / khích lệ
scripts/                build-seed, db-local (DB Docker), k6
tests/                  functional, e2e-play, e2e-host, e2e-content, devices
loadtest/               Test tải (người chơi ảo + màn Host), kịch bản k6
dev/                    Docker compose: Postgres + PostgREST
docs/                   Luật, kế hoạch, báo cáo test, nội dung cho BTC
resources/              Tài liệu gốc, bộ nhận diện, font, mascot
```

### Quy ước khi viết giao diện

- Dùng `min-h-screen-safe` thay cho `min-h-dvh` (có dự phòng cho iOS cũ); `px-safe` / `py-safe` để chừa tai thỏ.
- Vùng chơi dùng `touch-game` (chặn bôi đen chữ và menu nhấn giữ).
- Dùng `uuidv4()` thay cho `crypto.randomUUID()`; không dùng `AbortSignal.any` / `AbortSignal.timeout`.
- Không dùng `window.confirm` / `prompt`: dùng `useDialog()` trong `DialogProvider`.
- Mọi chữ hiển thị cho người dùng gọi là **"Profile"**, không dùng "CV" (tên biến trong code giữ nguyên `cv-*`, `Game1Cv`).
- Không để một từ đứng một mình ở dòng cuối (hàm `noOrphan()` trong `src/lib/text.ts`).

## 10. Tài liệu liên quan

| Tài liệu | Nội dung |
|---|---|
| [docs/RULES.md](docs/RULES.md) | Luật game đã chốt (ghi đè đặc tả gốc) |
| [docs/PLAN.md](docs/PLAN.md) | Kiến trúc, danh sách RPC, nguyên tắc chống đứng, tiến độ |
| [docs/TEST-REPORT.md](docs/TEST-REPORT.md) | Số liệu test tải, chức năng, thiết bị |
| [docs/NOI-DUNG-GAME-BTC.md](docs/NOI-DUNG-GAME-BTC.md) | Nội dung game để BTC duyệt |
| [resources/requirements/](resources/requirements/) | Đặc tả gốc của cuộc thi |
