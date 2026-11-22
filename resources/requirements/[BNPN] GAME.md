## **1\. Thông tin chung**

* **Tên game:** ĐO ĐỎ “ĐỌ” NHÁP (Chung kết Unitour *Bản Nháp Phác Nghề* tại Swinburne).  
* **Đối tượng:** \~90 sinh viên có **Thẻ Bản Lĩnh** từ 3 trường (Greenwich, FPT, Swinburne).  
* **Nền tảng:** Web App 2 màn hình (Điện thoại người chơi \+ Màn hình LED hiển thị phòng chờ, tiến độ live và BXH).  
* **Thời lượng:** 15 phút (900 giây), thi đấu liền mạch 3 chặng, không loại trực tiếp.  
* **Tinh thần:** Tích cực, khuyến khích thử và sửa sai (không dùng mộc đỏ/hiệu ứng chê bai).  
* **Giải thưởng:** Top 3 về đích nhanh nhất (RAM 7 triệu, Tai nghe BOSE 5 triệu, quà tài trợ).

## **2\. Phân luồng vận hành**

1. **Check-in:** Nhân sự kiểm Thẻ Bản Lĩnh tại cửa (bỏ mã PIN web).  
2. **Phòng chờ (Lobby):** Quét QR trên LED → Nhập Họ tên \+ Trường \+ SĐT/MSSV. Web tự động Pre-load dữ liệu và lưu localStorage chống rớt mạng/F5.  
3. **Xuất phát:** MC đếm ngược, Host bấm **Bắt đầu** → Đồng loạt mở đề và chạy đồng hồ trên mọi máy.  
4. **Thi đấu:** Chạy liền mạch Game 1 → 2 → 3\. LED cập nhật thanh tiến độ trực tiếp để MC dẫn dắt.  
5. **Chốt giải:** Hết 15 phút (hoặc đủ người về đích), công bố Top 3 trên LED và trao giải.

## **3\. Chi tiết 3 chặng game**

* **Luật "Sửa Nháp" chung:** Chọn sai không reset lại từ đầu; màn hình rung nhẹ, hiện thông báo khích lệ và **khóa thao tác 5 giây** (chống bấm bừa) rồi cho chọn lại đến khi đúng.  
* **Chống nhìn bài:** Xáo trộn ngẫu nhiên (Shuffle) thứ tự thẻ và đáp án trên từng máy.

| Chặng | Nội dung | Quy mô | Thao tác |
| ----- | ----- | ----- | ----- |
| **Game 1** | Soi lỗi CV | 10 lỗi | Chạm trực tiếp vào 10 điểm chưa chuẩn trên mẫu CV. |
| **Game 2** | Lọc thông tin | 20 thẻ | Kéo thả/vuốt từng thẻ vào đúng rổ (Chuẩn vs. Nhiễu). |
| **Game 3** | Xử lý tình huống | 5 câu | Giao diện Chat với HR/Sếp; chọn 1 phương án tối ưu nhất. |

## **4\. Cách tính thắng thua (Time Attack)**

* **Nguyên tắc:** Xếp hạng theo **thời gian hoàn thành nhanh nhất** (tính đến mili-giây trên server) sau khi làm đúng trọn vẹn 35 ý.  
* **Dự phòng:** Nếu hết 15 phút chưa đủ 3 người về đích, xét theo số ý hoàn thành nhiều nhất → người chạm mốc đó sớm hơn.  
* **Hiển thị BXH trên LED:** 3 cột minh bạch Hạng \| Họ tên & Trường \| Thời gian (phút:giây).

