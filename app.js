/* =========================================================================
   ChessCoach v3.0 — Companheiro do Chess.com (Ciclos, Livro, Brilhante, Dojo)
   ========================================================================= */

(() => {
  "use strict";

  /* -----------------------------------------------------------------------
     1. Constantes, Peças SVG, Dicas e Sons (Web Audio)
     ----------------------------------------------------------------------- */
  const PIECE_BASE = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/";
  const STORAGE_KEY = "chesscoach_v3";
  const LEGACY_KEY = "chesscoach_state_v1";
  const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PIECE_NAMES_PT = { p: "Peão", n: "Cavalo", b: "Bispo", r: "Torre", q: "Dama", k: "Rei" };
  const CAPTURED_GLYPHS = {
    w: { q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    b: { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
  };

  const BUCKET_TIPS = {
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

  const SAMPLE_PGN = `[Event "Partida de Exemplo"]
[White "Você"]
[Black "Adversário"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d3 h6 7. Nxf7 Kxf7 8. Qf3+ Ke6 9. Nc3 Nd4 10. Bxd5+ Kd6 11. Qf7 Nxc2+ 12. Kd2 Nxa1 13. Nb5+ Kc5 14. Nxc7 Qg5+ 15. Kd1 Qg4+ 16. f3 Qxg2 17. Be3+ Kb4 18. a3+ Ka4 19. Qe8+ Bd7 20. Qxd7+ b5 21. Qxb5# 1-0`;

  const pieceImgUrl = (p) => `${PIECE_BASE}${p.color}${p.type.toUpperCase()}.svg`;
  const getTodayStr = () => new Date().toISOString().slice(0, 10);

  const Sound = (() => {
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

  /* -----------------------------------------------------------------------
     2. Persistência (Migra automaticamente erros já salvos na v2!)
     ----------------------------------------------------------------------- */
  const defaultStore = () => ({
    chesscomUser: "",
    ratings: { rapid: null, blitz: null },
    reviewedGameUrls: [],
    todayDate: getTodayStr(),
    sessionsToday: 0,
    cycle: {
      num: 1,
      warmupDone: false,
      playedDone: false,
      reviewDone: false
    },
    solvedIds: [],
    mistakes: []
  });

  let store = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...defaultStore(),
          ...parsed,
          ratings: { ...defaultStore().ratings, ...(parsed.ratings || {}) },
          cycle: { ...defaultStore().cycle, ...(parsed.cycle || {}) }
        };
      }
      // Importa dados salvos da v2 se existirem
      const oldRaw = localStorage.getItem(LEGACY_KEY);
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

  // Reseta contador diário se mudou o dia
  if (store.todayDate !== getTodayStr()) {
    store.todayDate = getTodayStr();
    store.sessionsToday = 0;
    store.cycle = { num: 1, warmupDone: false, playedDone: false, reviewDone: false };
  }

  const saveStore = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignora erro de cota
    }
  };

  /* -----------------------------------------------------------------------
     3. Referências ao DOM & Toast
     ----------------------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);

  const DOM = {
    navBtns: document.querySelectorAll("#nav-tabs .org-tab"),
    viewHoje: $("view-hoje"),
    viewWorkspace: $("view-workspace"),
    panelReview: $("panel-review"),
    panelTrain: $("panel-train"),

    engineDot: $("engine-dot"),
    engineTxt: $("engine-txt"),
    btnOpenPgnTop: $("btn-open-pgn-top"),
    btnSound: $("btn-sound"),

    // Hoje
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
    cycleHeading: $("cycle-heading"),
    btnNewCycle: $("btn-new-cycle"),
    stepWarmup: $("step-warmup"),
    stepWarmupDesc: $("step-warmup-desc"),
    btnStartWarmup: $("btn-start-warmup"),
    stepPlay: $("step-play"),
    btnMarkPlayed: $("btn-mark-played"),
    stepReview: $("step-review"),
    stepReviewDesc: $("step-review-desc"),
    stepReviewBadge: $("step-review-badge"),
    btnRefreshGames: $("btn-refresh-games"),
    btnHomePgn: $("btn-home-pgn"),
    homeGamesList: $("home-games-list"),

    // Tabuleiro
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

    // Revisão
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
    coachActions: $("coach-actions"),
    btnRetryBlunder: $("btn-retry-blunder"),
    btnShowRefutation: $("btn-show-refutation"),
    btnRevealBest: $("btn-reveal-best"),
    retryBanner: $("retry-banner"),
    retryBannerText: $("retry-banner-text"),
    btnExitRetry: $("btn-exit-retry"),
    reviewCtas: $("review-ctas"),
    btnGuidedMistakes: $("btn-guided-mistakes"),
    btnSaveAllMistakes: $("btn-save-all-mistakes"),
    reviewSummaryCard: $("review-summary-card"),
    reviewPerspective: $("review-perspective"),
    sumAccuracy: $("sum-accuracy"),
    sumBook: $("sum-book"),
    sumBrilliant: $("sum-brilliant"),
    sumBest: $("sum-best"),
    sumMistake: $("sum-mistake"),
    sumBlunder: $("sum-blunder"),
    btnReanalyze: $("btn-reanalyze"),
    moveList: $("move-list"),

    // Treino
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

    // Modais e Toast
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
  const showToast = (msg) => {
    DOM.toast.textContent = msg;
    DOM.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => DOM.toast.classList.remove("show"), 2600);
  };

  /* -----------------------------------------------------------------------
     4. Motor Stockfish (Carregamento automático + Fila serializada)
     ----------------------------------------------------------------------- */
  const Engine = (() => {
    const CDN_URL = "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js";
    let worker = null;
    let ready = false;
    let readyPromise = null;
    let queue = Promise.resolve();
    let currentResolver = null;
    let currentInfo = null;
    let currentTurn = "w";

    const setStatus = (cls, text) => {
      DOM.engineDot.className = `sync-dot ${cls}`;
      DOM.engineTxt.textContent = text;
    };

    const init = () => {
      if (readyPromise) return readyPromise;
      setStatus("warn", "Iniciando Stockfish...");
      readyPromise = (async () => {
        try {
          try {
            const localRes = await fetch("./stockfish.js", { method: "HEAD" });
            if (localRes.ok) worker = new Worker("./stockfish.js");
          } catch {
            // Segue para CDN
          }

          if (!worker) {
            const res = await fetch(CDN_URL);
            if (!res.ok) throw new Error("Falha ao baixar Stockfish");
            const code = await res.text();
            const blobUrl = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
            worker = new Worker(blobUrl);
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

  /* -----------------------------------------------------------------------
     5. Avaliação Justa (Livro + Brilhante + Explicação Sem Spoiler)
     ----------------------------------------------------------------------- */
  const cpToWinPct = (cp) => {
    const clamped = Math.max(-1500, Math.min(1500, cp));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  };

  const formatEvalText = (cp, mate) => {
    if (mate !== null && mate !== undefined) return `${mate > 0 ? "+" : "-"}M${Math.abs(mate)}`;
    const val = (cp || 0) / 100;
    return `${val >= 0 ? "+" : ""}${val.toFixed(1)}`;
  };

  const updateEvalBar = (cp, mate, visible = true) => {
    if (!visible) {
      DOM.evalWrap.classList.add("hidden");
      return;
    }
    DOM.evalWrap.classList.remove("hidden");

    let whitePct = 50;
    if (mate !== null && mate !== undefined) whitePct = mate > 0 ? 97 : 3;
    else whitePct = Math.max(4, Math.min(96, cpToWinPct(cp || 0)));

    const fillPct = state.flipped ? 100 - whitePct : whitePct;
    DOM.evalFill.style.height = `${fillPct}%`;
    DOM.evalText.textContent = formatEvalText(cp, mate);

    const blackBetter = mate !== null ? mate < 0 : (cp || 0) < 0;
    DOM.evalWrap.classList.toggle("black-adv", state.flipped ? !blackBetter : blackBetter);
  };

  const uciToSan = (fen, uci) => {
    if (!uci || uci.length < 4) return uci || "";
    const tmp = new Chess(fen);
    const mv = tmp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    return mv ? mv.san : uci;
  };

  const calcMaterial = (chessInst, color) => {
    let total = 0;
    const b = chessInst.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.color === color) total += PIECE_VALUES[p.type] || 0;
      }
    }
    return total;
  };

  // Classificação justa estilo Chess.com: reconhece Livro, Brilhante e não implica com 1. d4!
  const classifyMove = (mv) => {
    const { evalBefore, evalAfter, color, uci, bestMove, isBook, fenAfter, captured, pieceType, to, index } = mv;
    const sign = color === "w" ? 1 : -1;
    const moverCpBefore = (evalBefore.cp || 0) * sign;
    const moverCpAfter = (evalAfter.cp || 0) * sign;
    const winBefore = cpToWinPct(moverCpBefore);
    const winAfter = cpToWinPct(moverCpAfter);
    const winDrop = Math.max(0, winBefore - winAfter);

    const hadMate = evalBefore.mate !== null && evalBefore.mate * sign > 0;
    const hasMateAfter = evalAfter.mate !== null && evalAfter.mate * sign > 0;
    const allowedMate = evalAfter.mate !== null && evalAfter.mate * sign < 0;
    const wasAlreadyMated = evalBefore.mate !== null && evalBefore.mate * sign < 0;
    const moveNum = Math.floor(index / 2) + 1;

    // 1. Lance de Livro (teoria de abertura conhecida sem entregar o jogo)
    if (isBook && winDrop <= 14 && !allowedMate) {
      return { cls: "book", winDrop: 0, symbol: "📖", label: "Lance de Livro", badge: "📖" };
    }

    // 2. Detecção de Lance Brilhante (!!): sacrifício real de peça que mantém/melhora a posição
    let isBrilliant = false;
    if (moveNum > 4 && (uci === bestMove || winDrop <= 2.5) && moverCpBefore < 650 && moverCpAfter >= -30 && !allowedMate) {
      const pv = evalAfter.pv || [];
      if (pv.length > 0 && pv[0].length >= 4) {
        const sim = new Chess(fenAfter);
        const reply = sim.move({ from: pv[0].slice(0, 2), to: pv[0].slice(2, 4), promotion: pv[0][4] || "q" });
        if (reply && reply.captured) {
          const lostVal = PIECE_VALUES[reply.captured] || 0;
          const gainedVal = captured ? (PIECE_VALUES[captured] || 0) : 0;
          if (lostVal >= 3 && lostVal - gainedVal >= 2 && (reply.to === to || (PIECE_VALUES[pieceType] || 0) >= 3)) {
            isBrilliant = true;
          }
        }
      }
    }

    let cls = "good";
    if (isBrilliant) {
      cls = "brilliant";
    } else if (uci === bestMove || (winDrop <= 3.8 && !allowedMate)) {
      cls = "best";
    } else if (allowedMate && !wasAlreadyMated) {
      cls = "blunder";
    } else if (hadMate && !hasMateAfter && winDrop > 14) {
      cls = "blunder";
    } else if (winDrop <= 9.0) {
      cls = "good";
    } else if (winDrop <= 15.0) {
      cls = "inaccuracy";
    } else if (winDrop <= 24.0) {
      cls = "mistake";
    } else {
      cls = "blunder";
    }

    const meta = {
      brilliant: { symbol: "!!", label: "Lance Brilhante", badge: "!!" },
      best: { symbol: "⭐", label: "Ótimo lance", badge: "⭐" },
      good: { symbol: "✓", label: "Bom lance", badge: "✓" },
      inaccuracy: { symbol: "?!", label: "Imprecisão", badge: "?!" },
      mistake: { symbol: "?", label: "Erro", badge: "?" },
      blunder: { symbol: "??", label: "Gafe (Blunder)", badge: "??" }
    }[cls];

    return { cls, winDrop, ...meta };
  };

  const explainMove = (mv, { revealBest = false } = {}) => {
    const { cls, fenBefore, fenAfter, bestMove, evalBefore, evalAfter, color, san, openingName } = mv;
    const sign = color === "w" ? 1 : -1;
    const bestSan = revealBest ? uciToSan(fenBefore, bestMove) : "";

    if (cls === "book") {
      return `Lance clássico de teoria${openingName ? ` (${openingName})` : ""}. Excelente desenvolvimento inicial!`;
    }
    if (cls === "brilliant") {
      return `Jogada brilhante (${san})! Você sacrificou material com precisão tática para assumir o controle da posição!`;
    }
    if (cls === "best") {
      return `Excelente! ${san} foi uma das melhores jogadas possíveis nessa posição.`;
    }
    if (cls === "good") {
      return `Bom lance (${san}). Mantém sua posição sólida e equilibrada.`;
    }

    const suffix = revealBest && bestSan
      ? ` O melhor lance era ${bestSan}.`
      : " Tente descobrir uma jogada melhor clicando em '🎯 Corrigir'!";

    if (evalAfter.mate !== null && evalAfter.mate * sign < 0) {
      const m = Math.abs(evalAfter.mate);
      return `Cuidado! ${san} permite xeque-mate forçado em ${m} lance${m > 1 ? "s" : ""}.${suffix}`;
    }

    if (evalBefore.mate !== null && evalBefore.mate * sign > 0 && !(evalAfter.mate !== null && evalAfter.mate * sign > 0)) {
      return `Você deixou passar uma sequência de xeque-mate forçado!${suffix}`;
    }

    const pv = evalAfter.pv || [];
    if (pv.length > 0) {
      const sim = new Chess(fenAfter);
      const oppColor = color === "w" ? "b" : "w";
      const diffStart = calcMaterial(sim, color) - calcMaterial(sim, oppColor);
      let firstCap = null;
      let capSq = null;

      for (let i = 0; i < Math.min(4, pv.length); i++) {
        const u = pv[i];
        const m = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
        if (!m) break;
        if (i === 0 && m.captured) {
          firstCap = PIECE_NAMES_PT[m.captured];
          capSq = m.to;
        }
      }
      const lostMat = diffStart - (calcMaterial(sim, color) - calcMaterial(sim, oppColor));
      if (firstCap && lostMat >= 2) {
        return `Você deixou seu ${firstCap} em ${capSq} vulnerável e perde material na sequência!${suffix}`;
      }
      if (lostMat >= 2) {
        return `Esse lance permite um golpe tático do adversário que faz você perder material.${suffix}`;
      }
    }

    if (bestMove && bestMove.length >= 4) {
      const tmp = new Chess(fenBefore);
      const bestObj = tmp.move({ from: bestMove.slice(0, 2), to: bestMove.slice(2, 4), promotion: bestMove[4] || "q" });
      if (bestObj && bestObj.captured) {
        const capName = PIECE_NAMES_PT[bestObj.captured];
        return revealBest && bestSan
          ? `Você deixou passar a chance de capturar o ${capName} adversário com ${bestSan}!`
          : `Você deixou passar uma ótima chance tática de ganhar material!${suffix}`;
      }
    }

    if (cls === "blunder") return `Gafe importante com ${san}: sua posição piorou bastante.${suffix}`;
    if (cls === "mistake") return `Erro com ${san}: entregou vantagem ao adversário.${suffix}`;
    return `Imprecisão com ${san}: havia uma continuação mais firme.${suffix}`;
  };

  // Detecta se o erro envolveu peça pendurada ou captura tática perdida
  const detectHangingOrTactic = (mv) => {
    const pv = (mv.evalAfter && mv.evalAfter.pv) || [];
    if (pv.length > 0) {
      const sim = new Chess(mv.fenAfter);
      const oppColor = mv.color === "w" ? "b" : "w";
      const diffStart = calcMaterial(sim, mv.color) - calcMaterial(sim, oppColor);
      for (let i = 0; i < Math.min(4, pv.length); i++) {
        const u = pv[i];
        if (!sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })) break;
      }
      if (diffStart - (calcMaterial(sim, mv.color) - calcMaterial(sim, oppColor)) >= 2) return true;
    }
    if (mv.bestMove && mv.bestMove.length >= 4) {
      const tmp = new Chess(mv.fenBefore);
      const bestObj = tmp.move({ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), promotion: mv.bestMove[4] || "q" });
      if (bestObj && bestObj.captured) return true;
    }
    return false;
  };

  // Classifica erro nas 5 caixinhas automáticas
  const buildMistakeRecord = (mv) => {
    const id = `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`;
    const moveNum = Math.floor(mv.index / 2) + 1;
    const sign = mv.color === "w" ? 1 : -1;
    const who = mv.color === "w" ? "Brancas" : "Pretas";

    const hasMissedMate = mv.evalBefore && mv.evalBefore.mate !== null && mv.evalBefore.mate * sign > 0;
    const mateIn = hasMissedMate ? Math.abs(mv.evalBefore.mate) : null;
    const totalMat = calcMaterial(new Chess(mv.fenBefore), "w") + calcMaterial(new Chess(mv.fenBefore), "b");
    const isTactic = detectHangingOrTactic(mv);

    let bucket = "meio_jogo";
    let theme = "🧠 Meio-Jogo";
    let seq = [mv.bestMove];

    if (hasMissedMate) {
      bucket = "mate";
      theme = mateIn <= 5 ? `💀 Mate em ${mateIn} perdido` : "💀 Mate perdido";
      if (mv.evalBefore.pv && mv.evalBefore.pv.length >= 1 && mateIn <= 5) {
        const wantedLen = Math.min(mv.evalBefore.pv.length, mateIn * 2 - 1);
        const verify = new Chess(mv.fenBefore);
        const validSeq = [];
        for (let i = 0; i < wantedLen; i++) {
          const u = mv.evalBefore.pv[i];
          if (!u || u.length < 4) break;
          if (!verify.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })) break;
          validSeq.push(u);
          if (verify.in_checkmate()) break;
        }
        if (validSeq.length >= 1 && validSeq.length % 2 === 1) seq = validSeq;
      }
    } else if (moveNum <= 10) {
      bucket = "abertura";
      theme = isTactic ? `📖 Abertura • Tática (L.${moveNum})` : `📖 Abertura (Lance ${moveNum})`;
    } else if (totalMat <= 26) {
      bucket = "final";
      theme = "👑 Final de Jogo";
    } else if (isTactic) {
      bucket = "tatica";
      theme = "⚔️ Peça Solta / Tática";
    }

    const whyShort = explainMove(mv, { revealBest: false });
    return {
      id,
      category: "mistakes",
      bucket,
      rating: 0,
      hits: 0,
      isMateMissed: Boolean(hasMissedMate),
      theme,
      title: `Corrija sua jogada (${mv.san})`,
      desc: `${who} jogam (Lance ${moveNum}). ${whyShort}`,
      fen: mv.fenBefore,
      moves: seq
    };
  };

  const migrateMistakes = () => {
    let changed = false;
    store.mistakes.forEach((m) => {
      if (!m.bucket) {
        try {
          const c = new Chess(m.fen);
          const totalMat = calcMaterial(c, "w") + calcMaterial(c, "b");
          const moveCount = parseInt((m.fen || "").split(" ")[5] || "15", 10);
          m.bucket = moveCount <= 10 ? "abertura" : totalMat <= 26 ? "final" : "meio_jogo";
        } catch {
          m.bucket = "meio_jogo";
        }
        changed = true;
      }
      if (typeof m.hits !== "number") { m.hits = 0; changed = true; }
    });
    if (changed) saveStore();
  };

  /* -----------------------------------------------------------------------
     6. Estado Global
     ----------------------------------------------------------------------- */
  const state = {
    activeTab: "hoje", // hoje | review | train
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
      gameUrl: null,
      chess: new Chess(),
      moves: [],
      fens: [],
      index: 0,
      whiteName: "Brancas",
      blackName: "Pretas",
      perspective: "w",
      analyzed: false,
      analyzing: false,
      abortAnalysis: false,
      retryMode: false,
      retryChess: null,
      retryMoveIdx: -1,
      guidedQueue: [],
      inGuidedMode: false,
      refutationTimer: null,
      showingRefutation: false
    },

    train: {
      mode: "mistakes", // mistakes | academy
      mistakeSubcat: "all",
      academyCat: "recommended",
      current: null,
      chess: new Chess(),
      step: 0,
      hintLevel: 0,
      failedOnce: false,
      locked: false,
      solvedCurrent: false,
      // Sessão de Aquecimento do Ciclo
      warmupActive: false,
      warmupQueue: [],
      warmupIndex: 0
    }
  };

  /* -----------------------------------------------------------------------
     7. Tabuleiro & Arrastar/Tocar (Pointer Events)
     ----------------------------------------------------------------------- */
  const getActiveChess = () => {
    if (state.activeTab === "train") return state.train.chess;
    return state.review.retryMode ? state.review.retryChess : state.review.chess;
  };

  const canInteractWithBoard = () => {
    if (state.activeTab === "train") {
      return Boolean(state.train.current && !state.train.locked && !state.train.solvedCurrent);
    }
    if (state.activeTab === "review") {
      return Boolean(state.review.retryMode && !state.review.showingRefutation);
    }
    return false;
  };

  const clearSelection = () => {
    state.selectedSq = null;
    state.legalTargets = [];
  };

  const updateMaterialDisplay = () => {
    if (state.activeTab !== "review" || !state.review.fens.length) {
      DOM.topExtra.textContent = "";
      DOM.bottomExtra.textContent = "";
      return;
    }

    const chess = getActiveChess();
    const startCounts = { q: 1, r: 2, b: 2, n: 2, p: 8 };
    const current = {
      w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
      b: { q: 0, r: 0, b: 0, n: 0, p: 0 }
    };

    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type !== "k") current[p.color][p.type]++;
      }
    }

    const buildCaptured = (capturer) => {
      const victim = capturer === "w" ? "b" : "w";
      let str = "";
      ["q", "r", "b", "n", "p"].forEach((t) => {
        const miss = Math.max(0, startCounts[t] - current[victim][t]);
        str += CAPTURED_GLYPHS[victim][t].repeat(miss);
      });
      return str;
    };

    const diffW = calcMaterial(chess, "w") - calcMaterial(chess, "b");
    const wTxt = `${buildCaptured("w")}${diffW > 0 ? ` +${diffW}` : ""}`.trim();
    const bTxt = `${buildCaptured("b")}${diffW < 0 ? ` +${Math.abs(diffW)}` : ""}`.trim();

    DOM.topExtra.textContent = state.flipped ? wTxt : bTxt;
    DOM.bottomExtra.textContent = state.flipped ? bTxt : wTxt;
  };

  const renderArrows = () => {
    const svg = DOM.boardArrows;
    svg.innerHTML = "";
    if (!state.arrows.length) return;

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
      const f = FILES.indexOf(sq[0]);
      const r = parseInt(sq[1], 10) - 1;
      const col = state.flipped ? 7 - f : f;
      const row = state.flipped ? r : 7 - r;
      return { x: col * 100 + 50, y: row * 100 + 50 };
    };

    state.arrows.forEach((a) => {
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

  const renderBoard = () => {
    const chess = getActiveChess();
    const boardData = chess.board();
    const inCheck = chess.in_check();
    const turn = chess.turn();

    DOM.board.innerHTML = "";

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const br = state.flipped ? 7 - r : r;
        const bc = state.flipped ? 7 - c : c;
        const sqName = `${FILES[bc]}${8 - br}`;
        const piece = boardData[br][bc];
        const isLight = (br + bc) % 2 === 0;

        const sqEl = document.createElement("div");
        sqEl.className = `sq ${isLight ? "light" : "dark"}`;
        sqEl.dataset.sq = sqName;

        if (state.lastMove && (state.lastMove.from === sqName || state.lastMove.to === sqName)) sqEl.classList.add("last-move");
        if (state.selectedSq === sqName) sqEl.classList.add("selected");
        if (state.hintSq === sqName) sqEl.classList.add("hint-sq");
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
          fs.textContent = FILES[bc];
          sqEl.appendChild(fs);
        }

        if (piece) {
          const img = document.createElement("img");
          img.src = pieceImgUrl(piece);
          img.className = "piece";
          img.alt = `${piece.color}${piece.type}`;
          img.draggable = false;
          if (state.drag.active && state.drag.moved && state.drag.fromSq === sqName) {
            img.classList.add("dragging-origin");
          }
          sqEl.appendChild(img);
        }

        if (state.legalTargets.includes(sqName)) {
          const ind = document.createElement("span");
          ind.className = piece ? "legal-capture" : "legal-dot";
          sqEl.appendChild(ind);
        }

        if (state.squareBadge && state.squareBadge.sq === sqName) {
          const badge = document.createElement("span");
          badge.className = `move-badge ${state.squareBadge.cls}`;
          badge.textContent = state.squareBadge.text;
          sqEl.appendChild(badge);
        }

        DOM.board.appendChild(sqEl);
      }
    }

    renderArrows();
    updateMaterialDisplay();
  };

  const askPromotion = (color) =>
    new Promise((resolve) => {
      DOM.promoChoices.innerHTML = "";
      ["q", "r", "b", "n"].forEach((type) => {
        const btn = document.createElement("button");
        btn.className = "promo-btn";
        const img = document.createElement("img");
        img.src = pieceImgUrl({ color, type });
        img.alt = PIECE_NAMES_PT[type];
        btn.appendChild(img);
        btn.addEventListener("click", () => {
          DOM.promoModal.classList.add("hidden");
          resolve(type);
        });
        DOM.promoChoices.appendChild(btn);
      });
      DOM.promoModal.classList.remove("hidden");
    });

  const attemptUserMove = async (from, to) => {
    const chess = getActiveChess();
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;

    let promotion = undefined;
    if (legal.some((m) => m.flags.includes("p"))) {
      promotion = await askPromotion(chess.turn());
    }

    clearSelection();
    if (state.activeTab === "train") handleTrainMove(from, to, promotion);
    else if (state.activeTab === "review" && state.review.retryMode) handleReviewRetryMove(from, to, promotion);
    return true;
  };

  const setupBoardPointerEvents = () => {
    const resetDrag = () => {
      state.drag = { active: false, pointerId: null, fromSq: null, piece: null, startX: 0, startY: 0, moved: false };
      DOM.dragGhost.classList.add("hidden");
    };

    DOM.board.addEventListener("pointerdown", (e) => {
      if (!canInteractWithBoard()) return;
      if (e.button !== undefined && e.button !== 0) return;

      const sqEl = e.target.closest(".sq");
      if (!sqEl) return;
      const sq = sqEl.dataset.sq;
      const chess = getActiveChess();

      if (state.selectedSq && state.legalTargets.includes(sq)) {
        attemptUserMove(state.selectedSq, sq);
        return;
      }

      const piece = chess.get(sq);
      if (!piece || piece.color !== chess.turn()) {
        clearSelection();
        renderBoard();
        return;
      }

      state.selectedSq = sq;
      state.legalTargets = chess.moves({ square: sq, verbose: true }).map((m) => m.to);
      state.drag = { active: true, pointerId: e.pointerId, fromSq: sq, piece, startX: e.clientX, startY: e.clientY, moved: false };

      try { DOM.board.setPointerCapture(e.pointerId); } catch {}
      renderBoard();
    });

    DOM.board.addEventListener("pointermove", (e) => {
      if (!state.drag.active || e.pointerId !== state.drag.pointerId) return;
      if (!state.drag.moved && Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY) > 6) {
        state.drag.moved = true;
        const sqSize = DOM.board.clientWidth / 8;
        DOM.dragGhost.src = pieceImgUrl(state.drag.piece);
        DOM.dragGhost.style.width = `${sqSize * 1.08}px`;
        DOM.dragGhost.style.height = `${sqSize * 1.08}px`;
        DOM.dragGhost.classList.remove("hidden");
        const originImg = DOM.board.querySelector(`.sq[data-sq="${state.drag.fromSq}"] .piece`);
        if (originImg) originImg.classList.add("dragging-origin");
      }
      if (state.drag.moved) {
        DOM.dragGhost.style.left = `${e.clientX}px`;
        DOM.dragGhost.style.top = `${e.clientY}px`;
      }
    });

    const finishPointer = (e) => {
      if (!state.drag.active || e.pointerId !== state.drag.pointerId) return;
      const wasDragged = state.drag.moved;
      const fromSq = state.drag.fromSq;
      resetDrag();

      if (wasDragged) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const targetSqEl = el ? el.closest(".sq") : null;
        const toSq = targetSqEl ? targetSqEl.dataset.sq : null;
        if (toSq && toSq !== fromSq && state.legalTargets.includes(toSq)) {
          attemptUserMove(fromSq, toSq);
          return;
        }
        if (toSq !== fromSq) clearSelection();
        renderBoard();
      }
    };

    DOM.board.addEventListener("pointerup", finishPointer);
    DOM.board.addEventListener("pointercancel", finishPointer);
  };

  /* -----------------------------------------------------------------------
     8. TELA 1: HOJE (CHESS.COM + RATING + CICLO DE SESSÃO REPETÍVEL)
     ----------------------------------------------------------------------- */
  const getUserCalibratedRating = () => {
    return store.ratings.rapid || store.ratings.blitz || 700;
  };

  const renderHomeUI = () => {
    const user = store.chesscomUser;
    if (user) {
      DOM.homeGreeting.textContent = user;
      DOM.homeSubtitle.textContent = "Conta conectada • Exercícios calibrados para o seu nível.";
      DOM.homeConnectRow.classList.add("hidden");
      DOM.btnChangeUser.classList.remove("hidden");
      DOM.homeRatingsStrip.classList.remove("hidden");
      DOM.ratingRapid.textContent = store.ratings.rapid || "--";
      DOM.ratingBlitz.textContent = store.ratings.blitz || "--";
      DOM.sessionsTodayCount.textContent = store.sessionsToday;
    } else {
      DOM.homeGreeting.textContent = "Conecte sua conta";
      DOM.homeSubtitle.textContent = "Puxe seu rating e suas últimas partidas do Chess.com automaticamente.";
      DOM.homeConnectRow.classList.remove("hidden");
      DOM.btnChangeUser.classList.add("hidden");
      DOM.homeRatingsStrip.classList.add("hidden");
    }

    // Ciclo atual
    const c = store.cycle;
    DOM.cycleHeading.textContent = `Ciclo #${c.num} do dia`;

    DOM.stepWarmup.classList.toggle("done", c.warmupDone);
    DOM.btnStartWarmup.textContent = c.warmupDone ? "✓ Feito" : "Começar";
    DOM.btnStartWarmup.className = c.warmupDone ? "btn mini" : "btn primary mini";

    // Personaliza a descrição do aquecimento com base nos erros salvos
    const weakBucket = getWeakestBucket();
    if (weakBucket) {
      DOM.stepWarmupDesc.textContent = `6 exercícios (priorizando ${BUCKET_TIPS[weakBucket.key].name}, onde você tem ${weakBucket.count} erro(s))`;
    } else {
      DOM.stepWarmupDesc.textContent = `6 exercícios calibrados para nível ~${getUserCalibratedRating()}`;
    }

    DOM.stepPlay.classList.toggle("done", c.playedDone);
    DOM.btnMarkPlayed.textContent = c.playedDone ? "✓ Feito" : "✓ Já joguei";

    DOM.stepReview.classList.toggle("done", c.reviewDone);
    DOM.stepReviewBadge.textContent = c.reviewDone ? "✓ Revisada" : "Pendente";
  };

  const checkCycleCompletion = () => {
    const c = store.cycle;
    if (c.warmupDone && c.playedDone && c.reviewDone) {
      store.sessionsToday += 1;
      saveStore();
      Sound.success();
      showToast(`🏆 Ciclo #${c.num} concluído! Clique em "Novo Ciclo" quando quiser fazer outro!`);
    }
    renderHomeUI();
  };

  const startNewCycle = () => {
    store.cycle = {
      num: store.cycle.num + 1,
      warmupDone: false,
      playedDone: false,
      reviewDone: false
    };
    saveStore();
    renderHomeUI();
    showToast(`↻ Ciclo #${store.cycle.num} iniciado!`);
  };

  const connectAndLoadChessCom = async (usernameRaw = null) => {
    const username = (usernameRaw !== null ? usernameRaw : DOM.homeUserInput.value).trim().toLowerCase();
    if (!username) {
      showToast("Digite seu usuário do Chess.com");
      return;
    }

    DOM.btnHomeConnect.disabled = true;
    DOM.btnRefreshGames.disabled = true;
    DOM.homeGamesList.innerHTML = `<p class="sub">Buscando perfil e últimas partidas de <strong>${username}</strong>...</p>`;

    try {
      // 1. Puxa estatísticas/ratings
      const statsRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats`);
      if (!statsRes.ok) throw new Error("Usuário não encontrado no Chess.com");
      const stats = await statsRes.json();

      store.chesscomUser = username;
      store.ratings.rapid = stats.chess_rapid?.last?.rating || null;
      store.ratings.blitz = stats.chess_blitz?.last?.rating || null;
      saveStore();
      renderHomeUI();

      // 2. Puxa últimas partidas
      const archRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
      const archData = archRes.ok ? await archRes.json() : { archives: [] };
      const archives = archData.archives || [];

      let games = [];
      for (let i = archives.length - 1; i >= Math.max(0, archives.length - 2) && games.length < 12; i--) {
        const gRes = await fetch(archives[i]);
        if (!gRes.ok) continue;
        const gData = await gRes.json();
        const batch = (gData.games || []).filter((g) => g.pgn).reverse();
        games = games.concat(batch);
      }

      state.homeGames = games.slice(0, 12);
      renderHomeGamesList();
    } catch (err) {
      DOM.homeGamesList.innerHTML = `<p class="sub">⚠️ ${err.message}. Para jogos contra robôs do Chess.com, use o botão "📋 Colar PGN".</p>`;
    } finally {
      DOM.btnHomeConnect.disabled = false;
      DOM.btnRefreshGames.disabled = false;
    }
  };

  const renderHomeGamesList = () => {
    if (!state.homeGames.length) {
      DOM.homeGamesList.innerHTML = `<p class="sub">Nenhuma partida pública recente encontrada. Use "📋 Colar PGN" para partidas contra robôs!</p>`;
      return;
    }

    const user = store.chesscomUser.toLowerCase();
    DOM.homeGamesList.innerHTML = "";

    state.homeGames.forEach((g) => {
      const isWhite = g.white.username.toLowerCase() === user;
      const opp = isWhite ? g.black : g.white;
      const me = isWhite ? g.white : g.black;
      const resMap = {
        win: "🟢 Vitória",
        checkmated: "🔴 Derrota",
        resigned: "🔴 Derrota",
        timeout: "🔴 Tempo",
        agreed: "⚪ Empate",
        stalemate: "⚪ Empate",
        repetition: "⚪ Empate",
        insufficient: "⚪ Empate"
      };
      const resLabel = resMap[me.result] || me.result;
      const dateStr = g.end_time ? new Date(g.end_time * 1000).toLocaleDateString("pt-BR") : "";
      const isReviewed = g.url && store.reviewedGameUrls.includes(g.url);

      const btn = document.createElement("button");
      btn.className = "game-item";
      btn.innerHTML = `
        <div class="game-item-main">
          <div class="game-item-title">vs ${opp.username} (${opp.rating})</div>
          <div class="sub">${isWhite ? "Brancas" : "Pretas"} • ${g.time_class || "xadrez"} • ${dateStr}</div>
        </div>
        <div class="game-item-right">
          <span>${resLabel}</span>
          <span class="game-tag ${isReviewed ? "reviewed" : "new"}">${isReviewed ? "✓ Revisada" : "Revisar →"}</span>
        </div>
      `;
      btn.addEventListener("click", () => {
        if (!store.cycle.playedDone) {
          store.cycle.playedDone = true;
          saveStore();
          renderHomeUI();
        }
        switchTab("review");
        loadPgnIntoReview(g.pgn, isWhite ? "w" : "b", g.url || null, true);
      });
      DOM.homeGamesList.appendChild(btn);
    });
  };

  /* -----------------------------------------------------------------------
     9. TELA 2: REVISÃO LIMPA (LIVRO + BRILHANTE + ZERO ROLAGEM NO CELULAR)
     ----------------------------------------------------------------------- */
  const stopRefutationAnimation = () => {
    if (state.review.refutationTimer) {
      clearTimeout(state.review.refutationTimer);
      state.review.refutationTimer = null;
    }
    state.review.showingRefutation = false;
  };

  const loadPgnIntoReview = async (pgnText, forcedPerspective = null, gameUrl = null, autoAnalyze = true) => {
    stopRefutationAnimation();
    state.review.abortAnalysis = true;
    state.review.retryMode = false;
    state.review.inGuidedMode = false;

    const parser = new Chess();
    const cleanPgn = pgnText.replace(/\{[^}]*\}/g, "").trim();
    if (!parser.load_pgn(cleanPgn, { sloppy: true })) {
      showToast("⚠️ PGN inválido. Copie o texto completo da partida.");
      return;
    }

    const history = parser.history({ verbose: true });
    if (!history.length) {
      showToast("⚠️ Esse PGN não contém lances.");
      return;
    }

    const header = parser.header();
    state.review.gameUrl = gameUrl;
    state.review.whiteName = header.White || "Brancas";
    state.review.blackName = header.Black || "Pretas";

    let perspective = forcedPerspective;
    if (!perspective && store.chesscomUser) {
      const u = store.chesscomUser.toLowerCase();
      if ((header.Black || "").toLowerCase() === u) perspective = "b";
      else if ((header.White || "").toLowerCase() === u) perspective = "w";
    }
    state.review.perspective = perspective || "w";
    DOM.reviewPerspective.value = state.review.perspective;
    state.flipped = state.review.perspective === "b";

    // Reconstrói FENs + consulta Livro de Aberturas!
    const book = window.OPENING_BOOK || {};
    const replay = new Chess();
    const fens = [replay.fen()];
    const sanPrefix = [];
    let lastKnownOpening = "";

    const moves = history.map((m, idx) => {
      const fenBefore = replay.fen();
      replay.move(m);
      const fenAfter = replay.fen();
      fens.push(fenAfter);

      sanPrefix.push(m.san);
      const key = sanPrefix.join(" ");
      const bookOpening = book[key] || null;
      if (bookOpening) lastKnownOpening = bookOpening;

      return {
        index: idx,
        san: m.san,
        from: m.from,
        to: m.to,
        uci: `${m.from}${m.to}${m.promotion || ""}`,
        color: m.color,
        pieceType: m.piece,
        captured: m.captured || null,
        fenBefore,
        fenAfter,
        isBook: Boolean(bookOpening),
        openingName: bookOpening || lastKnownOpening,
        evalBefore: null,
        evalAfter: null,
        bestMove: null,
        cls: null,
        symbol: "",
        label: "",
        badge: "",
        winDrop: 0,
        revealed: false,
        fixed: false
      };
    });

    state.review.moves = moves;
    state.review.fens = fens;
    state.review.index = 0;
    state.review.analyzed = false;
    state.review.analyzing = false;

    DOM.reviewEmpty.classList.add("hidden");
    DOM.reviewActive.classList.remove("hidden");
    DOM.boardReviewBar.classList.remove("hidden");
    DOM.reviewSummaryCard.classList.add("hidden");
    DOM.reviewCtas.classList.add("hidden");
    DOM.coachActions.classList.add("hidden");
    DOM.retryBanner.classList.add("hidden");
    DOM.btnReanalyze.classList.add("hidden");

    renderMoveList();
    goToReviewIndex(0);

    if (autoAnalyze) {
      await Engine.waitUntilReady();
      if (state.review.moves === moves) runFullGameAnalysis();
    }
  };

  const renderMoveList = () => {
    DOM.moveList.innerHTML = "";
    const moves = state.review.moves;
    const myColor = state.review.perspective;

    for (let i = 0; i < moves.length; i += 2) {
      const numEl = document.createElement("div");
      numEl.className = "move-num";
      numEl.textContent = `${Math.floor(i / 2) + 1}.`;
      DOM.moveList.appendChild(numEl);

      [moves[i], moves[i + 1]].forEach((mv) => {
        if (!mv) {
          DOM.moveList.appendChild(document.createElement("div"));
          return;
        }
        const btn = document.createElement("button");
        btn.className = "move-chip";
        btn.dataset.idx = mv.index + 1;

        let tagHtml = "";
        if (state.review.analyzed && mv.cls && mv.color === myColor) {
          tagHtml = mv.fixed
            ? `<span class="move-tag best">✅</span>`
            : `<span class="move-tag ${mv.cls}">${mv.badge}</span>`;
        }

        btn.innerHTML = `<span>${mv.san}</span>${tagHtml}`;
        btn.addEventListener("click", () => {
          exitRetryMode(false);
          goToReviewIndex(mv.index + 1);
        });
        DOM.moveList.appendChild(btn);
      });
    }
  };

  const refreshReviewButtons = () => {
    if (!state.review.analyzed) {
      DOM.reviewCtas.classList.add("hidden");
      return;
    }

    const myColor = state.review.perspective;
    const allBad = state.review.moves.filter(
      (m) => m.color === myColor && (m.cls === "mistake" || m.cls === "blunder") && m.bestMove
    );
    const remaining = allBad.filter((m) => !m.fixed).map((m) => m.index);
    state.review.guidedQueue = remaining;

    if (allBad.length === 0) {
      DOM.reviewCtas.classList.add("hidden");
      return;
    }

    DOM.reviewCtas.classList.remove("hidden");
    if (remaining.length > 0) {
      DOM.btnGuidedMistakes.disabled = false;
      DOM.btnGuidedMistakes.textContent = `🎯 Corrigir Minhas Gafes (${remaining.length})`;
    } else {
      DOM.btnGuidedMistakes.disabled = true;
      DOM.btnGuidedMistakes.textContent = "🏆 Todas as gafes corrigidas!";
    }

    const unsavedCount = allBad.filter((mv) => {
      const id = `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`;
      return !store.mistakes.some((m) => m.id === id);
    }).length;

    if (unsavedCount > 0) {
      DOM.btnSaveAllMistakes.disabled = false;
      DOM.btnSaveAllMistakes.textContent = `📌 Salvar ${unsavedCount} Erro(s) no Treino`;
    } else {
      DOM.btnSaveAllMistakes.disabled = true;
      DOM.btnSaveAllMistakes.textContent = "✅ Erros já salvos no Treino";
    }
  };

  const goToReviewIndex = (idx) => {
    stopRefutationAnimation();
    const maxIdx = state.review.fens.length - 1;
    const safeIdx = Math.max(0, Math.min(maxIdx, idx));
    state.review.index = safeIdx;

    state.review.chess = new Chess(state.review.fens[safeIdx]);
    clearSelection();
    state.hintSq = null;
    state.arrows = [];
    state.squareBadge = null;

    DOM.moveList.querySelectorAll(".move-chip").forEach((el) => {
      const active = parseInt(el.dataset.idx, 10) === safeIdx;
      el.classList.toggle("active", active);
      if (active) el.scrollIntoView({ block: "nearest" });
    });

    if (safeIdx === 0) {
      state.lastMove = null;
      DOM.boardMoveIndicator.textContent = "Início";
      DOM.openingPill.classList.add("hidden");
      updateEvalBar(20, null, state.review.analyzed);
      setCoachCard(
        "info",
        "🔍",
        state.review.analyzing ? "Analisando sua partida..." : "Posição Inicial",
        state.review.analyzed
          ? "Use ◀ ▶ logo abaixo do tabuleiro para navegar pelos seus lances."
          : "Aguarde alguns segundos enquanto o Stockfish revisa sua partida."
      );
      DOM.coachActions.classList.add("hidden");
    } else {
      const mv = state.review.moves[safeIdx - 1];
      const moveNum = Math.floor(mv.index / 2) + 1;
      const isMine = mv.color === state.review.perspective;

      state.lastMove = { from: mv.from, to: mv.to };

      // Mostra o nome da abertura reconhecida
      if (mv.openingName) {
        DOM.openingPill.textContent = `📖 ${mv.openingName}`;
        DOM.openingPill.classList.remove("hidden");
      } else {
        DOM.openingPill.classList.add("hidden");
      }

      if (state.review.analyzed && mv.evalAfter) {
        updateEvalBar(mv.evalAfter.cp, mv.evalAfter.mate, true);

        if (!isMine) {
          DOM.boardMoveIndicator.textContent = `${moveNum}... ${mv.san}`;
          setCoachCard("info", "♟️", `Adversário jogou ${mv.san}`, "Focando apenas nos seus lances. Avance para ver sua resposta.");
          DOM.coachActions.classList.add("hidden");
        } else {
          const isError = mv.cls === "inaccuracy" || mv.cls === "mistake" || mv.cls === "blunder";
          const badgeTxt = mv.fixed ? "✅" : mv.badge;
          DOM.boardMoveIndicator.textContent = `${moveNum}. ${mv.san} ${badgeTxt}`;
          state.squareBadge = mv.fixed
            ? { sq: mv.to, cls: "best", text: "✅" }
            : { sq: mv.to, cls: mv.cls, text: mv.badge };

          // Sem spoiler até revelar ou acertar!
          const showBest = !isError || mv.revealed || mv.fixed;
          if (isError && showBest && mv.bestMove) {
            state.arrows = [{ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), color: "green" }];
          }

          const titleSuffix = mv.fixed ? " • Corrigido ✅" : "";
          setCoachCard(
            mv.fixed ? "best" : mv.cls,
            mv.fixed ? "✅" : mv.symbol,
            `${mv.label} — ${mv.san}${titleSuffix}`,
            explainMove(mv, { revealBest: showBest })
          );

          DOM.coachActions.classList.toggle("hidden", !isError);
          if (isError) {
            DOM.btnRevealBest.classList.toggle("hidden", showBest);
            DOM.btnRetryBlunder.textContent = mv.fixed ? "↻ Treinar de novo" : "🎯 Corrigir";
          }
        }
      } else {
        DOM.boardMoveIndicator.textContent = `${moveNum}. ${mv.san}`;
        updateEvalBar(0, null, false);
        setCoachCard("info", "⏳", `Lance ${moveNum}: ${mv.san}`, "Aguardando término da análise...");
        DOM.coachActions.classList.add("hidden");
      }
    }

    DOM.topName.textContent = state.flipped ? state.review.whiteName : state.review.blackName;
    DOM.bottomName.textContent = state.flipped ? state.review.blackName : state.review.whiteName;
    renderBoard();
  };

  const setCoachCard = (cls, badge, title, text) => {
    DOM.coachBox.className = `glass-card coach-card ${cls || ""}`;
    DOM.coachBadge.textContent = badge;
    DOM.coachTitle.textContent = title;
    DOM.coachText.textContent = text;
  };

  const runFullGameAnalysis = async () => {
    if (state.review.analyzing || !state.review.fens.length) return;
    const ready = await Engine.waitUntilReady();
    if (!ready) {
      showToast("⚠️ Motor Stockfish indisponível no momento.");
      return;
    }

    stopRefutationAnimation();
    exitRetryMode(false);
    state.review.analyzing = true;
    state.review.abortAnalysis = false;
    DOM.reviewProgressWrap.classList.remove("hidden");

    const fens = state.review.fens;
    const evals = [];

    for (let i = 0; i < fens.length; i++) {
      if (state.review.abortAnalysis) break;

      const pct = Math.round(((i + 1) / fens.length) * 100);
      DOM.reviewProgressFill.style.width = `${pct}%`;
      DOM.reviewProgressPct.textContent = `${pct}%`;
      DOM.reviewProgressText.textContent = `Analisando lance ${i} de ${fens.length - 1}...`;

      const tmp = new Chess(fens[i]);
      if (tmp.in_checkmate()) {
        const wWon = tmp.turn() === "b";
        evals.push({ cp: wWon ? 10000 : -10000, mate: wWon ? 0 : -0, bestMove: null, pv: [] });
      } else if (tmp.in_draw()) {
        evals.push({ cp: 0, mate: null, bestMove: null, pv: [] });
      } else {
        evals.push(await Engine.analyze(fens[i], { depth: 10 }));
      }
    }

    state.review.analyzing = false;
    DOM.reviewProgressWrap.classList.add("hidden");
    if (state.review.abortAnalysis || evals.length < fens.length) return;

    state.review.moves.forEach((mv, idx) => {
      mv.evalBefore = evals[idx];
      mv.evalAfter = evals[idx + 1];
      mv.bestMove = evals[idx].bestMove;
      const c = classifyMove(mv);
      mv.cls = c.cls;
      mv.symbol = c.symbol;
      mv.label = c.label;
      mv.badge = c.badge;
      mv.winDrop = c.winDrop;
      mv.revealed = false;
      mv.fixed = false;
    });

    state.review.analyzed = true;
    DOM.btnReanalyze.classList.remove("hidden");

    // Marca partida como revisada no histórico e atualiza o Ciclo do Dia!
    if (state.review.gameUrl && !store.reviewedGameUrls.includes(state.review.gameUrl)) {
      store.reviewedGameUrls.push(state.review.gameUrl);
    }
    if (!store.cycle.reviewDone) {
      store.cycle.reviewDone = true;
      checkCycleCompletion();
    }
    saveStore();
    renderHomeGamesList();

    renderMoveList();
    updateReviewSummary();

    // Pula automaticamente para o primeiro lance do jogador ou 1º erro se preferir começar do início
    goToReviewIndex(state.review.perspective === "b" && state.review.moves.length >= 2 ? 2 : 1);
    Sound.success();
  };

  const updateReviewSummary = () => {
    if (!state.review.analyzed) return;
    const myMoves = state.review.moves.filter((m) => m.color === state.review.perspective);

    let book = 0, brilliant = 0, best = 0, mistake = 0, blunder = 0, totalScore = 0;
    myMoves.forEach((m) => {
      if (m.cls === "book") book++;
      else if (m.cls === "brilliant") brilliant++;
      else if (m.cls === "best") best++;
      else if (m.cls === "mistake") mistake++;
      else if (m.cls === "blunder") blunder++;

      const moveAcc = m.cls === "book" ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * m.winDrop) - 3.1669));
      totalScore += moveAcc;
    });

    const acc = myMoves.length ? Math.round(totalScore / myMoves.length) : 0;
    DOM.sumAccuracy.textContent = `${acc}%`;
    DOM.sumBook.textContent = book;
    DOM.sumBrilliant.textContent = brilliant;
    DOM.sumBest.textContent = best;
    DOM.sumMistake.textContent = mistake;
    DOM.sumBlunder.textContent = blunder;
    DOM.reviewSummaryCard.classList.remove("hidden");
    refreshReviewButtons();
  };

  const playRefutation = () => {
    if (state.review.index === 0 || !state.review.analyzed) return;
    stopRefutationAnimation();
    exitRetryMode(false);

    const mv = state.review.moves[state.review.index - 1];
    const pv = mv.evalAfter && mv.evalAfter.pv ? mv.evalAfter.pv.slice(0, 5) : [];
    if (!pv.length) {
      showToast("Sem sequência tática forçada nessa posição.");
      return;
    }

    state.review.showingRefutation = true;
    state.review.chess = new Chess(mv.fenAfter);
    let step = 0;
    setCoachCard("blunder", "⚔️", "Assistindo à punição...", "Veja no tabuleiro como o adversário aproveita esse erro!");

    const runStep = () => {
      if (!state.review.showingRefutation || state.activeTab !== "review") return;
      if (step >= pv.length) {
        state.review.refutationTimer = setTimeout(() => goToReviewIndex(state.review.index), 2200);
        return;
      }
      const u = pv[step];
      const played = state.review.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!played) { goToReviewIndex(state.review.index); return; }

      state.lastMove = { from: u.slice(0, 2), to: u.slice(2, 4) };
      state.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), color: step % 2 === 0 ? "red" : "orange" }];
      state.squareBadge = null;
      if (played.captured) Sound.capture();
      else Sound.move();
      renderBoard();

      step++;
      state.review.refutationTimer = setTimeout(runStep, 1250);
    };
    runStep();
  };

  const startRetryForMove = (moveIdx, isGuided = false) => {
    stopRefutationAnimation();
    const mv = state.review.moves[moveIdx];
    if (!mv) return;

    state.review.retryMode = true;
    state.review.inGuidedMode = isGuided;
    state.review.retryMoveIdx = moveIdx;
    state.review.retryChess = new Chess(mv.fenBefore);
    state.review.index = moveIdx + 1;
    state.flipped = mv.color === "b";

    clearSelection();
    state.lastMove = null;
    state.hintSq = null;
    state.arrows = [];
    state.squareBadge = null;

    DOM.coachActions.classList.add("hidden");
    DOM.retryBanner.classList.remove("hidden");
    DOM.retryBannerText.textContent = isGuided
      ? `Faltam ${state.review.guidedQueue.length} erro(s) para corrigir!`
      : "Encontre uma jogada melhor no tabuleiro!";

    const whyBad = explainMove(mv, { revealBest: false });
    setCoachCard(mv.cls, "🎯", `Você jogou ${mv.san} (${mv.label})`, `${whyBad}`);
    DOM.boardMoveIndicator.textContent = `Corrigindo lance ${Math.floor(mv.index / 2) + 1}`;
    renderBoard();
  };

  const exitRetryMode = (restoreBoard = true) => {
    if (!state.review.retryMode) return;
    state.review.retryMode = false;
    state.review.inGuidedMode = false;
    state.review.retryChess = null;
    DOM.retryBanner.classList.add("hidden");
    if (restoreBoard) goToReviewIndex(state.review.index);
  };

  const handleReviewRetryMove = async (from, to, promotion) => {
    const mv = state.review.moves[state.review.retryMoveIdx];
    if (!mv || !state.review.retryChess) return;

    const playedUci = `${from}${to}${promotion || ""}`;
    const moveObj = state.review.retryChess.move({ from, to, promotion });
    if (!moveObj) return;

    state.lastMove = { from, to };
    renderBoard();

    const bestSan = uciToSan(mv.fenBefore, mv.bestMove);
    let accepted = playedUci === mv.bestMove;

    if (!accepted) {
      DOM.retryBannerText.textContent = "Avaliando sua jogada...";
      const res = await Engine.analyze(state.review.retryChess.fen(), { depth: 9 });
      const check = classifyMove({
        ...mv,
        uci: playedUci,
        isBook: false,
        evalAfter: res,
        fenAfter: state.review.retryChess.fen()
      });
      accepted = check.cls === "best" || check.cls === "good" || check.cls === "brilliant";
    }

    if (accepted) {
      Sound.success();
      mv.fixed = true;
      mv.revealed = true;
      state.squareBadge = { sq: to, cls: "best", text: "⭐" };
      renderMoveList();
      refreshReviewButtons();
      renderBoard();

      const msg = playedUci === mv.bestMove
        ? `🎉 Excelente! ${moveObj.san} era exatamente o melhor lance da posição!`
        : `✅ Muito bem! ${moveObj.san} resolve o problema (o Stockfish também gostava de ${bestSan}).`;

      setCoachCard("best", "🎉", "Erro corrigido!", msg);

      if (state.review.inGuidedMode) {
        if (state.review.guidedQueue.length > 0) {
          DOM.retryBannerText.textContent = `Acertou! Indo para o próximo erro (${state.review.guidedQueue.length} restante(s))...`;
          setTimeout(() => {
            if (state.review.retryMode && state.review.guidedQueue.length > 0) {
              startRetryForMove(state.review.guidedQueue[0], true);
            }
          }, 1700);
        } else {
          DOM.retryBannerText.textContent = "🏆 Todas as gafes foram corrigidas!";
          setTimeout(() => { if (state.review.retryMode) exitRetryMode(true); }, 2000);
        }
      } else {
        DOM.retryBannerText.textContent = "Acertou! Clique em Sair para voltar à revisão.";
      }
    } else {
      Sound.error();
      state.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      renderBoard();
      DOM.retryBannerText.textContent = `❌ ${moveObj.san} ainda perde vantagem. Tente outro lance!`;
      setTimeout(() => {
        if (!state.review.retryMode || !state.review.retryChess) return;
        state.review.retryChess.undo();
        state.lastMove = null;
        state.squareBadge = null;
        renderBoard();
      }, 850);
    }
  };

  const saveAllMistakesFromGame = () => {
    if (!state.review.analyzed) return;
    const myColor = state.review.perspective;
    const allBad = state.review.moves.filter(
      (m) => m.color === myColor && (m.cls === "mistake" || m.cls === "blunder") && m.bestMove
    );

    let added = 0;
    allBad.forEach((mv) => {
      const rec = buildMistakeRecord(mv);
      if (!store.mistakes.some((m) => m.id === rec.id)) {
        store.mistakes.unshift(rec);
        added++;
      }
    });

    if (added > 0) {
      saveStore();
      updateMistakesUI();
      refreshReviewButtons();
      Sound.success();
      showToast(`📌 ${added} erro(s) salvos e organizados nas caixinhas!`);
    } else {
      showToast("✅ Todos os erros desta partida já estão salvos!");
    }
  };

  /* -----------------------------------------------------------------------
     10. TELA 3: TREINO (MEUS ERROS + ACADEMIA CALIBRADA + AQUECIMENTO)
     ----------------------------------------------------------------------- */
  const getBucketCounts = () => {
    const counts = { all: store.mistakes.length, abertura: 0, mate: 0, tatica: 0, final: 0, meio_jogo: 0 };
    store.mistakes.forEach((m) => {
      if (counts[m.bucket] !== undefined) counts[m.bucket]++;
      else counts.meio_jogo++;
    });
    return counts;
  };

  const getWeakestBucket = () => {
    const counts = getBucketCounts();
    const ranked = ["abertura", "tatica", "mate", "final", "meio_jogo"]
      .map((k) => ({ key: k, count: counts[k] }))
      .sort((a, b) => b.count - a.count);
    return ranked[0] && ranked[0].count > 0 ? ranked[0] : null;
  };

  const updateMistakesUI = () => {
    const counts = getBucketCounts();
    DOM.mistakesCount.textContent = counts.all;
    Object.entries(counts).forEach(([k, val]) => {
      if (DOM.subCounts[k]) DOM.subCounts[k].textContent = val;
    });

    const showMistakes = state.train.mode === "mistakes" && !state.train.warmupActive;
    DOM.mistakesSubcatsWrap.classList.toggle("hidden", !showMistakes);
    DOM.academySubcatsWrap.classList.toggle("hidden", state.train.mode !== "academy" || state.train.warmupActive);

    DOM.trainModeBtns.forEach((b) => b.classList.toggle("active", b.dataset.mode === state.train.mode));
    DOM.mistakesSubcatBtns.forEach((b) => b.classList.toggle("active", b.dataset.subcat === state.train.mistakeSubcat));
    DOM.academySubcatBtns.forEach((b) => b.classList.toggle("active", b.dataset.cat === state.train.academyCat));

    const weak = getWeakestBucket();
    if (showMistakes && weak) {
      const info = BUCKET_TIPS[weak.key];
      DOM.mistakesDiagnosis.textContent = `📊 Maior ponto de melhoria: ${info.name} (${weak.count} erro${weak.count > 1 ? "s" : ""}). Dica: ${info.tip}`;
      DOM.mistakesDiagnosis.classList.remove("hidden");
    } else {
      DOM.mistakesDiagnosis.classList.add("hidden");
    }
  };

  const setPuzzleFeedback = (type, text) => {
    if (!text) {
      DOM.puzzleFeedback.className = "feedback-box hidden";
      DOM.puzzleFeedback.textContent = "";
      return;
    }
    DOM.puzzleFeedback.className = `feedback-box ${type}`;
    DOM.puzzleFeedback.textContent = text;
  };

  // Monta a fila de 6 exercícios de Aquecimento do Ciclo (priorizando seu ponto fraco!)
  const startWarmupSession = () => {
    const targetCount = 6;
    const queue = [];
    const usedIds = new Set();

    const addUnique = (pz) => {
      if (pz && !usedIds.has(pz.id)) {
        usedIds.add(pz.id);
        queue.push(pz);
      }
    };

    // 1. Puxa até 3 erros da sua caixinha mais fraca (ex: Abertura)
    const weak = getWeakestBucket();
    if (weak) {
      store.mistakes
        .filter((m) => (m.bucket || "meio_jogo") === weak.key)
        .sort((a, b) => (a.hits || 0) - (b.hits || 0))
        .slice(0, 3)
        .forEach(addUnique);
    }

    // 2. Puxa até 2 erros de outras caixinhas (ex: Final, Tática, Mate)
    store.mistakes
      .filter((m) => !usedIds.has(m.id))
      .sort((a, b) => (a.hits || 0) - (b.hits || 0))
      .slice(0, 2)
      .forEach(addUnique);

    // 3. Completa até 6 com exercícios da Academia calibrados para o seu rating do Chess.com!
    const myRating = getUserCalibratedRating();
    const academySorted = [...(window.CHESS_PUZZLES || [])].sort(
      (a, b) => Math.abs(a.rating - myRating) - Math.abs(b.rating - myRating)
    );
    for (const p of academySorted) {
      if (queue.length >= targetCount) break;
      addUnique(p);
    }

    if (!queue.length) {
      showToast("⚠️ Nenhum exercício encontrado (confira o puzzles.js).");
      return;
    }

    state.train.warmupActive = true;
    state.train.warmupQueue = queue;
    state.train.warmupIndex = 0;

    switchTab("train");
    loadTrainPuzzle(queue[0]);
  };

  const getTrainList = () => {
    if (state.train.mode === "mistakes") {
      const sub = state.train.mistakeSubcat;
      const filtered = sub === "all"
        ? [...store.mistakes]
        : store.mistakes.filter((m) => (m.bucket || "meio_jogo") === sub);
      return filtered.sort((a, b) => (a.hits || 0) - (b.hits || 0));
    }

    const all = Array.isArray(window.CHESS_PUZZLES) ? window.CHESS_PUZZLES : [];
    const cat = state.train.academyCat;
    if (cat === "recommended") {
      const r = getUserCalibratedRating();
      return [...all].sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r));
    }
    if (cat === "mixed") return [...all];
    return all.filter((p) => p.category === cat).sort((a, b) => a.rating - b.rating);
  };

  const loadTrainPuzzle = (forceSpecific = null) => {
    updateMistakesUI();

    DOM.warmupBanner.classList.toggle("hidden", !state.train.warmupActive);
    if (state.train.warmupActive) {
      DOM.warmupSub.textContent = `Exercício ${state.train.warmupIndex + 1} de ${state.train.warmupQueue.length}`;
    }

    let chosen = forceSpecific;
    const list = state.train.warmupActive ? state.train.warmupQueue : getTrainList();

    if (!chosen) {
      if (!list.length) {
        state.train.current = null;
        state.train.chess = new Chess();
        state.flipped = false;
        clearSelection();
        state.arrows = [];
        state.hintSq = null;
        state.lastMove = null;
        state.squareBadge = null;
        DOM.btnDeleteMistake.classList.add("hidden");
        DOM.openingPill.classList.add("hidden");

        if (state.train.mode === "mistakes") {
          DOM.puzzleThemeBadge.textContent = "Meus Erros";
          DOM.puzzleDiffLabel.textContent = "0 salvos";
          DOM.puzzleTitle.textContent = "Nenhum erro nesta caixinha ainda";
          DOM.puzzleDesc.textContent = "Revise uma partida do Chess.com e clique em 'Salvar Erros no Treino' para treinar suas próprias gafes aqui!";
        } else {
          DOM.puzzleThemeBadge.textContent = "Aviso";
          DOM.puzzleDiffLabel.textContent = "";
          DOM.puzzleTitle.textContent = "Exercícios não carregados";
          DOM.puzzleDesc.textContent = "Confira no GitHub se o arquivo puzzles.js está salvo com esse nome exato.";
        }
        setPuzzleFeedback(null, "");
        DOM.topName.textContent = "Adversário";
        DOM.bottomName.textContent = "Você";
        renderBoard();
        return;
      }

      if (state.train.mode === "mistakes") {
        const others = list.filter((p) => !state.train.current || p.id !== state.train.current.id);
        chosen = others.length ? others[0] : list[0];
      } else if (state.train.academyCat === "mixed") {
        const pool = list.filter((p) => !state.train.current || p.id !== state.train.current.id);
        chosen = pool[Math.floor(Math.random() * pool.length)] || list[0];
      } else {
        const unsolved = list.filter((p) => !store.solvedIds.includes(p.id));
        if (unsolved.length) chosen = unsolved[0];
        else {
          const others = list.filter((p) => !state.train.current || p.id !== state.train.current.id);
          chosen = others.length ? others[Math.floor(Math.random() * others.length)] : list[0];
        }
      }
    }

    state.train.current = chosen;
    state.train.chess = new Chess(chosen.fen);
    state.train.step = 0;
    state.train.hintLevel = 0;
    state.train.failedOnce = false;
    state.train.locked = false;
    state.train.solvedCurrent = false;

    const playerTurn = state.train.chess.turn();
    state.flipped = playerTurn === "b";
    clearSelection();
    state.lastMove = null;
    state.hintSq = null;
    state.arrows = [];
    state.squareBadge = null;
    DOM.openingPill.classList.add("hidden");

    const totalMoves = Math.ceil(chosen.moves.length / 2);
    const sideLabel = playerTurn === "w" ? "Brancas jogam" : "Pretas jogam";
    const isMistake = chosen.category === "mistakes";

    if (!state.train.warmupActive && state.train.mode === "academy" && state.train.academyCat === "mixed") {
      DOM.puzzleThemeBadge.textContent = "🎲 Desafio Misto";
      DOM.puzzleDiffLabel.textContent = `Nível ${chosen.rating}`;
      DOM.puzzleTitle.textContent = `${sideLabel} • Encontre o melhor lance!`;
      DOM.puzzleDesc.textContent = "Pode ser tática ou xeque-mate. Analise com calma!";
    } else {
      DOM.puzzleThemeBadge.textContent = chosen.theme || "Treino";
      DOM.puzzleDiffLabel.textContent = isMistake ? `Acertado ${chosen.hits || 0}x` : `Nível ${chosen.rating}`;
      DOM.puzzleTitle.textContent = chosen.title;
      DOM.puzzleDesc.textContent = `${chosen.desc} (${totalMoves} lance${totalMoves > 1 ? "s" : ""})`;
    }

    DOM.btnDeleteMistake.classList.toggle("hidden", !isMistake || state.train.warmupActive);
    setPuzzleFeedback(null, "");

    if (state.train.warmupActive) {
      DOM.puzzleProgressNote.textContent = `Aquecimento do Ciclo #${store.cycle.num}`;
    } else if (isMistake) {
      DOM.puzzleProgressNote.textContent = `${list.length} erro(s) nesta caixinha • Refaça quantas vezes quiser!`;
    } else {
      const solved = list.filter((p) => store.solvedIds.includes(p.id)).length;
      DOM.puzzleProgressNote.textContent = `Resolvidos: ${solved} de ${list.length} • Calibrado para nível ~${getUserCalibratedRating()}`;
    }

    updateEvalBar(0, null, false);
    DOM.topName.textContent = playerTurn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)";
    DOM.bottomName.textContent = playerTurn === "w" ? "Você (Brancas)" : "Você (Pretas)";
    renderBoard();
  };

  const handleTrainMove = (from, to, promotion) => {
    const pz = state.train.current;
    if (!pz) return;

    const expectedUci = pz.moves[state.train.step];
    const playedUci = `${from}${to}${promotion || ""}`;
    const test = new Chess(state.train.chess.fen());
    const moveObj = test.move({ from, to, promotion });
    if (!moveObj) return;

    const isLastMove = state.train.step >= pz.moves.length - 1;
    const isMate = (pz.category && pz.category.startsWith("mate")) || pz.isMateMissed;
    const isCorrect =
      playedUci === expectedUci ||
      (playedUci.slice(0, 4) === expectedUci.slice(0, 4) && (!expectedUci[4] || playedUci[4] === expectedUci[4])) ||
      (isLastMove && isMate && test.in_checkmate());

    if (!isCorrect) {
      state.train.failedOnce = true;
      Sound.error();
      setPuzzleFeedback("error", "❌ Não é esse. Tente outro lance ou clique em Dica!");
      state.train.chess.move({ from, to, promotion });
      state.lastMove = { from, to };
      state.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      state.train.locked = true;
      renderBoard();
      setTimeout(() => {
        state.train.chess.undo();
        state.lastMove = null;
        state.squareBadge = null;
        state.train.locked = false;
        renderBoard();
      }, 650);
      return;
    }

    state.train.chess.move({ from, to, promotion });
    state.lastMove = { from, to };
    state.hintSq = null;
    state.arrows = [];
    state.train.hintLevel = 0;
    state.squareBadge = { sq: to, cls: "best", text: "⭐" };

    if (state.train.chess.in_check()) Sound.check();
    else if (moveObj.captured) Sound.capture();
    else Sound.move();

    state.train.step++;
    renderBoard();

    if (state.train.step >= pz.moves.length || state.train.chess.in_checkmate()) {
      state.train.solvedCurrent = true;
      Sound.success();

      if (pz.category === "mistakes") {
        pz.hits = (pz.hits || 0) + 1;
        DOM.puzzleDiffLabel.textContent = `Acertado ${pz.hits}x`;
      } else if (!store.solvedIds.includes(pz.id)) {
        store.solvedIds.push(pz.id);
      }
      saveStore();
      updateMistakesUI();

      if (state.train.warmupActive) {
        const nextIdx = state.train.warmupIndex + 1;
        if (nextIdx < state.train.warmupQueue.length) {
          setPuzzleFeedback("success", `🎉 Acertou! Indo para o exercício ${nextIdx + 1} de ${state.train.warmupQueue.length}...`);
          setTimeout(() => {
            if (state.train.warmupActive) {
              state.train.warmupIndex = nextIdx;
              loadTrainPuzzle(state.train.warmupQueue[nextIdx]);
            }
          }, 1250);
        } else {
          // Concluiu o Aquecimento do Ciclo!
          state.train.warmupActive = false;
          store.cycle.warmupDone = true;
          saveStore();
          setPuzzleFeedback("success", "🔥 Aquecimento concluído! Agora partiu jogar no Chess.com!");
          checkCycleCompletion();
          setTimeout(() => switchTab("hoje"), 1700);
        }
      } else {
        setPuzzleFeedback("success", "🎉 Perfeito! Exercício concluído! Clique em 'Próximo →'.");
      }
      return;
    }

    const rem = Math.ceil((pz.moves.length - state.train.step) / 2);
    setPuzzleFeedback("info", `✅ Ótimo lance! Faltam ${rem} lance${rem > 1 ? "s" : ""}...`);
    state.train.locked = true;

    setTimeout(() => {
      if (state.activeTab !== "train" || state.train.current !== pz) return;
      const reply = pz.moves[state.train.step];
      if (reply) {
        const rm = state.train.chess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
        if (rm) {
          state.lastMove = { from: reply.slice(0, 2), to: reply.slice(2, 4) };
          state.squareBadge = null;
          if (rm.captured) Sound.capture();
          else Sound.move();
        }
      }
      state.train.step++;
      state.train.locked = false;
      renderBoard();
    }, 520);
  };

  /* -----------------------------------------------------------------------
     11. Navegação Entre as 3 Telas (Hoje / Revisão / Treino)
     ----------------------------------------------------------------------- */
  const switchTab = (tabName) => {
    stopRefutationAnimation();
    clearSelection();
    state.arrows = [];
    state.hintSq = null;
    state.squareBadge = null;
    state.activeTab = tabName;

    DOM.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));

    const isHoje = tabName === "hoje";
    DOM.viewHoje.classList.toggle("hidden", !isHoje);
    DOM.viewWorkspace.classList.toggle("hidden", isHoje);
    DOM.panelReview.classList.toggle("active", tabName === "review");
    DOM.panelTrain.classList.toggle("active", tabName === "train");
    DOM.boardReviewBar.classList.toggle("hidden", tabName !== "review" || !state.review.fens.length);

    if (tabName === "hoje") {
      renderHomeUI();
    } else if (tabName === "review") {
      if (state.review.fens.length) {
        goToReviewIndex(state.review.index);
      } else {
        updateEvalBar(0, null, false);
        DOM.openingPill.classList.add("hidden");
        DOM.topName.textContent = "Pretas";
        DOM.bottomName.textContent = "Brancas";
        renderBoard();
      }
    } else if (tabName === "train") {
      if (!state.train.warmupActive && !state.train.current) {
        state.train.mode = store.mistakes.length > 0 ? "mistakes" : "academy";
        loadTrainPuzzle();
      } else if (state.train.current) {
        updateMistakesUI();
        updateEvalBar(0, null, false);
        DOM.openingPill.classList.add("hidden");
        const turn = state.train.chess.turn();
        state.flipped = turn === "b";
        DOM.topName.textContent = turn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)";
        DOM.bottomName.textContent = turn === "w" ? "Você (Brancas)" : "Você (Pretas)";
        renderBoard();
      }
    }
  };

  /* -----------------------------------------------------------------------
     12. Eventos & Inicialização
     ----------------------------------------------------------------------- */
  const openPgnModal = () => {
    DOM.pgnModal.classList.remove("hidden");
    DOM.pgnInput.focus();
  };

  const closePgnModal = () => DOM.pgnModal.classList.add("hidden");

  const bindEvents = () => {
    DOM.navBtns.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

    DOM.btnSound.addEventListener("click", () => {
      DOM.btnSound.textContent = Sound.toggle() ? "🔊" : "🔇";
    });

    DOM.btnFlip.addEventListener("click", () => {
      state.flipped = !state.flipped;
      if (state.activeTab === "review" && state.review.fens.length) {
        DOM.topName.textContent = state.flipped ? state.review.whiteName : state.review.blackName;
        DOM.bottomName.textContent = state.flipped ? state.review.blackName : state.review.whiteName;
        const ev = (state.review.index > 0 && state.review.moves[state.review.index - 1].evalAfter) || { cp: 0, mate: null };
        if (state.review.analyzed) updateEvalBar(ev.cp, ev.mate, true);
      }
      renderBoard();
    });

    // Modal PGN
    DOM.btnOpenPgnTop.addEventListener("click", openPgnModal);
    DOM.btnHomePgn.addEventListener("click", openPgnModal);
    DOM.btnEmptyPgn.addEventListener("click", openPgnModal);
    DOM.btnClosePgn.addEventListener("click", closePgnModal);
    DOM.pgnModal.addEventListener("click", (e) => { if (e.target === DOM.pgnModal) closePgnModal(); });
    DOM.btnModalSample.addEventListener("click", () => { DOM.pgnInput.value = SAMPLE_PGN; });
    DOM.btnLoadPgn.addEventListener("click", () => {
      const txt = DOM.pgnInput.value.trim();
      if (!txt) return;
      closePgnModal();
      switchTab("review");
      loadPgnIntoReview(txt, null, null, true);
    });

    // Tela Hoje
    DOM.btnHomeConnect.addEventListener("click", () => connectAndLoadChessCom());
    DOM.homeUserInput.addEventListener("keydown", (e) => { if (e.key === "Enter") connectAndLoadChessCom(); });
    DOM.btnChangeUser.addEventListener("click", () => {
      DOM.homeUserInput.value = store.chesscomUser;
      DOM.homeConnectRow.classList.remove("hidden");
      DOM.homeUserInput.focus();
    });
    DOM.btnRefreshGames.addEventListener("click", () => {
      if (store.chesscomUser) connectAndLoadChessCom(store.chesscomUser);
      else showToast("Conecte seu usuário do Chess.com primeiro!");
    });
    DOM.btnStartWarmup.addEventListener("click", startWarmupSession);
    DOM.btnMarkPlayed.addEventListener("click", () => {
      store.cycle.playedDone = !store.cycle.playedDone;
      saveStore();
      checkCycleCompletion();
    });
    DOM.btnNewCycle.addEventListener("click", startNewCycle);

    // Tela Revisão
    DOM.btnGoHomeGames.addEventListener("click", () => switchTab("hoje"));
    DOM.btnLoadSample.addEventListener("click", () => loadPgnIntoReview(SAMPLE_PGN, "w", null, true));
    DOM.btnReanalyze.addEventListener("click", runFullGameAnalysis);
    DOM.reviewPerspective.addEventListener("change", () => {
      state.review.perspective = DOM.reviewPerspective.value;
      state.flipped = state.review.perspective === "b";
      renderMoveList();
      updateReviewSummary();
      goToReviewIndex(state.review.index);
    });
    DOM.btnShowRefutation.addEventListener("click", playRefutation);
    DOM.btnRevealBest.addEventListener("click", () => {
      if (state.review.index === 0) return;
      const mv = state.review.moves[state.review.index - 1];
      if (!mv) return;
      mv.revealed = true;
      goToReviewIndex(state.review.index);
    });
    DOM.btnRetryBlunder.addEventListener("click", () => {
      if (state.review.index > 0) startRetryForMove(state.review.index - 1, false);
    });
    DOM.btnExitRetry.addEventListener("click", () => exitRetryMode(true));
    DOM.btnGuidedMistakes.addEventListener("click", () => {
      if (state.review.guidedQueue.length) startRetryForMove(state.review.guidedQueue[0], true);
    });
    DOM.btnSaveAllMistakes.addEventListener("click", saveAllMistakesFromGame);

    DOM.btnMoveStart.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(0); });
    DOM.btnMovePrev.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.index - 1); });
    DOM.btnMoveNext.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.index + 1); });
    DOM.btnMoveEnd.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.fens.length - 1); });

    window.addEventListener("keydown", (e) => {
      if (state.activeTab !== "review" || state.review.retryMode) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowLeft") goToReviewIndex(state.review.index - 1);
      if (e.key === "ArrowRight") goToReviewIndex(state.review.index + 1);
    });

    // Tela Treino
    DOM.btnExitWarmup.addEventListener("click", () => {
      state.train.warmupActive = false;
      loadTrainPuzzle();
    });
    DOM.trainModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.train.warmupActive = false;
        state.train.mode = btn.dataset.mode;
        loadTrainPuzzle();
      });
    });
    DOM.mistakesSubcatBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.train.mistakeSubcat = btn.dataset.subcat;
        loadTrainPuzzle();
      });
    });
    DOM.academySubcatBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.train.academyCat = btn.dataset.cat;
        loadTrainPuzzle();
      });
    });

    DOM.btnPuzzleHint.addEventListener("click", () => {
      const pz = state.train.current;
      if (!pz || state.train.solvedCurrent || state.train.locked) return;
      const exp = pz.moves[state.train.step];
      if (!exp) return;
      state.train.failedOnce = true;
      const from = exp.slice(0, 2);
      const to = exp.slice(2, 4);
      if (state.train.hintLevel === 0) {
        state.train.hintLevel = 1;
        state.hintSq = from;
        setPuzzleFeedback("info", `💡 Dica: mexa a peça destacada em ${from.toUpperCase()}.`);
      } else {
        state.hintSq = from;
        state.arrows = [{ from, to, color: "blue" }];
        setPuzzleFeedback("info", `💡 Dica completa: jogue de ${from.toUpperCase()} para ${to.toUpperCase()}.`);
      }
      renderBoard();
    });

    DOM.btnPuzzleSolution.addEventListener("click", () => {
      const pz = state.train.current;
      if (!pz || state.train.solvedCurrent || state.train.locked) return;
      state.train.failedOnce = true;
      state.train.locked = true;
      setPuzzleFeedback("info", "👁️ Mostrando a sequência correta...");

      const playStep = () => {
        if (state.activeTab !== "train" || state.train.current !== pz) return;
        if (state.train.step >= pz.moves.length) {
          state.train.locked = false;
          state.train.solvedCurrent = true;
          setPuzzleFeedback("info", "Sequência exibida! Clique em 'Repetir' ou 'Próximo →'.");
          return;
        }
        const u = pz.moves[state.train.step];
        state.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), color: "green" }];
        state.train.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        state.lastMove = { from: u.slice(0, 2), to: u.slice(2, 4) };
        state.squareBadge = null;
        Sound.move();
        state.train.step++;
        renderBoard();
        setTimeout(playStep, 900);
      };
      playStep();
    });

    DOM.btnPuzzleRetry.addEventListener("click", () => {
      if (state.train.current) loadTrainPuzzle(state.train.current);
    });

    DOM.btnPuzzleNext.addEventListener("click", () => {
      if (state.train.warmupActive) {
        const nextIdx = state.train.warmupIndex + 1;
        if (nextIdx < state.train.warmupQueue.length) {
          state.train.warmupIndex = nextIdx;
          loadTrainPuzzle(state.train.warmupQueue[nextIdx]);
        }
      } else {
        loadTrainPuzzle();
      }
    });

    DOM.btnDeleteMistake.addEventListener("click", () => {
      const pz = state.train.current;
      if (!pz || pz.category !== "mistakes") return;
      store.mistakes = store.mistakes.filter((m) => m.id !== pz.id);
      saveStore();
      updateMistakesUI();
      showToast("🗑️ Erro removido da lista!");
      loadTrainPuzzle();
    });
  };

  const boot = () => {
    migrateMistakes();
    setupBoardPointerEvents();
    bindEvents();
    updateMistakesUI();
    renderHomeUI();
    Engine.init();

    if (store.chesscomUser) {
      connectAndLoadChessCom(store.chesscomUser);
    }
  };

  boot();
})();
