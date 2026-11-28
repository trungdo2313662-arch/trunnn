# Web Quiz & Thi Thử Tư Tưởng Hồ Chí Minh (Trọn bộ 6 Chương Giáo trình 2021 & Gemini Import)

Ứng dụng web ôn tập và thi thử trắc nghiệm 4 đáp án **A, B, C, D** môn **Tư tưởng Hồ Chí Minh**, viết bằng **HTML / CSS / JavaScript thuần** (mở file chạy ngay, không cần cài server).

## Cấu trúc dự án
```text
tthcm-quiz/
├── index.html          ← Mở file này bằng trình duyệt để dùng ngay
├── README.md           ← Hướng dẫn sử dụng
├── css/
│   └── styles.css      ← Giao diện Sáng / Tối
└── js/
    ├── bank-ch1.js     ← Chương 1 (Phần 1, Phần 2 — 60 câu)
    ├── bank-ch2.js     ← Chương 2 (Phần 1, Phần 2, Phần 3 — 90 câu)
    ├── bank-ch3.js     ← Chương 3 (Phần 1, Phần 2, Phần 3 — 90 câu)
    ├── bank-ch4.js     ← Chương 4 (Phần 1, Phần 2, Phần 3 — 90 câu)
    ├── bank-ch5.js     ← Chương 5 (Phần 1, Phần 2 — 60 câu)
    ├── bank-ch6.js     ← Chương 6 (Phần 1, Phần 2, Phần 3 — 90 câu)
    ├── sample-data.js  ← Cấu hình cơ cấu Thi thử 40 câu & Prompt Gemini
    ├── parser.js       ← Bộ đọc code JSON / văn bản thông minh từ Gemini
    └── app.js          ← Logic Chế độ Ôn tập, Thi thử 40 câu & LocalStorage
```

## Tính năng chính
1. **Kho đề 6 Chương chia theo Phần (16 phần • 480 câu):**
   - Bám sát từng mục lớn nhỏ từ trang 11 đến trang 265 của *Giáo trình Tư tưởng Hồ Chí Minh (Bộ GD&ĐT, 2021)*.
   - Mỗi câu đều kèm lời giải thích và trích dẫn trang sách, tập trung vào bản chất lý luận, luận điểm trích dẫn và các kỳ Đại hội Đảng (không hỏi cộc lốc năm rời rạc).
2. **Chế độ Thi thử 40 câu bao hàm đủ 6 chương:**
   - Tự động chọn ngẫu nhiên đúng 40 câu phủ kín 6 chương (**Chương 1:** 5 câu • **Chương 2:** 7 câu • **Chương 3:** 8 câu • **Chương 4:** 8 câu • **Chương 5:** 6 câu • **Chương 6:** 6 câu).
   - Có đồng hồ đếm ngược (mặc định 45 phút), đánh dấu câu phân vân (`⚑`), đổi đáp án thoải mái trước khi nộp, chấm **thang điểm 10** và phân tích tỷ lệ đúng của từng chương.
3. **Chế độ Ôn tập từng phần & Ôn riêng câu sai:**
   - Chọn đáp án báo Đúng/Sai tức thì kèm giải thích, tự động lưu các câu sai để ôn lại riêng.
4. **Đưa thẳng Code từ Gemini lên tạo đề mở rộng:**
   - Tích hợp nút Copy Prompt chuẩn và ô dán code JSON / văn bản tự lọc ký tự thừa.
