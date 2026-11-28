# Luật game – ĐO ĐỎ "ĐỌ" NHÁP

Tài liệu này là **nguồn chuẩn** của luật chơi. Khi khác với đặc tả gốc trong [`resources/requirements/`](../resources/requirements/), tài liệu này được ưu tiên.

## Mục lục

1. [Điểm khác so với đặc tả gốc](#1-điểm-khác-so-với-đặc-tả-gốc)
2. [Vào phòng](#2-vào-phòng)
3. [Luồng chơi](#3-luồng-chơi)
4. [Chọn sai và xếp hạng](#4-chọn-sai-và-xếp-hạng)
5. [Thời gian và kết thúc](#5-thời-gian-và-kết-thúc)
6. [Quản lý người chơi](#6-quản-lý-người-chơi)
7. [Dữ liệu đề](#7-dữ-liệu-đề)

## 1. Điểm khác so với đặc tả gốc

| Nội dung | Đặc tả gốc | Luật áp dụng |
|---|---|---|
| Vào phòng | Bỏ mã PIN web | Có **mã phòng** 4 chữ số, phát tại quầy check-in |
| Chọn sai | Khóa thao tác 5 giây | **Không khóa**, cộng giây phạt vào thời gian xếp hạng |
| Thời gian | Hết 15 phút thì chốt | **Không đếm ngược**, Host bấm Kết thúc để chốt |
| Thông tin người chơi | Họ tên, trường, SĐT/MSSV | Thêm **năm học** |

## 2. Vào phòng

### Điều kiện và form

- **Mã phòng:** một mã chung 4 chữ số, phát tại quầy check-in cho người có vé (xuất trình Thẻ Bản Lĩnh).
  - Mọi lượt vào phòng, kể cả người cũ vào lại khi đổi máy, đều phải đúng mã.
  - Mã **không hiện trên màn LED**. BTC xem và đổi trên `/control` hoặc góc vận hành ⚙ trên LED. Có thể tắt mã.
  - Đổi mã giữa chừng không ảnh hưởng người đang trong phòng; chỉ người vào mới hoặc vào lại phải dùng mã mới.
- **Tối đa 90 người** mỗi lượt thi. Người mới thứ 91 trở đi bị từ chối ("Phòng đã đủ 90 người").
- **Form vào phòng:** mã phòng, họ tên, trường, năm học, SĐT/MSSV.
  - Năm học ("Bạn là sinh viên năm mấy?"): Năm 1 / Năm 2 / Năm 3 / Năm 4 trở lên, bắt buộc chọn.
  - Năm học chỉ để BTC thống kê: hiện ở danh sách `/control` và file CSV kết quả, **không** ảnh hưởng xếp hạng, không hiện trên LED.
- Người chơi được định danh bằng **SĐT/MSSV**, không phải họ tên (họ tên có thể trùng).

### Vào lại và sửa thông tin

- Nhập lại đúng SĐT/MSSV (đổi máy, xóa trình duyệt) thì vào lại được tài khoản cũ, không tính thêm người.
- Thoát ra rồi mở lại trên **cùng máy** thì tự vào lại đúng tài khoản, không phải nhập gì. Máy nhớ họ tên, trường, năm học, SĐT/MSSV để điền sẵn khi phải nhập lại.
- **Nhập sai thông tin:** ở phòng chờ bấm "Nhập sai thông tin? Thoát phòng để sửa" (có bước xác nhận).
  - Tài khoản bị **xóa hẳn** trên server: tên biến khỏi LED, trả lại 1 chỗ, không thành 2 tài khoản.
  - Form được điền sẵn thông tin cũ để sửa.
  - Chỉ thoát được **trước khi MC bấm Bắt đầu**.

## 3. Luồng chơi

- 3 chặng chơi tuần tự: **Game 1** (10 lỗi Profile) → **Game 2** (20 thẻ) → **Game 3** (5 tình huống, mỗi tình huống 4 phương án). Tổng **35 ý**.
- Phải xong chặng trước mới sang chặng sau.
- Xuất phát đồng loạt: khi Host bấm Bắt đầu, mọi máy mở đề cùng một thời điểm theo giờ server.

## 4. Chọn sai và xếp hạng

### Chọn sai

Áp dụng ở cả 3 chặng. Ở Game 1, chạm vào chỗ không phải lỗi (chạm trượt) cũng tính là sai.

Mỗi lần sai:
- **Cộng giây phạt vào thời gian xếp hạng:**

  | Chặng | Phạt mỗi lần sai |
  |---|---|
  | Game 1 | 20 giây |
  | Game 2 | 20 giây |
  | Game 3 | 40 giây |

  Game 3 phạt nặng hơn vì 4 phương án dài, đọc kỹ mất khoảng 1 phút mỗi câu; mức 20 giây vẫn khiến chọn bừa nhanh hơn đọc.
- **Không khóa thao tác**, chọn lại được ngay.
- Hiện ngẫu nhiên một câu khích lệ.

Chọn đúng: hiện ngẫu nhiên một câu khen, không hiện giải thích. Phạt không trừ vào đồng hồ trên máy người chơi, chỉ tính khi xếp hạng.

Server cộng dồn phạt vào `players.penalty_ms` lúc chấm. Mức phạt cấu hình ở `private.penalty_ms_for_stage()`; hằng số `PENALTY_MS_BY_STAGE` trong `src/features/play/session.ts` chỉ dùng để hiện thông báo "+Ns" và phải khớp với server.

### Xếp hạng

1. **Người đã về đích** (đủ 35 ý): xếp theo `thời gian về đích + tổng phạt`, thấp hơn đứng trên.
2. **Người chưa về đích** lúc Host bấm Kết thúc: xếp sau toàn bộ người đã về đích, theo số ý đúng giảm dần. Bằng số ý thì so `thời điểm đạt mốc đó + tổng phạt`.
3. Mọi mốc thời gian do server ghi (`now()` của DB), tính đến mili-giây.

Giải thưởng dành cho **Top 3** về đích nhanh nhất.

## 5. Thời gian và kết thúc

- **Không có đồng hồ đếm ngược.** 15 phút là thời lượng dự kiến của chương trình.
- Điện thoại và LED hiện **đồng hồ đếm lên** (thời gian đã trôi qua kể từ khi Host bấm Bắt đầu).
- Người chơi làm tới khi về đích hoặc tới khi **Host bấm Kết thúc**. Không có gì tự đóng.
- Khi Host bấm Kết thúc: mọi máy khóa thao tác, kết quả được chốt và LED hiện Top 3.

## 6. Quản lý người chơi

BTC xóa người chơi tại trang `/control` (cần host key; **không** làm trên màn LED để khán giả không thấy):

- Tìm theo tên, trường, SĐT/MSSV; gõ không dấu cũng được. Bấm Xóa rồi xác nhận.
- Xóa được ở mọi giai đoạn. Người đó biến khỏi LED và bảng xếp hạng, mất tiến độ, trả lại 1 chỗ.
- Điện thoại của người bị xóa tự về form vào phòng kèm thông báo. Họ vẫn vào lại được.

## 7. Dữ liệu đề

- Đề nằm trong `seed/*.json`. Các trường đáp án (`isError`, `answer`, `correct`, `reason`) chỉ nằm ở server, không gửi xuống client.
- `seed/messages.json` chứa 30 câu khích lệ và 30 câu khen.
- Nội dung đã duyệt dành cho BTC: [NOI-DUNG-GAME-BTC.md](NOI-DUNG-GAME-BTC.md). Phải cập nhật cùng lúc với `seed/*.json`.
