/* =========================================================================
   ChessCoach v3.1 — CORE (Estado, Stockfish, Classificação e Tabuleiro)
   ========================================================================= */

window.CC = window.CC || {};

(() => {
  "use strict";

  const CC = window.CC;

  CC.PIECE_BASE = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/";
  CC.STORAGE_KEY = "chesscoach_v3";
  CC.LEGACY_KEY = "chesscoach_state_v1";
  CC.FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
  CC.PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  CC.PIECE_NAMES_PT = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  CC.CAPTURED_GLYPHS = {
    w: { q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    b: { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
  };

  CC.BUCKET_TIPS = {
    abertura: {
      name: "Abertura",
      tip: "nos 10 primeiros lances, desenvolva Cavalos e Bispos, faça o roque cedo e confira se nenhuma peça ficou sem defesa."
    },
    mate: {
      name: "Mates Perdidos",
      tip: "olhe primeiro todos os xeques da posição — você já está criando ótimos ataques, falta só o golpe final!"
    },
    tatica: {
      name: "Peças Soltas / Táticas",
      tip: "antes de soltar uma peça, faça o teste de 2 segundos: 'alguma peça minha ficou desprotegida?'"
    },
    final: {
      name: "Finais de Jogo",
      tip: "com poucas peças no tabuleiro, ative seu Rei para o centro e proteja seus peões passados."
    },
    meio_jogo: {
      name: "Meio-Jogo",
      tip: "procure melhorar sua peça mais parada e observe o plano do adversário antes de atacar."
    }
  };

  CC.SAMPLE_PGN = `[Event "Partida de Exemplo"]
[White "Você"]
[Black "Adversário"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d3 h6 7. Nxf7 Kxf7 8. Qf3+ Ke6 9. Nc3 Nd4 10. Bxd5+ Kd6 11. Qf7 Nxc2+ 12. Kd2 Nxa1 13. Nb5+ Kc5 14. Nxc7 Qg5+ 15. Kd1 Qg4+ 16. f3 Qxg2 17. Be3+ Kb4 18. a3+ Ka4 19. Qe8+ Bd7 20. Qxd7+ b5 21. Qxb5# 1-0`;

  CC.pieceImgUrl = (p) => `${CC.PIECE_BASE}${p.color}${p.type.toUpperCase()}.svg`;
  CC.getTodayStr = () => new Date().toISOString().slice(0, 10);

  /* --- Sons Sintetizados (Web Audio) --- */
  CC.Sound = (() => {
    let ctx = null;
    let enabled = true;

    const getCtx = () => {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === "suspended") ctx.resume();
      return ctx;
    };

    const tone = (freq, dur, type = "triangle", vol = 0.12, delay = 0) => {
      if (!enabled) return;
      const c = getCtx();
      if (!c) return;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime + delay);
      gain.gain.setValueAtTime(vol, c.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + delay);
      osc.stop(c.currentTime + delay + dur);
    };

    return {
      toggle: () => { enabled = !enabled; return enabled; },
      move: () => tone(260, 0.06, "triangle", 0.13),
      capture: () => { tone(180, 0.08, "sawtooth", 0.11); tone(120, 0.06, "triangle", 0.13, 0.03); },
      check: () => { tone(520, 0.09, "sine", 0.13); tone(660, 0.11, "sine", 0.11, 0.07); },
      success: () => {
        tone(523, 0.1, "sine", 0.12, 0);
        tone(659, 0.1, "sine", 0.12, 0.09);
        tone(784, 0.18, "sine", 0.13, 0.18);
      },
      error: () => { tone(210, 0.12, "sawtooth", 0.09, 0); tone(160, 0.15, "sawtooth", 0.09, 0.1); }
    };
  })();

  /* --- Persistência Local --- */
  const defaultStore = () => ({
    chesscomUser: "",
    ratings: { rapid: null, blitz: null },
    reviewedGameUrls: [],
    todayDate: CC.getTodayStr(),
    sessionsToday: 0,
    warmupSize: 10,
    cycle: { num: 1, warmupDone: false, playedDone: false, reviewDone: false, counted: false },
    solvedIds: [],
    mistakes: []
  });

  CC.store = (() => {
    try {
      const raw = localStorage.getItem(CC.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...defaultStore(),
          ...parsed,
          ratings: { ...defaultStore().ratings, ...(parsed.ratings || {}) },
          cycle: { ...defaultStore().cycle, ...(parsed.cycle || {}) }
        };
      }
      const oldRaw = localStorage.getItem(CC.LEGACY_KEY);
      const base = defaultStore();
      if (oldRaw) {
        const old = JSON.parse(oldRaw);
        if (old.chesscomUser) base.chesscomUser = old.chesscomUser;
        if (Array.isArray(old.solvedIds)) base.solvedIds = old.solvedIds;
        if (Array.isArray(old.mistakes)) base.mistakes = old.mistakes;
      }
      return base;
    } catch {
      return defaultStore();
    }
  })();

  if (CC.store.todayDate !== CC.getTodayStr()) {
    CC.store.todayDate = CC.getTodayStr();
    CC.store.sessionsToday = 0;
    CC.store.cycle = { num: 1, warmupDone: false, playedDone: false, reviewDone: false, counted: false };
  }

  CC.saveStore = () => {
    try { localStorage.setItem(CC.STORAGE_KEY, JSON.stringify(CC.store)); } catch {}
  };

  CC.getUserCalibratedRating = () => CC.store.ratings.rapid || CC.store.ratings.blitz || 700;

  /* --- Referências ao DOM --- */
  const $ = (id) => document.getElementById(id);

  CC.DOM = {
    navBtns: document.querySelectorAll("#nav-tabs .org-tab"),
    viewHoje: $("view-hoje"),
    viewWorkspace: $("view-workspace"),
    panelReview: $("panel-review"),
    panelTrain: $("panel-train"),
    engineDot: $("engine-dot"),
    engineTxt: $("engine-txt"),
    btnOpenPgnTop: $("btn-open-pgn-top"),
    btnSound: $("btn-sound"),

    homeGreeting: $("home-greeting"),
    homeSubtitle: $("home-subtitle"),
    btnChangeUser: $("btn-change-user"),
    homeConnectRow: $("home-connect-row"),
    homeUserInput: $("home-user-input"),
    btnHomeConnect: $("btn-home-connect"),
    homeRatingsStrip: $("home-ratings-strip"),
    ratingRapid: $("rating-rapid"),
    ratingBlitz: $("rating-blitz"),
    sessionsTodayCount: $("sessions-today-count"),
    btnDecSessions: $("btn-dec-sessions"),
    cycleHeading: $("cycle-heading"),
    btnPrevCycle: $("btn-prev-cycle"),
    btnNewCycle: $("btn-new-cycle"),
    stepWarmup: $("step-warmup"),
    btnToggleWarmupDone: $("btn-toggle-warmup-done"),
    stepWarmupDesc: $("step-warmup-desc"),
    warmupSize: $("warmup-size"),
    btnStartWarmup: $("btn-start-warmup"),
    stepPlay: $("step-play"),
    btnTogglePlayDone: $("btn-toggle-play-done"),
    btnMarkPlayed: $("btn-mark-played"),
    stepReview: $("step-review"),
    btnToggleReviewDone: $("btn-toggle-review-done"),
    stepReviewDesc: $("step-review-desc"),
    stepReviewBadge: $("step-review-badge"),
    btnRefreshGames: $("btn-refresh-games"),
    btnHomePgn: $("btn-home-pgn"),
    homeGamesList: $("home-games-list"),

    topName: $("top-name"),
    topExtra: $("top-extra"),
    openingPill: $("opening-pill"),
    bottomName: $("bottom-name"),
    bottomExtra: $("bottom-extra"),
    evalWrap: $("eval-bar-wrap"),
    evalFill: $("eval-bar-fill"),
    evalText: $("eval-bar-text"),
    board: $("board"),
    boardArrows: $("board-arrows"),
    dragGhost: $("drag-ghost"),
    btnFlip: $("btn-flip"),
    boardReviewBar: $("board-review-bar"),
    btnMoveStart: $("btn-move-start"),
    btnMovePrev: $("btn-move-prev"),
    boardMoveIndicator: $("board-move-indicator"),
    btnMoveNext: $("btn-move-next"),
    btnMoveEnd: $("btn-move-end"),
    btnNextKey: $("btn-next-key"),
    btnToggleExplore: $("btn-toggle-explore"),

    reviewEmpty: $("review-empty"),
    btnGoHomeGames: $("btn-go-home-games"),
    btnEmptyPgn: $("btn-empty-pgn"),
    btnLoadSample: $("btn-load-sample"),
    reviewActive: $("review-active"),
    reviewProgressWrap: $("review-progress-wrap"),
    reviewProgressText: $("review-progress-text"),
    reviewProgressPct: $("review-progress-pct"),
    reviewProgressFill: $("review-progress-fill"),
    coachBox: $("coach-box"),
    coachBadge: $("coach-badge"),
    coachTitle: $("coach-title"),
    coachText: $("coach-text"),
    coachBestWhy: $("coach-best-why"),
    coachActions: $("coach-actions"),
    btnRetryBlunder: $("btn-retry-blunder"),
    btnShowBestLine: $("btn-show-best-line"),
    btnShowRefutation: $("btn-show-refutation"),
    retryBanner: $("retry-banner"),
    retryBannerText: $("retry-banner-text"),
    btnExitRetry: $("btn-exit-retry"),
    reviewReportCard: $("review-report-card"),
    reviewPerspective: $("review-perspective"),
    evalGraph: $("eval-graph"),
    reportPerfRating: $("report-perf-rating"),
    sumAccuracy: $("sum-accuracy"),
    gradeOpening: $("grade-opening"),
    gradeMiddle: $("grade-middle"),
    gradeEndgame: $("grade-endgame"),
    sumBook: $("sum-book"),
    sumBrilliant: $("sum-brilliant"),
    sumBest: $("sum-best"),
    sumMiss: $("sum-miss"),
    sumMistake: $("sum-mistake"),
    sumBlunder: $("sum-blunder"),
    btnSaveAllMistakes: $("btn-save-all-mistakes"),
    btnReanalyze: $("btn-reanalyze"),
    moveList: $("move-list"),

    warmupBanner: $("warmup-banner"),
    warmupTitle: $("warmup-title"),
    warmupSub: $("warmup-sub"),
    btnExitWarmup: $("btn-exit-warmup"),
    trainModeBtns: document.querySelectorAll("#train-mode-tabs .tab"),
    mistakesCount: $("mistakes-count"),
    mistakesSubcatsWrap: $("mistakes-subcats"),
    mistakesSubcatBtns: document.querySelectorAll("#mistakes-subcats .tab"),
    subCounts: {
      all: $("sub-count-all"),
      abertura: $("sub-count-abertura"),
      mate: $("sub-count-mate"),
      tatica: $("sub-count-tatica"),
      final: $("sub-count-final"),
      meio_jogo: $("sub-count-meio_jogo")
    },
    academySubcatsWrap: $("academy-subcats"),
    academySubcatBtns: document.querySelectorAll("#academy-subcats .tab"),
    mistakesDiagnosis: $("mistakes-diagnosis"),
    puzzleThemeBadge: $("puzzle-theme-badge"),
    puzzleDiffLabel: $("puzzle-diff-label"),
    puzzleTitle: $("puzzle-title"),
    puzzleDesc: $("puzzle-desc"),
    puzzleFeedback: $("puzzle-feedback"),
    btnPuzzleHint: $("btn-puzzle-hint"),
    btnPuzzleSolution: $("btn-puzzle-solution"),
    btnPuzzleRetry: $("btn-puzzle-retry"),
    btnPuzzleNext: $("btn-puzzle-next"),
    puzzleProgressNote: $("puzzle-progress-note"),
    btnDeleteMistake: $("btn-delete-mistake"),

    pgnModal: $("pgn-modal"),
    btnClosePgn: $("btn-close-pgn"),
    pgnInput: $("pgn-input"),
    btnModalSample: $("btn-modal-sample"),
    btnLoadPgn: $("btn-load-pgn"),
    promoModal: $("promo-modal"),
    promoChoices: $("promo-choices"),
    toast: $("toast")
  };

  let toastTimer = null;
  CC.showToast = (msg) => {
    CC.DOM.toast.textContent = msg;
    CC.DOM.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => CC.DOM.toast.classList.remove("show"), 2600);
  };

  /* --- Motor Stockfish --- */
  CC.Engine = (() => {
    const CDN_URL = "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js";
    let worker = null;
    let ready = false;
    let readyPromise = null;
    let queue = Promise.resolve();
    let currentResolver = null;
    let currentInfo = null;
    let currentTurn = "w";

    const setStatus = (cls, text) => {
      CC.DOM.engineDot.className = `sync-dot ${cls}`;
      CC.DOM.engineTxt.textContent = text;
    };

    const init = () => {
      if (readyPromise) return readyPromise;
      setStatus("warn", "Iniciando Stockfish...");
      readyPromise = (async () => {
        try {
          try {
            const localRes = await fetch("./stockfish.js", { method: "HEAD" });
            if (localRes.ok) worker = new Worker("./stockfish.js");
          } catch {}

          if (!worker) {
            const res = await fetch(CDN_URL);
            if (!res.ok) throw new Error("Falha ao baixar Stockfish");
            const code = await res.text();
            worker = new Worker(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
          }

          await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("Timeout")), 15000);
            worker.onmessage = (e) => {
              const line = typeof e.data === "string" ? e.data : "";
              if (line === "uciok") worker.postMessage("isready");
              else if (line === "readyok") {
                clearTimeout(timeout);
                ready = true;
                worker.onmessage = handleMessage;
                setStatus("ok", "Stockfish pronto");
                resolve();
              }
            };
            worker.onerror = (err) => { clearTimeout(timeout); reject(err); };
            worker.postMessage("uci");
          });
        } catch (err) {
          console.error(err);
          setStatus("err", "Motor offline");
        }
      })();
      return readyPromise;
    };

    const handleMessage = (e) => {
      const line = typeof e.data === "string" ? e.data : "";
      if (!currentResolver) return;

      if (line.startsWith("info ") && line.includes(" score ")) {
        const cpMatch = line.match(/score cp (-?\d+)/);
        const mateMatch = line.match(/score mate (-?\d+)/);
        const pvMatch = line.match(/ pv (.+)$/);
        const sign = currentTurn === "w" ? 1 : -1;

        if (cpMatch) {
          currentInfo.cp = parseInt(cpMatch[1], 10) * sign;
          currentInfo.mate = null;
        } else if (mateMatch) {
          const m = parseInt(mateMatch[1], 10) * sign;
          currentInfo.mate = m;
          currentInfo.cp = m > 0 ? 10000 - Math.abs(m) * 10 : -10000 + Math.abs(m) * 10;
        }
        if (pvMatch) currentInfo.pv = pvMatch[1].trim().split(/\s+/);
      } else if (line.startsWith("bestmove ")) {
        const bestMove = line.split(/\s+/)[1];
        const result = {
          bestMove: bestMove && bestMove !== "(none)" ? bestMove : null,
          cp: currentInfo.cp,
          mate: currentInfo.mate,
          pv: currentInfo.pv
        };
        const resolve = currentResolver;
        currentResolver = null;
        currentInfo = null;
        setStatus("ok", "Stockfish pronto");
        resolve(result);
      }
    };

    const analyze = (fen, { depth = 11 } = {}) => {
      const job = () =>
        new Promise((resolve) => {
          if (!ready || !worker) {
            resolve({ bestMove: null, cp: 0, mate: null, pv: [] });
            return;
          }
          setStatus("busy", "Analisando...");
          currentTurn = fen.split(" ")[1] || "w";
          currentInfo = { cp: 0, mate: null, pv: [] };
          currentResolver = resolve;

          worker.postMessage("stop");
          worker.postMessage("setoption name Skill Level value 20");
          worker.postMessage(`position fen ${fen}`);
          worker.postMessage(`go depth ${depth}`);
        });

      queue = queue.then(job, job);
      return queue;
    };

    const waitUntilReady = async () => {
      if (!readyPromise) init();
      await readyPromise;
      return ready;
    };

    return { init, analyze, waitUntilReady, isReady: () => ready };
  })();

  /* --- Estado Global --- */
  CC.state = {
    activeTab: "hoje",
    flipped: false,
    selectedSq: null,
    legalTargets: [],
    lastMove: null,
    hintSq: null,
    arrows: [],
    squareBadge: null,
    drag: { active: false, pointerId: null, fromSq: null, piece: null, startX: 0, startY: 0, moved: false },
    homeGames: [],
    review: {
      gameUrl: null, chess: new Chess(), moves: [], fens: [], evals: [],
      index: 0, whiteName: "Brancas", blackName: "Pretas", perspective: "w",
      analyzed: false, analyzing: false, abortAnalysis: false,
      retryMode: false, retryChess: null, retryMoveIdx: -1,
      exploreMode: false, exploreChess: null,
      animTimer: null, animating: false
    },
    train: {
      mode: "mistakes", mistakeSubcat: "all", academyCat: "recommended",
      current: null, chess: new Chess(), step: 0, hintLevel: 0,
      failedOnce: false, locked: false, solvedCurrent: false,
      warmupActive: false, warmupQueue: [], warmupIndex: 0
    }
  };

  /* --- Utilitários de Xadrez e Eval --- */
  CC.cpToWinPct = (cp) => {
    const clamped = Math.max(-1500, Math.min(1500, cp));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  };

  CC.formatEvalText = (cp, mate) => {
    if (mate !== null && mate !== undefined) return `${mate > 0 ? "+" : "-"}M${Math.abs(mate)}`;
    const val = (cp || 0) / 100;
    return `${val >= 0 ? "+" : ""}${val.toFixed(1)}`;
  };

  CC.updateEvalBar = (cp, mate, visible = true) => {
    if (!visible) { CC.DOM.evalWrap.classList.add("hidden"); return; }
    CC.DOM.evalWrap.classList.remove("hidden");

    let whitePct = 50;
    if (mate !== null && mate !== undefined) whitePct = mate > 0 ? 97 : 3;
    else whitePct = Math.max(4, Math.min(96, CC.cpToWinPct(cp || 0)));

    const wrap = CC.DOM.evalWrap;
    const fill = CC.DOM.evalFill;
    const txt = CC.DOM.evalText;

    // Brancas embaixo -> parte branca cresce de baixo pra cima
    // Pretas embaixo (virado) -> parte branca vai pro topo e parte preta cresce de baixo pra cima!
    wrap.style.justifyContent = CC.state.flipped ? "flex-start" : "flex-end";
    fill.style.height = `${whitePct}%`;
    txt.textContent = CC.formatEvalText(cp, mate);

    const blackBetter = mate !== null ? mate < 0 : (cp || 0) < 0;
    const textAtTop = CC.state.flipped ? !blackBetter : blackBetter;
    txt.style.top = textAtTop ? "4px" : "auto";
    txt.style.bottom = textAtTop ? "auto" : "4px";
    txt.style.color = blackBetter ? "#ede6d8" : "#141210";
  };

  CC.uciToSan = (fen, uci) => {
    if (!uci || uci.length < 4) return uci || "";
    const tmp = new Chess(fen);
    const mv = tmp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    return mv ? mv.san : uci;
  };

  CC.pvToSanLine = (fen, pv, maxPlies = 4) => {
    if (!pv || !pv.length) return "";
    const tmp = new Chess(fen);
    const out = [];
    for (let i = 0; i < Math.min(maxPlies, pv.length); i++) {
      const u = pv[i];
      if (!u || u.length < 4) break;
      const m = tmp.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!m) break;
      out.push(m.san);
    }
    return out.join(" → ");
  };

  CC.calcMaterial = (chessInst, color) => {
    let total = 0;
    const b = chessInst.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.color === color) total += CC.PIECE_VALUES[p.type] || 0;
      }
    }
    return total;
  };

  /* --- Renderização do Tabuleiro + Arrastar/Tocar --- */
  CC.getActiveChess = () => {
    if (CC.state.activeTab === "train") return CC.state.train.chess;
    if (CC.state.review.exploreMode && CC.state.review.exploreChess) return CC.state.review.exploreChess;
    if (CC.state.review.retryMode && CC.state.review.retryChess) return CC.state.review.retryChess;
    return CC.state.review.chess;
  };

  const canInteractWithBoard = () => {
    if (CC.state.activeTab === "train") {
      return Boolean(CC.state.train.current && !CC.state.train.locked && !CC.state.train.solvedCurrent);
    }
    if (CC.state.activeTab === "review") {
      return Boolean((CC.state.review.retryMode || CC.state.review.exploreMode) && !CC.state.review.animating);
    }
    return false;
  };

  CC.clearSelection = () => {
    CC.state.selectedSq = null;
    CC.state.legalTargets = [];
  };

  const updateMaterialDisplay = () => {
    if (CC.state.activeTab !== "review" || !CC.state.review.fens.length) {
      CC.DOM.topExtra.textContent = "";
      CC.DOM.bottomExtra.textContent = "";
      return;
    }
    const chess = CC.getActiveChess();
    const startCounts = { q: 1, r: 2, b: 2, n: 2, p: 8 };
    const cur = { w: { q: 0, r: 0, b: 0, n: 0, p: 0 }, b: { q: 0, r: 0, b: 0, n: 0, p: 0 } };
    const b = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.type !== "k") cur[p.color][p.type]++;
      }
    }
    const buildCap = (capturer) => {
      const victim = capturer === "w" ? "b" : "w";
      let str = "";
      ["q", "r", "b", "n", "p"].forEach((t) => {
        str += CC.CAPTURED_GLYPHS[victim][t].repeat(Math.max(0, startCounts[t] - cur[victim][t]));
      });
      return str;
    };
    const diffW = CC.calcMaterial(chess, "w") - CC.calcMaterial(chess, "b");
    const wTxt = `${buildCap("w")}${diffW > 0 ? ` +${diffW}` : ""}`.trim();
    const bTxt = `${buildCap("b")}${diffW < 0 ? ` +${Math.abs(diffW)}` : ""}`.trim();
    CC.DOM.topExtra.textContent = CC.state.flipped ? wTxt : bTxt;
    CC.DOM.bottomExtra.textContent = CC.state.flipped ? bTxt : wTxt;
  };

  const renderArrows = () => {
    const svg = CC.DOM.boardArrows;
    svg.innerHTML = "";
    if (!CC.state.arrows.length) return;

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const colors = { green: "#6f9e75", blue: "#26c2a3", red: "#c94a4a", orange: "#d97838" };

    Object.entries(colors).forEach(([name, hex]) => {
      const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
      marker.setAttribute("id", `arrow-${name}`);
      marker.setAttribute("markerWidth", "4");
      marker.setAttribute("markerHeight", "4");
      marker.setAttribute("refX", "2.4");
      marker.setAttribute("refY", "2");
      marker.setAttribute("orient", "auto");
      const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      poly.setAttribute("points", "0 0, 4 2, 0 4");
      poly.setAttribute("fill", hex);
      marker.appendChild(poly);
      defs.appendChild(marker);
    });
    svg.appendChild(defs);

    const sqCenter = (sq) => {
      const f = CC.FILES.indexOf(sq[0]);
      const r = parseInt(sq[1], 10) - 1;
      const col = CC.state.flipped ? 7 - f : f;
      const row = CC.state.flipped ? r : 7 - r;
      return { x: col * 100 + 50, y: row * 100 + 50 };
    };

    CC.state.arrows.forEach((a) => {
      if (!a.from || !a.to) return;
      const p1 = sqCenter(a.from);
      const p2 = sqCenter(a.to);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const cName = colors[a.color] ? a.color : "green";

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", p1.x);
      line.setAttribute("y1", p1.y);
      line.setAttribute("x2", p2.x - (dx / len) * 20);
      line.setAttribute("y2", p2.y - (dy / len) * 20);
      line.setAttribute("stroke", colors[cName]);
      line.setAttribute("stroke-width", "16");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke-opacity", "0.85");
      line.setAttribute("marker-end", `url(#arrow-${cName})`);
      svg.appendChild(line);
    });
  };

  CC.renderBoard = () => {
    const chess = CC.getActiveChess();
    const boardData = chess.board();
    const inCheck = chess.in_check();
    const turn = chess.turn();
    const st = CC.state;

    CC.DOM.board.innerHTML = "";

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const br = st.flipped ? 7 - r : r;
        const bc = st.flipped ? 7 - c : c;
        const sqName = `${CC.FILES[bc]}${8 - br}`;
        const piece = boardData[br][bc];
        const isLight = (br + bc) % 2 === 0;

        const sqEl = document.createElement("div");
        sqEl.className = `sq ${isLight ? "light" : "dark"}`;
        sqEl.dataset.sq = sqName;

        if (st.lastMove && (st.lastMove.from === sqName || st.lastMove.to === sqName)) sqEl.classList.add("last-move");
        if (st.selectedSq === sqName) sqEl.classList.add("selected");
        if (st.hintSq === sqName) sqEl.classList.add("hint-sq");
        if (inCheck && piece && piece.type === "k" && piece.color === turn) sqEl.classList.add("in-check");

        if (c === 0) {
          const rs = document.createElement("span");
          rs.className = "sq-coord rank";
          rs.textContent = 8 - br;
          sqEl.appendChild(rs);
        }
        if (r === 7) {
          const fs = document.createElement("span");
          fs.className = "sq-coord file";
          fs.textContent = CC.FILES[bc];
          sqEl.appendChild(fs);
        }

        if (piece) {
          const img = document.createElement("img");
          img.src = CC.pieceImgUrl(piece);
          img.className = "piece";
          img.alt = `${piece.color}${piece.type}`;
          img.draggable = false;
          if (st.drag.active && st.drag.moved && st.drag.fromSq === sqName) img.classList.add("dragging-origin");
          sqEl.appendChild(img);
        }

        if (st.legalTargets.includes(sqName)) {
          const ind = document.createElement("span");
          ind.className = piece ? "legal-capture" : "legal-dot";
          sqEl.appendChild(ind);
        }

        if (st.squareBadge && st.squareBadge.sq === sqName) {
          const badge = document.createElement("span");
          badge.className = `move-badge ${st.squareBadge.cls}`;
          badge.textContent = st.squareBadge.text;
          sqEl.appendChild(badge);
        }

        CC.DOM.board.appendChild(sqEl);
      }
    }

    renderArrows();
    updateMaterialDisplay();
  };

  const askPromotion = (color) =>
    new Promise((resolve) => {
      CC.DOM.promoChoices.innerHTML = "";
      ["q", "r", "b", "n"].forEach((type) => {
        const btn = document.createElement("button");
        btn.className = "promo-btn";
        const img = document.createElement("img");
        img.src = CC.pieceImgUrl({ color, type });
        img.alt = CC.PIECE_NAMES_PT[type];
        btn.appendChild(img);
        btn.addEventListener("click", () => {
          CC.DOM.promoModal.classList.add("hidden");
          resolve(type);
        });
        CC.DOM.promoChoices.appendChild(btn);
      });
      CC.DOM.promoModal.classList.remove("hidden");
    });

  const attemptUserMove = async (from, to) => {
    const chess = CC.getActiveChess();
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;

    let promotion = undefined;
    if (legal.some((m) => m.flags.includes("p"))) promotion = await askPromotion(chess.turn());

    CC.clearSelection();
    if (CC.state.activeTab === "train") CC.Train.handleTrainMove(from, to, promotion);
    else if (CC.state.activeTab === "review" && CC.state.review.exploreMode) CC.Review.handleExploreMove(from, to, promotion);
    else if (CC.state.activeTab === "review" && CC.state.review.retryMode) CC.Review.handleReviewRetryMove(from, to, promotion);
    return true;
  };

  CC.setupBoardPointerEvents = () => {
    const resetDrag = () => {
      CC.state.drag = { active: false, pointerId: null, fromSq: null, piece: null, startX: 0, startY: 0, moved: false };
      CC.DOM.dragGhost.classList.add("hidden");
    };

    CC.DOM.board.addEventListener("pointerdown", (e) => {
      if (!canInteractWithBoard()) return;
      if (e.button !== undefined && e.button !== 0) return;

      const sqEl = e.target.closest(".sq");
      if (!sqEl) return;
      const sq = sqEl.dataset.sq;
      const chess = CC.getActiveChess();

      if (CC.state.selectedSq && CC.state.legalTargets.includes(sq)) {
        attemptUserMove(CC.state.selectedSq, sq);
        return;
      }

      const piece = chess.get(sq);
      if (!piece || piece.color !== chess.turn()) {
        CC.clearSelection();
        CC.renderBoard();
        return;
      }

      CC.state.selectedSq = sq;
      CC.state.legalTargets = chess.moves({ square: sq, verbose: true }).map((m) => m.to);
      CC.state.drag = { active: true, pointerId: e.pointerId, fromSq: sq, piece, startX: e.clientX, startY: e.clientY, moved: false };
      try { CC.DOM.board.setPointerCapture(e.pointerId); } catch {}
      CC.renderBoard();
    });

    CC.DOM.board.addEventListener("pointermove", (e) => {
      const d = CC.state.drag;
      if (!d.active || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6) {
        d.moved = true;
        const sqSize = CC.DOM.board.clientWidth / 8;
        CC.DOM.dragGhost.src = CC.pieceImgUrl(d.piece);
        CC.DOM.dragGhost.style.width = `${sqSize * 1.08}px`;
        CC.DOM.dragGhost.style.height = `${sqSize * 1.08}px`;
        CC.DOM.dragGhost.classList.remove("hidden");
        const originImg = CC.DOM.board.querySelector(`.sq[data-sq="${d.fromSq}"] .piece`);
        if (originImg) originImg.classList.add("dragging-origin");
      }
      if (d.moved) {
        CC.DOM.dragGhost.style.left = `${e.clientX}px`;
        CC.DOM.dragGhost.style.top = `${e.clientY}px`;
      }
    });

    const finishPointer = (e) => {
      const d = CC.state.drag;
      if (!d.active || e.pointerId !== d.pointerId) return;
      const wasDragged = d.moved;
      const fromSq = d.fromSq;
      resetDrag();

      if (wasDragged) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const targetSqEl = el ? el.closest(".sq") : null;
        const toSq = targetSqEl ? targetSqEl.dataset.sq : null;
        if (toSq && toSq !== fromSq && CC.state.legalTargets.includes(toSq)) {
          attemptUserMove(fromSq, toSq);
          return;
        }
        if (toSq !== fromSq) CC.clearSelection();
        CC.renderBoard();
      }
    };

    CC.DOM.board.addEventListener("pointerup", finishPointer);
    CC.DOM.board.addEventListener("pointercancel", finishPointer);
  };
})();
