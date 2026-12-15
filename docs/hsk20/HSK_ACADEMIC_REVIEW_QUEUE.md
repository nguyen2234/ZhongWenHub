# ZhongWenHub — Hàng đợi Kiểm duyệt Học thuật HSK 1–4

- **Nguyên tắc:** Không tự chuyển `academicApproved` từ `false` sang `true` khi chưa có chuyên gia tiếng Trung đối chiếu.

---

## 1. Các hạng mục cần chuyên gia học thuật duyệt

1. **64/70 bài nội dung AI-generated (`academicApproved = false`):**
   - **HSK 1 (9 bài phần `readingPassage`):** Bài 1, 3, 5, 6, 8, 9, 11, 12, 14.
   - **HSK 2 (15/15 bài):** toàn bộ 15 bài theo [`HSK14_HUMAN_REVIEW_MANIFEST.json`](../../data/hsk20/staging/HSK14_HUMAN_REVIEW_MANIFEST.json).
   - **HSK 3 (20/20 bài):** toàn bộ 20 bài.
   - **HSK 4 (20/20 bài):** toàn bộ 20 bài.
2. **Bản dịch tiếng Việt `optionsVi[]` bổ sung cho 24 câu hỏi HSK 1 (96 đáp án):**
   - Đã khớp ngữ cảnh và Pinyin hợp lệ 100%, chờ chuyên gia duyệt học thuật cuối cùng.
3. **110 câu hỏi đọc hiểu HSK 2–4 chưa có bản tiếng Trung (`questionZh` rỗng, `options` tiếng Việt):**
   - Cần biên soạn `questionZh`, `questionPinyin`, `options[]` tiếng Trung, `optionsPinyin[]`, `optionsVi[]` nếu muốn hiển thị song ngữ Trung–Việt đồng nhất như HSK 1.
4. **2 điểm Pinyin hội thoại cần xử lý trong DB:**
   - **HSK 3 — Bài 17 (`dialogue.lines[0]`):** sửa `Xǐao Lì` → `Xiǎo Lì`.
   - **HSK 4 — Bài 6 (`dialogue.lines[2]`):** xác nhận chuẩn ký hiệu thán từ `嗯` (`Ng` vs `Ńg`/`Ňg`/`Ǹg`).

## Xuất câu đọc hiểu từ nguồn staging để duyệt — 2026-12-15

- Bốn tệp `data/hsk30/staging/hsk{1,2,3,4}_reading_passages.json` chứa 36 câu hỏi, lần lượt 6/10/10/10. Có thể tách 144/144 phương án tiếng Trung và Pinyin từ văn bản sẵn có. Cả 36 câu thiếu mảng `optionsVi`. Đây là số liệu của staging, chưa đối chiếu toàn bộ 110 câu nêu trong báo cáo DB ở trên.
- `python scripts/hsk30/export_reading_review.py` in số lượng. Thêm `--output <đường-dẫn-tệp-mới.json>` để xuất bản đề xuất có nguồn, câu gốc, đáp án và cờ cần duyệt. Công cụ không ghi đè tệp có sẵn, không cập nhật DB và luôn giữ `PENDING_HUMAN_REVIEW`. Bản dịch và độ chính xác học thuật cần được người duyệt xác nhận.
- `python -m unittest discover -s scripts/hsk30 -p test_export_reading_review.py` đạt 3/3.

## Tài liệu đối chiếu bài đọc HSK 2–4 — 2026-12-15

- Nguồn bài tập normalized có 55 bài reading, gồm HSK2 15, HSK3 20 và HSK4 20. Cả 55 khớp duy nhất bài học theo tên và số bài trong snapshot/mapping. Các bài có prompt Hán/Pinyin và 220 phương án gốc.
- `python scripts/hsk30/export_lesson_reading_candidates.py` đếm ứng viên. Thêm `--output <tệp-mới.json>` để xuất kèm đường dẫn và SHA256 nguồn. Câu hỏi đích giữ `null` và trạng thái luôn chờ chuyên gia duyệt.
- `python -m unittest discover -s scripts/hsk30 -p test_export_lesson_reading_candidates.py` đạt 2/2, gồm trường hợp tên bài trùng.

### Đối chiếu câu hỏi với bản chụp bài học

- Trong 55 bài reading có tên khớp, 15 bài có câu hỏi đọc trong bản chụp, mỗi cấp HSK 2/3/4 có 5 bài và mỗi bài có 2 câu. 40 bài còn lại không có câu hỏi đọc trong bản chụp này.
- Không có `promptHanzi` nào trong 55 bài trùng nguyên văn sau khi chuẩn hóa khoảng trắng với `questionZh` của bài học tương ứng. Tệp xuất ghi `snapshotQuestionCount` và `exactPromptMatchIndices` (chỉ số bắt đầu từ 0) để hỗ trợ người duyệt. Chưa xác nhận câu nào là bản thay thế cho 110 câu còn thiếu.
- `python -m unittest discover -s scripts/hsk30 -p test_export_lesson_reading_candidates.py` hiện đạt 3/3. Không ghi dữ liệu học thuật vào DB.
