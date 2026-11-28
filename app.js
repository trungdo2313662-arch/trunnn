/* ==========================================================================
   Ứng dụng chính — Web Quiz & Thi Thử Tư Tưởng Hồ Chí Minh
   - Kho đề 6 Chương chia theo Phần (~30 câu/phần) bám sát Giáo trình 2021
   - Chế độ Thi thử 40 câu bao hàm đủ 6 chương (đếm ngược, thang điểm 10)
   - Chế độ Ôn tập tức thì + Studio đưa thẳng Code từ Gemini lên tạo đề
   ========================================================================== */

(function initApp(ns) {
  const LETTERS = ["A", "B", "C", "D"];
  const STORAGE_KEYS = {
    DECKS: "tthcm_quiz_decks_v1",
    BANK_VER: "tthcm_quiz_bank_ver_v1",
    PROGRESS: "tthcm_quiz_progress_v1",
    PREFS: "tthcm_quiz_prefs_v1",
    EXAM_HISTORY: "tthcm_quiz_exam_history_v1"
  };

  /* ==================== TRẠNG THÁI ỨNG DỤNG ==================== */
  const state = {
    decks: [],
    progress: {}, // { [deckId]: { [questionId]: "correct" | "wrong" } }
    examHistory: [],
    prefs: {
      theme: "light",
      shuffleQuestions: false,
      shuffleOptions: false,
      examDurationMin: 45
    },
    currentView: "home",
    searchQuery: "",
    chapterFilter: "all", // "all" | "1".."6" | "custom"

    studio: {
      editingDeckId: null,
      draftQuestions: []
    },

    quiz: {
      quizType: "study", // "study" | "exam"
      deckId: null,
      deckTitle: "",
      mode: "all",       // "all" | "wrong" | "exam-wrong"
      items: [],         // [{ questionObj, deckId, chapter, optionOrder, selectedDisplayIdx, flagged, revealed, isCorrect }]
      currentIndex: 0,
      reviewFilter: "all",

      // Dành riêng cho Chế độ Thi thử 40 câu
      examTimerId: null,
      examStartedAt: 0,
      examLimitSec: 0,
      examRemainingSec: 0,
      examElapsedSec: 0
    },

    confirmCallback: null
  };

  /* ==================== TIỆN ÍCH CHUNG ==================== */
  function $(id) {
    return document.getElementById(id);
  }

  function uid(prefix) {
    return `${prefix || "id"}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function slugify(str) {
    return (
      String(str || "bo-de-tthcm")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "bo-de-tthcm"
    );
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function formatDurationClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function formatDurationWords(sec) {
    const s = Math.max(1, Math.floor(sec));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    if (mins === 0) return `${rem} giây`;
    return `${mins} phút ${rem} giây`;
  }

  function detectDeckChapter(deck) {
    if (!deck) return null;
    if (typeof deck.chapter === "number" && deck.chapter >= 1 && deck.chapter <= 6) {
      return deck.chapter;
    }
    const combined = `${deck.category || ""} ${deck.title || ""}`;
    const m = combined.match(/chương\s*([1-6])(?:\b|[^0-9])/i);
    return m ? parseInt(m[1], 10) : null;
  }

  function showToast(message, type) {
    const container = $("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type === "error" ? "toast-error" : "toast-success"}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function openConfirmModal(title, message, onConfirm, isDanger) {
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    const okBtn = $("btn-confirm-ok");
    okBtn.className = `btn ${isDanger ? "btn-danger" : "btn-primary"}`;
    state.confirmCallback = onConfirm;
    $("confirm-modal").classList.remove("hidden");
  }

  function closeConfirmModal() {
    state.confirmCallback = null;
    $("confirm-modal").classList.add("hidden");
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function downloadJsonFile(filename, dataObj) {
    const jsonStr = JSON.stringify(dataObj, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ==================== LƯU TRỮ LOCALSTORAGE & ĐỒNG BỘ KHO ĐỀ ==================== */
  function loadStateFromStorage() {
    try {
      const savedPrefs = localStorage.getItem(STORAGE_KEYS.PREFS);
      if (savedPrefs) {
        state.prefs = Object.assign(state.prefs, JSON.parse(savedPrefs));
      }
    } catch (_) {}

    try {
      const savedProgress = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      if (savedProgress) {
        state.progress = JSON.parse(savedProgress) || {};
      }
    } catch (_) {
      state.progress = {};
    }

    try {
      const savedExams = localStorage.getItem(STORAGE_KEYS.EXAM_HISTORY);
      if (savedExams) {
        state.examHistory = JSON.parse(savedExams) || [];
      }
    } catch (_) {
      state.examHistory = [];
    }

    const officialDecks = deepClone(ns.OFFICIAL_BANKS || ns.SAMPLE_DECKS || []);
    const currentBankVer = ns.BANK_VERSION || "v1";
    const storedBankVer = localStorage.getItem(STORAGE_KEYS.BANK_VER);

    let loadedDecks = null;
    try {
      const savedDecks = localStorage.getItem(STORAGE_KEYS.DECKS);
      if (savedDecks !== null) {
        const parsed = JSON.parse(savedDecks);
        if (Array.isArray(parsed)) loadedDecks = parsed;
      }
    } catch (_) {}

    if (!loadedDecks) {
      state.decks = officialDecks;
      saveDecks();
      try {
        localStorage.setItem(STORAGE_KEYS.BANK_VER, currentBankVer);
      } catch (_) {}
      return;
    }

    // Tự động nâng cấp kho đề chính thức 6 chương nếu phiên bản mới hơn (vẫn giữ nguyên 100% đề người dùng tự tạo)
    if (storedBankVer !== currentBankVer && officialDecks.length > 0) {
      const customDecks = loadedDecks.filter((d) => !d.isSample);
      state.decks = customDecks.concat(officialDecks);
      saveDecks();
      try {
        localStorage.setItem(STORAGE_KEYS.BANK_VER, currentBankVer);
      } catch (_) {}
    } else {
      state.decks = loadedDecks;
    }
  }

  function saveDecks() {
    try {
      localStorage.setItem(STORAGE_KEYS.DECKS, JSON.stringify(state.decks));
    } catch (_) {
      showToast("Bộ nhớ trình duyệt đã đầy, hãy xuất bớt file JSON để sao lưu.", "error");
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(state.progress));
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(state.prefs));
    } catch (_) {}
  }

  function saveExamHistory() {
    try {
      localStorage.setItem(STORAGE_KEYS.EXAM_HISTORY, JSON.stringify(state.examHistory.slice(0, 25)));
    } catch (_) {}
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.prefs.theme === "dark" ? "dark" : "light");
  }

  function stopExamTimer() {
    if (state.quiz.examTimerId) {
      clearInterval(state.quiz.examTimerId);
      state.quiz.examTimerId = null;
    }
  }

  /* ==================== ĐIỀU HƯỚNG VIEW (CÓ BẢO VỆ BÀI THI ĐANG LÀM) ==================== */
  function requestNavigateAway(actionFn) {
    if (state.currentView === "quiz" && state.quiz.quizType === "exam") {
      openConfirmModal(
        "Thoát khỏi bài Thi thử?",
        "Bạn đang làm dở đề Thi thử 40 câu. Nếu thoát bây giờ bài thi chưa nộp sẽ bị hủy. Bạn có chắc chắn muốn thoát?",
        () => {
          stopExamTimer();
          actionFn();
        },
        true
      );
      return;
    }
    actionFn();
  }

  function switchView(viewName) {
    if (viewName !== "quiz") {
      stopExamTimer();
    }
    state.currentView = viewName;
    const views = {
      home: $("view-home"),
      studio: $("view-studio"),
      quiz: $("view-quiz"),
      summary: $("view-summary")
    };

    Object.keys(views).forEach((key) => {
      if (views[key]) {
        views[key].classList.toggle("active", key === viewName);
      }
    });

    window.scrollTo({ top: 0, behavior: "smooth" });

    if (viewName === "home") {
      renderHome();
    }
  }

  /* ==================== TRANG CHỦ: KHO BỘ ĐỀ & BỘ LỌC 6 CHƯƠNG ==================== */
  function getDeckStats(deck) {
    const deckProg = state.progress[deck.id] || {};
    let correct = 0;
    let wrong = 0;
    deck.questions.forEach((q) => {
      if (deckProg[q.id] === "correct") correct++;
      else if (deckProg[q.id] === "wrong") wrong++;
    });
    return { total: deck.questions.length, correct, wrong };
  }

  function updateChapterChipLabels() {
    const counts = { all: state.decks.length, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, custom: 0 };
    state.decks.forEach((d) => {
      const ch = detectDeckChapter(d);
      if (ch && counts[ch] !== undefined) counts[ch]++;
      if (!d.isSample) counts.custom++;
    });

    const baseNames = {
      all: "Tất cả",
      1: "Chương 1",
      2: "Chương 2",
      3: "Chương 3",
      4: "Chương 4",
      5: "Chương 5",
      6: "Chương 6",
      custom: "Đề Gemini / Tự thêm"
    };

    document.querySelectorAll("#chapter-filter-bar .ch-chip").forEach((chip) => {
      const key = chip.dataset.ch;
      chip.classList.toggle("active", key === state.chapterFilter);
      const c = counts[key] || 0;
      chip.textContent = `${baseNames[key] || key} (${c})`;
    });
  }

  function renderLastExamStrip() {
    const strip = $("last-exam-summary");
    if (!strip) return;
    if (!state.examHistory.length) {
      strip.classList.add("hidden");
      return;
    }
    const latest = state.examHistory[0];
    strip.classList.remove("hidden");
    strip.innerHTML = `Lần thi thử gần nhất: <strong>${escapeHtml(latest.score10)}/10 điểm</strong> (${latest.correct}/${latest.total} câu đúng • ${escapeHtml(formatDurationWords(latest.elapsedSec))}) — Tổng số lần đã thi: <strong>${state.examHistory.length}</strong>`;
  }

  function renderHome() {
    let totalQuestions = 0;
    let totalCorrect = 0;
    let totalWrong = 0;

    state.decks.forEach((d) => {
      const st = getDeckStats(d);
      totalQuestions += st.total;
      totalCorrect += st.correct;
      totalWrong += st.wrong;
    });

    $("stat-total-decks").textContent = String(state.decks.length);
    $("stat-total-questions").textContent = String(totalQuestions);
    $("stat-mastered-questions").textContent = String(totalCorrect);
    $("stat-wrong-questions").textContent = String(totalWrong);

    $("exam-duration-select").value = String(state.prefs.examDurationMin ?? 45);
    renderLastExamStrip();
    updateChapterChipLabels();

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.decks.filter((d) => {
      if (state.chapterFilter === "custom") {
        if (d.isSample) return false;
      } else if (state.chapterFilter !== "all") {
        const targetCh = parseInt(state.chapterFilter, 10);
        if (detectDeckChapter(d) !== targetCh) return false;
      }

      if (!q) return true;
      const inMeta =
        (d.title || "").toLowerCase().includes(q) ||
        (d.category || "").toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q);
      if (inMeta) return true;
      return d.questions.some(
        (item) =>
          (item.question || "").toLowerCase().includes(q) ||
          (item.explanation || "").toLowerCase().includes(q)
      );
    });

    const grid = $("decks-grid");
    const emptyState = $("empty-decks-state");
    grid.innerHTML = "";

    if (filtered.length === 0) {
      emptyState.classList.remove("hidden");
      return;
    }
    emptyState.classList.add("hidden");

    filtered.forEach((deck) => {
      const st = getDeckStats(deck);
      const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;

      const card = document.createElement("article");
      card.className = "deck-card";

      const badgeClass = deck.isSample ? "badge-gold" : "badge-primary";
      const catText = deck.category || (deck.isSample ? "Giáo trình 2021" : "Tạo từ Gemini");

      card.innerHTML = `
        <div>
          <div class="deck-top-meta">
            <span class="badge ${badgeClass}">${escapeHtml(catText)}</span>
            <span class="badge badge-subtle">${st.total} câu hỏi</span>
          </div>
          <h3 class="deck-title">${escapeHtml(deck.title)}</h3>
          <p class="deck-desc">${escapeHtml(deck.description || "Bộ câu hỏi trắc nghiệm 4 đáp án A, B, C, D.")}</p>
        </div>

        <div>
          <div class="deck-progress-wrap">
            <div class="deck-progress-labels">
              <span>Đã thuộc: <strong>${st.correct}/${st.total}</strong> (${pct}%)</span>
              <span>${st.wrong > 0 ? `<strong class="text-danger">${st.wrong} câu sai</strong>` : "Chưa có câu sai"}</span>
            </div>
            <div class="mini-track">
              <div class="mini-fill" style="width: ${pct}%"></div>
            </div>
          </div>

          <div class="deck-actions-main" style="margin-top: 12px;">
            <button type="button" class="btn btn-primary btn-start" data-action="start" data-id="${escapeHtml(deck.id)}">
              Ôn tập phần này
            </button>
            ${
              st.wrong > 0
                ? `<button type="button" class="btn btn-outline" data-action="start-wrong" data-id="${escapeHtml(deck.id)}" title="Chỉ làm lại những câu đang sai trong phần này">
                    Ôn ${st.wrong} câu sai
                  </button>`
                : ""
            }
          </div>

          <div class="deck-actions-sub" style="margin-top: 12px;">
            <button type="button" class="icon-action-btn" data-action="edit" data-id="${escapeHtml(deck.id)}">
              ✎ Sửa / Thêm câu
            </button>
            <div class="deck-icon-btns">
              <button type="button" class="icon-action-btn" data-action="export" data-id="${escapeHtml(deck.id)}" title="Xuất phần này ra file JSON">
                Xuất JSON
              </button>
              ${
                st.correct > 0 || st.wrong > 0
                  ? `<button type="button" class="icon-action-btn" data-action="reset-prog" data-id="${escapeHtml(deck.id)}" title="Xóa lịch sử đúng/sai của phần này">
                      Làm mới
                    </button>`
                  : ""
              }
              <button type="button" class="icon-action-btn danger" data-action="delete" data-id="${escapeHtml(deck.id)}" title="Xóa bộ đề">
                Xóa
              </button>
            </div>
          </div>
        </div>
      `;

      grid.appendChild(card);
    });
  }

  /* ==================== STUDIO: GEMINI PROMPT & CODE PARSER ==================== */
  function updatePromptPreview() {
    const promptText = ns.buildGeminiPrompt({
      count: $("prompt-count").value,
      level: $("prompt-level").value,
      topic: $("prompt-topic").value,
      includeExplain: $("prompt-include-explain").checked
    });
    $("prompt-preview-text").value = promptText;
  }

  function populateAppendDeckSelect() {
    const select = $("append-deck-select");
    select.innerHTML = "";
    state.decks.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = `${d.title} (${d.questions.length} câu)`;
      select.appendChild(opt);
    });
  }

  function syncImportModeUI() {
    const mode = $("import-mode").value;
    const isAppend = mode === "append" && state.decks.length > 0;
    $("append-deck-group").classList.toggle("hidden", !isAppend);
    $("new-deck-meta-group").classList.toggle("hidden", isAppend);
    $("deck-category-group").classList.toggle("hidden", isAppend);
  }

  function openStudioForNew() {
    state.studio.editingDeckId = null;
    state.studio.draftQuestions = [];

    $("studio-heading").textContent = "Đưa Code từ Gemini lên & Soạn bộ đề";
    $("import-mode").disabled = false;
    $("import-mode").value = "new";
    populateAppendDeckSelect();
    syncImportModeUI();

    $("deck-title-input").value = "";
    $("deck-desc-input").value = "";
    $("deck-category-input").value = "";
    $("gemini-code-input").value = "";
    hideParseFeedback();
    $("preview-panel").classList.add("hidden");
    updatePromptPreview();

    switchView("studio");
  }

  function openStudioForEdit(deckId) {
    const deck = state.decks.find((d) => d.id === deckId);
    if (!deck) return;

    state.studio.editingDeckId = deck.id;
    state.studio.draftQuestions = deepClone(deck.questions);

    $("studio-heading").textContent = `Chỉnh sửa bộ đề: ${deck.title}`;
    $("import-mode").value = "new";
    $("import-mode").disabled = true;
    syncImportModeUI();

    $("deck-title-input").value = deck.title || "";
    $("deck-desc-input").value = deck.description || "";
    $("deck-category-input").value = deck.category || "";
    $("gemini-code-input").value = "";
    showParseFeedback(
      `Đang mở ${deck.questions.length} câu hỏi của bộ đề. Nếu bạn dán thêm code từ Gemini và bấm Phân tích, các câu mới sẽ được nối thêm vào danh sách bên dưới.`,
      "success"
    );

    updatePromptPreview();
    renderStudioPreview();
    switchView("studio");
  }

  function showParseFeedback(msg, kind) {
    const el = $("parse-feedback");
    el.textContent = msg;
    el.className = `feedback-banner ${kind === "error" ? "error" : "success"}`;
    el.classList.remove("hidden");
  }

  function hideParseFeedback() {
    $("parse-feedback").classList.add("hidden");
  }

  function handleParseGeminiCode() {
    const raw = $("gemini-code-input").value;
    const result = ns.parseGeminiInput(raw);

    if (!result.ok) {
      showParseFeedback(result.error, "error");
      return;
    }

    if (!$("deck-title-input").value.trim() && result.title) {
      $("deck-title-input").value = result.title;
    }
    if (!$("deck-desc-input").value.trim() && result.description) {
      $("deck-desc-input").value = result.description;
    }
    if (!$("deck-category-input").value.trim() && result.category) {
      $("deck-category-input").value = result.category;
    }

    if (state.studio.editingDeckId && state.studio.draftQuestions.length > 0) {
      state.studio.draftQuestions = state.studio.draftQuestions.concat(result.questions);
      showParseFeedback(
        `Đã trích xuất và nối thêm ${result.questions.length} câu mới (Tổng cộng: ${state.studio.draftQuestions.length} câu).`,
        "success"
      );
    } else {
      state.studio.draftQuestions = result.questions;
      const formatLabel =
        result.format === "json"
          ? "JSON chuẩn từ Gemini"
          : result.format === "js-object"
          ? "Code JavaScript Object"
          : "Văn bản trắc nghiệm";

      let msg = `Đã nhận diện thành công ${result.questions.length} câu hỏi (${formatLabel})! Kiểm tra bên dưới rồi bấm Lưu để bắt đầu ôn tập.`;
      if (result.warnings && result.warnings.length > 0) {
        msg += ` Lưu ý: ${result.warnings[0]}`;
      }
      showParseFeedback(msg, "success");
    }

    renderStudioPreview();
    $("preview-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function syncDraftFromDOM() {
    const cards = $("preview-questions-list").querySelectorAll(".preview-q-item");
    if (!cards.length) return;

    cards.forEach((card, idx) => {
      const qObj = state.studio.draftQuestions[idx];
      if (!qObj) return;
      const qInput = card.querySelector(".js-q-stem");
      const expInput = card.querySelector(".js-q-exp");
      const optInputs = card.querySelectorAll(".js-q-opt");

      if (qInput) qObj.question = qInput.value.trim();
      if (expInput) qObj.explanation = expInput.value.trim();
      optInputs.forEach((inp, optIdx) => {
        qObj.options[optIdx] = inp.value.trim();
      });
    });
  }

  function renderStudioPreview() {
    const panel = $("preview-panel");
    const listEl = $("preview-questions-list");
    const badge = $("preview-count-badge");

    const questions = state.studio.draftQuestions;
    if (!questions || questions.length === 0) {
      panel.classList.add("hidden");
      listEl.innerHTML = "";
      return;
    }

    panel.classList.remove("hidden");
    badge.textContent = `${questions.length} câu`;
    listEl.innerHTML = "";

    questions.forEach((q, qIdx) => {
      const item = document.createElement("div");
      item.className = "preview-q-item";

      const optsHtml = LETTERS.map((letter, optIdx) => {
        const isRight = q.correctIndex === optIdx;
        return `
          <div class="preview-opt-row">
            <button
              type="button"
              class="opt-pick-btn ${isRight ? "is-correct" : ""}"
              data-qidx="${qIdx}"
              data-optidx="${optIdx}"
              title="Bấm để đặt ${letter} làm đáp án đúng"
            >${letter}</button>
            <input
              type="text"
              class="form-control js-q-opt"
              value="${escapeHtml(q.options[optIdx] || "")}"
              placeholder="Nội dung đáp án ${letter}..."
            />
          </div>
        `;
      }).join("");

      item.innerHTML = `
        <div class="preview-q-top">
          <strong>Câu ${qIdx + 1} <span class="text-muted">(Đáp án đúng: ${LETTERS[q.correctIndex]})</span></strong>
          <button type="button" class="icon-action-btn danger js-del-q" data-qidx="${qIdx}">✕ Xóa câu này</button>
        </div>
        <textarea class="form-control js-q-stem" rows="2" placeholder="Nhập nội dung câu hỏi...">${escapeHtml(q.question)}</textarea>
        <div class="preview-q-opts">
          ${optsHtml}
        </div>
        <input
          type="text"
          class="form-control js-q-exp"
          value="${escapeHtml(q.explanation || "")}"
          placeholder="Giải thích / Ghi chú giáo trình (không bắt buộc)..."
        />
      `;

      listEl.appendChild(item);
    });
  }

  function saveStudioDeck(startImmediately) {
    syncDraftFromDOM();

    const validQuestions = state.studio.draftQuestions.filter(
      (q) => q.question && q.options.some((o) => o && o.trim() !== "")
    );

    if (validQuestions.length === 0) {
      showToast("Cần ít nhất 1 câu hỏi hợp lệ để lưu bộ đề!", "error");
      return;
    }

    let targetDeckId = null;

    if (state.studio.editingDeckId) {
      const deck = state.decks.find((d) => d.id === state.studio.editingDeckId);
      if (deck) {
        deck.title = $("deck-title-input").value.trim() || deck.title || "Bộ đề Tư tưởng Hồ Chí Minh";
        deck.description = $("deck-desc-input").value.trim();
        deck.category = $("deck-category-input").value.trim() || deck.category || "Tự soạn";
        deck.questions = validQuestions;
        deck.updatedAt = new Date().toISOString();
        targetDeckId = deck.id;
      }
    } else if ($("import-mode").value === "append" && state.decks.length > 0) {
      const appendId = $("append-deck-select").value;
      const deck = state.decks.find((d) => d.id === appendId);
      if (deck) {
        deck.questions = deck.questions.concat(validQuestions);
        deck.updatedAt = new Date().toISOString();
        targetDeckId = deck.id;
      }
    }

    if (!targetDeckId) {
      const titleVal = $("deck-title-input").value.trim() || `Bộ đề Gemini (${validQuestions.length} câu)`;
      const catVal = $("deck-category-input").value.trim() || "Tạo từ Gemini";
      const newDeck = {
        id: uid("deck"),
        title: titleVal,
        description: $("deck-desc-input").value.trim() || `Tạo từ Gemini gồm ${validQuestions.length} câu hỏi A, B, C, D.`,
        category: catVal,
        chapter: detectDeckChapter({ title: titleVal, category: catVal }),
        isSample: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        questions: validQuestions
      };
      state.decks.unshift(newDeck);
      targetDeckId = newDeck.id;
    }

    saveDecks();
    showToast(`Đã lưu thành công (${validQuestions.length} câu hỏi)!`, "success");

    if (startImmediately && targetDeckId) {
      startQuiz(targetDeckId, "all");
    } else {
      switchView("home");
    }
  }

  /* ==================== CHẾ ĐỘ ÔN TẬP (STUDY MODE) ==================== */
  function startQuiz(deckId, mode, customOverrideShuffle) {
    stopExamTimer();

    // Cho phép ôn lại danh sách câu sai trực tiếp sau khi nộp bài Thi thử 40 câu
    if (mode === "exam-wrong") {
      const missedExamItems = state.quiz.items.filter((it) => it.isCorrect !== true);
      if (!missedExamItems.length) {
        showToast("Bạn đã làm đúng toàn bộ 40 câu trong đề thi này!", "success");
        return;
      }
      state.quiz.quizType = "study";
      state.quiz.deckId = null;
      state.quiz.deckTitle = "Ôn lại các câu sai trong Đề thi thử";
      state.quiz.mode = "exam-wrong";
      state.quiz.items = missedExamItems.map((it) => ({
        questionObj: it.questionObj,
        deckId: it.deckId,
        chapter: it.chapter,
        optionOrder: shuffleArray([0, 1, 2, 3]),
        selectedDisplayIdx: null,
        flagged: false,
        revealed: false,
        isCorrect: null
      }));
      state.quiz.currentIndex = 0;

      configureQuizViewForMode("study", `${missedExamItems.length} câu cần khắc phục`);
      switchView("quiz");
      renderQuizState();
      return;
    }

    const deck = state.decks.find((d) => d.id === deckId);
    if (!deck || !deck.questions.length) {
      showToast("Bộ đề này chưa có câu hỏi nào!", "error");
      return;
    }

    if (typeof customOverrideShuffle === "boolean") {
      state.prefs.shuffleQuestions = customOverrideShuffle;
      state.prefs.shuffleOptions = customOverrideShuffle;
      savePrefs();
    }

    const deckProg = state.progress[deck.id] || {};
    let sourceQuestions = deck.questions.slice();

    if (mode === "wrong") {
      const wrongList = sourceQuestions.filter((q) => deckProg[q.id] === "wrong");
      if (wrongList.length > 0) {
        sourceQuestions = wrongList;
      } else {
        const fallbackIds = new Set(
          state.quiz.items.filter((it) => it.isCorrect !== true).map((it) => it.questionObj.id)
        );
        const fallbackList = sourceQuestions.filter((q) => fallbackIds.has(q.id));
        if (fallbackList.length > 0) sourceQuestions = fallbackList;
      }
    }

    if (state.prefs.shuffleQuestions) {
      sourceQuestions = shuffleArray(sourceQuestions);
    }

    const chNum = detectDeckChapter(deck);
    const items = sourceQuestions.map((qObj) => {
      const baseOrder = [0, 1, 2, 3];
      const optionOrder = state.prefs.shuffleOptions ? shuffleArray(baseOrder) : baseOrder;
      return {
        questionObj: qObj,
        deckId: deck.id,
        chapter: chNum,
        optionOrder,
        selectedDisplayIdx: null,
        flagged: false,
        revealed: false,
        isCorrect: null
      };
    });

    state.quiz.quizType = "study";
    state.quiz.deckId = deck.id;
    state.quiz.deckTitle = deck.title;
    state.quiz.mode = mode === "wrong" ? "wrong" : "all";
    state.quiz.items = items;
    state.quiz.currentIndex = 0;

    const badgeLabel =
      state.quiz.mode === "wrong" ? `Ôn lại câu sai (${items.length} câu)` : "Chế độ Ôn tập";
    configureQuizViewForMode("study", badgeLabel);

    switchView("quiz");
    renderQuizState();
  }

  /* ==================== CHẾ ĐỘ THI THỬ 40 CÂU ĐỦ 6 CHƯƠNG ==================== */
  function buildStratified40ExamItems() {
    const quotas = ns.EXAM_CHAPTER_QUOTAS || [
      { chapter: 1, count: 5 },
      { chapter: 2, count: 7 },
      { chapter: 3, count: 8 },
      { chapter: 4, count: 8 },
      { chapter: 5, count: 6 },
      { chapter: 6, count: 6 }
    ];

    const officialFallback = ns.OFFICIAL_BANKS || [];
    const examItems = [];

    quotas.forEach(({ chapter, count }) => {
      // Gom câu hỏi thuộc chương này từ kho đề hiện tại
      let pool = [];
      const seenQuestions = new Set();

      state.decks.forEach((d) => {
        if (detectDeckChapter(d) === chapter) {
          d.questions.forEach((q) => {
            const normKey = (q.question || "").trim().toLowerCase();
            if (normKey && !seenQuestions.has(normKey)) {
              seenQuestions.add(normKey);
              pool.push({ questionObj: q, deckId: d.id, chapter });
            }
          });
        }
      });

      // Nếu người dùng lỡ xóa mất phần nào của chương đó, tự động bù từ kho gốc OFFICIAL_BANKS để KHÔNG BAO GIỜ thiếu chương nào
      if (pool.length < count) {
        officialFallback.forEach((d) => {
          if (detectDeckChapter(d) === chapter) {
            d.questions.forEach((q) => {
              const normKey = (q.question || "").trim().toLowerCase();
              if (normKey && !seenQuestions.has(normKey)) {
                seenQuestions.add(normKey);
                pool.push({ questionObj: deepClone(q), deckId: d.id, chapter });
              }
            });
          }
        });
      }

      const selected = shuffleArray(pool).slice(0, count);
      selected.forEach((entry) => {
        examItems.push({
          questionObj: entry.questionObj,
          deckId: entry.deckId,
          chapter: entry.chapter,
          optionOrder: shuffleArray([0, 1, 2, 3]),
          selectedDisplayIdx: null,
          flagged: false,
          revealed: false,
          isCorrect: null
        });
      });
    });

    // Đảo ngẫu nhiên vị trí toàn bộ 40 câu hỏi như đề thi thật
    return shuffleArray(examItems);
  }

  function startMockExam() {
    stopExamTimer();

    const durationMin = parseInt($("exam-duration-select").value, 10) || 0;
    state.prefs.examDurationMin = durationMin;
    savePrefs();

    const items = buildStratified40ExamItems();
    const presentChapters = new Set(items.map((i) => i.chapter));

    if (items.length === 0 || presentChapters.size < 6) {
      showToast("Đang nạp ngân hàng câu hỏi 6 chương, vui lòng thử lại sau giây lát!", "error");
      return;
    }

    state.quiz.quizType = "exam";
    state.quiz.deckId = null;
    state.quiz.deckTitle = `Đề Thi Thử Tổng Hợp (${items.length} câu • Đủ 6 Chương)`;
    state.quiz.mode = "exam";
    state.quiz.items = items;
    state.quiz.currentIndex = 0;

    state.quiz.examStartedAt = Date.now();
    state.quiz.examLimitSec = durationMin > 0 ? durationMin * 60 : 0;
    state.quiz.examRemainingSec = state.quiz.examLimitSec;
    state.quiz.examElapsedSec = 0;

    configureQuizViewForMode(
      "exam",
      durationMin > 0 ? `Thi thử • ${durationMin} phút` : "Thi thử • Tự do thời gian"
    );

    updateExamTimerUI();
    if (state.quiz.examLimitSec > 0) {
      state.quiz.examTimerId = setInterval(() => {
        const elapsed = Math.floor((Date.now() - state.quiz.examStartedAt) / 1000);
        state.quiz.examElapsedSec = elapsed;
        state.quiz.examRemainingSec = Math.max(0, state.quiz.examLimitSec - elapsed);
        updateExamTimerUI();

        if (state.quiz.examRemainingSec <= 0) {
          stopExamTimer();
          showToast("Hết thời gian làm bài! Hệ thống tự động nộp bài và chấm điểm.", "error");
          finalizeExamSubmission();
        }
      }, 1000);
    }

    switchView("quiz");
    renderQuizState();
  }

  function updateExamTimerUI() {
    const pill = $("exam-timer-pill");
    const txt = $("exam-timer-text");
    if (state.quiz.examLimitSec <= 0) {
      pill.classList.remove("is-urgent");
      txt.textContent = "Không giới hạn";
      return;
    }
    txt.textContent = formatDurationClock(state.quiz.examRemainingSec);
    pill.classList.toggle("is-urgent", state.quiz.examRemainingSec <= 300);
  }

  function configureQuizViewForMode(quizType, badgeLabel) {
    const isExam = quizType === "exam";
    $("quiz-deck-title").textContent = state.quiz.deckTitle;
    $("quiz-mode-badge").textContent = badgeLabel;

    $("study-controls-group").classList.toggle("hidden", isExam);
    $("exam-controls-group").classList.toggle("hidden", !isExam);

    $("study-live-pills").classList.toggle("hidden", isExam);
    $("exam-live-pills").classList.toggle("hidden", !isExam);

    $("study-mid-actions").classList.toggle("hidden", isExam);
    $("btn-flag-question").classList.toggle("hidden", !isExam);

    $("study-palette-legend").classList.toggle("hidden", isExam);
    $("exam-palette-legend").classList.toggle("hidden", !isExam);

    $("btn-finish-quiz").textContent = isExam ? "Nộp bài & Chấm điểm" : "Xem tổng kết kết quả";

    if (!isExam) {
      $("toggle-shuffle-questions").checked = state.prefs.shuffleQuestions;
      $("toggle-shuffle-options").checked = state.prefs.shuffleOptions;
      $("toggle-shuffle-questions").parentElement.classList.toggle("hidden", !state.quiz.deckId);
    }
  }

  function getCorrectDisplayIdx(item) {
    return item.optionOrder.indexOf(item.questionObj.correctIndex);
  }

  function recordQuestionProgress(deckId, questionId, isCorrect) {
    if (!deckId || !questionId) return;
    if (!state.progress[deckId]) {
      state.progress[deckId] = {};
    }
    state.progress[deckId][questionId] = isCorrect ? "correct" : "wrong";
    saveProgress();
  }

  /* ==================== HIỂN THỊ CÂU HỎI (STUDY + EXAM) ==================== */
  function renderQuizState() {
    const items = state.quiz.items;
    if (!items.length) return;

    const isExam = state.quiz.quizType === "exam";
    const idx = state.quiz.currentIndex;
    const current = items[idx];
    const total = items.length;

    $("quiz-progress-label").textContent = `Câu ${idx + 1} / ${total}`;
    $("question-number-badge").textContent = `Câu ${idx + 1}`;
    $("question-text").textContent = current.questionObj.question;

    const chBadge = $("question-chapter-badge");
    if (current.chapter) {
      chBadge.textContent = `Chương ${current.chapter}`;
      chBadge.classList.remove("hidden");
    } else {
      chBadge.classList.add("hidden");
    }

    if (isExam) {
      // Thanh tiến độ & Thống kê chế độ Thi thử (chưa lộ đáp án)
      let answeredCount = 0;
      let flaggedCount = 0;
      items.forEach((it) => {
        if (it.selectedDisplayIdx !== null) answeredCount++;
        if (it.flagged) flaggedCount++;
      });
      const unansweredCount = total - answeredCount;
      const pct = Math.round((answeredCount / total) * 100);

      $("exam-answered-count").textContent = String(answeredCount);
      $("exam-flagged-count").textContent = String(flaggedCount);
      $("exam-unanswered-count").textContent = String(unansweredCount);
      $("quiz-progress-fill").style.width = `${pct}%`;

      const flagBtn = $("btn-flag-question");
      flagBtn.classList.toggle("is-flagged", Boolean(current.flagged));
      flagBtn.textContent = current.flagged ? "⚑ Đã đánh dấu phân vân" : "⚑ Đánh dấu phân vân";

      $("question-status-badge").textContent =
        current.selectedDisplayIdx !== null
          ? `Đã chọn phương án ${LETTERS[current.selectedDisplayIdx]} (có thể đổi trước khi nộp)`
          : "Chưa chọn đáp án";

      const optsContainer = $("options-container");
      optsContainer.innerHTML = "";

      current.optionOrder.forEach((origOptIdx, displayIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.dataset.didx = String(displayIdx);

        const isPicked = current.selectedDisplayIdx === displayIdx;
        let tagHtml = "";
        if (isPicked) {
          btn.classList.add("is-selected");
          tagHtml = `<span class="option-tag">Đang chọn</span>`;
        }

        btn.innerHTML = `
          <span class="option-letter">${LETTERS[displayIdx]}</span>
          <span class="option-text">${escapeHtml(current.questionObj.options[origOptIdx])}</span>
          ${tagHtml}
        `;
        optsContainer.appendChild(btn);
      });

      $("explanation-box").classList.add("hidden");
      $("btn-prev-question").disabled = idx === 0;
      $("btn-next-question").textContent = idx === total - 1 ? "Kiểm tra & Nộp bài →" : "Câu tiếp theo →";

      const paletteGrid = $("palette-grid");
      paletteGrid.innerHTML = "";
      items.forEach((it, pIdx) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "palette-cell";
        if (pIdx === idx) cell.classList.add("is-current");
        if (it.selectedDisplayIdx !== null) cell.classList.add("is-answered");
        if (it.flagged) cell.classList.add("is-flagged");
        cell.textContent = it.flagged ? `${pIdx + 1}⚑` : String(pIdx + 1);
        cell.dataset.pidx = String(pIdx);
        paletteGrid.appendChild(cell);
      });
      return;
    }

    // ==================== CHẾ ĐỘ ÔN TẬP (HIỆN ĐÚNG/SAI & GIẢI THÍCH NGAY) ====================
    let correctCount = 0;
    let wrongCount = 0;
    items.forEach((it) => {
      if (it.isCorrect === true) correctCount++;
      else if (it.isCorrect === false) wrongCount++;
    });
    const answeredCount = correctCount + wrongCount;
    const remainingCount = total - answeredCount;
    const pct = Math.round((answeredCount / total) * 100);

    $("score-correct").textContent = String(correctCount);
    $("score-wrong").textContent = String(wrongCount);
    $("score-remaining").textContent = String(remainingCount);
    $("quiz-progress-fill").style.width = `${pct}%`;

    const isAnswered = current.selectedDisplayIdx !== null || current.revealed;
    const correctDisplayIdx = getCorrectDisplayIdx(current);

    if (!isAnswered) {
      $("question-status-badge").textContent = "Chọn 1 trong 4 đáp án A, B, C, D";
    } else if (current.isCorrect === true) {
      $("question-status-badge").textContent = "✓ Đã trả lời chính xác";
    } else if (current.revealed && current.selectedDisplayIdx === null) {
      $("question-status-badge").textContent = "Đã mở xem đáp án";
    } else {
      $("question-status-badge").textContent = "✕ Trả lời chưa đúng — Đã lưu vào mục cần ôn lại";
    }

    const optsContainer = $("options-container");
    optsContainer.innerHTML = "";

    current.optionOrder.forEach((origOptIdx, displayIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.dataset.didx = String(displayIdx);

      let tagHtml = "";

      if (isAnswered) {
        btn.disabled = true;
        if (displayIdx === correctDisplayIdx) {
          btn.classList.add("is-correct");
          tagHtml = `<span class="option-tag">✓ Đáp án đúng</span>`;
        } else if (displayIdx === current.selectedDisplayIdx && current.isCorrect === false) {
          btn.classList.add("is-wrong");
          tagHtml = `<span class="option-tag">✕ Bạn chọn</span>`;
        } else {
          btn.classList.add("is-dimmed");
        }
      }

      btn.innerHTML = `
        <span class="option-letter">${LETTERS[displayIdx]}</span>
        <span class="option-text">${escapeHtml(current.questionObj.options[origOptIdx])}</span>
        ${tagHtml}
      `;
      optsContainer.appendChild(btn);
    });

    const expBox = $("explanation-box");
    const expHeader = $("explanation-header");
    const expContent = $("explanation-content");
    $("explanation-editor").classList.add("hidden");

    if (isAnswered) {
      expBox.classList.remove("hidden", "is-correct-box", "is-wrong-box");
      if (current.isCorrect === true) {
        expBox.classList.add("is-correct-box");
        expHeader.textContent = `✓ Chính xác! Đáp án đúng là ${LETTERS[correctDisplayIdx]}.`;
      } else if (current.revealed && current.selectedDisplayIdx === null) {
        expHeader.textContent = `💡 Đáp án đúng của câu này là ${LETTERS[correctDisplayIdx]}.`;
      } else {
        expBox.classList.add("is-wrong-box");
        expHeader.textContent = `✕ Chưa đúng! Bạn chọn ${LETTERS[current.selectedDisplayIdx]} — Đáp án đúng phải là ${LETTERS[correctDisplayIdx]}.`;
      }

      const expText = current.questionObj.explanation;
      expContent.textContent = expText
        ? `Giải thích: ${expText}`
        : "Chưa có ghi chú giải thích cho câu hỏi này. Bạn có thể bấm nút bên dưới để thêm mẹo nhớ từ khóa.";
    } else {
      expBox.classList.add("hidden");
    }

    $("btn-prev-question").disabled = idx === 0;
    $("btn-reveal-answer").classList.toggle("hidden", isAnswered);
    $("btn-retry-current").classList.toggle("hidden", !isAnswered);
    $("btn-next-question").textContent = idx === total - 1 ? "Hoàn thành & Xem tổng kết →" : "Câu tiếp theo →";

    const paletteGrid = $("palette-grid");
    paletteGrid.innerHTML = "";
    items.forEach((it, pIdx) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "palette-cell";
      if (pIdx === idx) cell.classList.add("is-current");
      if (it.isCorrect === true) cell.classList.add("is-correct");
      else if (it.isCorrect === false) cell.classList.add("is-wrong");
      cell.textContent = String(pIdx + 1);
      cell.dataset.pidx = String(pIdx);
      paletteGrid.appendChild(cell);
    });
  }

  function handleSelectOption(displayIdx) {
    const current = state.quiz.items[state.quiz.currentIndex];
    if (!current) return;

    // Trong Chế độ Thi thử: cho phép chọn và đổi lại đáp án thoải mái trước khi nộp
    if (state.quiz.quizType === "exam") {
      current.selectedDisplayIdx = displayIdx;
      renderQuizState();
      return;
    }

    // Trong Chế độ Ôn tập: chốt ngay và hiện giải thích
    if (current.selectedDisplayIdx !== null || current.revealed) return;

    const correctDisplayIdx = getCorrectDisplayIdx(current);
    const isRight = displayIdx === correctDisplayIdx;

    current.selectedDisplayIdx = displayIdx;
    current.isCorrect = isRight;

    recordQuestionProgress(current.deckId || state.quiz.deckId, current.questionObj.id, isRight);
    renderQuizState();
  }

  function handleRevealAnswer() {
    if (state.quiz.quizType === "exam") return;
    const current = state.quiz.items[state.quiz.currentIndex];
    if (!current || current.selectedDisplayIdx !== null || current.revealed) return;

    current.revealed = true;
    current.isCorrect = false;
    recordQuestionProgress(current.deckId || state.quiz.deckId, current.questionObj.id, false);
    renderQuizState();
  }

  function handleRetryCurrentQuestion() {
    if (state.quiz.quizType === "exam") return;
    const current = state.quiz.items[state.quiz.currentIndex];
    if (!current) return;
    if (state.prefs.shuffleOptions) {
      current.optionOrder = shuffleArray([0, 1, 2, 3]);
    }
    current.selectedDisplayIdx = null;
    current.revealed = false;
    current.isCorrect = null;
    renderQuizState();
  }

  /* ==================== NỘP BÀI THI THỬ & TỔNG KẾT ==================== */
  function requestSubmitExam() {
    const items = state.quiz.items;
    const total = items.length;
    let answered = 0;
    let flagged = 0;
    items.forEach((it) => {
      if (it.selectedDisplayIdx !== null) answered++;
      if (it.flagged) flagged++;
    });
    const unanswered = total - answered;

    let msg = `Bạn đã trả lời ${answered}/${total} câu hỏi.`;
    if (unanswered > 0) {
      msg += ` Vẫn còn ${unanswered} câu bỏ trống chưa chọn đáp án.`;
    }
    if (flagged > 0) {
      msg += ` (Có ${flagged} câu đang đánh dấu phân vân).`;
    }
    msg += " Bạn xác nhận nộp bài và chấm điểm ngay bây giờ?";

    openConfirmModal("Nộp bài Thi thử 40 câu", msg, () => finalizeExamSubmission(), false);
  }

  function finalizeExamSubmission() {
    stopExamTimer();
    const elapsed = Math.max(1, Math.floor((Date.now() - state.quiz.examStartedAt) / 1000));
    state.quiz.examElapsedSec = elapsed;

    let correct = 0;
    const chStats = {};
    for (let c = 1; c <= 6; c++) {
      chStats[c] = { chapter: c, correct: 0, total: 0 };
    }

    state.quiz.items.forEach((it) => {
      const rightIdx = getCorrectDisplayIdx(it);
      const isRight = it.selectedDisplayIdx !== null && it.selectedDisplayIdx === rightIdx;
      it.isCorrect = isRight;
      if (isRight) correct++;

      if (it.chapter && chStats[it.chapter]) {
        chStats[it.chapter].total++;
        if (isRight) chStats[it.chapter].correct++;
      }

      // Đồng bộ kết quả câu hỏi vào tiến độ kho đề để người dùng theo dõi những câu hay nhầm
      recordQuestionProgress(it.deckId, it.questionObj.id, isRight);
    });

    const total = state.quiz.items.length;
    const score10 = ((correct / total) * 10).toFixed(2).replace(/\.00$/, "");

    state.examHistory.unshift({
      id: uid("exam"),
      score10,
      correct,
      total,
      elapsedSec: elapsed,
      chapterStats: chStats,
      createdAt: new Date().toISOString()
    });
    saveExamHistory();

    openSummaryView(chStats, score10);
  }

  function openSummaryView(examChapterStats, examScore10) {
    const isExam = state.quiz.quizType === "exam";
    const items = state.quiz.items;
    const total = items.length;
    let correct = 0;
    let wrong = 0;
    let skipped = 0;

    items.forEach((it) => {
      if (it.isCorrect === true) correct++;
      else if (it.selectedDisplayIdx !== null || it.revealed) wrong++;
      else skipped++;
    });

    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    $("summary-top-badge").textContent = isExam ? "Kết quả Thi thử 40 câu (6 Chương)" : "Hoàn thành phiên ôn tập";
    $("summary-deck-title").textContent = state.quiz.deckTitle;

    if (isExam) {
      const s10 = examScore10 || ((correct / Math.max(1, total)) * 10).toFixed(2).replace(/\.00$/, "");
      $("summary-percent").textContent = `${s10}đ`;
      $("summary-score-fraction").textContent = `${correct} / ${total} câu (${pct}%)`;
      $("summary-exam-time").textContent = `Thời gian làm bài: ${formatDurationWords(state.quiz.examElapsedSec)}`;
      $("summary-exam-time").classList.remove("hidden");
    } else {
      $("summary-percent").textContent = `${pct}%`;
      $("summary-score-fraction").textContent = `${correct} / ${total} câu đúng`;
      $("summary-exam-time").classList.add("hidden");
    }

    $("summary-correct-count").textContent = String(correct);
    $("summary-wrong-count").textContent = String(wrong);
    $("summary-skipped-count").textContent = String(skipped);

    let msg = "";
    if (pct >= 90) {
      msg = "Xuất sắc (Mức điểm A/A+)! Bạn nắm rất chắc kiến thức xuyên suốt các chương Giáo trình Tư tưởng Hồ Chí Minh.";
    } else if (pct >= 80) {
      msg = "Rất tốt (Mức điểm B+/A)! Chỉ còn vài câu bẫy khái niệm nhỏ, hãy xem lại bảng phân tích bên dưới nhé.";
    } else if (pct >= 65) {
      msg = "Khá tốt! Hãy tập trung ôn lại các chương có tỷ lệ đúng thấp hơn và làm lại riêng các câu sai.";
    } else {
      msg = "Hãy đọc kỹ lời giải trích dẫn trang giáo trình bên dưới và bấm 'Ôn lại riêng các câu sai' để củng cố ngay nhé!";
    }
    $("summary-grade-msg").textContent = msg;

    // Bảng phân tích theo từng chương (chế độ Thi thử 40 câu)
    const chBox = $("exam-chapter-breakdown");
    const chBars = $("exam-chapter-bars");
    if (isExam && examChapterStats) {
      chBox.classList.remove("hidden");
      chBars.innerHTML = "";
      for (let c = 1; c <= 6; c++) {
        const st = examChapterStats[c] || { correct: 0, total: 0 };
        const chPct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
        const row = document.createElement("div");
        row.className = "ch-stat-item";
        row.innerHTML = `
          <div class="ch-stat-top">
            <span>Chương ${c}</span>
            <span>${st.correct}/${st.total} câu (${chPct}%)</span>
          </div>
          <div class="mini-track">
            <div class="mini-fill" style="width: ${chPct}%"></div>
          </div>
        `;
        chBars.appendChild(row);
      }
    } else {
      chBox.classList.add("hidden");
    }

    const needReviewCount = wrong + skipped;
    const btnRetryWrong = $("btn-retry-wrong");
    if (needReviewCount > 0) {
      btnRetryWrong.classList.remove("hidden");
      btnRetryWrong.textContent = `Ôn lại riêng ${needReviewCount} câu sai / bỏ trống`;
    } else {
      btnRetryWrong.classList.add("hidden");
    }

    $("btn-new-mock-exam").classList.toggle("hidden", !isExam);
    $("btn-retry-all-shuffled").classList.toggle("hidden", isExam || !state.quiz.deckId);

    state.quiz.reviewFilter = "all";
    document.querySelectorAll("#review-filter-group .filter-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.filter === "all");
    });

    renderSummaryReviewList();
    switchView("summary");
  }

  function renderSummaryReviewList() {
    const container = $("summary-review-list");
    container.innerHTML = "";

    const filter = state.quiz.reviewFilter;
    const filtered = state.quiz.items.filter((it) => {
      if (filter === "correct") return it.isCorrect === true;
      if (filter === "wrong") return it.isCorrect !== true;
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<p class="text-muted">Không có câu hỏi nào trong mục lọc này.</p>`;
      return;
    }

    filtered.forEach((it) => {
      const idxInQuiz = state.quiz.items.indexOf(it) + 1;
      const correctDisplayIdx = getCorrectDisplayIdx(it);
      const isRight = it.isCorrect === true;

      const div = document.createElement("div");
      div.className = `review-item ${isRight ? "review-correct" : "review-wrong"}`;

      const optsHtml = it.optionOrder
        .map((origIdx, dIdx) => {
          let cls = "review-opt";
          let suffix = "";
          if (dIdx === correctDisplayIdx) {
            cls += " is-right";
            suffix = " ✓ (Đáp án đúng)";
          } else if (dIdx === it.selectedDisplayIdx && !isRight) {
            cls += " is-picked-wrong";
            suffix = " ✕ (Bạn chọn)";
          }
          return `<div class="${cls}"><strong>${LETTERS[dIdx]}.</strong> ${escapeHtml(it.questionObj.options[origIdx])}${suffix}</div>`;
        })
        .join("");

      const chTag = it.chapter ? `<span class="badge badge-subtle" style="margin-right: 6px;">Chương ${it.chapter}</span>` : "";
      const skippedTag =
        it.selectedDisplayIdx === null && !it.revealed
          ? `<span class="badge badge-primary" style="margin-left: 6px;">Bỏ trống</span>`
          : "";

      div.innerHTML = `
        <div class="review-q-title">
          ${chTag}Câu ${idxInQuiz}: ${escapeHtml(it.questionObj.question)} ${skippedTag}
        </div>
        <div class="review-opts">${optsHtml}</div>
        ${
          it.questionObj.explanation
            ? `<div class="review-explain"><strong>Giải thích:</strong> ${escapeHtml(it.questionObj.explanation)}</div>`
            : ""
        }
      `;
      container.appendChild(div);
    });
  }

  /* ==================== GẮN SỰ KIỆN TƯƠNG TÁC ==================== */
  function bindEvents() {
    $("nav-home").addEventListener("click", () => requestNavigateAway(() => switchView("home")));
    $("nav-import").addEventListener("click", () => requestNavigateAway(openStudioForNew));
    $("nav-exam").addEventListener("click", () => requestNavigateAway(startMockExam));

    $("btn-start-exam").addEventListener("click", startMockExam);
    $("exam-duration-select").addEventListener("change", (e) => {
      state.prefs.examDurationMin = parseInt(e.target.value, 10) || 0;
      savePrefs();
    });

    $("btn-hero-create").addEventListener("click", openStudioForNew);
    $("btn-empty-create").addEventListener("click", openStudioForNew);
    $("btn-studio-back").addEventListener("click", () => switchView("home"));

    $("btn-hero-copy-prompt").addEventListener("click", async () => {
      const defaultPrompt = ns.buildGeminiPrompt({ count: "30", level: "standard", includeExplain: true });
      const ok = await copyTextToClipboard(defaultPrompt);
      if (ok) {
        showToast("Đã copy Prompt mẫu! Hãy dán vào Gemini kèm bài học của bạn.", "success");
      }
    });

    $("btn-theme-toggle").addEventListener("click", () => {
      state.prefs.theme = state.prefs.theme === "dark" ? "light" : "dark";
      applyTheme();
      savePrefs();
    });

    $("search-decks").addEventListener("input", (e) => {
      state.searchQuery = e.target.value || "";
      renderHome();
    });

    $("chapter-filter-bar").addEventListener("click", (e) => {
      const chip = e.target.closest(".ch-chip");
      if (!chip) return;
      state.chapterFilter = chip.dataset.ch || "all";
      renderHome();
    });

    // Khôi phục trọn bộ 16 phần kho đề gốc Giáo trình 2021
    const handleRestoreSamples = () => {
      const officialList = deepClone(ns.OFFICIAL_BANKS || ns.SAMPLE_DECKS || []);
      const existingIds = new Set(state.decks.map((d) => d.id));
      let added = 0;
      officialList.forEach((sample) => {
        if (!existingIds.has(sample.id)) {
          state.decks.push(sample);
          added++;
        }
      });
      saveDecks();
      state.searchQuery = "";
      state.chapterFilter = "all";
      $("search-decks").value = "";
      renderHome();
      if (added > 0) {
        showToast(`Đã khôi phục bổ sung ${added} phần từ Giáo trình 2021!`, "success");
      } else {
        showToast(`Trọn bộ ${officialList.length} phần Giáo trình 2021 vẫn đang đầy đủ trong kho đề.`, "success");
      }
    };
    $("btn-reset-samples").addEventListener("click", handleRestoreSamples);
    $("btn-empty-restore").addEventListener("click", handleRestoreSamples);

    $("decks-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const deck = state.decks.find((d) => d.id === id);
      if (!deck) return;

      if (action === "start") {
        startQuiz(id, "all");
      } else if (action === "start-wrong") {
        startQuiz(id, "wrong");
      } else if (action === "edit") {
        openStudioForEdit(id);
      } else if (action === "export") {
        downloadJsonFile(`${slugify(deck.title)}.json`, deck);
        showToast(`Đã xuất file "${slugify(deck.title)}.json"!`, "success");
      } else if (action === "reset-prog") {
        openConfirmModal(
          "Làm mới tiến độ phần này",
          `Bạn muốn đặt lại lịch sử câu đúng/sai của "${deck.title}" về ban đầu?`,
          () => {
            delete state.progress[id];
            saveProgress();
            renderHome();
            showToast("Đã đặt lại tiến độ ôn tập của bộ đề.", "success");
          },
          true
        );
      } else if (action === "delete") {
        openConfirmModal(
          "Xóa bộ đề",
          `Bạn có chắc muốn xóa "${deck.title}" (${deck.questions.length} câu)?`,
          () => {
            state.decks = state.decks.filter((d) => d.id !== id);
            delete state.progress[id];
            saveDecks();
            saveProgress();
            renderHome();
            showToast("Đã xóa bộ đề khỏi trình duyệt.", "success");
          },
          true
        );
      }
    });

    // Xuất toàn bộ kho đề & Nhập file JSON
    $("btn-export-all").addEventListener("click", () => {
      if (!state.decks.length) {
        showToast("Chưa có bộ đề nào để xuất!", "error");
        return;
      }
      downloadJsonFile("kho-de-tu-tuong-ho-chi-minh.json", {
        exportedAt: new Date().toISOString(),
        version: 2,
        decks: state.decks
      });
      showToast(`Đã xuất toàn bộ ${state.decks.length} bộ đề ra file JSON!`, "success");
    });

    $("btn-import-file").addEventListener("click", () => {
      $("file-import-input").value = "";
      $("file-import-input").click();
    });

    $("file-import-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = ns.parseImportedJsonFile(String(reader.result || ""));
        if (!res.ok) {
          showToast(res.error, "error");
          return;
        }
        res.decks.forEach((d) => {
          d.chapter = detectDeckChapter(d);
        });
        state.decks = res.decks.concat(state.decks);
        saveDecks();
        switchView("home");
        showToast(`Đã nhập thành công ${res.decks.length} bộ đề từ file "${file.name}"!`, "success");
      };
      reader.readAsText(file, "utf-8");
    });

    // Studio Events
    ["prompt-count", "prompt-level", "prompt-topic", "prompt-include-explain"].forEach((id) => {
      $(id).addEventListener("input", updatePromptPreview);
      $(id).addEventListener("change", updatePromptPreview);
    });

    $("btn-copy-prompt").addEventListener("click", async () => {
      const ok = await copyTextToClipboard($("prompt-preview-text").value);
      if (ok) {
        showToast("Đã copy Prompt mẫu! Hãy mở Gemini và dán kèm tài liệu của bạn.", "success");
      }
    });

    $("import-mode").addEventListener("change", syncImportModeUI);

    $("btn-load-demo-code").addEventListener("click", () => {
      $("gemini-code-input").value = ns.DEMO_GEMINI_SNIPPET;
      handleParseGeminiCode();
    });

    $("btn-clear-code").addEventListener("click", () => {
      $("gemini-code-input").value = "";
      hideParseFeedback();
    });

    $("btn-parse-code").addEventListener("click", handleParseGeminiCode);

    $("gemini-code-input").addEventListener("paste", () => {
      setTimeout(() => {
        if ($("gemini-code-input").value.trim().length > 25) {
          handleParseGeminiCode();
        }
      }, 60);
    });

    $("preview-questions-list").addEventListener("click", (e) => {
      const pickBtn = e.target.closest(".opt-pick-btn");
      if (pickBtn) {
        syncDraftFromDOM();
        const qIdx = parseInt(pickBtn.dataset.qidx, 10);
        const optIdx = parseInt(pickBtn.dataset.optidx, 10);
        if (state.studio.draftQuestions[qIdx]) {
          state.studio.draftQuestions[qIdx].correctIndex = optIdx;
          renderStudioPreview();
        }
        return;
      }

      const delBtn = e.target.closest(".js-del-q");
      if (delBtn) {
        syncDraftFromDOM();
        const qIdx = parseInt(delBtn.dataset.qidx, 10);
        state.studio.draftQuestions.splice(qIdx, 1);
        renderStudioPreview();
      }
    });

    $("btn-add-manual-question").addEventListener("click", () => {
      syncDraftFromDOM();
      state.studio.draftQuestions.push({
        id: uid("q"),
        question: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        explanation: ""
      });
      renderStudioPreview();
      const lastCard = $("preview-questions-list").lastElementChild;
      if (lastCard) {
        lastCard.scrollIntoView({ behavior: "smooth", block: "center" });
        const qInput = lastCard.querySelector(".js-q-stem");
        if (qInput) qInput.focus();
      }
    });

    $("btn-save-deck-only").addEventListener("click", () => saveStudioDeck(false));
    $("btn-save-deck").addEventListener("click", () => saveStudioDeck(true));

    // Quiz & Exam Events
    $("btn-quiz-exit").addEventListener("click", () => requestNavigateAway(() => switchView("home")));

    $("toggle-shuffle-questions").addEventListener("change", (e) => {
      state.prefs.shuffleQuestions = e.target.checked;
      savePrefs();
      if (state.quiz.deckId) {
        startQuiz(state.quiz.deckId, state.quiz.mode);
      } else {
        state.quiz.items = shuffleArray(state.quiz.items);
        state.quiz.currentIndex = 0;
        renderQuizState();
      }
      showToast(
        state.prefs.shuffleQuestions ? "Đã đảo ngẫu nhiên thứ tự câu hỏi!" : "Đã giữ nguyên thứ tự câu hỏi gốc.",
        "success"
      );
    });

    $("toggle-shuffle-options").addEventListener("change", (e) => {
      state.prefs.shuffleOptions = e.target.checked;
      savePrefs();
      state.quiz.items.forEach((it) => {
        if (it.selectedDisplayIdx === null && !it.revealed) {
          it.optionOrder = state.prefs.shuffleOptions ? shuffleArray([0, 1, 2, 3]) : [0, 1, 2, 3];
        }
      });
      renderQuizState();
      showToast(
        state.prefs.shuffleOptions ? "Đã bật đảo vị trí đáp án A·B·C·D!" : "Đã tắt đảo vị trí đáp án.",
        "success"
      );
    });

    $("btn-restart-quiz").addEventListener("click", () => {
      if (state.quiz.deckId) {
        startQuiz(state.quiz.deckId, state.quiz.mode);
      } else {
        state.quiz.items.forEach((it) => {
          it.selectedDisplayIdx = null;
          it.revealed = false;
          it.isCorrect = null;
        });
        state.quiz.currentIndex = 0;
        renderQuizState();
      }
      showToast("Đã bắt đầu lại phiên ôn tập!", "success");
    });

    $("btn-flag-question").addEventListener("click", () => {
      const cur = state.quiz.items[state.quiz.currentIndex];
      if (!cur) return;
      cur.flagged = !cur.flagged;
      renderQuizState();
    });

    $("btn-submit-exam-top").addEventListener("click", requestSubmitExam);

    $("options-container").addEventListener("click", (e) => {
      const optBtn = e.target.closest(".option-btn");
      if (!optBtn || optBtn.disabled) return;
      handleSelectOption(parseInt(optBtn.dataset.didx, 10));
    });

    $("btn-prev-question").addEventListener("click", () => {
      if (state.quiz.currentIndex > 0) {
        state.quiz.currentIndex--;
        renderQuizState();
      }
    });

    $("btn-next-question").addEventListener("click", () => {
      if (state.quiz.currentIndex < state.quiz.items.length - 1) {
        state.quiz.currentIndex++;
        renderQuizState();
      } else if (state.quiz.quizType === "exam") {
        requestSubmitExam();
      } else {
        openSummaryView();
      }
    });

    $("btn-reveal-answer").addEventListener("click", handleRevealAnswer);
    $("btn-retry-current").addEventListener("click", handleRetryCurrentQuestion);

    $("btn-finish-quiz").addEventListener("click", () => {
      if (state.quiz.quizType === "exam") {
        requestSubmitExam();
      } else {
        openSummaryView();
      }
    });

    $("palette-grid").addEventListener("click", (e) => {
      const cell = e.target.closest(".palette-cell");
      if (!cell) return;
      state.quiz.currentIndex = parseInt(cell.dataset.pidx, 10);
      renderQuizState();
    });

    // Sửa nhanh ghi chú giải thích ngay trong lúc ôn tập
    $("btn-edit-explanation").addEventListener("click", () => {
      const current = state.quiz.items[state.quiz.currentIndex];
      if (!current) return;
      $("explanation-textarea").value = current.questionObj.explanation || "";
      $("explanation-editor").classList.remove("hidden");
      $("explanation-textarea").focus();
    });

    $("btn-cancel-explanation").addEventListener("click", () => {
      $("explanation-editor").classList.add("hidden");
    });

    $("btn-save-explanation").addEventListener("click", () => {
      const current = state.quiz.items[state.quiz.currentIndex];
      if (!current) return;
      const newExp = $("explanation-textarea").value.trim();
      current.questionObj.explanation = newExp;

      const ownerDeckId = current.deckId || state.quiz.deckId;
      const deck = state.decks.find((d) => d.id === ownerDeckId);
      if (deck) {
        const origQ = deck.questions.find((q) => q.id === current.questionObj.id);
        if (origQ) origQ.explanation = newExp;
        saveDecks();
      }

      $("explanation-editor").classList.add("hidden");
      renderQuizState();
      showToast("Đã lưu ghi chú giải thích cho câu hỏi!", "success");
    });

    // Phím tắt bàn phím cho cả Chế độ Ôn tập & Thi thử
    document.addEventListener("keydown", (e) => {
      if (state.currentView !== "quiz") return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!$("confirm-modal").classList.contains("hidden")) return;

      const key = e.key.toLowerCase();
      if (key === "a" || key === "1") {
        e.preventDefault();
        handleSelectOption(0);
      } else if (key === "b" || key === "2") {
        e.preventDefault();
        handleSelectOption(1);
      } else if (key === "c" || key === "3") {
        e.preventDefault();
        handleSelectOption(2);
      } else if (key === "d" || key === "4") {
        e.preventDefault();
        handleSelectOption(3);
      } else if (key === "f" && state.quiz.quizType === "exam") {
        e.preventDefault();
        const cur = state.quiz.items[state.quiz.currentIndex];
        if (cur) {
          cur.flagged = !cur.flagged;
          renderQuizState();
        }
      } else if (e.key === "ArrowLeft") {
        if (state.quiz.currentIndex > 0) {
          e.preventDefault();
          state.quiz.currentIndex--;
          renderQuizState();
        }
      } else if (e.key === "ArrowRight") {
        if (state.quiz.currentIndex < state.quiz.items.length - 1) {
          e.preventDefault();
          state.quiz.currentIndex++;
          renderQuizState();
        }
      } else if (e.key === "Enter" || e.key === " ") {
        const cur = state.quiz.items[state.quiz.currentIndex];
        if (!cur) return;
        if (state.quiz.quizType === "exam") {
          if (cur.selectedDisplayIdx !== null && state.quiz.currentIndex < state.quiz.items.length - 1) {
            e.preventDefault();
            state.quiz.currentIndex++;
            renderQuizState();
          }
        } else if (cur.selectedDisplayIdx !== null || cur.revealed) {
          e.preventDefault();
          if (state.quiz.currentIndex < state.quiz.items.length - 1) {
            state.quiz.currentIndex++;
            renderQuizState();
          } else {
            openSummaryView();
          }
        }
      }
    });

    // Summary Events
    $("btn-retry-wrong").addEventListener("click", () => {
      if (state.quiz.quizType === "exam" || !state.quiz.deckId) {
        startQuiz(null, "exam-wrong");
      } else {
        startQuiz(state.quiz.deckId, "wrong");
      }
    });

    $("btn-new-mock-exam").addEventListener("click", startMockExam);

    $("btn-retry-all-shuffled").addEventListener("click", () => {
      if (state.quiz.deckId) {
        startQuiz(state.quiz.deckId, "all", true);
      }
    });

    $("btn-summary-home").addEventListener("click", () => switchView("home"));

    $("review-filter-group").addEventListener("click", (e) => {
      const tab = e.target.closest(".filter-tab");
      if (!tab) return;
      state.quiz.reviewFilter = tab.dataset.filter;
      document.querySelectorAll("#review-filter-group .filter-tab").forEach((t) => {
        t.classList.toggle("active", t === tab);
      });
      renderSummaryReviewList();
    });

    // Modal xác nhận
    $("btn-confirm-cancel").addEventListener("click", closeConfirmModal);
    $("btn-confirm-ok").addEventListener("click", () => {
      const fn = state.confirmCallback;
      closeConfirmModal();
      if (typeof fn === "function") fn();
    });
    $("confirm-modal").addEventListener("click", (e) => {
      if (e.target === $("confirm-modal")) closeConfirmModal();
    });
  }

  /* ==================== KHỞI CHẠY ==================== */
  function bootstrap() {
    loadStateFromStorage();
    applyTheme();
    bindEvents();
    updatePromptPreview();
    renderHome();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})(window.TTHCMQuiz);
