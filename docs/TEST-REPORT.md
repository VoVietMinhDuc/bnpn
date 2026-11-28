# Báo cáo kiểm thử – ĐO ĐỎ "ĐỌ" NHÁP

| | |
|---|---|
| Trang chạy thật | https://ban-nhap-phac-nghe.vercel.app |
| Server | Supabase Free, region Singapore |
| Máy test | 1 máy tại Việt Nam. Số liệu tải trang vì vậy bị giới hạn bởi mạng của máy test (xem [mục 3](#3-trang-tĩnh-trên-vercel)) |

## Mục lục

1. [Test tải server](#1-test-tải-server)
2. [Test chức năng và giao diện](#2-test-chức-năng-và-giao-diện)
3. [Trang tĩnh trên Vercel](#3-trang-tĩnh-trên-vercel)
4. [Rủi ro và khuyến nghị](#4-rủi-ro-và-khuyến-nghị)
5. [Cách chạy lại](#5-cách-chạy-lại)

## 1. Test tải server

Công cụ: k6, chạy trên Supabase thật. "Mạng rớt" là cố ý cắt phản hồi rồi gửi lại cùng `request_id`, để kiểm tra chống chấm trùng.

| Kịch bản | Người chơi | Cách bấm | Mạng rớt | Vào phòng | Request/giây | Nộp bài p50 / p95 / max | Lỗi | Lệch dữ liệu | Kết quả |
|---|---:|---|---:|---|---:|---|---:|---:|---|
| **A. Đúng ngày thi** | 90 | nghĩ 1–6s | 5% | trong 3s | 24 | 76 / 108 / 517 ms | 0 | 0 | ✅ Đạt |
| **D. Xấu nhất có thể xảy ra** (phòng khóa ở 90) | 90 | bấm liên tục | 10% | trong 0,5s | 271 | 81 / 116 / 258 ms | 0 | 0 | ✅ Đạt |
| **B. Stress** | 200 | 0,1–0,4s | 5% | trong 3s | 324 | 78 / 125 / 274 ms | 0 | 0 | ✅ Đạt |
| **C. Vượt giới hạn** | 300 | bấm liên tục | 10% | trong 0,5s | 459 | 426 / 963 / 2.260 ms | 0 | 0 | ⚠️ Chậm, không hỏng |

**Nhận xét**
- Với ≤ 90 người, kể cả khi ai cũng bấm loạn, mỗi lần nộp bài vẫn dưới khoảng **0,12 giây** (p95).
- **Trần của Supabase Free khoảng 450–500 request/giây**, gấp khoảng 1,7 lần kịch bản xấu nhất có thể xảy ra.
- Vượt trần (kịch bản C): app chậm lại khoảng 1 giây nhưng **không lỗi, không mất hay trùng dữ liệu**. Cả 300 người vẫn về đích đúng.
- Màn LED (poll mỗi giây): p95 ≤ 152 ms ở A, B, D; khoảng 1,4 s ở C.

## 2. Test chức năng và giao diện

| Bộ test | Môi trường | Số kiểm tra đạt |
|---|---|---:|
| Chức năng RPC (bảo mật, mã phòng, giới hạn 90, thoát phòng, xóa người, chấm điểm, xếp hạng) | Supabase thật | 84/84 |
| E2E người chơi (iPhone giả lập) | Trang thật + Supabase thật | 29/29 |
| E2E Host + `/control` | Trang thật + Supabase thật | 36/36 |
| Giao diện 11 thiết bị (WebKit + Chromium) | Trang thật | 644/644 |
| Giao diện 11 thiết bị | Linux (giống CI) | 644/644 |

Các bộ test này cũng chạy trong CI (xem [README](../README.md#7-cicd-và-triển-khai)). Số lượng kiểm tra thay đổi theo từng lần bổ sung test; chạy lại bằng lệnh ở [mục 5](#5-cách-chạy-lại) để có số liệu mới nhất.

## 3. Trang tĩnh trên Vercel

**Định tuyến và bảo mật**
- Mọi đường dẫn (`/`, `/play`, `/host`, `/control`, kể cả đường dẫn lạ khi F5) trả HTTP 200.
- Header bảo mật: HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Bản build chỉ chứa publishable key, không có secret / service_role. **Không chứa đáp án hay đề thật.**

**Cache**

| Loại file | Chính sách |
|---|---|
| `/assets` (có hash) | 1 năm, `immutable` |
| Font, logo, mascot | 7 ngày |
| HTML | Luôn kiểm tra bản mới |

**Dung lượng mỗi điện thoại tải khi mở `/play`** (đã nén Brotli): khoảng **360 KB**.

| Thành phần | Dung lượng |
|---|---:|
| JS | ~100 KB |
| CSS | ~8 KB |
| Font (WOFF2, Latin + tiếng Việt) | ~127 KB |
| Mascot | ~110 KB |
| Logo | ~19 KB |

90 máy cùng mở: khoảng **31 MB** qua Wi-Fi hội trường.

**Mô phỏng nhiều máy mở trang cùng lúc**: 90 và 300 điện thoại đều **0 file lỗi** (0/1.082 và 0/3.602 request). Thời gian tải toàn trang p95 lần lượt 2,9 s và 7,3 s, nhưng bị giới hạn bởi băng thông của máy test (các máy ảo dùng chung 1 đường mạng), không phải do Vercel.

## 4. Rủi ro và khuyến nghị

1. **Wi-Fi hội trường là điểm nghẽn thật**, không phải server. Nên diễn tập tại chỗ với 20–30 điện thoại thật và chuẩn bị 4G dự phòng.
2. **Supabase Free tự tạm dừng** sau khoảng 7 ngày không hoạt động. Mở dashboard vài ngày trước và vài giờ trước sự kiện.
3. **Giữ nguyên mascot**: ảnh gốc đã nén tốt, nén thêm chỉ bớt khoảng 10 KB mà giảm chất lượng (PSNR khoảng 38 dB).

## 5. Cách chạy lại

> ⚠️ Các lệnh E2E và test tải gọi `reset_game`, tức là **xóa sạch người chơi**. Không chạy trên môi trường đang thi thật.

```bash
# Server (k6, Supabase thật)
npm run loadtest:k6 -- --target supabase --players 90 --profile spam --chaos 0.1 --join-window 0.5

# Trang thật – giao diện 11 thiết bị
DEVICES_BASE_URL=https://ban-nhap-phac-nghe.vercel.app node tests/devices.mjs

# Trang thật – E2E người chơi (sẽ RESET phòng trên Supabase thật!)
E2E_BASE_URL=https://ban-nhap-phac-nghe.vercel.app E2E_ALLOW_REMOTE_RESET=1 \
BNPN_REST_URL=https://<project>.supabase.co/rest/v1 BNPN_ANON_KEY=<publishable key> \
node tests/e2e-play.mjs

# Tải trang (90 điện thoại mở cùng lúc)
docker run --rm -i -v "$PWD:/work" -e BASE=https://ban-nhap-phac-nghe.vercel.app -e PHONES=90 \
  grafana/k6:1.3.0 run /work/loadtest/k6/static.js
```
