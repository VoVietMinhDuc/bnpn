# Báo cáo kiểm thử – 22/11/2026

- Trang thật: **https://ban-nhap-phac-nghe.vercel.app**
- Server: **Supabase Free**, region Singapore.
- Test chạy từ 1 máy ở Việt Nam. Số liệu tải trang vì vậy bị giới hạn bởi mạng của máy test (xem mục 3).

## 1. Test tải server (k6, Supabase thật)

"Mạng rớt" = cố ý cắt mất phản hồi rồi gửi lại cùng `request_id`, để kiểm tra chống chấm trùng.

| Kịch bản | Người chơi | Cách bấm | Mạng rớt | Vào phòng | Request/giây | Nộp bài p50 / p95 / max | Lỗi thật | Lệch dữ liệu | Kết quả |
|---|---|---|---|---|---|---|---|---|---|
| **A. Đúng ngày thi** | 90 | nghĩ 1–6s | 5% | trong 3s | 24 | 76 / 108 / 517 ms | 0 | 0 | ✅ |
| **D. Xấu nhất có thể xảy ra** (phòng khóa ở 90) | 90 | **bấm liên tục** | **10%** | **trong 0,5s** | 271 | 81 / 116 / 258 ms | 0 | 0 | ✅ |
| **B. Stress** | 200 | 0,1–0,4s | 5% | trong 3s | 324 | 78 / 125 / 274 ms | 0 | 0 | ✅ |
| **C. Vượt giới hạn** | **300** | **bấm liên tục** | **10%** | **trong 0,5s** | 459 | 426 / **963** / 2.260 ms | 0 | 0 | ⚠️ chậm, không hỏng |

Diễn giải:
- **Ngày thi (≤ 90 người), kể cả khi ai cũng bấm loạn, mỗi lần nộp bài vẫn dưới khoảng 0,12 giây (p95).**
- **Trần của Supabase Free khoảng 450–500 request/giây**, gấp khoảng 1,7 lần kịch bản xấu nhất có thể xảy ra.
- Quá trần (C): app **chậm lại (khoảng 1 giây) nhưng không lỗi, không mất / trùng dữ liệu**. Cả 300 người vẫn về đích đúng.
- Màn LED (poll mỗi giây): p95 ≤ 152 ms ở A, B, D; khoảng 1,4 s ở C.

## 2. Test chức năng / giao diện

| Bộ test | Ở đâu | Kết quả |
|---|---|---|
| Chức năng RPC (bảo mật, mã phòng, giới hạn 90, thoát phòng, xóa người, chấm điểm, xếp hạng) | Supabase thật | **84/84** |
| E2E người chơi (iPhone giả lập) | **Trang thật + Supabase thật** | **29/29** |
| E2E Host + `/control` | **Trang thật + Supabase thật** | **36/36** |
| Giao diện 11 thiết bị (WebKit + Chromium) | **Trang thật** | **644/644** |
| Giao diện 11 thiết bị | Linux (giống CI) | **644/644** |

## 3. Trang tĩnh trên Vercel

- Mọi đường dẫn (`/`, `/play`, `/host`, `/control`, kể cả đường dẫn lạ khi F5) trả HTTP 200.
- Header bảo mật: HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Cache: file có hash (`/assets`) 1 năm, `immutable`. Font / logo / mascot 7 ngày. HTML luôn kiểm tra bản mới.
- Bản build: trỏ đúng Supabase. Chỉ có publishable key, không có secret / service_role. **Không chứa đáp án hay đề thật.**
- **Dung lượng mỗi điện thoại tải khi mở `/play`: khoảng 411 KB** (đã nén Brotli):
  - JS khoảng 100 KB;
  - CSS 8 KB;
  - **font khoảng 180 KB**;
  - **mascot khoảng 110 KB**;
  - logo 19 KB.
  - 90 máy cùng mở: **khoảng 36 MB** qua Wi-Fi hội trường.
- Mô phỏng 90 / 300 điện thoại mở trang cùng lúc: **0 file lỗi** (0/1.082 và 0/3.602 request). Thời gian tải toàn trang p95 lần lượt 2,9 s / 7,3 s, nhưng **bị giới hạn bởi băng thông của máy test** (90 máy dùng chung 1 đường mạng), không phải Vercel.

## 4. Rủi ro còn lại / khuyến nghị

1. **Wi-Fi hội trường là điểm nghẽn thật**, không phải server. Nên diễn tập tại chỗ với 20–30 điện thoại thật. Chuẩn bị 4G dự phòng.
2. ✅ Đã giảm dung lượng: font chuyển sang **WOFF2**, giữ trọn bảng mã Latin + tiếng Việt (đã đối chiếu: không mất ký tự nào app đang dùng).
   - 3 font đang dùng: 324 KB → 127 KB (qua mạng khoảng 179 KB → 127 KB).
   - Mỗi điện thoại tải còn **khoảng 360 KB**; 90 máy khoảng 31 MB.
   - Mascot **giữ nguyên**: ảnh gốc đã nén tốt, nén thêm chỉ bớt khoảng 10 KB mà giảm chất lượng (PSNR khoảng 38 dB).
3. Mở dashboard Supabase vài ngày trước sự kiện (gói Free tự tạm dừng sau khoảng 7 ngày không dùng).

## Cách chạy lại

```bash
# Server (k6, Supabase thật)
npm run loadtest:k6 -- --target supabase --players 90 --profile spam --chaos 0.1 --join-window 0.5

# Trang thật – giao diện 11 thiết bị
DEVICES_BASE_URL=https://ban-nhap-phac-nghe.vercel.app node tests/devices.mjs

# Trang thật – E2E (sẽ RESET phòng trên Supabase thật!)
E2E_BASE_URL=https://ban-nhap-phac-nghe.vercel.app E2E_ALLOW_REMOTE_RESET=1 \
BNPN_REST_URL=https://<project>.supabase.co/rest/v1 BNPN_ANON_KEY=<publishable key> node tests/e2e-play.mjs

# Tải trang (90 điện thoại mở cùng lúc)
docker run --rm -i -v "$PWD:/work" -e BASE=https://ban-nhap-phac-nghe.vercel.app -e PHONES=90 grafana/k6:1.3.0 run /work/loadtest/k6/static.js
```
