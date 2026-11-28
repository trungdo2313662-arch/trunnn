/* ==========================================================================
   Cấu hình Kho đề Giáo trình Tư Tưởng Hồ Chí Minh (2021) & Mẫu Prompt Gemini
   Các file js/bank-ch1.js -> js/bank-ch6.js nạp trước file này vào OFFICIAL_BANKS
   ========================================================================== */

window.TTHCMQuiz = window.TTHCMQuiz || {};
window.TTHCMQuiz.OFFICIAL_BANKS = window.TTHCMQuiz.OFFICIAL_BANKS || [];

// Phiên bản kho đề chính thức (dùng để tự động cập nhật kho 16 phần = 480 câu lên trình duyệt)
window.TTHCMQuiz.BANK_VERSION = "2026.2_full_6chapters";

// Gắn SAMPLE_DECKS trỏ tới toàn bộ kho đề 6 chương từ giáo trình
window.TTHCMQuiz.SAMPLE_DECKS = window.TTHCMQuiz.OFFICIAL_BANKS;

// Tỷ lệ phân bổ chuẩn 40 câu Thi thử bao hàm đủ 6 chương (5 + 7 + 8 + 8 + 6 + 6 = 40 câu)
window.TTHCMQuiz.EXAM_CHAPTER_QUOTAS = [
  { chapter: 1, count: 5, name: "Chương 1: Khái niệm, đối tượng, phương pháp & ý nghĩa" },
  { chapter: 2, count: 7, name: "Chương 2: Cơ sở, quá trình hình thành và phát triển" },
  { chapter: 3, count: 8, name: "Chương 3: Độc lập dân tộc và Chủ nghĩa xã hội" },
  { chapter: 4, count: 8, name: "Chương 4: Đảng Cộng sản VN và Nhà nước của dân, do dân, vì dân" },
  { chapter: 5, count: 6, name: "Chương 5: Đại đoàn kết toàn dân tộc và Đoàn kết quốc tế" },
  { chapter: 6, count: 6, name: "Chương 6: Văn hóa, Đạo đức và Con người" }
];

window.TTHCMQuiz.DEMO_GEMINI_SNIPPET = `Chắc chắn rồi! Dưới đây là bộ câu hỏi trắc nghiệm môn Tư tưởng Hồ Chí Minh được trích xuất theo đúng cấu trúc JSON chuẩn:

\`\`\`json
{
  "title": "Ôn tập mở rộng: Tư tưởng Hồ Chí Minh về Độc lập dân tộc",
  "category": "Chương 3",
  "description": "Bộ đề tạo thử nghiệm từ kết quả trả về của Gemini",
  "questions": [
    {
      "question": "Trong Cương lĩnh chính trị đầu tiên của Đảng, Hồ Chí Minh xác định mục tiêu chính trị hàng đầu của cách mạng Việt Nam là gì?",
      "options": {
        "A": "Đánh đổ địa chủ phong kiến chia ruộng đất cho dân cày trước tiên",
        "B": "Đánh đổ đế quốc chủ nghĩa Pháp và bọn phong kiến, làm cho nước Nam được hoàn toàn độc lập",
        "C": "Thiết lập ngay lập tức chế độ công hữu toàn phần về mọi tư liệu sản xuất",
        "D": "Thỏa hiệp với chính quyền thực dân để tiến hành cải cách dân chủ ôn hòa"
      },
      "answer": "B",
      "explanation": "Trong Chánh cương vắn tắt của Đảng, Hồ Chí Minh đặt nhiệm vụ chống đế quốc, giải phóng dân tộc lên hàng đầu (Giáo trình TTHCM 2021, tr. 75, 83)."
    },
    {
      "question": "Theo Hồ Chí Minh, nền độc lập dân tộc chân chính phải đáp ứng yêu cầu cốt lõi nào?",
      "options": {
        "A": "Chỉ cần được công nhận danh nghĩa ngoại giao trên trường quốc tế",
        "B": "Độc lập thật sự, hoàn toàn và triệt để trên tất cả các lĩnh vực, gắn với tự do, hạnh phúc của nhân dân",
        "C": "Tự trị về văn hóa dưới sự bảo hộ quân sự và tài chính của các cường quốc",
        "D": "Tách biệt hoàn toàn khỏi mọi quan hệ hợp tác quốc tế"
      },
      "answer": "B",
      "explanation": "Người khẳng định độc lập phải thật sự, hoàn toàn, triệt để (có ngoại giao, quân đội, tài chính riêng) và gắn liền với cơm no, áo ấm, hạnh phúc của nhân dân (Giáo trình TTHCM 2021, tr. 77–78)."
    },
    {
      "question": "Theo Hồ Chí Minh, cách mạng giải phóng dân tộc ở Việt Nam muốn giành thắng lợi triệt để phải đi theo con đường nào?",
      "options": {
        "A": "Con đường cải lương dân chủ của giai cấp tư sản dân tộc",
        "B": "Con đường cứu nước theo hệ tư tưởng phong kiến Cần Vương",
        "C": "Con đường cách mạng vô sản",
        "D": "Con đường bạo động cá nhân dựa vào sự viện trợ bên ngoài"
      },
      "answer": "C",
      "explanation": "Người khẳng định: \"Muốn cứu nước và giải phóng dân tộc không có con đường nào khác con đường cách mạng vô sản\" (Giáo trình TTHCM 2021, tr. 81)."
    }
  ]
}
\`\`\`

Chúc bạn ôn tập đạt kết quả cao nhất!`;

window.TTHCMQuiz.buildGeminiPrompt = function buildGeminiPrompt(opts) {
  const count = opts && opts.count ? opts.count : "30";
  const level = opts && opts.level ? opts.level : "standard";
  const topic = opts && opts.topic ? opts.topic.trim() : "";
  const includeExplain = opts && typeof opts.includeExplain === "boolean" ? opts.includeExplain : true;

  const countInstruction =
    count === "all"
      ? "hãy tạo đầy đủ câu hỏi quét hết toàn bộ mọi luận điểm, khái niệm và trích dẫn trong tài liệu, không bỏ sót ý nào (khoảng 30 câu mỗi phần)"
      : `hãy tạo đúng ${count} câu hỏi trắc nghiệm khách quan`;

  let levelInstruction = "Mức độ nhận biết và thông hiểu sâu bám sát Giáo trình Tư tưởng Hồ Chí Minh (Bộ GD&ĐT 2021).";
  if (level === "tricky") {
    levelInstruction =
      "Mức độ thông hiểu và vận dụng cao: tập trung phân biệt các luận điểm, khái niệm dễ nhầm lẫn (ví dụ: tiền đề quyết định nhất vs động lực xuất phát, dân là chủ vs dân làm chủ, bệnh gốc vs căn bệnh mẹ...). Phương án nhiễu phải có chiều sâu học thuật.";
  } else if (level === "exam") {
    levelInstruction =
      "Cấu trúc sát đề thi kết thúc học phần đại học: kết hợp câu hỏi khái niệm, phân tích luận điểm trích dẫn của Hồ Chí Minh, các kỳ Đại hội Đảng và vận dụng hiện nay.";
  }

  const topicLine = topic
    ? `Chủ đề trọng tâm: "${topic}".\n`
    : "Chủ đề: Môn Tư tưởng Hồ Chí Minh (bám sát tài liệu đính kèm bên dưới hoặc chuẩn Giáo trình Bộ GD&ĐT 2021).\n";

  const explainLine = includeExplain
    ? `  - "explanation": Giải thích rõ vì sao đáp án đó đúng (kèm trích dẫn trang giáo trình nếu có).`
    : `  - "explanation": "" (có thể để chuỗi rỗng hoặc ghi chú thật ngắn).`;

  return `Bạn là giảng viên chuyên sâu môn Tư tưởng Hồ Chí Minh. Dựa trên yêu cầu dưới đây, ${countInstruction} gồm 4 đáp án A, B, C, D (chỉ có 1 đáp án đúng duy nhất).

${topicLine}Yêu cầu chuyên môn: ${levelInstruction}
Lưu ý chất lượng câu hỏi:
- Hạn chế tối đa các câu hỏi mà 4 đáp án chỉ ghi cộc lốc các con số năm (ví dụ A. 1920, B. 1925...); hãy hỏi sâu vào nội dung tư tưởng, ý nghĩa sự kiện, luận điểm và tác phẩm. Các câu hỏi về kỳ Đại hội Đảng vẫn được phép hỏi bình thường.
- Độ dài 4 phương án A, B, C, D tương đương nhau để tránh lộ đáp án đúng.

QUAN TRỌNG — Hãy trả về KẾT QUẢ DUY NHẤT là 1 khối code JSON hợp lệ theo đúng mẫu dưới đây (không ghi "Câu 1:" vào trong chuỗi question, không ghi "A." vào đầu nội dung đáp án):

\`\`\`json
{
  "title": "Chương ... - Phần ...: Tên phần ôn tập",
  "category": "Chương ...",
  "description": "Mô tả ngắn nội dung bộ câu hỏi",
  "questions": [
    {
      "question": "Nội dung câu hỏi...",
      "options": {
        "A": "Nội dung phương án A",
        "B": "Nội dung phương án B",
        "C": "Nội dung phương án C",
        "D": "Nội dung phương án D"
      },
      "answer": "A",
      "explanation": "Giải thích ngắn gọn vì sao đúng..."
    }
  ]
}
\`\`\`

Quy tắc bắt buộc cho mỗi phần tử trong mảng "questions":
  - Đủ 4 trường "A", "B", "C", "D" trong "options".
  - "answer" chỉ nhận một trong 4 chữ cái in hoa: "A", "B", "C" hoặc "D" (phân bổ đều A, B, C, D).
${explainLine}

--- NỘI DUNG TÀI LIỆU / GIÁO TRÌNH CẦN TẠO CÂU HỎI (Dán vào bên dưới nếu có) ---
`;
};
