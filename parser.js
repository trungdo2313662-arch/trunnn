/* ==========================================================================
   Bộ phân tích thông minh (Smart Gemini Code & Text Parser)
   Hỗ trợ:
   1. Khối code ```json ... ``` hoặc ```js ... ``` copy trực tiếp từ Gemini
   2. JSON thuần / JS Object Array (có dấu phẩy thừa, nháy đơn, biến const = ...)
   3. Cấu trúc Gemini Quiz nội bộ (answerOptions / isCorrect / rationale)
   4. Văn bản trắc nghiệm thường (Câu 1: ... A. ... B. ... C. ... D. ... Đáp án: A)
   ========================================================================== */

window.TTHCMQuiz = window.TTHCMQuiz || {};

(function initParser(ns) {
  const LETTERS = ["A", "B", "C", "D"];

  function uid(prefix) {
    return `${prefix || "q"}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function cleanQuestionPrefix(str) {
    if (!str) return "";
    return String(str)
      .trim()
      .replace(/^(?:[-*•]\s+)?\*{0,2}(?:Câu\s*(?:hỏi)?\s*\d+|Question\s*\d+|\d+)\*{0,2}\s*[:.)\-]\s*\*{0,2}\s*/i, "")
      .trim();
  }

  function cleanOptionPrefix(str) {
    if (str == null) return { text: "", starred: false };
    let raw = String(str).trim();
    let starred = false;

    if (/^\*+\s*[A-Da-d][\s.):\-]/.test(raw) || /^\[x\]\s*/i.test(raw)) {
      starred = true;
      raw = raw.replace(/^\*+\s*/, "").replace(/^\[x\]\s*/i, "");
    }

    raw = raw
      .replace(/^\*{0,2}[A-Da-d]\*{0,2}\s*[.):\-]\s*/, "")
      .trim();

    if (/^\*+/.test(raw) && raw.length > 1 && !raw.startsWith("**")) {
      starred = true;
      raw = raw.replace(/^\*+\s*/, "").trim();
    }

    return { text: raw, starred };
  }

  /* Chuyển đổi chuỗi JS Object lỏng lẻo sang JSON chuẩn an toàn */
  function repairJsonLike(input) {
    let s = input.trim();

    // Bỏ khai báo biến đầu dòng như const quiz = ..., export default ...
    s = s.replace(/^(?:export\s+default\s+|(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*|window\.[A-Za-z_$][\w$.]*\s*=\s*)/, "");
    s = s.replace(/;\s*$/, "");

    // Quét ký tự để xử lý comment, nháy đơn -> nháy kép, xuống dòng trong chuỗi
    let out = "";
    let i = 0;
    const len = s.length;
    let inSingle = false;
    let inDouble = false;

    while (i < len) {
      const ch = s[i];
      const next = s[i + 1];

      if (!inSingle && !inDouble) {
        // Comment //
        if (ch === "/" && next === "/") {
          while (i < len && s[i] !== "\n") i++;
          continue;
        }
        // Comment /* ... */
        if (ch === "/" && next === "*") {
          i += 2;
          while (i < len && !(s[i] === "*" && s[i + 1] === "/")) i++;
          i += 2;
          continue;
        }
        if (ch === '"') {
          inDouble = true;
          out += '"';
          i++;
          continue;
        }
        if (ch === "'") {
          inSingle = true;
          out += '"';
          i++;
          continue;
        }
        out += ch;
        i++;
      } else if (inDouble) {
        if (ch === "\\") {
          out += ch + (next || "");
          i += 2;
          continue;
        }
        if (ch === '"') {
          inDouble = false;
          out += '"';
          i++;
          continue;
        }
        if (ch === "\n") {
          out += "\\n";
          i++;
          continue;
        }
        if (ch === "\r") {
          i++;
          continue;
        }
        out += ch;
        i++;
      } else if (inSingle) {
        if (ch === "\\") {
          if (next === "'") {
            out += "'";
            i += 2;
            continue;
          }
          out += ch + (next || "");
          i += 2;
          continue;
        }
        if (ch === '"') {
          out += '\\"';
          i++;
          continue;
        }
        if (ch === "'") {
          inSingle = false;
          out += '"';
          i++;
          continue;
        }
        if (ch === "\n") {
          out += "\\n";
          i++;
          continue;
        }
        if (ch === "\r") {
          i++;
          continue;
        }
        out += ch;
        i++;
      }
    }

    // Thêm dấu nháy kép cho key không có nháy (bỏ qua nội dung nằm bên trong chuỗi "...")
    out = out.replace(/("(?:\\.|[^"\\])*")|([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, (match, strLit, p1, key, p3) => {
      if (strLit) return strLit;
      return `${p1}"${key}"${p3}`;
    });

    // Xóa dấu phẩy thừa trước } hoặc ] (bỏ qua nội dung nằm bên trong chuỗi "...")
    out = out.replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (match, strLit, closePart) => {
      if (strLit) return strLit;
      return closePart;
    });

    return out;
  }

  /* Tách các đoạn ngoặc cân bằng {...} hoặc [...] lớn nhất trong văn bản */
  function extractBalancedBlocks(text) {
    const results = [];
    for (let start = 0; start < text.length; start++) {
      const open = text[start];
      if (open !== "{" && open !== "[") continue;
      const close = open === "{" ? "}" : "]";

      let depth = 0;
      let inStr = false;
      let quoteChar = "";

      for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (inStr) {
          if (c === "\\") {
            i++;
            continue;
          }
          if (c === quoteChar) {
            inStr = false;
          }
          continue;
        }
        if (c === '"' || c === "'") {
          inStr = true;
          quoteChar = c;
          continue;
        }
        if (c === open) depth++;
        else if (c === close) {
          depth--;
          if (depth === 0) {
            results.push(text.slice(start, i + 1));
            start = i;
            break;
          }
        }
      }
    }
    return results;
  }

  function tryParseStructuredCandidates(rawText) {
    const candidates = [];

    // 1. Ưu tiên nội dung trong khối ``` ... ```
    const fenceRegex = /```(?:json|javascript|js|ts|txt)?\s*([\s\S]*?)```/gi;
    let m;
    while ((m = fenceRegex.exec(rawText)) !== null) {
      if (m[1] && m[1].trim()) {
        candidates.push(m[1].trim());
      }
    }

    // 2. Toàn bộ chuỗi gốc
    candidates.push(rawText.trim());

    // 3. Các khối ngoặc cân bằng {...} hoặc [...]
    const balanced = extractBalancedBlocks(rawText);
    for (const b of balanced) {
      if (b.length > 20) candidates.push(b);
    }

    for (const cand of candidates) {
      if (!cand) continue;
      // Thử JSON chuẩn trước
      try {
        const parsed = JSON.parse(cand);
        if (parsed && typeof parsed === "object") {
          return { data: parsed, format: "json" };
        }
      } catch (_) {
        // Bỏ qua, thử sửa cú pháp JS
      }

      // Thử sửa cú pháp JS Object sang JSON
      try {
        const repaired = repairJsonLike(cand);
        const parsed = JSON.parse(repaired);
        if (parsed && typeof parsed === "object") {
          return { data: parsed, format: "js-object" };
        }
      } catch (_) {
        // Tiếp tục ứng viên kế tiếp
      }
    }

    return null;
  }

  function resolveAnswerIndex(rawAnswer, options, isOneBasedNumbers) {
    if (rawAnswer === undefined || rawAnswer === null || rawAnswer === "") {
      return -1;
    }

    if (typeof rawAnswer === "number" && Number.isInteger(rawAnswer)) {
      if (isOneBasedNumbers && rawAnswer >= 1 && rawAnswer <= 4) {
        return rawAnswer - 1;
      }
      if (rawAnswer >= 0 && rawAnswer <= 3) return rawAnswer;
      if (rawAnswer >= 1 && rawAnswer <= 4) return rawAnswer - 1;
    }

    const str = String(rawAnswer).trim();
    if (!str) return -1;

    // Dạng "A", "B", "Đáp án C", "C. ..."
    const letterMatch = str.match(/^(?:đáp\s*án\s*(?:đúng\s*(?:là)?)?\s*:?\s*)?([A-Da-d])(?:\b|[.):\s]|$)/i);
    if (letterMatch && str.length <= 16) {
      return LETTERS.indexOf(letterMatch[1].toUpperCase());
    }

    // Dạng chuỗi số "0".."4"
    if (/^\d$/.test(str)) {
      const n = parseInt(str, 10);
      if (isOneBasedNumbers && n >= 1 && n <= 4) return n - 1;
      if (n >= 0 && n <= 3) return n;
      if (n === 4) return 3;
    }

    // So khớp nội dung trực tiếp với 1 trong 4 đáp án
    const cleanedAns = cleanOptionPrefix(str).text.toLowerCase();
    for (let idx = 0; idx < options.length; idx++) {
      if (options[idx].toLowerCase() === cleanedAns || options[idx].toLowerCase() === str.toLowerCase()) {
        return idx;
      }
    }

    // Cuối cùng thử chữ cái đầu dạng "B. Nội dung..."
    const prefixLetter = str.match(/^([A-Da-d])\s*[.):\-]/);
    if (prefixLetter) {
      return LETTERS.indexOf(prefixLetter[1].toUpperCase());
    }

    return -1;
  }

  function normalizeStructuredQuestions(rawList) {
    const warnings = [];
    const questions = [];

    // Kiểm tra hệ số đếm đáp án số (0..3 hay 1..4)
    const numericAnswers = rawList
      .map((item) => item && (item.answer ?? item.correct ?? item.correctAnswer ?? item.correctIndex ?? item.dapAn ?? item.dap_an))
      .filter((v) => typeof v === "number" || (typeof v === "string" && /^\d$/.test(v.trim())))
      .map((v) => Number(v));

    const hasFour = numericAnswers.includes(4);
    const hasZero = numericAnswers.includes(0);
    const isOneBasedNumbers = hasFour && !hasZero;

    rawList.forEach((item, index) => {
      if (!item || typeof item !== "object") return;

      const rawQ =
        item.question ??
        item.q ??
        item.text ??
        item.prompt ??
        item.cau_hoi ??
        item.cauHoi ??
        item.content ??
        item.title ??
        "";

      const questionText = cleanQuestionPrefix(rawQ);
      if (!questionText) return;

      let options = [];
      let detectedCorrectFromOption = -1;
      let rationaleFromOption = "";

      const rawOpts =
        item.options ??
        item.answerOptions ??
        item.choices ??
        item.answers ??
        item.dap_an_lua_chon ??
        item.phuong_an ??
        item.lua_chon;

      if (Array.isArray(rawOpts)) {
        rawOpts.slice(0, 4).forEach((opt, idx) => {
          if (opt && typeof opt === "object") {
            const labelText = opt.text ?? opt.answer ?? opt.content ?? opt.label ?? opt.value ?? "";
            const cleaned = cleanOptionPrefix(labelText);
            options.push(cleaned.text);
            if (opt.isCorrect === true || opt.correct === true || cleaned.starred) {
              detectedCorrectFromOption = idx;
              if (opt.rationale || opt.explanation) {
                rationaleFromOption = String(opt.rationale || opt.explanation).trim();
              }
            }
          } else {
            const cleaned = cleanOptionPrefix(opt);
            options.push(cleaned.text);
            if (cleaned.starred) detectedCorrectFromOption = idx;
          }
        });
      } else if (rawOpts && typeof rawOpts === "object") {
        LETTERS.forEach((L, idx) => {
          const val = rawOpts[L] ?? rawOpts[L.toLowerCase()] ?? rawOpts[String(idx)] ?? rawOpts[String(idx + 1)];
          const cleaned = cleanOptionPrefix(val ?? "");
          options.push(cleaned.text);
          if (cleaned.starred) detectedCorrectFromOption = idx;
        });
      } else {
        // Trường hợp A, B, C, D nằm trực tiếp trên object câu hỏi
        const directCandidates = [
          item.A ?? item.a ?? item.optionA ?? item.optA ?? item.dapAnA ?? item.dap_an_a,
          item.B ?? item.b ?? item.optionB ?? item.optB ?? item.dapAnB ?? item.dap_an_b,
          item.C ?? item.c ?? item.optionC ?? item.optC ?? item.dapAnC ?? item.dap_an_c,
          item.D ?? item.d ?? item.optionD ?? item.optD ?? item.dapAnD ?? item.dap_an_d
        ];
        if (directCandidates.some((v) => v !== undefined)) {
          directCandidates.forEach((val, idx) => {
            const cleaned = cleanOptionPrefix(val ?? "");
            options.push(cleaned.text);
            if (cleaned.starred) detectedCorrectFromOption = idx;
          });
        }
      }

      // Đảm bảo đủ 4 đáp án A, B, C, D
      while (options.length < 4) {
        options.push(`Phương án ${LETTERS[options.length]} (chưa có nội dung)`);
      }
      options = options.slice(0, 4);

      if (options.some((o) => !o || o.includes("(chưa có nội dung)"))) {
        warnings.push(`Câu ${index + 1} chưa đủ 4 phương án A, B, C, D — bạn hãy kiểm tra lại ở phần Xem trước.`);
      }

      const rawAns =
        item.answer ??
        item.correct ??
        item.correctAnswer ??
        item.correctIndex ??
        item.correct_answer ??
        item.dapAn ??
        item.dap_an ??
        item.dap_an_dung ??
        item.key;

      let correctIndex = resolveAnswerIndex(rawAns, options, isOneBasedNumbers);
      if (correctIndex === -1 && detectedCorrectFromOption !== -1) {
        correctIndex = detectedCorrectFromOption;
      }
      if (correctIndex < 0 || correctIndex > 3) {
        correctIndex = 0;
        warnings.push(`Câu ${index + 1} chưa xác định rõ đáp án đúng, hệ thống tạm chọn A — bạn có thể bấm đổi sang B/C/D ở bảng Xem trước.`);
      }

      const explanation = String(
        item.explanation ??
          item.explain ??
          item.rationale ??
          item.giai_thich ??
          item.giaiThich ??
          item.loi_giai ??
          rationaleFromOption ??
          item.hint ??
          ""
      ).trim();

      questions.push({
        id: item.id ? String(item.id) : uid("q"),
        question: questionText,
        options,
        correctIndex,
        explanation
      });
    });

    return { questions, warnings };
  }

  /* ==================== PARSER VĂN BẢN THƯỜNG ==================== */
  function parsePlainTextQuiz(rawText) {
    const warnings = [];
    let text = rawText.replace(/\r\n/g, "\n").trim();

    // Tách bảng đáp án cuối bài nếu có (VD: "ĐÁP ÁN: 1.A 2.B 3-C 4:D")
    const answerKeyMap = {};
    const footerKeyMatch = text.match(/\n\s*(?:BẢNG\s*ĐÁP\s*ÁN|ĐÁP\s*ÁN\s*THAM\s*KHẢO|KEY)\s*:?\s*\n?([\s\S]+)$/i);
    if (footerKeyMatch) {
      const tail = footerKeyMatch[1];
      const pairRegex = /(\d+)\s*[.:\-]?\s*([A-Da-d])\b/g;
      let pm;
      let countPairs = 0;
      while ((pm = pairRegex.exec(tail)) !== null) {
        answerKeyMap[parseInt(pm[1], 10)] = LETTERS.indexOf(pm[2].toUpperCase());
        countPairs++;
      }
      if (countPairs >= 2) {
        text = text.slice(0, footerKeyMatch.index).trim();
      }
    }

    // Tách các khối câu hỏi theo dòng bắt đầu bằng "Câu 1:" hoặc "1."
    const blockSplitter = /(?:^|\n)(?=\s*\*{0,2}(?:Câu\s*(?:hỏi)?\s*\d+|\d+\s*[.)])\s*)/gi;
    let blocks = text
      .split(blockSplitter)
      .map((b) => b.trim())
      .filter(Boolean);

    // Nếu người dùng chỉ dán đúng 1 câu không có chữ "Câu 1"
    if (blocks.length <= 1 && /(?:^|\n)\s*\*?[A-D][.):]\s+/m.test(text)) {
      blocks = [text];
    }

    const questions = [];

    blocks.forEach((block, idx) => {
      const numMatch = block.match(/^\*{0,2}(?:Câu\s*(?:hỏi)?\s*(\d+)|(\d+)\s*[.)])/i);
      const qNumber = numMatch ? parseInt(numMatch[1] || numMatch[2], 10) : idx + 1;

      let working = block;
      let explanation = "";
      let explicitAnswer = -1;

      // Bóc tách Giải thích (hỗ trợ cả **Giải thích:** và Giải thích:)
      const expMatch = working.match(
        /(?:^|\n)\s*(?:[-*•]\s+)?\*{0,2}(?:Giải\s*thích|Lời\s*giải|Hướng\s*dẫn)\*{0,2}\s*[:\-]\s*\*{0,2}\s*([\s\S]+)$/i
      );
      if (expMatch) {
        explanation = expMatch[1].trim();
        working = working.slice(0, expMatch.index).trim();
      }

      // Bóc tách dòng Đáp án: B (hỗ trợ cả **Đáp án đúng:** **B**)
      const ansMatch = working.match(
        /(?:^|\n)\s*(?:[-*•]\s+)?\*{0,2}(?:Đáp\s*án(?:\s*đúng)?|Answer|Chọn)\*{0,2}\s*[:\-]?\s*\*{0,2}\*?([A-Da-d])\*{0,2}(?:\b|[.):\s]|$)[^\n]*/i
      );
      if (ansMatch) {
        explicitAnswer = LETTERS.indexOf(ansMatch[1].toUpperCase());
        working = (working.slice(0, ansMatch.index) + "\n" + working.slice(ansMatch.index + ansMatch[0].length)).trim();
      }

      // Tìm vị trí 4 phương án A, B, C, D (hỗ trợ A., *A., **A.**, - **A.**)
      const optRegex = /(?:^|\n|\s{2,})(?:[-•]\s+|\*\s+)?(\*?)\*{0,2}([A-Da-d])\*{0,2}[.):]\*{0,2}\s+/g;
      const optMatches = [];
      let om;
      while ((om = optRegex.exec(working)) !== null) {
        const starred = om[1] === "*";
        const letterChar = om[2].toUpperCase();
        optMatches.push({
          letter: letterChar,
          starred,
          markerStart: om.index,
          contentStart: om.index + om[0].length
        });
      }

      // Cần tìm thấy ít nhất A, B, C, D
      if (optMatches.length < 4) return;

      // Lấy cụm 4 đáp án A-B-C-D cuối cùng trong câu hỏi
      let pickedOpts = optMatches;
      for (let i = 0; i <= optMatches.length - 4; i++) {
        if (
          optMatches[i].letter === "A" &&
          optMatches[i + 1].letter === "B" &&
          optMatches[i + 2].letter === "C" &&
          optMatches[i + 3].letter === "D"
        ) {
          pickedOpts = optMatches.slice(i, i + 4);
          break;
        }
      }
      if (pickedOpts.length > 4) pickedOpts = pickedOpts.slice(0, 4);

      const qStem = cleanQuestionPrefix(working.slice(0, pickedOpts[0].markerStart));
      if (!qStem) return;

      const options = [];
      let starredIndex = -1;
      for (let k = 0; k < 4; k++) {
        const startPos = pickedOpts[k].contentStart;
        const endPos = k < 3 ? pickedOpts[k + 1].markerStart : working.length;
        const seg = working.slice(startPos, endPos).trim();
        const cleaned = cleanOptionPrefix(seg);
        options.push(cleaned.text || seg);
        if (pickedOpts[k].starred || cleaned.starred) {
          starredIndex = k;
        }
      }

      let correctIndex = explicitAnswer;
      if (correctIndex === -1 && starredIndex !== -1) {
        correctIndex = starredIndex;
      }
      if (correctIndex === -1 && answerKeyMap[qNumber] !== undefined) {
        correctIndex = answerKeyMap[qNumber];
      }
      if (correctIndex < 0 || correctIndex > 3) {
        correctIndex = 0;
        warnings.push(`Câu ${questions.length + 1} (dạng văn bản) chưa ghi rõ đáp án đúng, tạm chọn A — vui lòng kiểm tra lại.`);
      }

      questions.push({
        id: uid("q"),
        question: qStem,
        options,
        correctIndex,
        explanation
      });
    });

    return { questions, warnings };
  }

  /* ==================== HÀM CHÍNH: PARSE GEMINI INPUT ==================== */
  ns.parseGeminiInput = function parseGeminiInput(rawInput) {
    const rawText = String(rawInput || "").trim();
    if (!rawText) {
      return {
        ok: false,
        error: "Ô nhập đang trống. Bạn hãy dán đoạn code JSON hoặc nội dung câu hỏi từ Gemini vào trước nhé!"
      };
    }

    // Bước 1: Thử phân tích dạng JSON / JS Object từ Gemini
    const structured = tryParseStructuredCandidates(rawText);
    if (structured) {
      const root = structured.data;
      let rawQuestions = null;
      let title = "";
      let description = "";
      let category = "";

      if (Array.isArray(root)) {
        // Nếu là mảng các bộ đề (file backup) -> gộp hoặc lấy bộ đề đầu
        if (root.length > 0 && Array.isArray(root[0].questions)) {
          title = root[0].title || "";
          description = root[0].description || "";
          category = root[0].category || "";
          rawQuestions = root.flatMap((d) => (Array.isArray(d.questions) ? d.questions : []));
        } else {
          rawQuestions = root;
        }
      } else if (root && typeof root === "object") {
        title = String(root.title || root.name || root.ten_bo_de || root.quizTitle || "").trim();
        description = String(root.description || root.desc || root.mo_ta || "").trim();
        category = String(root.category || root.chapter || root.chuong || "").trim();

        const listCandidate =
          root.questions ||
          root.quiz ||
          root.items ||
          root.data ||
          root.cau_hoi ||
          root.list ||
          (Array.isArray(root.decks) ? root.decks.flatMap((d) => d.questions || []) : null);

        if (Array.isArray(listCandidate)) {
          rawQuestions = listCandidate;
        } else if (root.question || root.cau_hoi) {
          rawQuestions = [root];
        }
      }

      if (Array.isArray(rawQuestions) && rawQuestions.length > 0) {
        const { questions, warnings } = normalizeStructuredQuestions(rawQuestions);
        if (questions.length > 0) {
          return {
            ok: true,
            format: structured.format,
            title,
            description,
            category,
            questions,
            warnings
          };
        }
      }
    }

    // Bước 2: Chuyển sang phân tích văn bản trắc nghiệm thường
    const textParsed = parsePlainTextQuiz(rawText);
    if (textParsed.questions.length > 0) {
      return {
        ok: true,
        format: "text",
        title: "",
        description: "",
        category: "",
        questions: textParsed.questions,
        warnings: textParsed.warnings
      };
    }

    return {
      ok: false,
      error:
        "Không tìm thấy câu hỏi 4 đáp án A, B, C, D hợp lệ trong nội dung vừa dán. Bạn hãy dùng nút 'Copy Prompt mẫu' ở Bước 1 gửi cho Gemini để nhận đúng định dạng nhé!"
    };
  };

  /* Hỗ trợ đọc file JSON xuất ra (1 bộ đề hoặc toàn bộ kho đề) */
  ns.parseImportedJsonFile = function parseImportedJsonFile(rawText) {
    const structured = tryParseStructuredCandidates(rawText);
    if (structured && structured.data) {
      const data = structured.data;
      // Nếu là file backup nhiều bộ đề { version, decks: [...] } hoặc mảng các deck
      const rawDecks = Array.isArray(data.decks)
        ? data.decks
        : Array.isArray(data) && data.length > 0 && Array.isArray(data[0].questions)
        ? data
        : null;

      if (rawDecks) {
        const decks = [];
        rawDecks.forEach((d) => {
          if (!d || !Array.isArray(d.questions)) return;
          const norm = normalizeStructuredQuestions(d.questions);
          if (norm.questions.length > 0) {
            decks.push({
              id: uid("deck"),
              title: String(d.title || "Bộ đề nhập từ file").trim(),
              description: String(d.description || "").trim(),
              category: String(d.category || "Nhập file").trim(),
              isSample: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              questions: norm.questions
            });
          }
        });
        if (decks.length > 0) {
          return { ok: true, decks };
        }
      }
    }

    // Nếu là 1 bộ đề đơn lẻ hoặc văn bản câu hỏi
    const single = ns.parseGeminiInput(rawText);
    if (single.ok) {
      return {
        ok: true,
        decks: [
          {
            id: uid("deck"),
            title: single.title || "Bộ đề nhập từ file JSON",
            description: single.description || "",
            category: single.category || "Nhập file",
            isSample: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            questions: single.questions
          }
        ]
      };
    }

    return { ok: false, error: single.error || "File JSON không đúng định dạng bộ đề." };
  };
})(window.TTHCMQuiz);
