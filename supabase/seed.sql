-- FILE SINH TỰ ĐỘNG bởi scripts/build-seed.mjs – đừng sửa tay, sửa seed/*.json rồi chạy lại.
-- CẢNH BÁO: xóa toàn bộ tiến độ người chơi (player_progress) vì đáp án được nạp lại.
begin;
delete from public.player_progress where true;
delete from public.answer_keys where true;
delete from public.content where true;
insert into public.content (key, data) values ('game1', '{"title":"CV ứng tuyển Thực tập sinh Marketing","sections":[{"id":"header","heading":null,"segments":[{"id":"cv-photo","text":"[Ảnh selfie đeo kính râm, chụp ở quán cà phê]"},{"id":"cv-name","text":"TRẦN MINH ANH"},{"id":"cv-position","text":"Ứng tuyển: Thực tập sinh Marketing"},{"id":"cv-email","text":"Email: boylanhlung2k5@gmail.com"},{"id":"cv-phone","text":"SĐT: 0912 345 678"},{"id":"cv-address","text":"Địa chỉ: Quận 7, TP. Hồ Chí Minh"},{"id":"cv-personal","text":"Cân nặng: 52kg · Tình trạng hôn nhân: Độc thân"}]},{"id":"objective","heading":"MỤC TIÊU NGHỀ NGHIỆP","segments":[{"id":"cv-objective","text":"Mong muốn tìm một công việc lương cao, ổn định, ít áp lực."}]},{"id":"education","heading":"HỌC VẤN","segments":[{"id":"cv-school","text":"Đại học Swinburne Việt Nam – Ngành Truyền thông"},{"id":"cv-edu-time","text":"2023 – Hiện tại"},{"id":"cv-gpa","text":"GPA: 3.2/4.0"}]},{"id":"experience","heading":"KINH NGHIỆM LÀM VIỆC","segments":[{"id":"cv-job1-title","text":"Cộng tác viên Content – Công ty ABC Media"},{"id":"cv-job1-time","text":"06/2024 – 03/2024"},{"id":"cv-job1-desc","text":"Làm nhiều việc khác nhau ở công ty, được mọi người quý."},{"id":"cv-job2-title","text":"Trưởng ban Truyền thông – CLB Sự kiện trường"},{"id":"cv-job2-time","text":"09/2024 – Hiện tại"},{"id":"cv-job2-desc","text":"Lên kế hoạch nội dung cho 3 sự kiện, tăng 40% lượt theo dõi fanpage sau 6 tháng."}]},{"id":"skills","heading":"KỸ NĂNG","segments":[{"id":"cv-skill-office","text":"Thành thạo Microsof Ofice, Canva"},{"id":"cv-skill-english","text":"Tiếng Anh: Thành thạo như người bản xứ (IELTS 5.0)"},{"id":"cv-skill-soft","text":"Làm việc nhóm, quản lý thời gian"}]},{"id":"hobbies","heading":"SỞ THÍCH","segments":[{"id":"cv-hobby-good","text":"Đọc sách, chụp ảnh"},{"id":"cv-hobby-bad","text":"Ngủ nướng, chơi game xuyên đêm"}]},{"id":"reference","heading":"NGƯỜI THAM CHIẾU","segments":[{"id":"cv-reference","text":"Bà Nguyễn Thị Lan – Mẹ ruột – SĐT: 0909 123 456"}]}],"total":10}'::jsonb);
insert into public.content (key, data) values ('game2', '{"bins":[{"id":"chuan","label":"Chuẩn"},{"id":"nhieu","label":"Nhiễu"}],"cards":[{"id":"c01","text":"Nên chỉnh CV cho phù hợp với từng vị trí ứng tuyển."},{"id":"c02","text":"CV càng dài càng chứng tỏ nhiều kinh nghiệm."},{"id":"c03","text":"Tìm hiểu về công ty trước buổi phỏng vấn."},{"id":"c04","text":"Sinh viên năm nhất chưa cần quan tâm đến định hướng nghề nghiệp."},{"id":"c05","text":"Kinh nghiệm hoạt động CLB, dự án ở trường cũng có giá trị trong CV."},{"id":"c06","text":"Cứ nộp thật nhiều nơi bằng cùng một CV là kiểu gì cũng đậu."},{"id":"c07","text":"Gửi email cảm ơn sau buổi phỏng vấn là điểm cộng."},{"id":"c08","text":"Hỏi nhà tuyển dụng câu hỏi khi phỏng vấn là thiếu lịch sự."},{"id":"c09","text":"Dùng số liệu cụ thể để mô tả thành tích (vd: tăng 30% doanh số)."},{"id":"c10","text":"Điểm GPA là yếu tố duy nhất nhà tuyển dụng quan tâm."},{"id":"c11","text":"Hồ sơ LinkedIn nên đồng nhất với thông tin trong CV."},{"id":"c12","text":"Nói xấu công ty cũ cho thấy mình thẳng thắn."},{"id":"c13","text":"Đến phỏng vấn sớm 10–15 phút."},{"id":"c14","text":"Kỹ năng mềm không quan trọng bằng bằng cấp."},{"id":"c15","text":"Xuất CV ra file PDF và đặt tên file rõ ràng."},{"id":"c16","text":"Thực tập không lương thì không đáng để ghi vào CV."},{"id":"c17","text":"Chuẩn bị câu trả lời cho câu hỏi \"Hãy giới thiệu về bản thân\"."},{"id":"c18","text":"Phỏng vấn online thì mặc gì cũng được vì chỉ thấy nửa người."},{"id":"c19","text":"Nhận phản hồi từ thầy cô, anh chị đi trước để sửa CV."},{"id":"c20","text":"Bị từ chối một lần nghĩa là mình không hợp với ngành đó."}],"total":20}'::jsonb);
insert into public.content (key, data) values ('game3', '{"scenarios":[{"id":"s1","sender":{"name":"Chị Hạnh – HR","role":"hr"},"messages":["Chào em, chị là Hạnh bên nhân sự công ty XYZ.","Chị đã xem CV của em, em có thể phỏng vấn vào 9h sáng thứ Năm này không?"],"options":[{"id":"s1a","text":"Dạ em chào chị, em cảm ơn chị đã liên hệ. Em xác nhận tham gia phỏng vấn lúc 9h thứ Năm ạ. Chị cho em xin địa chỉ hoặc link phỏng vấn nhé."},{"id":"s1b","text":"Ok chị."},{"id":"s1c","text":"Thứ Năm em bận đi chơi rồi, hôm khác được không chị?"},{"id":"s1d","text":"Dạ cho em hỏi lương bao nhiêu trước rồi em mới đi phỏng vấn ạ."}]},{"id":"s2","sender":{"name":"Anh Tuấn – Trưởng nhóm","role":"boss"},"messages":["Em ơi, báo cáo tuần anh giao hôm thứ Hai, deadline chiều nay 5h.","Em làm tới đâu rồi?"],"options":[{"id":"s2a","text":"Dạ em đang làm ạ."},{"id":"s2b","text":"Dạ em đã xong 70%, còn phần số liệu kênh TikTok. Em dự kiến gửi anh lúc 4h để anh kịp xem ạ."},{"id":"s2c","text":"Em quên mất, giờ em làm liền ạ."},{"id":"s2d","text":"Dạ việc nhiều quá, anh giao cho bạn khác được không ạ?"}]},{"id":"s3","sender":{"name":"Anh Tuấn – Trưởng nhóm","role":"boss"},"messages":["Bài đăng em lên sáng nay bị sai giá sản phẩm, khách đang bình luận hỏi rất nhiều.","Chuyện gì vậy em?"],"options":[{"id":"s3a","text":"Dạ do bên thiết kế gửi em file sai ạ."},{"id":"s3b","text":"Dạ lỗi nhỏ thôi anh, chắc khách không để ý đâu."},{"id":"s3c","text":"Dạ em xin lỗi anh, em đã không kiểm tra lại trước khi đăng. Em sửa bài ngay và trả lời các bình luận, từ giờ em sẽ đối chiếu bảng giá trước khi đăng ạ."},{"id":"s3d","text":"Em xóa bài luôn nha anh."}]},{"id":"s4","sender":{"name":"Chị Hạnh – HR","role":"hr"},"messages":["Cảm ơn em đã tham gia phỏng vấn hôm qua.","Rất tiếc lần này công ty chưa thể tiếp nhận em vào vị trí thực tập. Chúc em may mắn nhé!"],"options":[{"id":"s4a","text":"Vâng."},{"id":"s4b","text":"Sao em trả lời tốt vậy mà vẫn bị loại ạ?"},{"id":"s4c","text":"Công ty chị cũng không phù hợp với em lắm."},{"id":"s4d","text":"Dạ em cảm ơn chị đã thông báo. Nếu được, chị có thể góp ý giúp em điểm cần cải thiện không ạ? Em mong có dịp ứng tuyển lại trong tương lai."}]},{"id":"s5","sender":{"name":"Anh Tuấn – Trưởng nhóm","role":"boss"},"messages":["Tuần này team cần thêm người hỗ trợ sự kiện cuối tuần.","Em có tham gia được không? Anh biết em đang có lịch thi."],"options":[{"id":"s5a","text":"Dạ được anh, em sẽ cố gắng hết sức ạ."},{"id":"s5b","text":"Dạ tuần này em thi cuối kỳ vào sáng thứ Bảy, em có thể hỗ trợ từ chiều thứ Bảy và cả Chủ nhật. Anh xem như vậy có ổn không ạ?"},{"id":"s5c","text":"Em không đi được đâu anh."},{"id":"s5d","text":"Dạ có tính thêm lương không anh?"}]}],"total":5}'::jsonb);
insert into public.content (key, data) values ('messages', '{"encourage":["Nháp thôi mà, sửa lại là chuẩn!","Chưa trúng, thở một nhịp rồi thử lại nha!","Bản nháp nào cũng cần vài nét tẩy.","Gần lắm rồi, nhìn kỹ thêm chút nữa!","Sai một lần, nhớ cả đời. Thử lại nào!","Đo Đỏ tin bạn làm được!","Không sao, người giỏi cũng từng nháp nhiều lần.","Tẩy nhẹ một nét, viết lại đẹp hơn!","Nhìn lại một chút, đáp án ở ngay đó!","Chậm mà chắc, lần này sẽ trúng!","Lệch nhẹ thôi, chỉnh lại là đẹp!","Bình tĩnh, đáp án đang chờ bạn đó!","Dám thử là đã hơn nhiều người rồi!","Nháp hỏng một tờ, còn cả tập giấy mà!","Đọc lại một lượt, bạn sẽ thấy ngay.","Hít sâu, nhìn kỹ, chọn lại nào!","Sai để biết đúng, tiếp tục thôi!","Mỗi lần sửa là một lần tiến bộ.","Đo Đỏ cũng từng nháp sai đó, hihi!","Thêm một lần thử, thêm một bước gần đích!","Đừng vội, độ chính xác mới là chìa khóa.","Chưa đúng ý nhà tuyển dụng, thử góc nhìn khác nhé!","Nét nháp này chưa chuẩn, nét sau sẽ chuẩn!","Từ từ thôi, đích vẫn ở đó chờ bạn.","Cú trượt nhỏ, không ảnh hưởng tinh thần lớn!","Nghĩ như một nhà tuyển dụng xem nào!","Chấp nhận draft, dám thử lại!","Gạch đi, viết lại, vẫn là bạn đỉnh nhất!","Một nhịp nghỉ để quay lại mạnh hơn!","Chọn lại ngay thôi, bạn làm được mà!"],"praise":["Đỉnh nóc!","Kịch trần!","Tuyệt cà là vời!","10 điểm không có nhưng!","Hết nước chấm!","Nét căng!","Cháy quá bồ ơi!","Uy tín luôn!","Ngon lành cành đào!","Slay quá!","Gét gô!","Chuẩn đét!","Xong trong một nốt nhạc!","Nhảy số cực nhanh!","Không trượt phát nào!","Xong cái rụp!","Chuẩn không cần chỉnh!","Tuyệt vời ông mặt trời!","Out trình thực sự!","Dân chuyên có khác!","Xứng danh cao thủ!","Lên trình thấy rõ!","Mở khóa thành tựu mới!","Hào quang nhân vật chính!","Làm tốt lắm bồ ơi!","Duyệt cái rẹt!","Nuốt chửng deadline!","Bấm đâu trúng đó!","Chuẩn phong cách Pro!","Tiến thẳng về đích!"]}'::jsonb);
insert into public.answer_keys (item_id, stage, correct) values
  ('cv-photo', 1, 'tap'),
  ('cv-email', 1, 'tap'),
  ('cv-personal', 1, 'tap'),
  ('cv-objective', 1, 'tap'),
  ('cv-job1-time', 1, 'tap'),
  ('cv-job1-desc', 1, 'tap'),
  ('cv-skill-office', 1, 'tap'),
  ('cv-skill-english', 1, 'tap'),
  ('cv-hobby-bad', 1, 'tap'),
  ('cv-reference', 1, 'tap'),
  ('c01', 2, 'chuan'),
  ('c02', 2, 'nhieu'),
  ('c03', 2, 'chuan'),
  ('c04', 2, 'nhieu'),
  ('c05', 2, 'chuan'),
  ('c06', 2, 'nhieu'),
  ('c07', 2, 'chuan'),
  ('c08', 2, 'nhieu'),
  ('c09', 2, 'chuan'),
  ('c10', 2, 'nhieu'),
  ('c11', 2, 'chuan'),
  ('c12', 2, 'nhieu'),
  ('c13', 2, 'chuan'),
  ('c14', 2, 'nhieu'),
  ('c15', 2, 'chuan'),
  ('c16', 2, 'nhieu'),
  ('c17', 2, 'chuan'),
  ('c18', 2, 'nhieu'),
  ('c19', 2, 'chuan'),
  ('c20', 2, 'nhieu'),
  ('s1', 3, 's1a'),
  ('s2', 3, 's2b'),
  ('s3', 3, 's3c'),
  ('s4', 3, 's4d'),
  ('s5', 3, 's5b');
insert into public.app_config (key, value) values ('host_key_sha256', '9d96714b0c8dfdffc4cf8feee9547f81d0c980fbc596e0e04af170d38d4ddda7')
  on conflict (key) do update set value = excluded.value;
commit;
