# Luật game đã chốt – ĐO ĐỎ "ĐỌ" NHÁP

Bổ sung/ghi đè lên `resources/requirements/[BNPN] GAME.md`.

## Người chơi
- **Mã vào phòng:** một mã chung 4 chữ số, phát tại quầy check-in cho người có vé (xuất trình Thẻ Bản Lĩnh).
  - Mọi lượt vào phòng (kể cả người cũ vào lại khi đổi máy) phải đúng mã.
  - Mã **không hiện trên màn LED**. BTC xem / đổi trên `/control` hoặc góc vận hành ⚙ trên LED. Có thể tắt mã.
  - Đổi mã giữa chừng không ảnh hưởng người đang trong phòng; chỉ ai vào mới / vào lại phải dùng mã mới.
  - Đặc tả gốc ghi "bỏ mã PIN web"; quyết định mới (22/11/2026): có mã phòng.
- **Tối đa 90 người** mỗi lượt thi. Người mới thứ 91 trở đi bị từ chối ("Phòng đã đủ 90 người").
- Người đã vào rồi nhập lại đúng SĐT/MSSV (đổi máy, xóa trình duyệt) vẫn vào lại được, không tính thêm.
- **Form vào phòng:** mã phòng, họ tên, trường, **năm học** ("Bạn là sinh viên năm mấy?": Năm 1 / Năm 2 / Năm 3 / Năm 4 trở lên, bắt buộc chọn), SĐT/MSSV.
  - Năm học chỉ để BTC thống kê: hiện ở danh sách `/control` và file CSV kết quả, **không** ảnh hưởng xếp hạng, không hiện trên LED.
- Thoát ra rồi mở lại trên **cùng máy** thì tự vào lại đúng tài khoản cũ, không phải nhập gì. Máy cũng nhớ tên, trường, năm học, SĐT/MSSV để điền sẵn khi phải nhập lại.
- **Nhập sai thông tin:** ở phòng chờ bấm "Nhập sai thông tin? Thoát phòng để sửa" (có bước xác nhận).
  - Tài khoản bị **xóa hẳn** trên server: tên biến khỏi LED, trả lại 1 chỗ, không thành 2 tài khoản.
  - Form được điền sẵn thông tin cũ để sửa.
  - Chỉ thoát được **trước khi MC bấm Bắt đầu**.
- **BTC xóa người chơi** (trang `/control`, cần host key; không làm trên màn LED để khán giả không thấy):
  - Tìm theo tên / trường / SĐT-MSSV, gõ không dấu cũng được. Bấm Xóa rồi xác nhận.
  - Xóa được ở mọi giai đoạn. Người đó biến khỏi LED + bảng xếp hạng, mất tiến độ, trả lại 1 chỗ.
  - Điện thoại người bị xóa tự về form vào phòng, kèm thông báo. Họ vẫn vào lại được.

## Luồng chơi
- 3 chặng chơi tuần tự: Game 1 (10 lỗi Profile) → Game 2 (20 thẻ) → Game 3 (5 tình huống, mỗi tình huống 4 phương án). Tổng 35 ý.
- Phải xong chặng trước mới sang chặng sau.

## Chọn sai
- Áp dụng ở cả 3 chặng. Ở Game 1, chạm vào chỗ không phải lỗi (chạm trượt) cũng tính là sai.
- Mỗi lần sai:
  - **cộng phạt vào thời gian xếp hạng: Game 1 và Game 2 = 20 giây, Game 3 = 40 giây** mỗi lần sai.
    - 26/11/2026: tăng từ 10s lên 20s vì chơi thử thấy nhấn bừa rẻ hơn đọc kỹ.
    - 27/11/2026: Game 3 lên 40s vì 4 phương án dài, đọc mất ~1 phút/câu, nên 20s vẫn lợi cho người chọn bừa.
    - Server cộng dồn vào `players.penalty_ms` lúc chấm. Mức phạt nằm ở `private.penalty_ms_for_stage()` (migration 009).
  - **không khóa thao tác**, chọn lại được ngay;
  - hiện ngẫu nhiên một câu khích lệ.
- Đây là thay đổi so với đặc tả gốc (đặc tả ghi khóa 5 giây).
- Phạt không trừ vào đồng hồ 15 phút trên máy người chơi.
- Chọn đúng: hiện ngẫu nhiên một câu khen. Không hiện giải thích.

## Thời gian & kết thúc
- **Không có đồng hồ đếm ngược.** 15 phút chỉ là thời lượng dự kiến của chương trình.
- Điện thoại và LED hiện **đồng hồ đếm lên** (thời gian đã trôi qua kể từ khi Host bấm Bắt đầu) để người chơi và MC theo dõi.
- Người chơi làm tới khi về đích hoặc tới khi **Host bấm Kết thúc**. Không có gì tự đóng.
- Khi Host bấm Kết thúc: mọi máy khóa thao tác, kết quả được chốt và LED hiện Top 3.

## Xếp hạng
1. Người đã về đích (đủ 35 ý): xếp theo `thời gian về đích + tổng phạt`, thấp hơn đứng trên.
2. Người chưa về đích lúc Host bấm Kết thúc: xếp sau toàn bộ người đã về đích, theo số ý đúng giảm dần. Bằng số ý thì so `thời điểm đạt mốc đó + tổng phạt`.
3. Mọi mốc thời gian do server ghi (`now()` của DB), tính đến mili-giây.

## Dữ liệu
- Đề mẫu nằm trong `seed/*.json`. Các trường đáp án (`isError`, `answer`, `correct`, `reason`) chỉ nằm ở server, không gửi xuống client.
- `seed/messages.json`: 30 câu khích lệ và 30 câu khen. Đây là dữ liệu mẫu, BTC sẽ thay sau.
