# Kiến trúc và thiết kế – ĐO ĐỎ "ĐỌ" NHÁP

Luật game: [RULES.md](RULES.md) · Đề mẫu: [`seed/`](../seed/) · Số liệu kiểm thử: [TEST-REPORT.md](TEST-REPORT.md)

## Mục lục

1. [Tổng quan](#1-tổng-quan)
2. [Backend](#2-backend)
3. [Định danh và phân quyền](#3-định-danh-và-phân-quyền)
4. [Đồng bộ thời gian thực](#4-đồng-bộ-thời-gian-thực)
5. [Danh sách RPC](#5-danh-sách-rpc)
6. [Nguyên tắc chống đứng](#6-nguyên-tắc-chống-đứng)
7. [Phụ thuộc bên ngoài](#7-phụ-thuộc-bên-ngoài)

## 1. Tổng quan

| Thành phần | Mô tả |
|---|---|
| Client | Vite + React + TypeScript, giao diện theo bộ nhận diện (bảng màu và font trong `resources/`) |
| `/play` | Điện thoại người chơi |
| `/host` | Màn hình Host, chiếu lên LED |
| `/control` | Trang điều khiển dự phòng cho BTC |
| Backend | Supabase Postgres (PostgREST), region Singapore, gói Free |

## 2. Backend

- Mọi thao tác ghi đều qua RPC (`security definer`). Client **không có quyền ghi bảng nào**.
- Đáp án chỉ nằm ở server (RLS khóa). `now()` của DB là đồng hồ chuẩn.
- **Không dùng Postgres Changes** và không dựa vào Broadcast.
- Gói Free có những giới hạn cần tính đến:
  - Tự tạm dừng sau khoảng 7 ngày không hoạt động: phải mở và kiểm tra project 1 ngày trước và vài giờ trước sự kiện.
  - Cấu hình máy nhỏ (Nano) và Broadcast chỉ 100 tin/giây.
  - Nếu cần thêm dư địa, có thể nâng Pro riêng tháng diễn ra sự kiện.

## 3. Định danh và phân quyền

- **Người chơi:** `join_game` trả về một **token bí mật** lưu trong localStorage. Không dùng Supabase Auth cho người chơi, vì giới hạn 30 lượt đăng nhập ẩn danh/giờ/IP, trong khi Wi-Fi hội trường khiến mọi điện thoại cùng một IP.
- **Host:** dùng **host key**. Server chỉ lưu bản băm SHA-256. Key được kiểm tra với server trước khi lưu vào máy; server từ chối thì quay lại form nhập.
- **Mã phòng:** một mã chung 4 chữ số, kiểm tra ở mỗi lượt `join_game`.

## 4. Đồng bộ thời gian thực

Hệ thống dùng polling thay cho kết nối realtime:

| Tình huống | Cách làm |
|---|---|
| **Bắt đầu** | `start_game` đặt `started_at = now() + 5 giây`, khớp với lúc MC đếm ngược. Điện thoại ở phòng chờ poll `get_my_state` mỗi 2 giây nên biết trước giờ bắt đầu, rồi tự mở đề đúng `started_at` theo đồng hồ server (đã trừ độ lệch). Mọi máy bắt đầu cùng lúc dù poll lệch nhau. |
| **Trong lúc chơi** | Điện thoại chỉ gọi `submit_answer`. |
| **Kết thúc** | Điện thoại biết qua phản hồi `submit_answer` (bị từ chối vì game đã kết thúc) hoặc qua polling chậm. |
| **Màn Host** | Poll `get_host_dashboard` mỗi 1 giây, nối tiếp bằng `setTimeout`. Lỗi thì giữ dữ liệu cũ. |

## 5. Danh sách RPC

| RPC | Ai gọi | Việc |
|---|---|---|
| `join_game(name, school, contact, room_code, study_year?)` | Người chơi | Tạo người chơi, trả token. `study_year` ∈ `'1'`, `'2'`, `'3'`, `'4+'`; bỏ trống vẫn nhận |
| `get_my_state(token)` | Người chơi | Khôi phục sau F5 hoặc rớt mạng: chặng, ý đã xong, game đã bắt đầu / kết thúc chưa |
| `get_content(token)` | Người chơi | Đề 3 chặng, **không kèm đáp án** |
| `submit_answer(token, item_id, choice, request_id)` | Người chơi | Chấm điểm. Sai thì `wrong_count + 1` và cộng phạt vào `penalty_ms` (Game 1–2: 20 giây, Game 3: 40 giây, không khóa). Chống chấm trùng. Khóa dòng `for update` chỉ trên dòng của người chơi đó. Đủ 35 ý thì ghi `finished_at` |
| `leave_game(token)` | Người chơi | Thoát phòng trước khi bắt đầu; xóa người chơi và trả lại chỗ |
| `start_game` / `end_game` | Host | Ghi `started_at` / `ended_at`. Sau `ended_at` mọi lần gửi đều bị từ chối |
| `get_host_dashboard(since_event)` | Host | Số người theo từng chặng và từng trường, top 10, sự kiện mới, `server_now` |
| `get_final_results` | Host | Bảng xếp hạng cuối, dùng cho công bố 3 → 2 → 1 và xuất CSV |
| `list_players` / `kick_player` | Host | Danh sách và xóa người chơi (`/control`) |
| `get_room_code` / `set_room_code` | Host | Xem và đổi mã phòng |
| `set_max_players` | Host | Đổi giới hạn người chơi (dùng khi chạy test tải) |
| `reset_game` | Host | Xóa người chơi và đưa game về trạng thái ban đầu |

## 6. Nguyên tắc chống đứng

- Mỗi điện thoại tối đa **1 request đang chờ**. Gửi lại theo backoff + jitter; `request_id` giúp gửi lại không bị chấm trùng.
- Không có dòng dữ liệu chung nào bị cập nhật ở mỗi lần trả lời. Số liệu tổng chỉ được tính khi Host poll.
- Phòng chờ tải trước mọi nội dung và font. Khi bắt đầu, server chỉ gửi một tin rất nhỏ.
- Đặt `statement_timeout` cho các RPC.
- Giữ nguyên trạng thái trên máy (localStorage) để F5 hoặc rớt mạng không mất tiến độ.

## 7. Phụ thuộc bên ngoài

| Hạng mục | Chi tiết |
|---|---|
| Supabase | Project Free, region Singapore; URL và publishable key |
| Nội dung | Đề và bộ câu khen / khích lệ chính thức do BTC duyệt (xem [NOI-DUNG-GAME-BTC.md](NOI-DUNG-GAME-BTC.md)) |
| Tên miền | Tùy chọn, dùng để in trên mã QR (`VITE_PUBLIC_PLAY_URL`) |
