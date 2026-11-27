# Kế hoạch xây dựng – ĐO ĐỎ "ĐỌ" NHÁP

Luật game: xem `docs/RULES.md`. Đề mẫu: `seed/*.json`.

## Kiến trúc
- **Client:** Vite + React + TypeScript, phong cách theo bộ nhận diện (bảng màu và font trong `resources/`).
  - `/play`: điện thoại người chơi.
  - `/host`: màn hình Host, chiếu lên LED.
  - `/control`: trang điều khiển dự phòng.
- **Backend:** Supabase Postgres, region Singapore, **gói Free**.
  - Free tự pause sau khoảng 7 ngày không hoạt động: phải mở và kiểm tra lại project 1 ngày trước và vài giờ trước sự kiện.
  - Free có cấu hình máy yếu (Nano) và Broadcast chỉ 100 tin/giây, nên không dựa vào Broadcast.
  - Nếu test tải trên Free không đạt, cân nhắc nâng Pro riêng tháng sự kiện.
  - Mọi thao tác ghi đều qua RPC (`security definer`). Client không có quyền ghi bảng nào.
  - Đáp án chỉ nằm ở server (RLS khóa). `now()` của DB là đồng hồ chuẩn.
  - **Không dùng Postgres Changes.**
- **Định danh người chơi:** `join_game` trả về một token bí mật lưu trong localStorage. Không dùng Supabase Auth cho người chơi, vì giới hạn 30 lượt đăng nhập ẩn danh/giờ/IP. Host đăng nhập bằng email.
- **Realtime tối thiểu:**
  - Bắt đầu: **không dùng Broadcast**.
    - `start_game` đặt `started_at = now() + 5 giây`, khớp với lúc MC đếm ngược.
    - Điện thoại ở lobby polling `get_my_state` mỗi 2 giây, nên biết trước giờ bắt đầu.
    - Điện thoại tự mở đề đúng `started_at` theo đồng hồ server (đã trừ độ lệch). Mọi máy bắt đầu cùng lúc dù polling lệch nhau.
  - Kết thúc: điện thoại biết qua phản hồi của `submit_answer` (bị từ chối vì game đã kết thúc) hoặc qua polling chậm.
  - Màn hình Host: polling `get_host_dashboard` mỗi 1 giây, nối tiếp bằng `setTimeout`, lỗi thì giữ dữ liệu cũ.
  - Trong lúc chơi: điện thoại chỉ gọi `submit_answer`.

## RPC
| RPC | Ai gọi | Việc |
|---|---|---|
| `join_game(name, school, contact, room_code, study_year?)` | Người chơi | Tạo người chơi, trả token. `study_year` = '1' \| '2' \| '3' \| '4+' (migration 010; bỏ trống vẫn nhận) |
| `get_my_state(token)` | Người chơi | Khôi phục sau F5 hoặc rớt mạng: chặng, ý đã xong, khóa đến khi nào, game đã bắt đầu/kết thúc chưa |
| `get_content(token)` | Người chơi | Đề 3 chặng, **không kèm đáp án** |
| `submit_answer(token, item_id, choice, request_id)` | Người chơi | Chấm điểm; sai thì `wrong_count + 1` (phạt cộng dồn vào `penalty_ms`: Game 1–2 = 20 giây, Game 3 = 40 giây; không khóa); chống chấm trùng; khóa dòng `for update` chỉ trên dòng của người chơi đó; đủ 35 ý thì ghi `finished_at` |
| `start_game` / `end_game` | Host | Ghi `started_at` / `ended_at`. Sau `ended_at` mọi lần gửi đều bị từ chối |
| `get_host_dashboard(since_event)` | Host | Số người theo từng chặng và từng trường, top 10, sự kiện mới, `server_now` |
| `get_final_results` | Host | BXH cuối, dùng cho phần công bố 3 → 2 → 1 và xuất CSV |

## Nguyên tắc chống đứng
- Mỗi điện thoại tối đa 1 request đang chờ. Gửi lại theo backoff + jitter. `request_id` giúp gửi lại không bị chấm trùng.
- Không có dòng dữ liệu chung nào bị cập nhật ở mỗi lần trả lời. Số liệu tổng chỉ tính khi Host polling.
- Lobby tải trước mọi nội dung và font. Khi bắt đầu, server chỉ gửi một tin rất nhỏ.
- Đặt `statement_timeout` cho các RPC. Nâng cấu hình máy từ hôm trước sự kiện.

## Thứ tự làm
1. ✅ Schema + RPC + seed (nạp từ `seed/*.json`). Test chức năng 52/52 đạt.
2. ✅ **Script test tải**. Đã chạy trên DB giả lập cục bộ (Docker); chưa chạy trên Supabase thật:
   - realistic, 150 người: p95 submit 11ms, 0 lỗi, dữ liệu khớp 100%.
   - stress, 200 người, đỉnh 764 request/giây: p95 23ms, 0 lỗi.
   - spam, 200 người, đỉnh 1.053 request/giây: p95 979ms (chậm lại nhưng 0 lỗi, dữ liệu khớp 100%).
   - **Supabase Free thật (Singapore), chạy từ máy ở VN, ngày 22/11/2026:**
     - test chức năng 52/52 đạt;
     - realistic 150 người: p50 70ms, p95 97ms, 0 lỗi, dữ liệu khớp 100%;
     - stress 200 người, đỉnh 601 request/giây: p95 140ms, 0 lỗi, dữ liệu khớp 100%.
     - Kiểm chứng chéo bằng k6, kịch bản viết độc lập:
       - realistic 150 người: p95 submit 99,5ms;
       - stress 200 người (332 request/giây): p95 102ms;
       - cả hai: 0 lỗi HTTP, 0 lệch dữ liệu, toàn bộ check đạt.
   - Migration `..._hardening.sql` (index khóa ngoại + helper sang schema `private`) đã test cục bộ. Cần chạy trên Supabase rồi chạy lại test chức năng.
3. ✅ Luồng `/play`: vào phòng → phòng chờ → đếm ngược → Game 1 → 2 → 3 → về đích / hết giờ, có khôi phục sau F5.
   - Test đầu-cuối 22/22 (WebKit, server thật cục bộ).
   - Test thiết bị 395/395 (11 kích cỡ, WebKit + Chromium).
4. ✅ `/host` (LED) + `/control` (điện thoại dự phòng):
   - Phòng chờ: QR, số người theo trường. Đếm ngược. Đang thi: tiến độ từng chặng, Top 10, diễn biến.
   - Công bố Top 3 lật 3 → 2 → 1. Bảng đầy đủ. CSV. Reset diễn tập.
   - Bắt đầu / Kết thúc phải nhấn giữ 2 giây.
   - Test đầu-cuối Host 22/22. Test thiết bị 543/543 (thêm máy chiếu 1280×720, LED 1920 / 4K, kiểm tra không tràn khung).
5. Hoàn thiện giao diện theo bộ nhận diện: rung, câu khích lệ/khen, kéo thả thẻ, giao diện chat.
6. Test trên thiết bị thật (Safari iOS, Chrome Android, trình duyệt trong Zalo/Messenger), diễn tập onsite, đóng băng code.

## Cần từ BTC / người dùng
- Tạo project Supabase (Free, Singapore) và cung cấp URL + anon key.
- Nội dung đề chính thức (thay `seed/`) và bộ câu khích lệ/khen chính thức.
- Tên miền (nếu có) để in QR.
