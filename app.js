/* =========================================================================
   ChessCoach — Lógica Completa (Tabuleiro, Stockfish, Exercícios, Revisão, Bot)
   ========================================================================= */

(() => {
  "use strict";

  /* -----------------------------------------------------------------------
     1. Constantes, Peças SVG e Sons Sintetizados (Web Audio)
     ----------------------------------------------------------------------- */
  const PIECE_BASE = "https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/";
  const STORAGE_KEY = "chesscoach_state_v1";
  const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PIECE_NAMES_PT = {
    p: "Peão",
    n: "Cavalo",
    b: "Bispo",
    r: "Torre",
    q: "Dama",
    k: "Rei"
  };

  const SAMPLE_PGN = `[Event "Partida de Exemplo"]
[White "Você"]
[Black "Adversário"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d3 h6 7. Nxf7 Kxf7 8. Qf3+ Ke6 9. Nc3 Nd4 10. Bxd5+ Kd6 11. Qf7 Nxc2+ 12. Kd2 Nxa1 13. Nb5+ Kc5 14. Nxc7 Qg5+ 15. Kd1 Qg4+ 16. f3 Qxg2 17. Be3+ Kb4 18. a3+ Ka4 19. Qe8+ Bd7 20. Qxd7+ b5 21. Qxb5# 1-0`;

  const pieceImgUrl = (piece) =>
    `${PIECE_BASE}${piece.color}${piece.type.toUpperCase()}.svg`;

  // Sons leves via Web Audio (sem precisar baixar arquivos mp3)
  const Sound = (() => {
    let ctx = null;
    let enabled = true;

    const getCtx = () => {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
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
      isEnabled: () => enabled,
      toggle: () => {
        enabled = !enabled;
        return enabled;
      },
      move: () => tone(260, 0.06, "triangle", 0.14),
      capture: () => {
        tone(180, 0.08, "sawtooth", 0.12);
        tone(120, 0.06, "triangle", 0.14, 0.03);
      },
      check: () => {
        tone(520, 0.09, "sine", 0.14);
        tone(660, 0.11, "sine", 0.12, 0.07);
      },
      success: () => {
        tone(523, 0.1, "sine", 0.13, 0);
        tone(659, 0.1, "sine", 0.13, 0.09);
        tone(784, 0.18, "sine", 0.14, 0.18);
      },
      error: () => {
        tone(210, 0.12, "sawtooth", 0.1, 0);
        tone(160, 0.16, "sawtooth", 0.1, 0.1);
      }
    };
  })();

  /* -----------------------------------------------------------------------
     2. Persistência Local (Progresso, Rating e Caderno de Erros)
     ----------------------------------------------------------------------- */
  const defaultStore = () => ({
    rating: 600,
    streak: 0,
    solvedIds: [],
    mistakes: [],
    chesscomUser: ""
  });

  let store = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...defaultStore(), ...JSON.parse(raw) } : defaultStore();
    } catch {
      return defaultStore();
    }
  })();

  const saveStore = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignora erro de cota
    }
  };

  /* -----------------------------------------------------------------------
     3. Referências ao DOM
     ----------------------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);

  const DOM = {
    navBtns: document.querySelectorAll(".nav-btn"),
    tabPanels: {
      puzzles: $("panel-puzzles"),
      review: $("panel-review"),
      bot: $("panel-bot")
    },
    engineStatus: $("engine-status"),
    topAvatar: $("top-avatar"),
    topName: $("top-name"),
    topExtra: $("top-extra"),
    bottomAvatar: $("bottom-avatar"),
    bottomName: $("bottom-name"),
    evalWrap: $("eval-bar-wrap"),
    evalFill: $("eval-bar-fill"),
    evalText: $("eval-bar-text"),
    boardWrap: $("board-wrap"),
    board: $("board"),
    boardArrows: $("board-arrows"),
    dragGhost: $("drag-ghost"),
    btnFlip: $("btn-flip"),
    btnSound: $("btn-sound"),
    promoModal: $("promo-modal"),
    promoChoices: $("promo-choices"),

    // Puzzles
    puzzleRating: $("puzzle-rating"),
    puzzleStreak: $("puzzle-streak"),
    mistakesCount: $("mistakes-count"),
    puzzleCatBtns: document.querySelectorAll("#puzzle-categories .chip"),
    puzzleThemeBadge: $("puzzle-theme-badge"),
    puzzleDiffLabel: $("puzzle-diff-label"),
    puzzleTitle: $("puzzle-title"),
    puzzleDesc: $("puzzle-desc"),
    puzzleFeedback: $("puzzle-feedback"),
    puzzleProgressNote: $("puzzle-progress-note"),
    btnPuzzleHint: $("btn-puzzle-hint"),
    btnPuzzleSolution: $("btn-puzzle-solution"),
    btnPuzzleRetry: $("btn-puzzle-retry"),
    btnPuzzleNext: $("btn-puzzle-next"),

    // Review
    btnToggleImport: $("btn-toggle-import"),
    importBox: $("import-box"),
    reviewWorkspace: $("review-workspace"),
    chesscomUser: $("chesscom-user"),
    btnFetchChesscom: $("btn-fetch-chesscom"),
    chesscomGamesList: $("chesscom-games-list"),
    pgnInput: $("pgn-input"),
    btnLoadPgn: $("btn-load-pgn"),
    btnLoadSample: $("btn-load-sample"),
    reviewPerspective: $("review-perspective"),
    btnStartAnalysis: $("btn-start-analysis"),
    reviewProgressWrap: $("review-progress-wrap"),
    reviewProgressFill: $("review-progress-fill"),
    reviewProgressText: $("review-progress-text"),
    reviewSummary: $("review-summary"),
    sumAccuracy: $("sum-accuracy"),
    sumBest: $("sum-best"),
    sumInacc: $("sum-inacc"),
    sumMistake: $("sum-mistake"),
    sumBlunder: $("sum-blunder"),
    coachBox: $("coach-box"),
    coachBadge: $("coach-badge"),
    coachTitle: $("coach-title"),
    coachText: $("coach-text"),
    coachActions: $("coach-actions"),
    btnRetryBlunder: $("btn-retry-blunder"),
    btnShowRefutation: $("btn-show-refutation"),
    btnSaveMistake: $("btn-save-mistake"),
    retryBanner: $("retry-banner"),
    retryBannerText: $("retry-banner-text"),
    btnExitRetry: $("btn-exit-retry"),
    btnGuidedMistakes: $("btn-guided-mistakes"),
    guidedCount: $("guided-count"),
    btnMoveStart: $("btn-move-start"),
    btnMovePrev: $("btn-move-prev"),
    btnMoveNext: $("btn-move-next"),
    btnMoveEnd: $("btn-move-end"),
    moveList: $("move-list"),

    // Bot
    botPlayerColor: $("bot-player-color"),
    botDifficulty: $("bot-difficulty"),
    optBotEval: $("opt-bot-eval"),
    optBotLiveCoach: $("opt-bot-live-coach"),
    optBotHints: $("opt-bot-hints"),
    btnBotNew: $("btn-bot-new"),
    btnBotUndo: $("btn-bot-undo"),
    btnBotHint: $("btn-bot-hint"),
    btnBotResign: $("btn-bot-resign"),
    btnBotReview: $("btn-bot-review"),
    botLiveCard: $("bot-live-card"),
    botCoachBadge: $("bot-coach-badge"),
    botCoachTitle: $("bot-coach-title"),
    botCoachText: $("bot-coach-text")
  };

  /* -----------------------------------------------------------------------
     4. Motor Stockfish (Carregamento automático + Fila serializada)
     ----------------------------------------------------------------------- */
  const Engine = (() => {
    const CDN_URL = "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js";
    let worker = null;
    let ready = false;
    let queue = Promise.resolve();
    let currentResolver = null;
    let currentInfo = null;
    let currentTurn = "w";

    const setStatus = (state, text) => {
      const dot = DOM.engineStatus.querySelector(".dot");
      const label = DOM.engineStatus.querySelector(".engine-txt");
      dot.className = `dot ${state}`;
      label.textContent = text;
    };

    const init = async () => {
      setStatus("loading", "Iniciando motor...");
      try {
        // Tenta carregar stockfish.js local primeiro; se não existir, busca via CDN como Blob
        let blobUrl = null;
        try {
          const localRes = await fetch("./stockfish.js", { method: "HEAD" });
          if (localRes.ok) {
            worker = new Worker("./stockfish.js");
          }
        } catch {
          // Segue para CDN
        }

        if (!worker) {
          const res = await fetch(CDN_URL);
          if (!res.ok) throw new Error("Falha ao baixar Stockfish");
          const code = await res.text();
          blobUrl = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
          worker = new Worker(blobUrl);
        }

        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("Timeout Stockfish")), 15000);
          worker.onmessage = (e) => {
            const line = typeof e.data === "string" ? e.data : "";
            if (line === "uciok") {
              worker.postMessage("isready");
            } else if (line === "readyok") {
              clearTimeout(timeout);
              ready = true;
              worker.onmessage = handleMessage;
              setStatus("ready", "Stockfish pronto");
              resolve();
            }
          };
          worker.onerror = (err) => {
            clearTimeout(timeout);
            reject(err);
          };
          worker.postMessage("uci");
        });
      } catch (err) {
        console.error(err);
        setStatus("error", "Motor offline");
      }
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
        if (pvMatch) {
          currentInfo.pv = pvMatch[1].trim().split(/\s+/);
        }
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
        setStatus("ready", "Stockfish pronto");
        resolve(result);
      }
    };

    const analyze = (fen, { depth = 11, skill = 20, movetime = null } = {}) => {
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
          worker.postMessage(`setoption name Skill Level value ${skill}`);
          worker.postMessage(`position fen ${fen}`);
          if (movetime) {
            worker.postMessage(`go movetime ${movetime}`);
          } else {
            worker.postMessage(`go depth ${depth}`);
          }
        });

      queue = queue.then(job, job);
      return queue;
    };

    const stopNow = () => {
      if (worker && ready) worker.postMessage("stop");
    };

    return { init, analyze, stopNow, isReady: () => ready };
  })();

  /* -----------------------------------------------------------------------
     5. Funções Auxiliares de Avaliação & Classificação de Lances
     ----------------------------------------------------------------------- */
  const cpToWinPct = (cp) => {
    const clamped = Math.max(-1500, Math.min(1500, cp));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  };

  const formatEvalText = (cp, mate) => {
    if (mate !== null && mate !== undefined) {
      return `${mate > 0 ? "+" : "-"}M${Math.abs(mate)}`;
    }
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
    if (mate !== null && mate !== undefined) {
      whitePct = mate > 0 ? 97 : 3;
    } else {
      whitePct = Math.max(4, Math.min(96, cpToWinPct(cp || 0)));
    }

    // Se tabuleiro está virado (pretas embaixo), invertemos visualmente o preenchimento
    const fillPct = state.flipped ? 100 - whitePct : whitePct;
    DOM.evalFill.style.height = `${fillPct}%`;
    DOM.evalText.textContent = formatEvalText(cp, mate);

    const blackBetter = (mate !== null ? mate < 0 : (cp || 0) < 0);
    DOM.evalWrap.classList.toggle("black-adv", state.flipped ? !blackBetter : blackBetter);
  };

  const classifyMove = (evalBefore, evalAfter, moverColor, playedUci, bestUci) => {
    const sign = moverColor === "w" ? 1 : -1;
    const winBefore = cpToWinPct((evalBefore.cp || 0) * sign);
    const winAfter = cpToWinPct((evalAfter.cp || 0) * sign);
    const winDrop = Math.max(0, winBefore - winAfter);

    const hadMate = evalBefore.mate !== null && evalBefore.mate * sign > 0;
    const hasMateAfter = evalAfter.mate !== null && evalAfter.mate * sign > 0;
    const allowedMate = evalAfter.mate !== null && evalAfter.mate * sign < 0;
    const wasAlreadyMated = evalBefore.mate !== null && evalBefore.mate * sign < 0;

    let cls = "good";
    if (playedUci === bestUci || (winDrop <= 2.2 && !allowedMate)) {
      cls = "best";
    } else if (allowedMate && !wasAlreadyMated) {
      cls = "blunder";
    } else if (hadMate && !hasMateAfter && winDrop > 12) {
      cls = "blunder";
    } else if (winDrop <= 5.5) {
      cls = "good";
    } else if (winDrop <= 11) {
      cls = "inaccuracy";
    } else if (winDrop <= 21) {
      cls = "mistake";
    } else {
      cls = "blunder";
    }

    const meta = {
      best: { symbol: "⭐", label: "Melhor lance", badge: "⭐" },
      good: { symbol: "✓", label: "Bom lance", badge: "✓" },
      inaccuracy: { symbol: "?!", label: "Imprecisão", badge: "?!" },
      mistake: { symbol: "?", label: "Erro", badge: "?" },
      blunder: { symbol: "??", label: "Gafe (Blunder)", badge: "??" }
    }[cls];

    return { cls, winDrop, ...meta };
  };

  const uciToSan = (fen, uci) => {
    if (!uci || uci.length < 4) return uci || "";
    const tmp = new Chess(fen);
    const move = tmp.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || "q"
    });
    return move ? move.san : uci;
  };

  const calcMaterial = (chessInstance, color) => {
    let total = 0;
    const board = chessInstance.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color) total += PIECE_VALUES[p.type] || 0;
      }
    }
    return total;
  };

  // Traduz a matemática do Stockfish em uma explicação humana em português
  const explainMove = (item) => {
    const { cls, fenBefore, fenAfter, bestMove, evalBefore, evalAfter, color, san } = item;
    const sign = color === "w" ? 1 : -1;
    const bestSan = uciToSan(fenBefore, bestMove);

    if (cls === "best") {
      return `Excelente! ${san} foi a melhor jogada possível nessa posição.`;
    }
    if (cls === "good") {
      return `Bom lance (${san}). Mantém sua posição sólida.${bestSan && bestSan !== san ? ` O motor preferia levemente ${bestSan}.` : ""}`;
    }

    // 1. Checa se permitiu xeque-mate
    if (evalAfter.mate !== null && evalAfter.mate * sign < 0) {
      const m = Math.abs(evalAfter.mate);
      return `Cuidado! ${san} permite xeque-mate forçado em ${m} lance${m > 1 ? "s" : ""}. O melhor era jogar ${bestSan}.`;
    }

    // 2. Checa se deixou passar xeque-mate
    if (evalBefore.mate !== null && evalBefore.mate * sign > 0 && !(evalAfter.mate !== null && evalAfter.mate * sign > 0)) {
      return `Você deixou passar uma sequência de xeque-mate! O lance vencedor era ${bestSan}.`;
    }

    // 3. Simula a refutação (punição) do Stockfish para detectar qual peça foi entregue!
    const pv = evalAfter.pv || [];
    if (pv.length > 0) {
      const sim = new Chess(fenAfter);
      const oppColor = color === "w" ? "b" : "w";
      const diffStart = calcMaterial(sim, color) - calcMaterial(sim, oppColor);
      let firstCapturedPiece = null;
      let capturedSquare = null;

      for (let i = 0; i < Math.min(4, pv.length); i++) {
        const u = pv[i];
        const mv = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
        if (!mv) break;
        if (i === 0 && mv.captured) {
          firstCapturedPiece = PIECE_NAMES_PT[mv.captured];
          capturedSquare = mv.to;
        }
      }
      const diffEnd = calcMaterial(sim, color) - calcMaterial(sim, oppColor);
      const lostMaterial = diffStart - diffEnd;

      if (firstCapturedPiece && lostMaterial >= 2) {
        return `Você deixou seu ${firstCapturedPiece} em ${capturedSquare} sem proteção (ou em desvantagem) e perde material! Clique em "Ver Punição" para assistir. O melhor era ${bestSan}.`;
      }
      if (lostMaterial >= 2) {
        return `Esse lance permite um golpe tático do adversário que faz você perder material. Clique em "Ver Punição" para ver a sequência. O melhor era ${bestSan}.`;
      }
    }

    // 4. Checa se perdeu uma captura tática (bestMove era captura)
    const tmpBefore = new Chess(fenBefore);
    if (bestMove && bestMove.length >= 4) {
      const bestObj = tmpBefore.move({
        from: bestMove.slice(0, 2),
        to: bestMove.slice(2, 4),
        promotion: bestMove[4] || "q"
      });
      if (bestObj && bestObj.captured) {
        const capName = PIECE_NAMES_PT[bestObj.captured];
        return `Você deixou passar a chance de capturar o ${capName} adversário com ${bestSan}!`;
      }
    }

    if (cls === "blunder") {
      return `Gafe importante com ${san}: sua avaliação caiu bastante. Tente encontrar ${bestSan} ou clique em "Ver Punição".`;
    }
    if (cls === "mistake") {
      return `Erro com ${san} que entregou vantagem ao adversário. Uma continuação bem mais forte era ${bestSan}.`;
    }
    return `Pequena imprecisão com ${san}. O lance mais preciso aqui era ${bestSan}.`;
  };

  /* -----------------------------------------------------------------------
     6. Estado Global do Aplicativo
     ----------------------------------------------------------------------- */
  const state = {
    activeTab: "puzzles", // puzzles | review | bot
    flipped: false,
    selectedSq: null,
    legalTargets: [],
    lastMove: null, // { from, to }
    hintSq: null,
    arrows: [], // [{ from, to, color }]
    squareBadge: null, // { sq, cls, text }

    // Drag & Drop state
    drag: {
      active: false,
      pointerId: null,
      fromSq: null,
      piece: null,
      startX: 0,
      startY: 0,
      moved: false
    },

    // Aba 1: Puzzles
    puzzles: {
      category: "tactics",
      current: null,
      chess: new Chess(),
      step: 0,
      hintLevel: 0,
      failedOnce: false,
      locked: false,
      solvedCurrent: false
    },

    // Aba 2: Revisão
    review: {
      chess: new Chess(),
      moves: [], // Array de lances com análise
      fens: [], // fens[0] = inicial, fens[i] = após lance i-1
      index: 0, // 0..moves.length
      whiteName: "Brancas",
      blackName: "Pretas",
      perspective: "w",
      analyzed: false,
      analyzing: false,
      abortAnalysis: false,
      retryMode: false,
      retryChess: null,
      retryMoveIdx: -1, // Índice em moves[]
      guidedQueue: [],
      guidedPos: 0,
      refutationTimer: null,
      showingRefutation: false
    },

    // Aba 3: Bot
    bot: {
      chess: new Chess(),
      playerColor: "w",
      skill: 4,
      thinking: false,
      gameOver: false,
      lastEvalBeforePlayer: { cp: 20, mate: null, bestMove: null, pv: [] },
      currentEval: { cp: 20, mate: null, bestMove: null, pv: [] }
    }
  };

  /* -----------------------------------------------------------------------
     7. Motor de Renderização do Tabuleiro + Arrastar e Soltar (Pointer Events)
     ----------------------------------------------------------------------- */
  const getActiveChess = () => {
    if (state.activeTab === "puzzles") return state.puzzles.chess;
    if (state.activeTab === "review") {
      return state.review.retryMode ? state.review.retryChess : state.review.chess;
    }
    return state.bot.chess;
  };

  const canInteractWithBoard = () => {
    if (state.activeTab === "puzzles") {
      return Boolean(state.puzzles.current && !state.puzzles.locked && !state.puzzles.solvedCurrent);
    }
    if (state.activeTab === "review") {
      return Boolean(state.review.retryMode && !state.review.showingRefutation);
    }
    if (state.activeTab === "bot") {
      return !state.bot.thinking && !state.bot.gameOver && state.bot.chess.turn() === state.bot.playerColor;
    }
    return false;
  };

  const shouldShowLegalDots = () => {
    if (state.activeTab === "bot") return DOM.optBotHints.checked;
    return true;
  };

  const clearSelection = () => {
    state.selectedSq = null;
    state.legalTargets = [];
  };

  const renderArrows = () => {
    const svg = DOM.boardArrows;
    svg.innerHTML = "";
    if (!state.arrows.length) return;

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const colors = {
      green: "#81b64c",
      blue: "#3d8bfd",
      red: "#e04646",
      orange: "#e68a2e"
    };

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
      const fileIdx = FILES.indexOf(sq[0]);
      const rankIdx = parseInt(sq[1], 10) - 1;
      const col = state.flipped ? 7 - fileIdx : fileIdx;
      const row = state.flipped ? rankIdx : 7 - rankIdx;
      return { x: col * 100 + 50, y: row * 100 + 50 };
    };

    state.arrows.forEach((a) => {
      if (!a.from || !a.to) return;
      const p1 = sqCenter(a.from);
      const p2 = sqCenter(a.to);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const endX = p2.x - (dx / len) * 20;
      const endY = p2.y - (dy / len) * 20;
      const colorName = colors[a.color] ? a.color : "green";

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", p1.x);
      line.setAttribute("y1", p1.y);
      line.setAttribute("x2", endX);
      line.setAttribute("y2", endY);
      line.setAttribute("stroke", colors[colorName]);
      line.setAttribute("stroke-width", "16");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke-opacity", "0.82");
      line.setAttribute("marker-end", `url(#arrow-${colorName})`);
      svg.appendChild(line);
    });
  };

  const renderBoard = () => {
    const chess = getActiveChess();
    const boardData = chess.board();
    const inCheck = chess.in_check();
    const turn = chess.turn();
    const showDots = shouldShowLegalDots();

    DOM.board.innerHTML = "";

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const boardRow = state.flipped ? 7 - r : r;
        const boardCol = state.flipped ? 7 - c : c;
        const sqName = `${FILES[boardCol]}${8 - boardRow}`;
        const piece = boardData[boardRow][boardCol];
        const isLight = (boardRow + boardCol) % 2 === 0;

        const sqEl = document.createElement("div");
        sqEl.className = `sq ${isLight ? "light" : "dark"}`;
        sqEl.dataset.sq = sqName;

        if (state.lastMove && (state.lastMove.from === sqName || state.lastMove.to === sqName)) {
          sqEl.classList.add("last-move");
        }
        if (state.selectedSq === sqName) {
          sqEl.classList.add("selected");
        }
        if (state.hintSq === sqName) {
          sqEl.classList.add("hint-sq");
        }
        if (inCheck && piece && piece.type === "k" && piece.color === turn) {
          sqEl.classList.add("in-check");
        }

        // Coordenadas nas bordas
        if (c === 0) {
          const rankSpan = document.createElement("span");
          rankSpan.className = "sq-coord rank";
          rankSpan.textContent = 8 - boardRow;
          sqEl.appendChild(rankSpan);
        }
        if (r === 7) {
          const fileSpan = document.createElement("span");
          fileSpan.className = "sq-coord file";
          fileSpan.textContent = FILES[boardCol];
          sqEl.appendChild(fileSpan);
        }

        // Peça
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

        // Pontos de lances legais
        if (showDots && state.legalTargets.includes(sqName)) {
          const ind = document.createElement("span");
          ind.className = piece ? "legal-capture" : "legal-dot";
          sqEl.appendChild(ind);
        }

        // Selo de classificação (⭐, ?!, ?, ??)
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
  };

  // Modal de promoção de peão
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

  // Tentativa unificada de jogada (usada tanto por arrastar quanto por toque)
  const attemptUserMove = async (from, to) => {
    const chess = getActiveChess();
    const legalMoves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legalMoves.length) return false;

    let promotion = undefined;
    if (legalMoves.some((m) => m.flags.includes("p"))) {
      promotion = await askPromotion(chess.turn());
    }

    clearSelection();

    if (state.activeTab === "puzzles") {
      handlePuzzleMove(from, to, promotion);
    } else if (state.activeTab === "review" && state.review.retryMode) {
      handleReviewRetryMove(from, to, promotion);
    } else if (state.activeTab === "bot") {
      handleBotPlayerMove(from, to, promotion);
    }
    return true;
  };

  // Pointer Events no tabuleiro (Arrastar com o dedo/mouse + Toque!)
  const setupBoardPointerEvents = () => {
    const resetDrag = () => {
      state.drag.active = false;
      state.drag.pointerId = null;
      state.drag.fromSq = null;
      state.drag.piece = null;
      state.drag.moved = false;
      DOM.dragGhost.classList.add("hidden");
    };

    DOM.board.addEventListener("pointerdown", (e) => {
      if (!canInteractWithBoard()) return;
      if (e.button !== undefined && e.button !== 0) return;

      const sqEl = e.target.closest(".sq");
      if (!sqEl) return;
      const sq = sqEl.dataset.sq;
      const chess = getActiveChess();

      // Se clicou num destino válido da peça já selecionada -> executa toque-para-mover!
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

      // Seleciona a peça e prepara arrastar
      state.selectedSq = sq;
      state.legalTargets = chess.moves({ square: sq, verbose: true }).map((m) => m.to);

      state.drag.active = true;
      state.drag.pointerId = e.pointerId;
      state.drag.fromSq = sq;
      state.drag.piece = piece;
      state.drag.startX = e.clientX;
      state.drag.startY = e.clientY;
      state.drag.moved = false;

      try {
        DOM.board.setPointerCapture(e.pointerId);
      } catch {
        // Ignora se navegador não suportar
      }

      renderBoard();
    });

    DOM.board.addEventListener("pointermove", (e) => {
      if (!state.drag.active || e.pointerId !== state.drag.pointerId) return;

      const dist = Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY);
      if (!state.drag.moved && dist > 6) {
        state.drag.moved = true;
        const sqSize = DOM.board.clientWidth / 8;
        DOM.dragGhost.src = pieceImgUrl(state.drag.piece);
        DOM.dragGhost.style.width = `${sqSize * 1.08}px`;
        DOM.dragGhost.style.height = `${sqSize * 1.08}px`;
        DOM.dragGhost.classList.remove("hidden");

        // Escurece a peça de origem sem re-renderizar o DOM inteiro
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
        // Soltou fora ou numa casa inválida: limpa ou mantém se soltou na origem
        if (toSq !== fromSq) clearSelection();
        renderBoard();
      }
    };

    DOM.board.addEventListener("pointerup", finishPointer);
    DOM.board.addEventListener("pointercancel", finishPointer);
  };

  /* -----------------------------------------------------------------------
     8. ABA 1: ACADEMIA DE EXERCÍCIOS (PUZZLES)
     ----------------------------------------------------------------------- */
  const getPuzzlesForCategory = (cat) => {
    if (cat === "mistakes") return store.mistakes;
    return (window.CHESS_PUZZLES || [])
      .filter((p) => p.category === cat)
      .sort((a, b) => a.rating - b.rating);
  };

  const updatePuzzleStatsUI = () => {
    DOM.puzzleRating.textContent = store.rating;
    DOM.puzzleStreak.textContent = store.streak;
    DOM.mistakesCount.textContent = store.mistakes.length;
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

  const loadNextPuzzle = (cat = state.puzzles.category, forceSpecific = null) => {
    state.puzzles.category = cat;
    DOM.puzzleCatBtns.forEach((b) => b.classList.toggle("active", b.dataset.cat === cat));

    const list = getPuzzlesForCategory(cat);
    if (!list.length) {
      state.puzzles.current = null;
      state.puzzles.chess = new Chess();
      state.flipped = false;
      clearSelection();
      state.arrows = [];
      state.hintSq = null;
      state.lastMove = null;
      state.squareBadge = null;
      DOM.puzzleThemeBadge.textContent = "Caderno de Erros";
      DOM.puzzleDiffLabel.textContent = "0 salvos";
      DOM.puzzleTitle.textContent = "Nenhum erro salvo ainda";
      DOM.puzzleDesc.textContent =
        "Quando você analisar uma partida na aba 'Revisar' e clicar em 'Salvar Erro', suas gafes aparecerão aqui para você treinar!";
      setPuzzleFeedback(null, "");
      updatePlayerBars("Adversário", "Você");
      renderBoard();
      return;
    }

    let chosen = forceSpecific;
    if (!chosen) {
      // Escolhe o próximo ainda não resolvido, priorizando dificuldade próxima ao nível do usuário
      const unsolved = list.filter((p) => !store.solvedIds.includes(p.id));
      if (unsolved.length) {
        chosen = unsolved[0];
      } else {
        // Todos resolvidos nessa categoria: escolhe outro diferente do atual
        const others = list.filter((p) => !state.puzzles.current || p.id !== state.puzzles.current.id);
        chosen = others.length ? others[Math.floor(Math.random() * others.length)] : list[0];
      }
    }

    state.puzzles.current = chosen;
    state.puzzles.chess = new Chess(chosen.fen);
    state.puzzles.step = 0;
    state.puzzles.hintLevel = 0;
    state.puzzles.failedOnce = false;
    state.puzzles.locked = false;
    state.puzzles.solvedCurrent = false;

    const playerTurn = state.puzzles.chess.turn();
    state.flipped = playerTurn === "b";
    clearSelection();
    state.lastMove = null;
    state.hintSq = null;
    state.arrows = [];
    state.squareBadge = null;

    const totalPlayerMoves = Math.ceil(chosen.moves.length / 2);
    DOM.puzzleThemeBadge.textContent = chosen.theme || "Exercício";
    DOM.puzzleDiffLabel.textContent = chosen.rating ? `Nível ${chosen.rating}` : "Seu erro";
    DOM.puzzleTitle.textContent = chosen.title;
    DOM.puzzleDesc.textContent = `${chosen.desc} (${totalPlayerMoves} lance${totalPlayerMoves > 1 ? "s" : ""})`;
    setPuzzleFeedback(null, "");

    const solvedInCat = list.filter((p) => store.solvedIds.includes(p.id)).length;
    DOM.puzzleProgressNote.textContent = `Resolvidos nesta categoria: ${solvedInCat} de ${list.length}`;

    updateEvalBar(0, null, false);
    updatePlayerBars(
      playerTurn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)",
      playerTurn === "w" ? "Você (Brancas)" : "Você (Pretas)"
    );
    renderBoard();
  };

  const handlePuzzleMove = (from, to, promotion) => {
    const pz = state.puzzles.current;
    if (!pz) return;

    const expectedUci = pz.moves[state.puzzles.step];
    const playedUci = `${from}${to}${promotion || ""}`;

    // Testa o lance numa cópia para checar também se deu mate alternativo no último lance
    const testChess = new Chess(state.puzzles.chess.fen());
    const moveObj = testChess.move({ from, to, promotion });
    if (!moveObj) return;

    const isLastPlayerMove = state.puzzles.step >= pz.moves.length - 1;
    const isMateCat = pz.category && pz.category.startsWith("mate");
    const isCorrect =
      playedUci === expectedUci ||
      (playedUci.slice(0, 4) === expectedUci.slice(0, 4) && (!expectedUci[4] || playedUci[4] === expectedUci[4])) ||
      (isLastPlayerMove && isMateCat && testChess.in_checkmate());

    if (!isCorrect) {
      state.puzzles.failedOnce = true;
      store.streak = 0;
      store.rating = Math.max(400, store.rating - 10);
      saveStore();
      updatePuzzleStatsUI();
      Sound.error();
      setPuzzleFeedback("error", "❌ Não é esse o melhor lance. Tente novamente ou clique em Dica!");

      // Mostra rapidamente o lance errado e volta
      state.puzzles.chess.move({ from, to, promotion });
      state.lastMove = { from, to };
      state.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      state.puzzles.locked = true;
      renderBoard();

      setTimeout(() => {
        state.puzzles.chess.undo();
        state.lastMove = null;
        state.squareBadge = null;
        state.puzzles.locked = false;
        renderBoard();
      }, 550);
      return;
    }

    // Lance correto!
    state.puzzles.chess.move({ from, to, promotion });
    state.lastMove = { from, to };
    state.hintSq = null;
    state.arrows = [];
    state.puzzles.hintLevel = 0;
    state.squareBadge = { sq: to, cls: "best", text: "⭐" };

    if (state.puzzles.chess.in_check()) Sound.check();
    else if (moveObj.captured) Sound.capture();
    else Sound.move();

    state.puzzles.step++;
    renderBoard();

    // Terminou o exercício?
    if (state.puzzles.step >= pz.moves.length || state.puzzles.chess.in_checkmate()) {
      state.puzzles.solvedCurrent = true;
      Sound.success();
      if (!state.puzzles.failedOnce) {
        store.streak += 1;
        store.rating += 15;
      }
      if (!store.solvedIds.includes(pz.id)) {
        store.solvedIds.push(pz.id);
      }
      saveStore();
      updatePuzzleStatsUI();
      setPuzzleFeedback("success", "🎉 Perfeito! Exercício concluído! Clique em 'Próximo' para continuar.");
      const list = getPuzzlesForCategory(state.puzzles.category);
      const solvedInCat = list.filter((p) => store.solvedIds.includes(p.id)).length;
      DOM.puzzleProgressNote.textContent = `Resolvidos nesta categoria: ${solvedInCat} de ${list.length}`;
      return;
    }

    // Resposta automática do adversário (nos exercícios de 2, 3, 4 ou 5 lances)
    const remaining = Math.ceil((pz.moves.length - state.puzzles.step) / 2);
    setPuzzleFeedback("info", `✅ Ótimo lance! Faltam ${remaining} lance${remaining > 1 ? "s" : ""}...`);
    state.puzzles.locked = true;

    setTimeout(() => {
      if (state.activeTab !== "puzzles" || state.puzzles.current !== pz) return;
      const replyUci = pz.moves[state.puzzles.step];
      if (!replyUci) {
        state.puzzles.locked = false;
        return;
      }
      const rFrom = replyUci.slice(0, 2);
      const rTo = replyUci.slice(2, 4);
      const rPromo = replyUci[4];
      const rMove = state.puzzles.chess.move({ from: rFrom, to: rTo, promotion: rPromo });
      if (rMove) {
        state.lastMove = { from: rFrom, to: rTo };
        state.squareBadge = null;
        if (rMove.captured) Sound.capture();
        else Sound.move();
      }
      state.puzzles.step++;
      state.puzzles.locked = false;
      renderBoard();
    }, 420);
  };

  const givePuzzleHint = () => {
    const pz = state.puzzles.current;
    if (!pz || state.puzzles.solvedCurrent || state.puzzles.locked) return;
    const expected = pz.moves[state.puzzles.step];
    if (!expected) return;

    state.puzzles.failedOnce = true;
    const from = expected.slice(0, 2);
    const to = expected.slice(2, 4);

    if (state.puzzles.hintLevel === 0) {
      state.puzzles.hintLevel = 1;
      state.hintSq = from;
      setPuzzleFeedback("info", `💡 Dica: mexa a peça destacada em ${from.toUpperCase()}.`);
    } else {
      state.hintSq = from;
      state.arrows = [{ from, to, color: "blue" }];
      setPuzzleFeedback("info", `💡 Dica completa: jogue de ${from.toUpperCase()} para ${to.toUpperCase()}.`);
    }
    renderBoard();
  };

  const playPuzzleSolution = () => {
    const pz = state.puzzles.current;
    if (!pz || state.puzzles.solvedCurrent || state.puzzles.locked) return;

    state.puzzles.failedOnce = true;
    state.puzzles.locked = true;
    setPuzzleFeedback("info", "👁️ Mostrando a sequência correta...");

    const playNextStep = () => {
      if (state.activeTab !== "puzzles" || state.puzzles.current !== pz) return;
      if (state.puzzles.step >= pz.moves.length) {
        state.puzzles.locked = false;
        state.puzzles.solvedCurrent = true;
        setPuzzleFeedback("info", "Sequência exibida! Clique em 'Repetir' para tentar sozinho ou 'Próximo'.");
        return;
      }
      const uci = pz.moves[state.puzzles.step];
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promo = uci[4];
      state.arrows = [{ from, to, color: "green" }];
      state.puzzles.chess.move({ from, to, promotion: promo });
      state.lastMove = { from, to };
      state.squareBadge = null;
      Sound.move();
      state.puzzles.step++;
      renderBoard();
      setTimeout(playNextStep, 650);
    };

    playNextStep();
  };

  /* -----------------------------------------------------------------------
     9. ABA 2: REVISAR PARTIDA (CHESS.COM + PGN + ANALISADOR + CORRIGIR GAFES)
     ----------------------------------------------------------------------- */
  const stopRefutationAnimation = () => {
    if (state.review.refutationTimer) {
      clearTimeout(state.review.refutationTimer);
      state.review.refutationTimer = null;
    }
    state.review.showingRefutation = false;
  };

  const fetchChessComGames = async () => {
    const username = DOM.chesscomUser.value.trim().toLowerCase();
    if (!username) {
      alert("Digite seu nome de usuário do Chess.com.");
      return;
    }
    store.chesscomUser = username;
    saveStore();

    DOM.btnFetchChesscom.disabled = true;
    DOM.btnFetchChesscom.textContent = "...";
    DOM.chesscomGamesList.innerHTML = "<p class='helper-note'>Buscando partidas...</p>";
    DOM.chesscomGamesList.classList.remove("hidden");

    try {
      const archRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
      if (!archRes.ok) throw new Error("Usuário não encontrado no Chess.com");
      const archData = await archRes.json();
      const archives = archData.archives || [];
      if (!archives.length) throw new Error("Nenhuma partida pública encontrada.");

      let games = [];
      for (let i = archives.length - 1; i >= Math.max(0, archives.length - 2) && games.length < 15; i--) {
        const gRes = await fetch(archives[i]);
        if (!gRes.ok) continue;
        const gData = await gRes.json();
        const batch = (gData.games || []).filter((g) => g.pgn).reverse();
        games = games.concat(batch);
      }

      games = games.slice(0, 15);
      if (!games.length) throw new Error("Nenhuma partida com PGN encontrada.");

      DOM.chesscomGamesList.innerHTML = "";
      games.forEach((g) => {
        const isWhite = g.white.username.toLowerCase() === username;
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

        const btn = document.createElement("button");
        btn.className = "game-item";
        btn.innerHTML = `
          <div>
            <strong>vs ${opp.username} (${opp.rating})</strong>
            <div class="game-item-sub">${isWhite ? "Brancas" : "Pretas"} • ${g.time_class || "xadrez"} • ${dateStr}</div>
          </div>
          <span>${resLabel}</span>
        `;
        btn.addEventListener("click", () => {
          loadPgnIntoReview(g.pgn, isWhite ? "w" : "b");
        });
        DOM.chesscomGamesList.appendChild(btn);
      });
    } catch (err) {
      DOM.chesscomGamesList.innerHTML = `<p class='helper-note'>⚠️ ${err.message}. Para jogos contra robôs do Chess.com, copie o PGN e cole abaixo.</p>`;
    } finally {
      DOM.btnFetchChesscom.disabled = false;
      DOM.btnFetchChesscom.textContent = "Buscar";
    }
  };

  const loadPgnIntoReview = (pgnText, forcedPerspective = null) => {
    stopRefutationAnimation();
    state.review.abortAnalysis = true;
    state.review.retryMode = false;

    const parser = new Chess();
    // Limpa anotações extras de relógio que às vezes atrapalham versões antigas
    const cleanPgn = pgnText.replace(/\{[^}]*\}/g, "").trim();
    if (!parser.load_pgn(cleanPgn, { sloppy: true })) {
      alert("Não foi possível ler esse PGN. Confira se colou o texto completo da partida.");
      return;
    }

    const history = parser.history({ verbose: true });
    if (!history.length) {
      alert("Esse PGN não contém lances.");
      return;
    }

    const header = parser.header();
    state.review.whiteName = header.White || "Brancas";
    state.review.blackName = header.Black || "Pretas";

    // Reconstrói FEN de cada posição
    const replay = new Chess();
    const fens = [replay.fen()];
    const moves = history.map((m, idx) => {
      const fenBefore = replay.fen();
      replay.move(m);
      const fenAfter = replay.fen();
      fens.push(fenAfter);
      return {
        index: idx,
        san: m.san,
        from: m.from,
        to: m.to,
        uci: `${m.from}${m.to}${m.promotion || ""}`,
        color: m.color,
        fenBefore,
        fenAfter,
        evalBefore: null,
        evalAfter: null,
        bestMove: null,
        cls: null,
        symbol: "",
        label: "",
        badge: "",
        winDrop: 0,
        explanation: ""
      };
    });

    state.review.moves = moves;
    state.review.fens = fens;
    state.review.index = 0;
    state.review.analyzed = false;
    state.review.analyzing = false;

    if (forcedPerspective) {
      state.review.perspective = forcedPerspective;
      DOM.reviewPerspective.value = forcedPerspective;
    } else {
      state.review.perspective = DOM.reviewPerspective.value;
    }
    state.flipped = state.review.perspective === "b";

    DOM.importBox.classList.add("hidden");
    DOM.btnToggleImport.classList.remove("hidden");
    DOM.reviewWorkspace.classList.remove("hidden");
    DOM.reviewSummary.classList.add("hidden");
    DOM.reviewProgressWrap.classList.add("hidden");
    DOM.btnGuidedMistakes.classList.add("hidden");
    DOM.coachActions.classList.add("hidden");
    DOM.retryBanner.classList.add("hidden");

    renderMoveList();
    goToReviewIndex(0);
  };

  const renderMoveList = () => {
    DOM.moveList.innerHTML = "";
    const moves = state.review.moves;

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
        btn.innerHTML = `
          <span>${mv.san}</span>
          ${mv.cls ? `<span class="move-tag ${mv.cls}">${mv.badge}</span>` : ""}
        `;
        btn.addEventListener("click", () => {
          exitRetryMode(false);
          goToReviewIndex(mv.index + 1);
        });
        DOM.moveList.appendChild(btn);
      });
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

    // Atualiza destaque na lista de lances
    DOM.moveList.querySelectorAll(".move-chip").forEach((el) => {
      const active = parseInt(el.dataset.idx, 10) === safeIdx;
      el.classList.toggle("active", active);
      if (active) el.scrollIntoView({ block: "nearest" });
    });

    if (safeIdx === 0) {
      state.lastMove = null;
      updateEvalBar(20, null, state.review.analyzed);
      setCoachCard("info", "ℹ️", "Posição Inicial", state.review.analyzed
        ? "Use as setas abaixo ou clique nos lances para revisar a partida."
        : "Clique em 'Analisar Partida' para descobrir seus acertos, erros e gafes.");
      DOM.coachActions.classList.add("hidden");
    } else {
      const mv = state.review.moves[safeIdx - 1];
      state.lastMove = { from: mv.from, to: mv.to };

      if (state.review.analyzed && mv.evalAfter) {
        updateEvalBar(mv.evalAfter.cp, mv.evalAfter.mate, true);
        state.squareBadge = { sq: mv.to, cls: mv.cls, text: mv.badge };

        // Mostra seta verde do melhor lance se o jogador errou
        if ((mv.cls === "inaccuracy" || mv.cls === "mistake" || mv.cls === "blunder") && mv.bestMove) {
          state.arrows = [{ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), color: "green" }];
        }

        const who = mv.color === "w" ? "Brancas" : "Pretas";
        setCoachCard(mv.cls, mv.symbol, `${mv.label} — ${mv.san} (${who})`, mv.explanation);

        const isError = mv.cls === "mistake" || mv.cls === "blunder" || mv.cls === "inaccuracy";
        DOM.coachActions.classList.toggle("hidden", !isError);
      } else {
        updateEvalBar(0, null, false);
        setCoachCard("info", "♟️", `Lance ${Math.ceil(safeIdx / 2)}: ${mv.san}`, "Clique em 'Analisar Partida' para ver a avaliação desse movimento.");
        DOM.coachActions.classList.add("hidden");
      }
    }

    updatePlayerBars(
      state.flipped ? state.review.whiteName : state.review.blackName,
      state.flipped ? state.review.blackName : state.review.whiteName
    );
    renderBoard();
  };

  const setCoachCard = (cls, badge, title, text) => {
    DOM.coachBox.className = `card coach-card ${cls || ""}`;
    DOM.coachBadge.textContent = badge;
    DOM.coachTitle.textContent = title;
    DOM.coachText.textContent = text;
  };

  const runFullGameAnalysis = async () => {
    if (state.review.analyzing) return;
    if (!Engine.isReady()) {
      alert("Aguarde alguns segundos até o Stockfish ficar pronto.");
      return;
    }

    stopRefutationAnimation();
    exitRetryMode(false);
    state.review.analyzing = true;
    state.review.abortAnalysis = false;
    DOM.btnStartAnalysis.disabled = true;
    DOM.btnStartAnalysis.textContent = "Analisando...";
    DOM.reviewProgressWrap.classList.remove("hidden");

    const fens = state.review.fens;
    const evals = [];

    for (let i = 0; i < fens.length; i++) {
      if (state.review.abortAnalysis) break;

      const pct = Math.round(((i + 1) / fens.length) * 100);
      DOM.reviewProgressFill.style.width = `${pct}%`;
      DOM.reviewProgressText.textContent = `Analisando posição ${i + 1} de ${fens.length}...`;

      // Checa fim de jogo imediato antes de chamar o motor
      const tmp = new Chess(fens[i]);
      if (tmp.in_checkmate()) {
        const winnerIsWhite = tmp.turn() === "b";
        evals.push({ cp: winnerIsWhite ? 10000 : -10000, mate: winnerIsWhite ? 0 : -0, bestMove: null, pv: [] });
      } else if (tmp.in_draw()) {
        evals.push({ cp: 0, mate: null, bestMove: null, pv: [] });
      } else {
        const res = await Engine.analyze(fens[i], { depth: 10, skill: 20 });
        evals.push(res);
      }
    }

    state.review.analyzing = false;
    DOM.btnStartAnalysis.disabled = false;
    DOM.btnStartAnalysis.textContent = "⚡ Reanalisar";

    if (state.review.abortAnalysis || evals.length < fens.length) {
      DOM.reviewProgressWrap.classList.add("hidden");
      return;
    }

    // Classifica cada lance
    state.review.moves.forEach((mv, idx) => {
      mv.evalBefore = evals[idx];
      mv.evalAfter = evals[idx + 1];
      mv.bestMove = evals[idx].bestMove;
      const c = classifyMove(mv.evalBefore, mv.evalAfter, mv.color, mv.uci, mv.bestMove);
      mv.cls = c.cls;
      mv.symbol = c.symbol;
      mv.label = c.label;
      mv.badge = c.badge;
      mv.winDrop = c.winDrop;
      mv.explanation = explainMove(mv);
    });

    state.review.analyzed = true;
    DOM.reviewProgressWrap.classList.add("hidden");
    renderMoveList();
    updateReviewSummary();
    goToReviewIndex(state.review.index || 1);
    Sound.success();
  };

  const updateReviewSummary = () => {
    if (!state.review.analyzed) return;
    const pColor = state.review.perspective;
    const myMoves = state.review.moves.filter((m) => m.color === pColor);

    let best = 0, inacc = 0, mistake = 0, blunder = 0, totalScore = 0;
    const badIndices = [];

    myMoves.forEach((m) => {
      if (m.cls === "best") best++;
      else if (m.cls === "inaccuracy") inacc++;
      else if (m.cls === "mistake") {
        mistake++;
        badIndices.push(m.index);
      } else if (m.cls === "blunder") {
        blunder++;
        badIndices.push(m.index);
      }
      // Fórmula de precisão inspirada no Lichess
      const moveAcc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * m.winDrop) - 3.1669));
      totalScore += moveAcc;
    });

    const acc = myMoves.length ? Math.round(totalScore / myMoves.length) : 0;
    DOM.sumAccuracy.textContent = `${acc}%`;
    DOM.sumBest.textContent = best;
    DOM.sumInacc.textContent = inacc;
    DOM.sumMistake.textContent = mistake;
    DOM.sumBlunder.textContent = blunder;
    DOM.reviewSummary.classList.remove("hidden");

    state.review.guidedQueue = badIndices;
    DOM.guidedCount.textContent = badIndices.length;
    DOM.btnGuidedMistakes.classList.toggle("hidden", badIndices.length === 0);
  };

  // Animação "Ver Punição" (Refutação do Stockfish no tabuleiro)
  const playRefutation = () => {
    if (state.review.index === 0 || !state.review.analyzed) return;
    stopRefutationAnimation();
    exitRetryMode(false);

    const mv = state.review.moves[state.review.index - 1];
    const pv = (mv.evalAfter && mv.evalAfter.pv) ? mv.evalAfter.pv.slice(0, 5) : [];
    if (!pv.length) {
      setCoachCard("info", "ℹ️", "Sem sequência de punição", "O motor não encontrou uma linha tática forçada além da avaliação posicional.");
      return;
    }

    state.review.showingRefutation = true;
    state.review.chess = new Chess(mv.fenAfter);
    let step = 0;

    setCoachCard("blunder", "⚔️", "Assistindo à punição...", "Observe no tabuleiro como o adversário castiga esse lance!");

    const runStep = () => {
      if (!state.review.showingRefutation || state.activeTab !== "review") return;
      if (step >= pv.length) {
        state.review.refutationTimer = setTimeout(() => {
          goToReviewIndex(state.review.index);
        }, 1400);
        return;
      }

      const u = pv[step];
      const from = u.slice(0, 2);
      const to = u.slice(2, 4);
      const promo = u[4];
      const played = state.review.chess.move({ from, to, promotion: promo });
      if (!played) {
        goToReviewIndex(state.review.index);
        return;
      }

      state.lastMove = { from, to };
      state.arrows = [{ from, to, color: step % 2 === 0 ? "red" : "orange" }];
      state.squareBadge = null;
      if (played.captured) Sound.capture();
      else Sound.move();
      renderBoard();

      step++;
      state.review.refutationTimer = setTimeout(runStep, 780);
    };

    runStep();
  };

  // Modo "Corrigir Gafe" (Segunda chance interativa no tabuleiro!)
  const startRetryForMove = (moveIdx, isGuided = false) => {
    stopRefutationAnimation();
    const mv = state.review.moves[moveIdx];
    if (!mv) return;

    state.review.retryMode = true;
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
      ? `Erro ${state.review.guidedPos + 1} de ${state.review.guidedQueue.length}: ache um lance melhor!`
      : "Tente jogar no tabuleiro um lance melhor!";

    setCoachCard(
      mv.cls,
      "🎯",
      `Sua chance! Você jogou ${mv.san} (${mv.label})`,
      "Arraste ou toque nas peças no tabuleiro para encontrar um lance melhor do que o que você jogou na partida."
    );
    renderBoard();
  };

  const exitRetryMode = (restoreBoard = true) => {
    if (!state.review.retryMode) return;
    state.review.retryMode = false;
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
      DOM.retryBannerText.textContent = "Avaliando sua tentativa...";
      const res = await Engine.analyze(state.review.retryChess.fen(), { depth: 9, skill: 20 });
      const check = classifyMove(mv.evalBefore, res, mv.color, playedUci, mv.bestMove);
      accepted = check.cls === "best" || check.cls === "good";
    }

    if (accepted) {
      Sound.success();
      state.squareBadge = { sq: to, cls: "best", text: "⭐" };
      renderBoard();

      const msg =
        playedUci === mv.bestMove
          ? `🎉 Espetacular! ${moveObj.san} era exatamente o melhor lance do Stockfish!`
          : `✅ Muito bem! ${moveObj.san} também mantém sua posição segura (o motor sugeriu ${bestSan}).`;

      setCoachCard("best", "🎉", "Erro corrigido!", msg);

      // Se estamos no modo guiado e há mais erros, avança automaticamente
      if (state.review.guidedQueue.length && state.review.guidedQueue[state.review.guidedPos] === mv.index) {
        state.review.guidedPos++;
        if (state.review.guidedPos < state.review.guidedQueue.length) {
          DOM.retryBannerText.textContent = "Indo para o próximo erro...";
          setTimeout(() => {
            if (state.review.retryMode) {
              startRetryForMove(state.review.guidedQueue[state.review.guidedPos], true);
            }
          }, 1500);
        } else {
          DOM.retryBannerText.textContent = "🏆 Você corrigiu todas as suas gafes!";
        }
      } else {
        DOM.retryBannerText.textContent = "Acertou! Clique em Sair para voltar à análise.";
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
      }, 650);
    }
  };

  const saveCurrentMistakeToNotebook = () => {
    if (state.review.index === 0 || !state.review.analyzed) return;
    const mv = state.review.moves[state.review.index - 1];
    if (!mv || !mv.bestMove) return;

    const id = `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`;
    if (store.mistakes.some((m) => m.id === id)) {
      alert("Esse erro já está salvo no seu Caderno de Erros!");
      return;
    }

    const who = mv.color === "w" ? "Brancas" : "Pretas";
    store.mistakes.unshift({
      id,
      category: "mistakes",
      rating: 0,
      theme: "Meu Erro de Partida",
      title: `Corrija sua jogada (${mv.san})`,
      desc: `${who} jogam. Na partida você jogou ${mv.san} (${mv.label}). Encontre o melhor lance!`,
      fen: mv.fenBefore,
      moves: [mv.bestMove]
    });
    saveStore();
    updatePuzzleStatsUI();
    Sound.success();
    DOM.btnSaveMistake.textContent = "✅ Salvo!";
    setTimeout(() => {
      DOM.btnSaveMistake.textContent = "📌 Salvar Erro";
    }, 1500);
  };

  /* -----------------------------------------------------------------------
     10. ABA 3: JOGAR CONTRA O BOT (COM EVAL E ANALISADOR AO VIVO!)
     ----------------------------------------------------------------------- */
  const setBotCoach = (cls, badge, title, text) => {
    DOM.botLiveCard.className = `card coach-card ${cls || ""}`;
    DOM.botCoachBadge.textContent = badge;
    DOM.botCoachTitle.textContent = title;
    DOM.botCoachText.textContent = text;
  };

  const startNewBotGame = async () => {
    Engine.stopNow();
    state.bot.chess = new Chess();
    state.bot.thinking = false;
    state.bot.gameOver = false;

    const colorSel = DOM.botPlayerColor.value;
    state.bot.playerColor = colorSel === "r" ? (Math.random() < 0.5 ? "w" : "b") : colorSel;
    state.bot.skill = parseInt(DOM.botDifficulty.value, 10);
    state.flipped = state.bot.playerColor === "b";

    clearSelection();
    state.lastMove = null;
    state.hintSq = null;
    state.arrows = [];
    state.squareBadge = null;

    state.bot.lastEvalBeforePlayer = { cp: 20, mate: null, bestMove: "e2e4", pv: [] };
    state.bot.currentEval = { cp: 20, mate: null, bestMove: "e2e4", pv: [] };

    const diffText = DOM.botDifficulty.options[DOM.botDifficulty.selectedIndex].text;
    updatePlayerBars(`Bot • ${diffText}`, `Você (${state.bot.playerColor === "w" ? "Brancas" : "Pretas"})`);
    updateEvalBar(20, null, DOM.optBotEval.checked);
    setBotCoach("info", "🤖", "Partida iniciada!", "Faça seu lance arrastando ou tocando nas peças.");
    renderBoard();

    if (state.bot.playerColor === "b") {
      await makeBotMove();
    } else if (DOM.optBotLiveCoach.checked || DOM.optBotEval.checked) {
      // Pré-calcula a melhor jogada da posição inicial para avaliar o lance do jogador
      state.bot.lastEvalBeforePlayer = await Engine.analyze(state.bot.chess.fen(), { depth: 8, skill: 20 });
    }
  };

  const checkBotGameOver = () => {
    const c = state.bot.chess;
    if (!c.game_over()) return false;
    state.bot.gameOver = true;

    let title = "Fim de partida!";
    let text = "Clique em 'Revisar Partida' para analisar todos os seus lances.";

    if (c.in_checkmate()) {
      const playerWon = c.turn() !== state.bot.playerColor;
      title = playerWon ? "🏆 Xeque-mate! Você venceu!" : "🤖 Xeque-mate do Bot!";
      text = playerWon
        ? "Parabéns pela vitória! Clique em 'Revisar Partida' para ver sua precisão."
        : "Boa luta! Clique em 'Revisar Partida' para descobrir onde melhorar.";
      if (playerWon) Sound.success();
      else Sound.error();
    } else {
      title = "🤝 Empate!";
    }

    setBotCoach(c.in_checkmate() && c.turn() !== state.bot.playerColor ? "best" : "info", "🏁", title, text);
    return true;
  };

  const handleBotPlayerMove = async (from, to, promotion) => {
    const c = state.bot.chess;
    const fenBefore = c.fen();
    const moveObj = c.move({ from, to, promotion });
    if (!moveObj) return;

    const playedUci = `${from}${to}${promotion || ""}`;
    state.lastMove = { from, to };
    state.arrows = [];
    state.hintSq = null;
    state.squareBadge = null;

    if (c.in_check()) Sound.check();
    else if (moveObj.captured) Sound.capture();
    else Sound.move();

    renderBoard();

    // Avaliação ao vivo do lance do jogador (se ligado!)
    const wantsEval = DOM.optBotEval.checked;
    const wantsCoach = DOM.optBotLiveCoach.checked;

    if (wantsCoach || wantsEval) {
      state.bot.thinking = true;
      const fenAfter = c.fen();
      let evalAfter;

      if (c.in_checkmate()) {
        const wWon = c.turn() === "b";
        evalAfter = { cp: wWon ? 10000 : -10000, mate: wWon ? 0 : -0, bestMove: null, pv: [] };
      } else {
        evalAfter = await Engine.analyze(fenAfter, { depth: 9, skill: 20 });
      }

      state.bot.currentEval = evalAfter;
      if (wantsEval) updateEvalBar(evalAfter.cp, evalAfter.mate, true);

      if (wantsCoach) {
        const prevEval = state.bot.lastEvalBeforePlayer || { cp: 0, mate: null, bestMove: null, pv: [] };
        const info = classifyMove(prevEval, evalAfter, state.bot.playerColor, playedUci, prevEval.bestMove);
        const explanation = explainMove({
          cls: info.cls,
          fenBefore,
          fenAfter,
          bestMove: prevEval.bestMove,
          evalBefore: prevEval,
          evalAfter,
          color: state.bot.playerColor,
          san: moveObj.san
        });

        state.squareBadge = { sq: to, cls: info.cls, text: info.badge };
        if (info.cls === "blunder" || info.cls === "mistake") {
          Sound.error();
          if (prevEval.bestMove) {
            state.arrows = [{ from: prevEval.bestMove.slice(0, 2), to: prevEval.bestMove.slice(2, 4), color: "green" }];
          }
        }
        setBotCoach(info.cls, info.symbol, `${info.label} — ${moveObj.san}`, explanation);
        renderBoard();
      }
      state.bot.thinking = false;
    }

    if (checkBotGameOver()) return;
    await makeBotMove();
  };

  const makeBotMove = async () => {
    const c = state.bot.chess;
    if (c.game_over()) return;

    state.bot.thinking = true;
    const depthBySkill = { 1: 2, 4: 4, 8: 7, 13: 10, 18: 13 };
    const botDepth = depthBySkill[state.bot.skill] || 5;

    // Pequena pausa natural para o jogador ver o próprio lance
    await new Promise((r) => setTimeout(r, 320));
    if (state.activeTab !== "bot" || state.bot.gameOver) {
      state.bot.thinking = false;
      return;
    }

    let uci = null;
    if (Engine.isReady()) {
      const res = await Engine.analyze(c.fen(), { depth: botDepth, skill: state.bot.skill });
      uci = res.bestMove;
    }

    // Fallback se motor ainda estiver carregando: lance aleatório legal
    let moveObj = null;
    if (uci && uci.length >= 4) {
      moveObj = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    }
    if (!moveObj) {
      const legal = c.moves({ verbose: true });
      if (legal.length) moveObj = c.move(legal[Math.floor(Math.random() * legal.length)]);
    }

    if (moveObj) {
      state.lastMove = { from: moveObj.from, to: moveObj.to };
      state.arrows = [];
      state.squareBadge = null;
      if (c.in_check()) Sound.check();
      else if (moveObj.captured) Sound.capture();
      else Sound.move();
    }

    renderBoard();

    if (!checkBotGameOver() && (DOM.optBotEval.checked || DOM.optBotLiveCoach.checked)) {
      // Pré-analisa a posição agora que é a vez do jogador!
      const preEval = await Engine.analyze(c.fen(), { depth: 9, skill: 20 });
      state.bot.lastEvalBeforePlayer = preEval;
      state.bot.currentEval = preEval;
      if (DOM.optBotEval.checked) updateEvalBar(preEval.cp, preEval.mate, true);
    }

    state.bot.thinking = false;
  };

  /* -----------------------------------------------------------------------
     11. Troca de Abas & Cabeçalhos de Jogadores
     ----------------------------------------------------------------------- */
  const updatePlayerBars = (topText, bottomText) => {
    DOM.topName.textContent = topText;
    DOM.bottomName.textContent = bottomText;
  };

  const switchTab = (tabName) => {
    if (state.activeTab === tabName) return;
    stopRefutationAnimation();
    clearSelection();
    state.arrows = [];
    state.hintSq = null;
    state.squareBadge = null;
    state.activeTab = tabName;

    DOM.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    Object.entries(DOM.tabPanels).forEach(([k, el]) => el.classList.toggle("active", k === tabName));

    if (tabName === "puzzles") {
      updateEvalBar(0, null, false);
      if (state.puzzles.current) {
        const turn = state.puzzles.chess.turn();
        state.flipped = turn === "b";
        updatePlayerBars(
          turn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)",
          turn === "w" ? "Você (Brancas)" : "Você (Pretas)"
        );
      } else {
        loadNextPuzzle(state.puzzles.category);
        return;
      }
    } else if (tabName === "review") {
      if (state.review.fens.length) {
        goToReviewIndex(state.review.index);
        return;
      }
      updateEvalBar(0, null, false);
      updatePlayerBars("Pretas", "Brancas");
    } else if (tabName === "bot") {
      state.flipped = state.bot.playerColor === "b";
      const diffText = DOM.botDifficulty.options[DOM.botDifficulty.selectedIndex].text;
      updatePlayerBars(`Bot • ${diffText}`, `Você (${state.bot.playerColor === "w" ? "Brancas" : "Pretas"})`);
      updateEvalBar(state.bot.currentEval.cp, state.bot.currentEval.mate, DOM.optBotEval.checked);
    }

    renderBoard();
  };

  /* -----------------------------------------------------------------------
     12. Eventos da Interface & Inicialização
     ----------------------------------------------------------------------- */
  const bindEvents = () => {
    // Navegação entre abas
    DOM.navBtns.forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Ações rápidas do tabuleiro
    DOM.btnFlip.addEventListener("click", () => {
      state.flipped = !state.flipped;
      if (state.activeTab === "review" && state.review.fens.length) {
        updatePlayerBars(
          state.flipped ? state.review.whiteName : state.review.blackName,
          state.flipped ? state.review.blackName : state.review.whiteName
        );
      }
      if (!DOM.evalWrap.classList.contains("hidden")) {
        const ev = state.activeTab === "bot"
          ? state.bot.currentEval
          : (state.review.index > 0 && state.review.moves[state.review.index - 1].evalAfter) || { cp: 0, mate: null };
        updateEvalBar(ev.cp, ev.mate, true);
      }
      renderBoard();
    });

    DOM.btnSound.addEventListener("click", () => {
      const on = Sound.toggle();
      DOM.btnSound.textContent = on ? "🔊" : "🔇";
    });

    // Atalhos de teclado na aba Revisar (setas esquerda/direita)
    window.addEventListener("keydown", (e) => {
      if (state.activeTab !== "review" || state.review.retryMode) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowLeft") goToReviewIndex(state.review.index - 1);
      if (e.key === "ArrowRight") goToReviewIndex(state.review.index + 1);
    });

    // --- Aba Puzzles ---
    DOM.puzzleCatBtns.forEach((btn) => {
      btn.addEventListener("click", () => loadNextPuzzle(btn.dataset.cat));
    });
    DOM.btnPuzzleHint.addEventListener("click", givePuzzleHint);
    DOM.btnPuzzleSolution.addEventListener("click", playPuzzleSolution);
    DOM.btnPuzzleRetry.addEventListener("click", () => {
      if (state.puzzles.current) loadNextPuzzle(state.puzzles.category, state.puzzles.current);
    });
    DOM.btnPuzzleNext.addEventListener("click", () => loadNextPuzzle(state.puzzles.category));

    // --- Aba Revisar ---
    DOM.btnFetchChesscom.addEventListener("click", fetchChessComGames);
    DOM.chesscomUser.addEventListener("keydown", (e) => {
      if (e.key === "Enter") fetchChessComGames();
    });
    DOM.btnLoadPgn.addEventListener("click", () => loadPgnIntoReview(DOM.pgnInput.value));
    DOM.btnLoadSample.addEventListener("click", () => {
      DOM.pgnInput.value = SAMPLE_PGN;
      loadPgnIntoReview(SAMPLE_PGN, "w");
    });
    DOM.btnToggleImport.addEventListener("click", () => {
      const hidden = DOM.importBox.classList.toggle("hidden");
      DOM.btnToggleImport.textContent = hidden ? "📥 Importar outra" : "✕ Fechar importação";
    });
    DOM.reviewPerspective.addEventListener("change", () => {
      state.review.perspective = DOM.reviewPerspective.value;
      state.flipped = state.review.perspective === "b";
      updateReviewSummary();
      goToReviewIndex(state.review.index);
    });
    DOM.btnStartAnalysis.addEventListener("click", runFullGameAnalysis);
    DOM.btnShowRefutation.addEventListener("click", playRefutation);
    DOM.btnSaveMistake.addEventListener("click", saveCurrentMistakeToNotebook);
    DOM.btnRetryBlunder.addEventListener("click", () => {
      if (state.review.index > 0) startRetryForMove(state.review.index - 1, false);
    });
    DOM.btnExitRetry.addEventListener("click", () => exitRetryMode(true));
    DOM.btnGuidedMistakes.addEventListener("click", () => {
      if (!state.review.guidedQueue.length) return;
      state.review.guidedPos = 0;
      startRetryForMove(state.review.guidedQueue[0], true);
    });

    DOM.btnMoveStart.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(0); });
    DOM.btnMovePrev.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.index - 1); });
    DOM.btnMoveNext.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.index + 1); });
    DOM.btnMoveEnd.addEventListener("click", () => { exitRetryMode(false); goToReviewIndex(state.review.fens.length - 1); });

    // --- Aba Bot ---
    DOM.btnBotNew.addEventListener("click", startNewBotGame);
    DOM.optBotEval.addEventListener("change", () => {
      if (state.activeTab === "bot") {
        updateEvalBar(state.bot.currentEval.cp, state.bot.currentEval.mate, DOM.optBotEval.checked);
      }
    });
    DOM.optBotHints.addEventListener("change", renderBoard);

    DOM.btnBotUndo.addEventListener("click", async () => {
      if (state.bot.thinking) return;
      state.bot.gameOver = false;
      const c = state.bot.chess;
      if (c.history().length === 0) return;
      c.undo();
      if (c.turn() !== state.bot.playerColor && c.history().length > 0) {
        c.undo();
      }
      clearSelection();
      state.lastMove = null;
      state.arrows = [];
      state.squareBadge = null;
      setBotCoach("info", "↩️", "Lance desfeito", "Tente uma continuação diferente!");
      renderBoard();

      if (DOM.optBotEval.checked || DOM.optBotLiveCoach.checked) {
        const pre = await Engine.analyze(c.fen(), { depth: 8, skill: 20 });
        state.bot.lastEvalBeforePlayer = pre;
        state.bot.currentEval = pre;
        if (DOM.optBotEval.checked) updateEvalBar(pre.cp, pre.mate, true);
      }
    });

    DOM.btnBotHint.addEventListener("click", async () => {
      if (state.bot.thinking || state.bot.gameOver || !Engine.isReady()) return;
      if (state.bot.chess.turn() !== state.bot.playerColor) return;
      setBotCoach("info", "💡", "Calculando dica...", "O Stockfish está procurando o melhor lance para você...");
      const res = await Engine.analyze(state.bot.chess.fen(), { depth: 10, skill: 20 });
      if (res.bestMove) {
        const from = res.bestMove.slice(0, 2);
        const to = res.bestMove.slice(2, 4);
        const san = uciToSan(state.bot.chess.fen(), res.bestMove);
        state.arrows = [{ from, to, color: "blue" }];
        setBotCoach("info", "💡", `Sugestão: ${san}`, `Tente mover de ${from.toUpperCase()} para ${to.toUpperCase()}.`);
        renderBoard();
      }
    });

    DOM.btnBotResign.addEventListener("click", () => {
      if (state.bot.gameOver) return;
      state.bot.gameOver = true;
      Sound.error();
      setBotCoach("blunder", "🏳️", "Você desistiu", "Clique em 'Revisar Partida' para analisar seus erros ou inicie uma nova!");
    });

    DOM.btnBotReview.addEventListener("click", () => {
      const pgn = state.bot.chess.pgn();
      if (!pgn || !state.bot.chess.history().length) {
        alert("Faça alguns lances antes de revisar a partida!");
        return;
      }
      const color = state.bot.playerColor;
      switchTab("review");
      loadPgnIntoReview(pgn, color);
      if (Engine.isReady()) runFullGameAnalysis();
    });
  };

  const boot = () => {
    if (store.chesscomUser) DOM.chesscomUser.value = store.chesscomUser;
    updatePuzzleStatsUI();
    setupBoardPointerEvents();
    bindEvents();
    loadNextPuzzle("tactics");
    Engine.init();
  };

  boot();
})();
