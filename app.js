(() => {
  "use strict";

  const DATASET_URLS = [
    "https://gist.githubusercontent.com/enciyo/0cc13513b587999fe686ed22f46b4e1b/raw/oxford_3000_tr_en_type.json",
    "https://gist.githubusercontent.com/CagriAldemir/b5313cc134c07dc9c41951999252231b/raw/oxford_3000.json"
  ];
  const TATOEBA_URL = "https://api.tatoeba.org/v1/sentences";
  const DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/";
  const STAGE_SIZE = 50;
  const KEYS = {
    dataset: "wordrush.dataset.v3",
    seed: "wordrush.seed.v2",
    progress: "wordrush.progress.v3",
    settings: "wordrush.settings.v3",
    examples: "wordrush.examples.v3",
    usedExamples: "wordrush.used.examples.v3"
  };

  const FALLBACK_WORDS = [
    ["abandon","terk etmek","verb","B2"],["ability","yetenek","noun","A2"],["accept","kabul etmek","verb","A2"],
    ["achieve","başarmak","verb","B1"],["advice","tavsiye","noun","A2"],["afford","karşılayabilmek","verb","B1"],
    ["allow","izin vermek","verb","A2"],["although","-mesine rağmen","conjunction","B1"],["amazing","şaşırtıcı","adjective","A1"],
    ["appear","görünmek","verb","A2"],["approach","yaklaşım","noun","B2"],["argue","tartışmak","verb","B1"],
    ["avoid","kaçınmak","verb","B1"],["aware","farkında","adjective","B1"],["behave","davranmak","verb","B1"],
    ["benefit","fayda","noun","B1"],["challenge","zorluk","noun","B1"],["compare","karşılaştırmak","verb","A2"],
    ["concern","endişe","noun","B2"],["consider","düşünmek / değerlendirmek","verb","B1"],["contain","içermek","verb","A2"],
    ["decision","karar","noun","A2"],["develop","geliştirmek","verb","A2"],["effort","çaba","noun","B1"],
    ["encourage","teşvik etmek","verb","B1"],["environment","çevre","noun","A2"],["experience","deneyim","noun","A2"],
    ["fail","başarısız olmak","verb","A2"],["feature","özellik","noun","B1"],["focus","odaklanmak","verb","B1"],
    ["improve","geliştirmek","verb","A2"],["include","içermek","verb","A2"],["increase","artırmak","verb","A2"],
    ["influence","etkilemek","verb","B2"],["instead","yerine","adverb","A2"],["knowledge","bilgi","noun","A2"],
    ["manage","başarmak / yönetmek","verb","B1"],["matter","önemli olmak","verb","B1"],["notice","fark etmek","verb","A2"],
    ["opportunity","fırsat","noun","A2"],["perform","gerçekleştirmek","verb","B1"],["prevent","önlemek","verb","B1"],
    ["provide","sağlamak","verb","B1"],["realize","fark etmek","verb","B1"],["remain","kalmak","verb","B1"],
    ["require","gerektirmek","verb","B1"],["respond","yanıt vermek","verb","A2"],["result","sonuç","noun","A2"],
    ["several","birkaç","determiner","A2"],["suggest","önermek","verb","A2"],["support","desteklemek","verb","A2"],
    ["throughout","boyunca","preposition","B2"],["towards","-e doğru","preposition","B1"],["understand","anlamak","verb","A1"],
    ["value","değer","noun","B1"],["various","çeşitli","adjective","B1"],["wonder","merak etmek","verb","B1"],
    ["worth","değer","adjective","B1"],["achieve","başarmak","verb","B1"],["accurate","doğru / kesin","adjective","B2"]
  ].map((x, i) => ({ id: `fallback-${i}`, en: x[0], tr: x[1], type: x[2], level: x[3] }));

  const state = {
    words: [],
    order: [],
    currentStage: 0,
    score: 0,
    bestScore: 0,
    runStreak: 0,
    qIndex: 0,
    progress: {},
    lastWords: [],
    currentQuestion: null,
    currentView: "home",
    navView: "home",
    datasetMode: "loading",
    settings: { speakWord: false, soundEffects: true },
    feedbackTimer: null,
    feedbackInterval: null,
    pendingExampleToken: 0,
    sessionCorrect: 0,
    sessionWrong: 0
  };

  const app = document.getElementById("app");
  const LEX = window.WordRushLexicon || {
    async getSenses(word) { return [{ id: "fallback", pos: coarseType(word.type), tr: [word.tr], source: "dataset" }]; },
    primaryLabelSync(word) { return word.tr; },
    pickQuizSense(word, senses) { return senses[0]; },
    async getExamples() { return []; },
    senseKey(s) { return `${s?.pos || "other"}:${(s?.tr || []).join("|")}`; },
    senseLabel(s) { return (s?.tr || []).join(" / "); },
    normalizePos(s) { return coarseType(s); }
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
  }

  function normalizeText(s) {
    return String(s ?? "").replace(/\u200B|\u200C|\u200D|\uFEFF/g, "").trim();
  }

  function coarseType(type = "") {
    const t = type.toLowerCase();
    if (/\b(v|verb)\b/.test(t) || t.includes("verb")) return "verb";
    if (/\b(n|noun)\b/.test(t) || t.includes("noun")) return "noun";
    if (t.includes("adj")) return "adjective";
    if (t.includes("adv")) return "adverb";
    if (t.includes("prep")) return "preposition";
    if (t.includes("conj")) return "conjunction";
    if (t.includes("pron")) return "pronoun";
    if (t.includes("determiner") || t.includes("article")) return "determiner";
    return "other";
  }

  function normalizeDataset(raw) {
    const out = [];
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i] || {};
      const en = normalizeText(r.word || r.en || r.english);
      const tr = normalizeText(r.meaning || r.tr || r.turkish);
      if (!en || !tr) continue;
      const key = en.toLocaleLowerCase("en-US");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `w-${out.length}`,
        en,
        tr,
        type: normalizeText(r.type || r.partOfSpeech || ""),
        level: normalizeText(r.level || "")
      });
    }
    return out;
  }

  function hashSeed(s) {
    let h = 2166136261 >>> 0;
    for (let i=0; i<s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function() {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffledIndices(length, seedString) {
    const arr = Array.from({length}, (_, i) => i);
    const rand = mulberry32(hashSeed(seedString));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function loadJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function getProgress(word) {
    if (!state.progress[word.id]) {
      state.progress[word.id] = {
        correct: 0, wrong: 0, enTr: 0, trEn: 0, level: 0,
        nextDue: 0, lastSeen: -999, lastSuccess: -999, seen: 0
      };
    }
    return state.progress[word.id];
  }

  function isMastered(word) {
    const p = getProgress(word);
    const required = Array.isArray(p.requiredSenses) ? p.requiredSenses : [];
    const sensesCovered = !required.length || required.every(key => Number(p.senseStats?.[key]?.correct || 0) > 0);
    return p.level >= 3 && p.enTr > 0 && p.trEn > 0 && sensesCovered;
  }

  function stageWords(stageNo = state.currentStage) {
    const start = stageNo * STAGE_SIZE;
    return state.order.slice(start, start + STAGE_SIZE).map(i => state.words[i]).filter(Boolean);
  }

  function completedCount(stageNo = state.currentStage) {
    return stageWords(stageNo).filter(isMastered).length;
  }

  function currentStagePercent() {
    const words = stageWords();
    if (!words.length) return 100;
    return Math.round((completedCount() / words.length) * 100);
  }

  // Visual stage progress is intentionally smoother than the mastery counter.
  // A word can contribute partial learning progress before it is fully mastered,
  // while stage unlock still requires every word to satisfy isMastered().
  function wordLearningUnits(word) {
    const p = getProgress(word);
    if (isMastered(word)) return 8;
    let units = 0;
    units += Math.min(3, p.correct); // first useful repetitions
    if (p.enTr > 0) units += 1;     // recalled EN -> TR
    if (p.trEn > 0) units += 1;     // recalled TR -> EN
    if (p.level >= 1) units += 1;   // initial memory established
    if (p.level >= 2) units += 1;   // survived a spaced gap
    return Math.min(7, units);       // 8/8 is reserved for true mastery
  }

  function stageLearningPercent(stageNo = state.currentStage) {
    const words = stageWords(stageNo);
    if (!words.length) return 100;
    const earned = words.reduce((sum, word) => sum + wordLearningUnits(word), 0);
    return Math.min(100, Math.round((earned / (words.length * 8)) * 1000) / 10);
  }

  function accuracy(word) {
    const p = getProgress(word);
    const total = p.correct + p.wrong;
    return total ? p.correct / total : 1;
  }

  function chooseWeighted(items, weightFn) {
    const weighted = items.map(x => [x, Math.max(.01, weightFn(x))]);
    const total = weighted.reduce((a, b) => a + b[1], 0);
    let r = Math.random() * total;
    for (const [item, w] of weighted) {
      r -= w;
      if (r <= 0) return item;
    }
    return weighted.at(-1)?.[0] || null;
  }

  function notRecent(items) {
    const filtered = items.filter(w => !state.lastWords.includes(w.id));
    return filtered.length ? filtered : items;
  }

  function pickQuestionWord() {
    const current = stageWords();
    if (!current.length) return null;

    const dueCurrent = current.filter(w => !isMastered(w) && getProgress(w).nextDue <= state.qIndex);
    const unmastered = current.filter(w => !isMastered(w));
    const weakAll = state.words.filter(w => {
      const p = getProgress(w);
      return p.seen > 0 && p.wrong > 0 && !isMastered(w) && accuracy(w) < .78;
    });
    const older = [];
    for (let s = 0; s < state.currentStage; s++) {
      older.push(...stageWords(s).filter(w => getProgress(w).nextDue <= state.qIndex));
    }

    let pool;
    if (state.currentStage === 0) {
      pool = dueCurrent.length ? dueCurrent : unmastered;
    } else {
      const r = Math.random();
      if (r < .70) pool = dueCurrent.length ? dueCurrent : unmastered;
      else if (r < .90 && weakAll.length) pool = weakAll;
      else if (older.length) pool = older;
      else pool = dueCurrent.length ? dueCurrent : unmastered;
    }

    pool = notRecent(pool.length ? pool : current);
    return chooseWeighted(pool, w => {
      const p = getProgress(w);
      const overdue = Math.max(0, state.qIndex - p.nextDue);
      return 1 + (3 - Math.min(3, p.level)) * 2.2 + p.wrong * .55 + Math.min(4, overdue * .15);
    });
  }

  function chooseDirection(word) {
    const p = getProgress(word);
    if (p.enTr === 0 && p.trEn > 0) return "en-tr";
    if (p.trEn === 0 && p.enTr > 0) return "tr-en";
    if (p.enTr < p.trEn) return Math.random() < .72 ? "en-tr" : "tr-en";
    if (p.trEn < p.enTr) return Math.random() < .72 ? "tr-en" : "en-tr";
    return Math.random() < .5 ? "en-tr" : "tr-en";
  }

  function pickDistractors(word, direction, targetSense = null) {
    const targetType = LEX.normalizePos(targetSense?.pos || word.type || "");
    const same = state.words.filter(w => w.id !== word.id && coarseType(w.type) === targetType);
    const any = state.words.filter(w => w.id !== word.id);
    const pool = same.length >= 12 ? same : any;
    const correctValue = direction === "en-tr" ? LEX.senseLabel(targetSense) : word.en;
    const used = new Set([normalizeText(correctValue).toLocaleLowerCase("tr-TR")]);
    const picked = [];
    let guard = 0;
    while (picked.length < 3 && guard++ < 300) {
      const w = pool[Math.floor(Math.random() * pool.length)];
      if (!w) continue;
      const val = direction === "en-tr" ? normalizeText(LEX.primaryLabelSync(w)) : normalizeText(w.en);
      const low = val.toLocaleLowerCase("tr-TR");
      if (!val || used.has(low)) continue;
      used.add(low);
      picked.push(val);
    }
    return picked;
  }

  async function buildQuestion() {
    const word = pickQuestionWord();
    if (!word) return null;
    const senses = await LEX.getSenses(word);
    const p = getProgress(word);
    p.requiredSenses = senses.slice(0, 3).map(LEX.senseKey);
    const direction = chooseDirection(word);
    const targetSense = LEX.pickQuizSense(word, senses, direction, p);
    const senseText = LEX.senseLabel(targetSense);
    const correct = direction === "en-tr" ? senseText : word.en;
    const prompt = direction === "en-tr" ? word.en : senseText;
    const options = [correct, ...pickDistractors(word, direction, targetSense)];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return { word, direction, prompt, correct, options, senses, targetSense };
  }

  function advanceStageIfReady() {
    const sw = stageWords();
    if (!sw.length || completedCount() < sw.length) return false;
    const nextStart = (state.currentStage + 1) * STAGE_SIZE;
    if (nextStart >= state.order.length) return false;
    state.currentStage += 1;
    persistProgress();
    return true;
  }

  function updateLearning(word, direction, correct, targetSense = null) {
    const p = getProgress(word);
    p.senseStats ||= {};
    if (targetSense) {
      const key = LEX.senseKey(targetSense);
      const st = p.senseStats[key] ||= { seen: 0, correct: 0, wrong: 0, enTr: 0, trEn: 0 };
      st.seen++;
      if (correct) { st.correct++; if (direction === "en-tr") st.enTr++; else st.trEn++; }
      else st.wrong++;
    }
    p.seen++;
    p.lastSeen = state.qIndex;

    if (correct) {
      p.correct++;
      if (direction === "en-tr") p.enTr++;
      else p.trEn++;

      const gap = state.qIndex - p.lastSuccess;
      p.lastSuccess = state.qIndex;

      if (p.level === 0) p.level = 1;
      else if (p.level === 1 && gap >= 3) p.level = 2;
      else if (p.level === 2 && gap >= 8 && p.enTr > 0 && p.trEn > 0) p.level = 3;

      const intervals = [3, 6, 14, 45];
      p.nextDue = state.qIndex + intervals[Math.min(3, p.level)];
    } else {
      p.wrong++;
      p.level = Math.max(0, p.level - 1);
      p.nextDue = state.qIndex + 2;
    }

    persistProgress();
  }

  function persistProgress() {
    saveJSON(KEYS.progress, {
      progress: state.progress,
      currentStage: state.currentStage,
      score: state.score,
      bestScore: state.bestScore,
      runStreak: state.runStreak,
      qIndex: state.qIndex
    });
  }

  async function loadDataset(force = false) {
    renderLoading("Oxford 3000 kelime havuzu hazırlanıyor…");

    if (!force) {
      const cached = loadJSON(KEYS.dataset, null);
      if (cached?.words?.length >= 1000) {
        state.words = cached.words;
        state.datasetMode = "cached";
        setupOrder();
        return;
      }
    }

    for (const url of DATASET_URLS) {
      try {
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
        clearTimeout(timeout);
        if (!res.ok) continue;
        const raw = await res.json();
        const normalized = normalizeDataset(Array.isArray(raw) ? raw : []);
        if (normalized.length >= 1000) {
          state.words = normalized;
          state.datasetMode = "online";
          saveJSON(KEYS.dataset, { words: normalized, savedAt: Date.now(), source: url });
          setupOrder();
          return;
        }
      } catch {}
    }

    state.words = FALLBACK_WORDS;
    state.datasetMode = "fallback";
    setupOrder();
  }

  function setupOrder() {
    let seed = localStorage.getItem(KEYS.seed);
    if (!seed) {
      seed = `${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0]}`;
      localStorage.setItem(KEYS.seed, seed);
    }
    state.order = shuffledIndices(state.words.length, seed);

    const saved = loadJSON(KEYS.progress, {});
    state.progress = saved.progress || {};
    state.currentStage = Math.max(0, Number(saved.currentStage || 0));
    state.score = Number(saved.score || 0);
    state.bestScore = Number(saved.bestScore || 0);
    state.runStreak = Number(saved.runStreak || 0);
    state.qIndex = Number(saved.qIndex || 0);
    state.settings = { ...state.settings, ...loadJSON(KEYS.settings, {}) };

    const maxStage = Math.max(0, Math.ceil(state.words.length / STAGE_SIZE) - 1);
    state.currentStage = Math.min(state.currentStage, maxStage);
  }

  function renderLoading(message) {
    app.innerHTML = `<div class="loading"><div><div class="brand-mark">W</div><h1>WordRush</h1><p>${esc(message)}</p></div></div>`;
  }

  function streakHTML() {
    const n = Math.max(0, Number(state.runStreak || 0));
    const scale = Math.min(1.9, 1 + Math.log2(n + 1) * 0.14);
    const tier = n >= 50 ? "inferno" : n >= 25 ? "blazing" : n >= 10 ? "hot" : "";
    return `<span class="pill yellow streak-pill ${tier}" style="--flame-scale:${scale.toFixed(2)}">
      <span class="streak-flame" aria-hidden="true">🔥</span>
      <span class="streak-number">${n}</span><span class="streak-label">STREAK</span>
    </span>`;
  }

  let audioContext = null;

  function playAnswerSound(isCorrect) {
    if (state.settings.soundEffects === false) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      audioContext ||= new AudioCtx();
      const play = () => {
        const ctx = audioContext;
        const now = ctx.currentTime;
        const tone = (freq, at, duration, type, volume) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, at);
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(at);
          osc.stop(at + duration + 0.02);
        };

        if (isCorrect) {
          tone(659.25, now, 0.12, "sine", 0.07);
          tone(783.99, now + 0.085, 0.14, "sine", 0.075);
          tone(1046.50, now + 0.18, 0.22, "sine", 0.085);
        } else {
          tone(246.94, now, 0.15, "triangle", 0.075);
          tone(185.00, now + 0.10, 0.26, "triangle", 0.065);
        }
      };

      if (audioContext.state === "suspended") audioContext.resume().then(play).catch(() => {});
      else play();
    } catch {}
  }

  function navHTML(active) {
    return `<nav class="bottom-nav" aria-label="Ana navigasyon">
      <button class="nav-item ${active==="home"?"active":""}" data-nav="home"><span class="icon">⌂</span><span>Home</span></button>
      <button class="nav-item ${active==="stats"?"active":""}" data-nav="stats"><span class="icon">▥</span><span>Stats</span></button>
      <button class="nav-item ${active==="settings"?"active":""}" data-nav="settings"><span class="icon">⚙</span><span>Settings</span></button>
    </nav>`;
  }

  function renderHome() {
    clearFeedbackTimers();
    state.currentView = "home";
    state.navView = "home";
    const words = stageWords();
    const mastered = completedCount();
    const pct = stageLearningPercent();
    const masteryPct = currentStagePercent();
    const totalStages = Math.ceil(state.words.length / STAGE_SIZE);
    const datasetText = state.datasetMode === "fallback" ? "Demo veri • tam liste için internet gerekli" : `${state.words.length} kelime hazır`;

    app.innerHTML = `<main class="screen">
      <div class="row">
        <div class="brand"><div class="brand-mark">W</div><div class="brand-name">WordRush</div></div>
        <div class="spacer"></div>${streakHTML()}
      </div>

      <section class="card home-stage">
        <div class="row"><span class="pill purple">STAGE ${String(state.currentStage+1).padStart(2,"0")}</span><span class="spacer"></span><strong class="mint-text">${pct.toFixed(1)}% learning</strong></div>
        <h2>Mixed words. No level order.</h2>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="metric-line"><span class="yellow-text">${mastered} / ${words.length} mastered</span><span class="muted">Mastery ${masteryPct}% • stage unlocks at 50/50</span></div>
      </section>

      <section class="card gradient home-stage">
        <div class="row"><span class="eyebrow mint-text">CONTINUE STAGE</span><span class="spacer"></span><span class="eyebrow purple-text">BEST ${state.bestScore}</span></div>
        <h1 class="title">Learn, recall, repeat.</h1>
        <p class="subtitle">Current-stage words + spaced reviews from older stages.</p>
        <button id="playBtn" class="primary-btn">PLAY &nbsp;→</button>
      </section>

      <section class="card">
        <div class="row"><span class="eyebrow">QUESTION MIX</span><span class="spacer"></span><span class="eyebrow purple-text">adaptive</span></div>
        <div class="question-mix">
          <div class="mix-cell"><strong class="mint-text">70%</strong><span>Current</span></div>
          <div class="mix-cell"><strong class="yellow-text">20%</strong><span>Weak</span></div>
          <div class="mix-cell"><strong class="purple-text">10%</strong><span>Old stages</span></div>
        </div>
      </section>

      <div class="mode-grid">
        <button class="mode-card" id="weakBtn"><strong class="red-text">Weak Words</strong><span>Extra review</span></button>
        <button class="mode-card" data-nav="stats"><strong class="purple-text">Stage Map</strong><span>${state.currentStage+1} / ${totalStages} active</span></button>
      </div>

      <div class="card small muted">${esc(datasetText)}</div>
      ${navHTML("home")}
    </main>`;
    bindCommon();
    document.getElementById("playBtn")?.addEventListener("click", startGame);
    document.getElementById("weakBtn")?.addEventListener("click", startWeakReview);
  }

  function startGame() {
    state.sessionCorrect = 0;
    state.sessionWrong = 0;
    nextQuestion();
  }

  function startWeakReview() {
    const weak = state.words.filter(w => getProgress(w).wrong > 0 && !isMastered(w));
    if (!weak.length) {
      toast("Henüz Weak Words yok. Normal stage ile devam edebilirsin.");
      return;
    }
    // Temporarily make a due weak word very attractive.
    for (const w of weak) getProgress(w).nextDue = Math.min(getProgress(w).nextDue, state.qIndex);
    nextQuestion();
  }

  async function nextQuestion() {
    clearFeedbackTimers();
    state.qIndex++;
    advanceStageIfReady();
    state.currentQuestion = await buildQuestion();
    if (!state.currentQuestion) { renderHome(); return; }

    state.lastWords.push(state.currentQuestion.word.id);
    if (state.lastWords.length > 3) state.lastWords.shift();
    persistProgress();
    renderQuestion();

    if (state.settings.speakWord && state.currentQuestion.direction === "en-tr") {
      setTimeout(() => speak(state.currentQuestion.word.en), 250);
    }
  }

  function renderQuestion() {
    state.currentView = "game";
    const q = state.currentQuestion;
    const mastered = completedCount();
    const sw = stageWords();
    const pct = stageLearningPercent();
    const directionText = q.direction === "en-tr" ? "EN  →  TR" : "TR  →  EN";
    const hint = q.direction === "en-tr" ? "Choose the Turkish meaning" : "Choose the English meaning";

    app.innerHTML = `<main class="screen no-nav">
      <div class="row question-top">
        <button class="ghost-btn" id="quitBtn" aria-label="Oyundan çık">‹</button>
        <span class="spacer"></span>
        <span class="pill mint">SCORE ${state.score}</span>
        ${streakHTML()}
      </div>
      <div class="row stage-strip">
        <span class="pill purple">STAGE ${String(state.currentStage+1).padStart(2,"0")}</span>
        <div class="progress" style="flex:1"><span style="width:${pct}%"></span></div>
        <strong class="mint-text small">${pct.toFixed(1)}%</strong>
      </div>
      <div class="row"><span class="spacer"></span><span class="pill purple">${directionText}</span><span class="spacer"></span></div>

      <section class="word-card">
        <div class="word-main">${esc(q.prompt)}</div>
        <div class="word-meta">${esc(LEX.normalizePos(q.targetSense?.pos || q.word.type || ""))}${q.senses?.length > 1 ? ` • ${q.senses.length} common meanings` : ""}</div>
        <div class="word-hint">${hint}${q.direction === "en-tr" && q.senses?.length > 1 ? " • primary/general meaning" : ""}</div>
      </section>

      <section class="answers">
        ${q.options.map((o,i) => `<button class="answer" data-answer="${esc(o)}">
          <span class="answer-letter">${["A","B","C","D"][i]}</span>
          <span class="answer-text">${esc(o)}</span>
        </button>`).join("")}
      </section>
      <div class="scheduler-note">randomized • repeats are spaced • old stages stay alive</div>
    </main>`;

    document.getElementById("quitBtn")?.addEventListener("click", renderHome);
    document.querySelectorAll("[data-answer]").forEach(btn => btn.addEventListener("click", () => answerQuestion(btn.dataset.answer)));
  }

  async function answerQuestion(selected) {
    const q = state.currentQuestion;
    if (!q) return;
    const isCorrect = selected === q.correct;
    const stageProgressBefore = stageLearningPercent();
    playAnswerSound(isCorrect);

    if (isCorrect) {
      // Streak = consecutive correct answers. Score = actual points.
      // The first correct answer is worth 100 points; each consecutive
      // correct answer adds a growing streak bonus, capped to keep numbers sane.
      state.runStreak++;
      const streakBonus = Math.min(500, Math.max(0, state.runStreak - 1) * 25);
      const earnedPoints = 100 + streakBonus;
      state.score += earnedPoints;
      state.bestScore = Math.max(state.bestScore, state.score);
      state.sessionCorrect++;
    } else {
      // Core challenge rule: one mistake ends the current scoring run.
      state.score = 0;
      state.runStreak = 0;
      state.sessionWrong++;
    }

    updateLearning(q.word, q.direction, isCorrect, q.targetSense);
    const stageProgressAfter = stageLearningPercent();
    const stageDelta = Math.max(0, Math.round((stageProgressAfter - stageProgressBefore) * 10) / 10);
    const unlocked = advanceStageIfReady();
    renderFeedback({ selected, isCorrect, unlocked, stageDelta, stageProgressAfter });

    const token = ++state.pendingExampleToken;
    const visibleSenses = q.senses || [q.targetSense];

    // Sentences are the core learning material: show a guaranteed sentence for
    // every meaning immediately, then silently upgrade it with a better
    // curated/corpus example when one is available.
    const guaranteed = visibleSenses.map((sense, i) => LEX.guaranteedExample(q.word, sense, i));
    updateSenseCards(guaranteed, q);
    enableFeedbackNext();

    const examples = await Promise.race([
      LEX.getExamples(q.word, visibleSenses),
      new Promise(resolve => setTimeout(() => resolve(guaranteed), 4600))
    ]);
    if (token !== state.pendingExampleToken || state.currentView !== "feedback") return;
    updateSenseCards(examples?.length ? examples : guaranteed, q);
  }

  function renderFeedback({ selected, isCorrect, unlocked, stageDelta = 0, stageProgressAfter = 0 }) {
    clearFeedbackTimers();
    state.currentView = "feedback";
    const q = state.currentQuestion;
    const p = getProgress(q.word);
    const title = isCorrect ? "CORRECT!" : "NOT THIS TIME";
    const grammarHint = p.level >= 3 ? "Mastered" : `Memory level ${p.level}/3`;
    const senses = q.senses?.length ? q.senses : [q.targetSense];
    const targetKey = LEX.senseKey(q.targetSense);

    app.innerHTML = `<main class="screen no-nav" id="feedbackScreen">
      <div class="row feedback-top">
        <span class="pill ${isCorrect?"mint":"red"}">${title}</span>
        <span class="spacer"></span>
        ${streakHTML()}
      </div>

      <section class="feedback-hero ${isCorrect?"ok":"bad"}">
        <div class="feedback-word">${esc(q.word.en)}</div>
        <div class="feedback-meaning ${isCorrect?"mint-text":"red-text"}">${esc(LEX.senseLabel(q.targetSense))}</div>
        <div class="muted small">${esc(LEX.normalizePos(q.targetSense?.pos || q.word.type || ""))}${q.word.level ? ` • ${esc(q.word.level)}` : ""} • target meaning</div>
        <div class="feedback-meta-row">
          <span class="pill soft">${grammarHint}</span>
          <span class="pill purple">STAGE ${String(state.currentStage+1).padStart(2,"0")}</span>
          ${isCorrect ? `<span class="pill mint">${stageDelta > 0 ? `STAGE +${stageDelta.toFixed(1)}%` : `REVIEW SAVED`}</span>` : `<span class="pill yellow">REVIEW SOON</span>`}
        </div>
        ${!unlocked ? `<div class="mini-stage-progress"><div class="progress"><span style="width:${stageProgressAfter}%"></span></div><span>${stageProgressAfter.toFixed(1)}%</span></div>` : ""}
        ${unlocked ? `<div class="pill mint">STAGE ${String(state.currentStage+1).padStart(2,"0")} UNLOCKED</div>` : ""}
      </section>

      ${!isCorrect ? `<section class="answer-correction">
        <div class="correction-cell"><label>YOUR ANSWER</label><strong class="red-text">${esc(selected)}</strong></div>
        <div class="correction-cell"><label>CORRECT ANSWER</label><strong class="mint-text">${esc(q.correct)}</strong></div>
      </section>` : ""}

      <section class="sense-section">
        <div class="row sense-section-head">
          <div><div class="eyebrow">COMMON USES</div><h3>Kelimenin genel anlamları</h3></div>
          <span class="pill purple">${senses.length} SENSE${senses.length>1?"S":""}</span>
        </div>
        <p class="sense-note">Her anlamın altında mutlaka İngilizce bir cümle ve Türkçe karşılığı gösterilir. Uygun corpus örneği bulunursa otomatik olarak daha doğal örnekle güncellenir.</p>
        <div class="sense-list" id="senseList">
          ${senses.map((sense,i) => {
            const active = LEX.senseKey(sense) === targetKey;
            return `<article class="sense-card ${active?"target":""}" data-sense-index="${i}">
              <div class="row sense-title-row">
                <span class="sense-number">${i+1}</span>
                <div class="sense-heading"><strong>${esc(LEX.senseLabel(sense))}</strong><span>${esc(LEX.normalizePos(sense.pos || ""))}${active?" • bu soruda hedeflenen anlam":""}</span></div>
              </div>
              <div class="sense-example loading-sense" id="senseExample${i}">
                <div class="sense-example-en">Anlama uygun cümle aranıyor…</div>
                <div class="sense-example-tr">Türkçe çevirisiyle eşleştiriliyor.</div>
                <div class="sense-example-footer"><span class="chip">loading</span></div>
              </div>
            </article>`;
          }).join("")}
        </div>
      </section>

      <button class="primary-btn feedback-next" id="feedbackNextBtn" disabled>
        <span class="next-loading-dot"></span><span id="feedbackNextText">ANLAMLAR HAZIRLANIYOR…</span>
      </button>
    </main>`;

    document.getElementById("feedbackNextBtn")?.addEventListener("click", () => nextQuestion());
  }

  function updateSenseCards(examples, q) {
    const senses = q.senses?.length ? q.senses : [q.targetSense];
    senses.forEach((sense, i) => {
      const box = document.getElementById(`senseExample${i}`);
      if (!box) return;
      const ex = examples[i];
      if (!ex) {
        // Defensive path: the lexicon layer already guarantees an example, but
        // keep the UI guarantee too in case a future source fails unexpectedly.
        const safe = LEX.guaranteedExample(q.word, sense, i);
        box.classList.remove("loading-sense", "no-example");
        box.innerHTML = `<div class="sense-example-en">${highlightWord(safe.en, q.word.en)}</div>
          <div class="sense-example-tr">${esc(safe.tr)}</div>
          <div class="sense-example-footer"><span class="chip">${esc(safe.grammar || "Meaning context")}</span><span class="chip">${esc(safe.source || "WordRush guaranteed")}</span><button class="speaker-btn sense-speaker" data-speak-index="${i}" aria-label="Cümleyi seslendir">🔊</button></div>`;
        return;
      }
      const grammar = ex.grammar || detectGrammar(ex.en || "");
      const source = ex.source || "context source";
      box.classList.remove("loading-sense");
      box.innerHTML = `<div class="sense-example-en">${highlightWord(ex.en, q.word.en)}</div>
        <div class="sense-example-tr">${esc(ex.tr || `Hedef kullanım: ${LEX.senseLabel(sense)}.`)}</div>
        <div class="sense-example-footer"><span class="chip">${esc(grammar)}</span><span class="chip">${esc(source)}</span><button class="speaker-btn sense-speaker" data-speak-index="${i}" aria-label="Cümleyi seslendir">🔊</button></div>`;
    });
    document.querySelectorAll("[data-speak-index]").forEach(btn => btn.addEventListener("click", () => {
      const i = Number(btn.dataset.speakIndex);
      const ex = examples[i];
      if (ex?.en) speak(ex.en);
    }));
  }

  function highlightWord(sentence, word) {
    const escaped = esc(sentence);
    const base = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
      return escaped.replace(new RegExp(`\\b(${base}(?:s|es|ed|ing)?)\\b`, "ig"), "<mark>$1</mark>");
    } catch { return escaped; }
  }

  function detectGrammar(sentence) {
    const s = sentence.toLowerCase();
    if (/\bhad\b.+\b\w+(ed|en)\b/.test(s)) return "Past Perfect";
    if (/\b(has|have)\b.+\b\w+(ed|en)\b/.test(s)) return "Present Perfect";
    if (/\bwill\b/.test(s)) return "Future";
    if (/\bwould\b/.test(s)) return "Conditional";
    if (/\b(was|were)\b.+\bing\b/.test(s)) return "Past Continuous";
    if (/\b(am|is|are)\b.+\bing\b/.test(s)) return "Present Continuous";
    if (/\b(can|could|should|must|may|might)\b/.test(s)) return "Modal";
    if (/\b(yesterday|ago|last\s)\b/.test(s)) return "Past context";
    if (/\b(tomorrow|next\s)\b/.test(s)) return "Future context";
    return "Natural context";
  }

  function updateExampleCard(example, word) {
    const enEl = document.getElementById("exampleEn");
    const trEl = document.getElementById("exampleTr");
    const grammarEl = document.getElementById("grammarChip");
    const sourceEl = document.getElementById("sourceChip");
    if (!enEl || !trEl) return;

    if (!example) {
      const fallback = fallbackExample(word);
      enEl.innerHTML = highlightWord(fallback.en, word.en);
      trEl.textContent = fallback.tr;
      grammarEl.textContent = fallback.grammar;
      sourceEl.textContent = "offline fallback";
      return;
    }

    enEl.innerHTML = highlightWord(example.en, word.en);
    trEl.textContent = example.tr || `Bu cümlede “${word.en}” kelimesi “${word.tr}” anlamıyla kullanılıyor.`;
    grammarEl.textContent = detectGrammar(example.en);
    sourceEl.textContent = example.source + (example.license ? ` • ${example.license}` : "");
  }

  function enableFeedbackNext() {
    const btn = document.getElementById("feedbackNextBtn");
    const label = document.getElementById("feedbackNextText");
    if (!btn) return;
    btn.disabled = false;
    btn.classList.add("ready");
    if (label) label.textContent = "SONRAKİ  →";
  }

  function clearFeedbackTimers() {
    if (state.feedbackTimer) clearTimeout(state.feedbackTimer);
    if (state.feedbackInterval) clearInterval(state.feedbackInterval);
    state.feedbackTimer = null;
    state.feedbackInterval = null;
  }

  function getExampleCache() {
    return loadJSON(KEYS.examples, {});
  }

  function setExampleCache(cache) {
    // Keep only the 160 most recently touched word keys to stay inside iOS storage limits.
    const entries = Object.entries(cache).sort((a,b) => (b[1]?.touched||0) - (a[1]?.touched||0)).slice(0, 160);
    saveJSON(KEYS.examples, Object.fromEntries(entries));
  }

  function getUsedIds() {
    return loadJSON(KEYS.usedExamples, {});
  }

  function markUsed(wordKey, id) {
    const used = getUsedIds();
    used[wordKey] = [...new Set([...(used[wordKey] || []), String(id)])].slice(-30);
    saveJSON(KEYS.usedExamples, used);
  }

  function selectUnused(word, examples) {
    const key = word.en.toLowerCase();
    const used = new Set(getUsedIds()[key] || []);
    let pool = examples.filter(x => !used.has(String(x.id)));
    if (!pool.length) {
      const all = getUsedIds();
      all[key] = [];
      saveJSON(KEYS.usedExamples, all);
      pool = examples;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) markUsed(key, pick.id);
    return pick;
  }

  async function getExample(word) {
    const key = word.en.toLowerCase();
    const cache = getExampleCache();
    const cached = cache[key]?.items || [];
    if (cached.length >= 3) {
      const picked = selectUnused(word, cached);
      if (picked) {
        // Refresh from network in the background after a few uses.
        if (Math.random() > .32) return picked;
      }
    }

    try {
      const params = new URLSearchParams();
      params.set("lang", "eng");
      params.set("q", word.en);
      params.set("word_count", "5-22");
      params.set("trans:lang", "tur");
      params.set("trans:is_unapproved", "no");
      params.set("showtrans", "matching");
      params.set("sort", "random");
      params.set("limit", "20");
      params.set("is_unapproved", "no");
      const res = await fetch(`${TATOEBA_URL}?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const items = (json.data || []).map(x => {
          const translations = Array.isArray(x.translations) ? x.translations : [];
          const tr = translations.find(t => t.lang === "tur" || t.language === "tur")?.text || translations[0]?.text || "";
          return { id: `t-${x.id}`, en: x.text, tr, source: "Tatoeba", license: x.license || "" };
        }).filter(x => x.en && sentenceContainsWord(x.en, word.en));
        if (items.length) {
          cache[key] = { items: dedupeExamples([...(cached || []), ...items]).slice(0, 30), touched: Date.now() };
          setExampleCache(cache);
          return selectUnused(word, cache[key].items);
        }
      }
    } catch {}

    try {
      const res = await fetch(DICTIONARY_URL + encodeURIComponent(word.en), { cache: "force-cache" });
      if (res.ok) {
        const json = await res.json();
        const items = [];
        for (const entry of Array.isArray(json) ? json : []) {
          for (const meaning of entry.meanings || []) {
            for (const d of meaning.definitions || []) {
              if (d.example && sentenceContainsWord(d.example, word.en)) {
                items.push({ id: `d-${hashSeed(d.example)}`, en: d.example, tr: "", source: "Free Dictionary API", license: "" });
              }
            }
          }
        }
        if (items.length) {
          cache[key] = { items: dedupeExamples([...(cached || []), ...items]).slice(0, 30), touched: Date.now() };
          setExampleCache(cache);
          return selectUnused(word, cache[key].items);
        }
      }
    } catch {}

    if (cached.length) return selectUnused(word, cached);
    return null;
  }

  function dedupeExamples(items) {
    const seen = new Set();
    return items.filter(x => {
      const k = x.en.trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
  }

  function sentenceContainsWord(sentence, word) {
    const s = sentence.toLowerCase();
    const w = word.toLowerCase();
    if (s.includes(w)) return true;
    if (w.includes(" ")) return false;
    return s.includes(w.replace(/e$/, "") + "ing") || s.includes(w + "ed") || s.includes(w + "s");
  }

  function fallbackExample(word) {
    const type = coarseType(word.type);
    const w = word.en;
    if (type === "noun") return {
      en: `In today's lesson, the noun “${w}” appeared in a completely new context.`,
      tr: `Bugünkü derste “${w}” ismi farklı bir bağlamda kullanıldı; anlamı: ${word.tr}.`,
      grammar: "Past Simple"
    };
    if (type === "adjective") return {
      en: `The speaker described the situation as “${w}” during the discussion.`,
      tr: `Konuşmacı tartışma sırasında durumu “${word.tr}” anlamındaki “${w}” sözcüğüyle anlattı.`,
      grammar: "Past Simple"
    };
    if (type === "adverb") return {
      en: `The article uses “${w}” to change how the action is understood.`,
      tr: `Makalede “${w}”, eylemin nasıl gerçekleştiğini anlatmak için kullanılıyor; anlamı: ${word.tr}.`,
      grammar: "Present Simple"
    };
    return {
      en: `You may meet “${w}” again in a different sentence later in this stage.`,
      tr: `Bu stage içinde “${w}” kelimesini daha sonra farklı bir cümlede tekrar görebilirsin; anlamı: ${word.tr}.`,
      grammar: "Modal"
    };
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || !text) return;
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = .88;
    speechSynthesis.speak(utter);
  }

  function renderStats() {
    clearFeedbackTimers();
    state.currentView = "stats";
    const sw = stageWords();
    const mastered = completedCount();
    const pct = stageLearningPercent();
    const masteryPct = currentStagePercent();
    const totalSeen = Object.values(state.progress).filter(p => p.seen > 0).length;
    const totalMastered = state.words.filter(isMastered).length;

    const pastStages = [];
    for (let i = Math.max(0, state.currentStage-2); i <= Math.min(Math.ceil(state.words.length/STAGE_SIZE)-1, state.currentStage+2); i++) {
      const ws = stageWords(i);
      const done = ws.filter(isMastered).length;
      const status = i < state.currentStage ? "COMPLETE" : i === state.currentStage ? "IN PROGRESS" : "LOCKED";
      const cls = i < state.currentStage ? "mint-text" : i === state.currentStage ? "yellow-text" : "muted";
      pastStages.push(`<div class="stage-row"><span class="pill soft">STAGE ${String(i+1).padStart(2,"0")}</span><strong>${done} / ${ws.length}</strong><span class="stage-state ${cls}">${status}</span></div>`);
    }

    app.innerHTML = `<main class="screen">
      <div class="row"><h1 class="title">Stage Progress</h1><span class="spacer"></span>${streakHTML()}</div>

      <section class="stat-card">
        <div class="row"><span class="pill purple">STAGE ${String(state.currentStage+1).padStart(2,"0")}</span><span class="spacer"></span><strong class="mint-text" style="font-size:24px">${pct.toFixed(1)}%</strong></div>
        <h2 style="font-size:18px;margin:10px 0"> ${mastered} of ${sw.length} words mastered</h2>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="metric-line" style="margin-top:10px"><span class="yellow-text">Learning progress ${pct.toFixed(1)}%</span><span class="muted">Mastery ${masteryPct}% • unlock at ${sw.length}/${sw.length}</span></div>
      </section>

      <section class="stat-card">
        <div class="eyebrow">HOW A WORD BECOMES MASTERED</div>
        <div class="rule"><span class="rule-badge mint-text">1</span>Correct EN → TR</div>
        <div class="rule"><span class="rule-badge purple-text">2</span>Correct TR → EN</div>
        <div class="rule"><span class="rule-badge yellow-text">3</span>Correct again after spaced gaps</div>
        <div class="rule"><span class="rule-badge mint-text">4</span>Cover the word's common senses</div>
      </section>

      <section class="stat-card">
        <div class="row"><span class="eyebrow">NEXT STAGE REVIEW MIX</span><span class="spacer"></span><span class="purple-text small bold">automatic</span></div>
        <p style="font-size:14px;font-weight:800">New stage never means old words disappear.</p>
        <div class="question-mix">
          <div class="mix-cell"><strong class="mint-text">70%</strong><span>new stage</span></div>
          <div class="mix-cell"><strong class="yellow-text">20%</strong><span>weak words</span></div>
          <div class="mix-cell"><strong class="purple-text">10%</strong><span>older stages</span></div>
        </div>
      </section>

      <section class="stat-card">
        <div class="eyebrow">STAGE MAP</div>${pastStages.join("")}
      </section>

      <section class="stat-card small muted">Seen: ${totalSeen} • Mastered overall: ${totalMastered} • Best score: ${state.bestScore}</section>
      ${navHTML("stats")}
    </main>`;
    bindCommon();
  }

  function renderSettings() {
    clearFeedbackTimers();
    state.currentView = "settings";
    const datasetLabel = state.datasetMode === "fallback" ? "Demo data" : `${state.words.length} words cached`;
    app.innerHTML = `<main class="screen">
      <div class="row"><h1 class="title">Settings</h1><span class="spacer"></span><span class="pill purple">WordRush</span></div>
      <section class="card">
        <div class="setting-row">
          <div><label>Answer sounds</label><small>Doğru ve yanlış cevaplarda farklı geri bildirim sesleri çal.</small></div>
          <input id="soundToggle" type="checkbox" ${state.settings.soundEffects!==false?"checked":""}>
        </div>
        <div class="setting-row">
          <div><label>Auto pronunciation</label><small>EN → TR sorusunda kelimeyi otomatik seslendir.</small></div>
          <input id="speakToggle" type="checkbox" ${state.settings.speakWord?"checked":""}>
        </div>
        <div class="setting-row">
          <div><label>Stage size</label><small>Her stage 50 kelime. A1–B2 sıralaması kullanılmaz; çok anlamlı kelimelerde common senses da öğrenilir.</small></div>
          <strong>50</strong>
        </div>
      </section>

      <section class="card">
        <div class="setting-row">
          <div><label>Oxford study pool</label><small>${esc(datasetLabel)}. İlk başarılı yüklemeden sonra cihazda tutulur.</small></div>
          <button id="reloadData" class="secondary-btn" style="width:auto;padding:0 12px">Reload</button>
        </div>
        <div class="setting-row">
          <div><label>Example sentences</label><small>Her anlam için cümle zorunlu: önce WordRush curated / sense-eşleşmiş Tatoeba, sonra dictionary örneği; hepsi başarısız olsa bile anlam-güvenli offline cümle gösterilir.</small></div>
          <span class="pill mint">FREE</span>
        </div>
      </section>

      <section class="card">
        <div class="eyebrow">IPHONE INSTALL</div>
        <p class="subtitle" style="margin-top:8px">Safari → Paylaş → Ana Ekrana Ekle. İlk yüklemeden sonra statik uygulama çevrimdışı açılır.</p>
      </section>

      <section class="card">
        <div class="setting-row">
          <div><label class="red-text">Reset progress</label><small>Stage, score ve kelime öğrenme geçmişini siler. Dataset cache kalır.</small></div>
          <button id="resetBtn" class="danger-btn">Reset</button>
        </div>
      </section>
      ${navHTML("settings")}
    </main>`;

    bindCommon();
    document.getElementById("soundToggle")?.addEventListener("change", e => {
      state.settings.soundEffects = e.target.checked;
      saveJSON(KEYS.settings, state.settings);
      if (e.target.checked) playAnswerSound(true);
    });
    document.getElementById("speakToggle")?.addEventListener("change", e => {
      state.settings.speakWord = e.target.checked;
      saveJSON(KEYS.settings, state.settings);
    });
    document.getElementById("reloadData")?.addEventListener("click", async () => {
      await loadDataset(true);
      toast(state.datasetMode === "fallback" ? "Tam liste alınamadı; demo veri aktif." : `${state.words.length} kelime yüklendi.`);
      renderSettings();
    });
    document.getElementById("resetBtn")?.addEventListener("click", () => {
      if (!confirm("Tüm öğrenme ilerlemesi ve skorlar silinsin mi?")) return;
      localStorage.removeItem(KEYS.progress);
      localStorage.removeItem(KEYS.usedExamples);
      state.progress = {};
      state.currentStage = 0; state.score = 0; state.bestScore = 0; state.runStreak = 0; state.qIndex = 0;
      toast("Progress sıfırlandı.");
      renderSettings();
    });
  }

  function bindCommon() {
    document.querySelectorAll("[data-nav]").forEach(btn => btn.addEventListener("click", () => {
      const target = btn.dataset.nav;
      if (target === "home") renderHome();
      if (target === "stats") renderStats();
      if (target === "settings") renderSettings();
    }));
  }

  function toast(msg) {
    document.querySelector(".toast")?.remove();
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  async function init() {
    await loadDataset(false);
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", async () => {
        try {
          const reg = await navigator.serviceWorker.register("./sw.js?v=1.6", { updateViaCache: "none" });
          await reg.update();
        } catch (_) {}
      });
    }
    renderHome();
  }

  init();
})();
