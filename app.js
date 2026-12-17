/* =========================================================================
   ChessCoach v2.2 — Caixinhas de Erros, Diagnóstico, Salvar Todos + Repetição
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
  const CAPTURED_GLYPHS = {
    w: { q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    b: { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
  };

  const BUCKET_TIPS = {
    abertura: {
      name: "Abertura",
      tip: "nos 10 primeiros lances, foque em desenvolver Cavalos e Bispos, fazer o roque cedo e conferir se nenhuma peça ficou sem defesa!"
    },
    mate: {
      name: "Mates Perdidos",
      tip: "sempre cheque primeiro todos os xeques disponíveis na posição — você já está criando ótimos ataques, falta só o golpe final!"
    },
    tatica: {
      name: "Peças Soltas / Táticas",
      tip: "antes de soltar cada peça, faça o teste de 2 segundos: 'o adversário pode capturar alguma peça minha de graça ou dar um garfo?'"
    },
    final: {
      name: "Finais de Jogo",
      tip: "quando sobram poucas peças, ative seu Rei para o centro do tabuleiro e cuide bem dos peões passados!"
    },
    meio_jogo: {
      name: "Meio-Jogo",
      tip: "procure ativar sua peça mais parada e observe o plano do adversário antes de lançar um ataque!"
    }
  };

  const SAMPLE_PGN = `[Event "Partida de Exemplo"]
[White "Você"]
[Black "Adversário"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d3 h6 7. Nxf7 Kxf7 8. Qf3+ Ke6 9. Nc3 Nd4 10. Bxd5+ Kd6 11. Qf7 Nxc2+ 12. Kd2 Nxa1 13. Nb5+ Kc5 14. Nxc7 Qg5+ 15. Kd1 Qg4+ 16. f3 Qxg2 17. Be3+ Kb4 18. a3+ Ka4 19. Qe8+ Bd7 20. Qxd7+ b5 21. Qxb5# 1-0`;

  const pieceImgUrl = (piece) =>
    `${PIECE_BASE}${piece.color}${piece.type.toUpperCase()}.svg`;

  // Sons leves via Web Audio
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
     2. Persistência Local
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
    bottomExtra: $("bottom-extra"),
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
    mistakesSubcatsWrap: $("mistakes-subcats"),
    mistakesSubcatBtns: document.querySelectorAll("#mistakes-subcats .chip"),
    subCounts: {
      all: $("sub-count-all"),
      abertura: $("sub-count-abertura"),
      mate: $("sub-count-mate"),
      tatica: $("sub-count-tatica"),
      final: $("sub-count-final"),
      meio_jogo: $("sub-count-meio_jogo")
    },
    mistakesDiagnosis: $("mistakes-diagnosis"),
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
    btnDeleteMistake: $("btn-delete-mistake"),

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
    optReviewOpponent: $("opt-review-opponent"),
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
    btnRevealBest: $("btn-reveal-best"),
    btnShowRefutation: $("btn-show-refutation"),
    btnSaveMistake: $("btn-save-mistake"),
    retryBanner: $("retry-banner"),
    retryBannerText: $("retry-banner-text"),
    btnExitRetry: $("btn-exit-retry"),
    btnGuidedMistakes: $("btn-guided-mistakes"),
    btnSaveAllMistakes: $("btn-save-all-mistakes"),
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
    optBotShowBest: $("opt-bot-show-best"),
    optBotHints: $("opt-bot-hints"),
    btnBotNew: $("btn-bot-new"),
    btnBotUndo: $("btn-bot-undo"),
    btnBotHint: $("btn-bot-hint"),
    btnBotResign: $("btn-bot-resign"),
    btnBotReview: $("btn-bot-review"),
    botLiveCard: $("bot-live-card"),
    botCoachBadge: $("bot-coach-badge"),
    botCoachTitle: $("bot-coach-title"),
    botCoachText: $("bot-coach-text"),
    botLiveActions: $("bot-live-actions"),
    btnBotRetryLast: $("btn-bot-retry-last")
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

    const setStatus = (stateName, text) => {
      const dot = DOM.engineStatus.querySelector(".dot");
      const label = DOM.engineStatus.querySelector(".engine-txt");
      dot.className = `dot ${stateName}`;
      label.textContent = text;
    };

    const init = async () => {
      setStatus("loading", "Iniciando motor...");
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
          if (movetime) worker.postMessage(`go movetime ${movetime}`);
          else worker.postMessage(`go depth ${depth}`);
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
     5. Funções Auxiliares de Avaliação, Material, Explicação e Categorias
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

    const fillPct = state.flipped ? 100 - whitePct : whitePct;
    DOM.evalFill.style.height = `${fillPct}%`;
    DOM.evalText.textContent = formatEvalText(cp, mate);

    const blackBetter = mate !== null ? mate < 0 : (cp || 0) < 0;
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
      const diffEnd = calcMaterial(sim, mv.color) - calcMaterial(sim, oppColor);
      if (diffStart - diffEnd >= 2) return true;
    }

    if (mv.bestMove && mv.bestMove.length >= 4) {
      const tmp = new Chess(mv.fenBefore);
      const bestObj = tmp.move({
        from: mv.bestMove.slice(0, 2),
        to: mv.bestMove.slice(2, 4),
        promotion: mv.bestMove[4] || "q"
      });
      if (bestObj && bestObj.captured) return true;
    }
    return false;
  };

  // Cria o registro de erro já classificado automaticamente na caixinha certa!
  const buildMistakeRecord = (mv) => {
    const id = `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`;
    const moveNum = Math.floor(mv.index / 2) + 1;
    const sign = mv.color === "w" ? 1 : -1;
    const who = mv.color === "w" ? "Brancas" : "Pretas";

    const hasMissedMate =
      mv.evalBefore && mv.evalBefore.mate !== null && mv.evalBefore.mate * sign > 0;
    const mateIn = hasMissedMate ? Math.abs(mv.evalBefore.mate) : null;

    const boardBefore = new Chess(mv.fenBefore);
    const totalMat = calcMaterial(boardBefore, "w") + calcMaterial(boardBefore, "b");
    const isTactic = detectHangingOrTactic(mv);

    let bucket = "meio_jogo";
    let theme = "🧠 Meio-Jogo";
    let seq = [mv.bestMove];

    if (hasMissedMate) {
      bucket = "mate";
      theme = mateIn <= 5 ? `💀 Mate em ${mateIn} perdido` : "💀 Mate perdido";

      // Tenta salvar a sequência completa do mate perdido (até Mate em 5)
      if (mv.evalBefore.pv && mv.evalBefore.pv.length >= 1 && mateIn <= 5) {
        const wantedLen = Math.min(mv.evalBefore.pv.length, mateIn * 2 - 1);
        const verify = new Chess(mv.fenBefore);
        const validSeq = [];
        for (let i = 0; i < wantedLen; i++) {
          const u = mv.evalBefore.pv[i];
          if (!u || u.length < 4) break;
          const ok = verify.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
          if (!ok) break;
          validSeq.push(u);
          if (verify.in_checkmate()) break;
        }
        if (validSeq.length >= 1 && validSeq.length % 2 === 1) {
          seq = validSeq;
        }
      }
    } else if (moveNum <= 10) {
      bucket = "abertura";
      theme = isTactic
        ? `📖 Abertura • Peça/Tática (L.${moveNum})`
        : `📖 Abertura (Lance ${moveNum})`;
    } else if (totalMat <= 26) {
      bucket = "final";
      theme = "👑 Final de Jogo";
    } else if (isTactic) {
      bucket = "tatica";
      theme = "⚔️ Peça Solta / Tática";
    }

    const whyShort = explainMove(mv, { revealBest: false, isReview: false });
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

  // Migra erros antigos já salvos no aparelho para terem bucket e hits
  const migrateStoredMistakes = () => {
    let changed = false;
    store.mistakes.forEach((m) => {
      if (!m.bucket) {
        try {
          const c = new Chess(m.fen);
          const totalMat = calcMaterial(c, "w") + calcMaterial(c, "b");
          const moveCount = parseInt((m.fen || "").split(" ")[5] || "15", 10);
          if (moveCount <= 10) m.bucket = "abertura";
          else if (totalMat <= 26) m.bucket = "final";
          else m.bucket = "meio_jogo";
        } catch {
          m.bucket = "meio_jogo";
        }
        changed = true;
      }
      if (typeof m.hits !== "number") {
        m.hits = 0;
        changed = true;
      }
    });
    if (changed) saveStore();
  };

  const updateMaterialDisplay = () => {
    if (state.activeTab === "puzzles") {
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

    const buildCapturedText = (capturerColor) => {
      const victim = capturerColor === "w" ? "b" : "w";
      let str = "";
      ["q", "r", "b", "n", "p"].forEach((t) => {
        const missing = Math.max(0, startCounts[t] - current[victim][t]);
        str += CAPTURED_GLYPHS[victim][t].repeat(missing);
      });
      return str;
    };

    const diffWhite = calcMaterial(chess, "w") - calcMaterial(chess, "b");
    const whiteText = `${buildCapturedText("w")}${diffWhite > 0 ? ` +${diffWhite}` : ""}`.trim();
    const blackText = `${buildCapturedText("b")}${diffWhite < 0 ? ` +${Math.abs(diffWhite)}` : ""}`.trim();

    DOM.topExtra.textContent = state.flipped ? whiteText : blackText;
    DOM.bottomExtra.textContent = state.flipped ? blackText : whiteText;
  };

  // Explica o lance sem dar spoiler quando revealBest === false
  const explainMove = (item, { revealBest = false, isReview = false } = {}) => {
    const { cls, fenBefore, fenAfter, bestMove, evalBefore, evalAfter, color, san } = item;
    const sign = color === "w" ? 1 : -1;
    const bestSan = revealBest ? uciToSan(fenBefore, bestMove) : "";

    if (cls === "best") {
      return `Excelente! ${san} foi a melhor jogada possível nessa posição.`;
    }
    if (cls === "good") {
      return `Bom lance (${san}). Mantém sua posição sólida.${revealBest && bestSan && bestSan !== san ? ` O motor preferia levemente ${bestSan}.` : ""}`;
    }

    const bestSuffix =
      revealBest && bestSan
        ? ` O melhor lance era ${bestSan}.`
        : isReview
          ? " Busque uma jogada melhor clicando em '🎯 Tentar Corrigir'!"
          : "";

    if (evalAfter.mate !== null && evalAfter.mate * sign < 0) {
      const m = Math.abs(evalAfter.mate);
      return `Cuidado! ${san} permite xeque-mate forçado em ${m} lance${m > 1 ? "s" : ""}.${bestSuffix}`;
    }

    if (evalBefore.mate !== null && evalBefore.mate * sign > 0 && !(evalAfter.mate !== null && evalAfter.mate * sign > 0)) {
      return `Você deixou passar uma chance de xeque-mate forçado!${bestSuffix}`;
    }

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
        return `Você deixou seu ${firstCapturedPiece} em ${capturedSquare} vulnerável e perde material na sequência!${bestSuffix}`;
      }
      if (lostMaterial >= 2) {
        return `Esse lance permite um golpe tático do adversário que faz você perder material.${bestSuffix}`;
      }
    }

    const tmpBefore = new Chess(fenBefore);
    if (bestMove && bestMove.length >= 4) {
      const bestObj = tmpBefore.move({
        from: bestMove.slice(0, 2),
        to: bestMove.slice(2, 4),
        promotion: bestMove[4] || "q"
      });
      if (bestObj && bestObj.captured) {
        const capName = PIECE_NAMES_PT[bestObj.captured];
        if (revealBest && bestSan) {
          return `Você deixou passar a chance de capturar o ${capName} adversário com ${bestSan}!`;
        }
        return `Você deixou passar uma ótima chance tática de ganhar material!${bestSuffix}`;
      }
    }

    if (cls === "blunder") {
      return `Gafe importante com ${san}: sua posição piorou bastante.${bestSuffix}`;
    }
    if (cls === "mistake") {
      return `Erro com ${san}: essa jogada entregou vantagem ao adversário.${bestSuffix}`;
    }
    return `Imprecisão com ${san}: havia uma continuação mais firme.${bestSuffix}`;
  };

  /* -----------------------------------------------------------------------
     6. Estado Global do Aplicativo
     ----------------------------------------------------------------------- */
  const state = {
    activeTab: "puzzles",
    flipped: false,
    selectedSq: null,
    legalTargets: [],
    lastMove: null,
    hintSq: null,
    arrows: [],
    squareBadge: null,

    drag: {
      active: false,
      pointerId: null,
      fromSq: null,
      piece: null,
      startX: 0,
      startY: 0,
      moved: false
    },

    puzzles: {
      category: "tactics",
      mistakeSubcat: "all",
      current: null,
      chess: new Chess(),
      step: 0,
      hintLevel: 0,
      failedOnce: false,
      locked: false,
      solvedCurrent: false
    },

    review: {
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

    bot: {
      chess: new Chess(),
      playerColor: "w",
      skill: 4,
      thinking: false,
      gameOver: false,
      moveToken: 0,
      lastPlayerMoveInfo: null,
      lastEvalBeforePlayer: { cp: 20, mate: null, bestMove: null, pv: [] },
      currentEval: { cp: 20, mate: null, bestMove: null, pv: [] }
    }
  };

  /* -----------------------------------------------------------------------
     7. Renderização do Tabuleiro + Arrastar e Soltar (Pointer Events)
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

        if (showDots && state.legalTargets.includes(sqName)) {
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
        // Ignora se não suportado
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
     8. ABA 1: ACADEMIA DE EXERCÍCIOS + CAIXINHAS DE MEUS ERROS & DIAGNÓSTICO
     ----------------------------------------------------------------------- */
  const updateMistakesSubcatsUI = () => {
    const counts = { all: store.mistakes.length, abertura: 0, mate: 0, tatica: 0, final: 0, meio_jogo: 0 };
    store.mistakes.forEach((m) => {
      if (counts[m.bucket] !== undefined) counts[m.bucket]++;
      else counts.meio_jogo++;
    });

    Object.entries(counts).forEach(([k, val]) => {
      if (DOM.subCounts[k]) DOM.subCounts[k].textContent = val;
    });

    const inMistakes = state.puzzles.category === "mistakes";
    DOM.mistakesSubcatsWrap.classList.toggle("hidden", !inMistakes);
    DOM.mistakesSubcatBtns.forEach((b) =>
      b.classList.toggle("active", b.dataset.subcat === state.puzzles.mistakeSubcat)
    );

    // Diagnóstico automático do Treinador
    if (inMistakes && store.mistakes.length > 0) {
      const ranked = ["abertura", "tatica", "mate", "final", "meio_jogo"]
        .map((k) => ({ key: k, count: counts[k] }))
        .sort((a, b) => b.count - a.count);

      const top = ranked[0];
      if (top && top.count > 0) {
        const info = BUCKET_TIPS[top.key];
        DOM.mistakesDiagnosis.textContent = `📊 Seu maior ponto de melhoria: ${info.name} (${top.count} erro${top.count > 1 ? "s" : ""}). Dica: ${info.tip}`;
        DOM.mistakesDiagnosis.classList.remove("hidden");
      } else {
        DOM.mistakesDiagnosis.classList.add("hidden");
      }
    } else {
      DOM.mistakesDiagnosis.classList.add("hidden");
    }
  };

  const getPuzzlesForCategory = (cat) => {
    if (cat === "mistakes") {
      const sub = state.puzzles.mistakeSubcat;
      const filtered = sub === "all"
        ? [...store.mistakes]
        : store.mistakes.filter((m) => (m.bucket || "meio_jogo") === sub);
      // Repetição inteligente: mostra primeiro os que você acertou menos vezes!
      return filtered.sort((a, b) => (a.hits || 0) - (b.hits || 0));
    }
    const all = Array.isArray(window.CHESS_PUZZLES) ? window.CHESS_PUZZLES : [];
    if (cat === "mixed") return [...all];
    return all.filter((p) => p.category === cat).sort((a, b) => a.rating - b.rating);
  };

  const updatePuzzleStatsUI = () => {
    DOM.puzzleRating.textContent = store.rating;
    DOM.puzzleStreak.textContent = store.streak;
    DOM.mistakesCount.textContent = store.mistakes.length;
    updateMistakesSubcatsUI();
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
    updateMistakesSubcatsUI();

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
      DOM.btnDeleteMistake.classList.add("hidden");

      if (cat === "mistakes") {
        const subName =
          state.puzzles.mistakeSubcat === "all"
            ? "Caderno de Erros"
            : BUCKET_TIPS[state.puzzles.mistakeSubcat]?.name || "Caixinha";
        DOM.puzzleThemeBadge.textContent = subName;
        DOM.puzzleDiffLabel.textContent = "0 salvos";
        DOM.puzzleTitle.textContent =
          state.puzzles.mistakeSubcat === "all"
            ? "Nenhum erro salvo ainda"
            : `Nenhum erro salvo em ${subName}`;
        DOM.puzzleDesc.textContent =
          "Analise uma partida na aba 'Revisar' e clique em '📌 Salvar Todos os Meus Erros' para encher suas caixinhas automaticamente!";
      } else {
        DOM.puzzleThemeBadge.textContent = "Aviso";
        DOM.puzzleDiffLabel.textContent = "puzzles.js";
        DOM.puzzleTitle.textContent = "Exercícios não carregados";
        DOM.puzzleDesc.textContent =
          "Confira no seu GitHub se o arquivo puzzles.js está salvo com esse nome exato (tudo minúsculo) na mesma pasta do index.html.";
      }

      setPuzzleFeedback(null, "");
      updatePlayerBars("Adversário", "Você");
      renderBoard();
      return;
    }

    let chosen = forceSpecific;
    if (!chosen) {
      if (cat === "mistakes") {
        // Prioriza os menos acertados, mas sem repetir exatamente o atual se houver outros
        const others = list.filter((p) => !state.puzzles.current || p.id !== state.puzzles.current.id);
        chosen = others.length ? others[0] : list[0];
      } else if (cat === "mixed") {
        const pool = list.filter((p) => !state.puzzles.current || p.id !== state.puzzles.current.id);
        chosen = pool[Math.floor(Math.random() * pool.length)] || list[0];
      } else {
        const unsolved = list.filter((p) => !store.solvedIds.includes(p.id));
        if (unsolved.length) {
          chosen = unsolved[0];
        } else {
          const others = list.filter((p) => !state.puzzles.current || p.id !== state.puzzles.current.id);
          chosen = others.length ? others[Math.floor(Math.random() * others.length)] : list[0];
        }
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
    const sideLabel = playerTurn === "w" ? "Brancas jogam" : "Pretas jogam";

    if (cat === "mixed") {
      DOM.puzzleThemeBadge.textContent = "🎲 Desafio Misto";
      DOM.puzzleDiffLabel.textContent = `Nível ${chosen.rating}`;
      DOM.puzzleTitle.textContent = `${sideLabel} • Encontre o melhor lance!`;
      DOM.puzzleDesc.textContent = "Pode ser uma tática ou uma sequência de xeque-mate. Analise com calma!";
      DOM.btnDeleteMistake.classList.add("hidden");
    } else if (cat === "mistakes") {
      DOM.puzzleThemeBadge.textContent = chosen.theme || "Meu Erro";
      DOM.puzzleDiffLabel.textContent = `Acertado ${chosen.hits || 0}x`;
      DOM.puzzleTitle.textContent = chosen.title;
      DOM.puzzleDesc.textContent = `${chosen.desc} (${totalPlayerMoves} lance${totalPlayerMoves > 1 ? "s" : ""})`;
      DOM.btnDeleteMistake.classList.remove("hidden");
    } else {
      DOM.puzzleThemeBadge.textContent = chosen.theme || "Exercício";
      DOM.puzzleDiffLabel.textContent = `Nível ${chosen.rating}`;
      DOM.puzzleTitle.textContent = chosen.title;
      DOM.puzzleDesc.textContent = `${chosen.desc} (${totalPlayerMoves} lance${totalPlayerMoves > 1 ? "s" : ""})`;
      DOM.btnDeleteMistake.classList.add("hidden");
    }

    setPuzzleFeedback(null, "");
    if (cat === "mistakes") {
      DOM.puzzleProgressNote.textContent = `${list.length} erro(s) nesta caixinha — você pode refazer quantas vezes quiser!`;
    } else {
      const solvedInCat = list.filter((p) => store.solvedIds.includes(p.id)).length;
      DOM.puzzleProgressNote.textContent = `Resolvidos nesta categoria: ${solvedInCat} de ${list.length}`;
    }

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

    const testChess = new Chess(state.puzzles.chess.fen());
    const moveObj = testChess.move({ from, to, promotion });
    if (!moveObj) return;

    const isLastPlayerMove = state.puzzles.step >= pz.moves.length - 1;
    const isMatePuzzle = (pz.category && pz.category.startsWith("mate")) || pz.isMateMissed;
    const isCorrect =
      playedUci === expectedUci ||
      (playedUci.slice(0, 4) === expectedUci.slice(0, 4) && (!expectedUci[4] || playedUci[4] === expectedUci[4])) ||
      (isLastPlayerMove && isMatePuzzle && testChess.in_checkmate());

    if (!isCorrect) {
      state.puzzles.failedOnce = true;
      store.streak = 0;
      store.rating = Math.max(400, store.rating - 10);
      saveStore();
      updatePuzzleStatsUI();
      Sound.error();
      setPuzzleFeedback("error", "❌ Não é esse o melhor lance. Tente novamente ou clique em Dica!");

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
      }, 650);
      return;
    }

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

    if (state.puzzles.step >= pz.moves.length || state.puzzles.chess.in_checkmate()) {
      state.puzzles.solvedCurrent = true;
      Sound.success();
      if (!state.puzzles.failedOnce) {
        store.streak += 1;
        store.rating += 15;
      }

      if (state.puzzles.category === "mistakes") {
        // Incrementa contador de acertos para repetição espaçada infinita!
        pz.hits = (pz.hits || 0) + 1;
        DOM.puzzleDiffLabel.textContent = `Acertado ${pz.hits}x`;
      } else if (!store.solvedIds.includes(pz.id)) {
        store.solvedIds.push(pz.id);
      }

      saveStore();
      updatePuzzleStatsUI();
      const extraInfo = state.puzzles.category === "mixed" ? ` (Tema: ${pz.theme})` : "";
      setPuzzleFeedback("success", `🎉 Perfeito! Exercício concluído!${extraInfo} Clique em 'Próximo'.`);

      if (state.puzzles.category !== "mistakes") {
        const list = getPuzzlesForCategory(state.puzzles.category);
        const solvedInCat = list.filter((p) => store.solvedIds.includes(p.id)).length;
        DOM.puzzleProgressNote.textContent = `Resolvidos nesta categoria: ${solvedInCat} de ${list.length}`;
      }
      return;
    }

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
    }, 550);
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
    setPuzzleFeedback("info", "👁️ Mostrando a sequência correta com calma...");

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
      setTimeout(playNextStep, 950);
    };

    playNextStep();
  };

  const deleteCurrentMistake = () => {
    const pz = state.puzzles.current;
    if (!pz || state.puzzles.category !== "mistakes") return;
    store.mistakes = store.mistakes.filter((m) => m.id !== pz.id);
    saveStore();
    updatePuzzleStatsUI();
    loadNextPuzzle("mistakes");
  };

  /* -----------------------------------------------------------------------
     9. ABA 2: REVISAR PARTIDA (SALVAR TODOS OS ERROS + SEM SPOILER)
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
    state.review.inGuidedMode = false;

    const parser = new Chess();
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

    let detectedPerspective = forcedPerspective;
    if (!detectedPerspective && store.chesscomUser) {
      const u = store.chesscomUser.toLowerCase();
      if ((header.Black || "").toLowerCase() === u) detectedPerspective = "b";
      else if ((header.White || "").toLowerCase() === u) detectedPerspective = "w";
    }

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
        revealed: false,
        fixed: false
      };
    });

    state.review.moves = moves;
    state.review.fens = fens;
    state.review.index = 0;
    state.review.analyzed = false;
    state.review.analyzing = false;

    if (detectedPerspective) {
      state.review.perspective = detectedPerspective;
      DOM.reviewPerspective.value = detectedPerspective;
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
    DOM.btnSaveAllMistakes.classList.add("hidden");
    DOM.coachActions.classList.add("hidden");
    DOM.retryBanner.classList.add("hidden");

    renderMoveList();
    goToReviewIndex(0);
  };

  const shouldShowMoveReview = (mv) => {
    if (!mv) return false;
    if (mv.color === state.review.perspective) return true;
    return DOM.optReviewOpponent.checked;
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

        let tagHtml = "";
        if (state.review.analyzed && mv.cls && shouldShowMoveReview(mv)) {
          if (mv.fixed) {
            tagHtml = `<span class="move-tag best" title="Erro já corrigido">✅</span>`;
          } else {
            tagHtml = `<span class="move-tag ${mv.cls}">${mv.badge}</span>`;
          }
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

  const refreshGuidedButton = () => {
    if (!state.review.analyzed) {
      DOM.btnGuidedMistakes.classList.add("hidden");
      DOM.btnSaveAllMistakes.classList.add("hidden");
      return;
    }
    const pColor = state.review.perspective;
    const allBad = state.review.moves.filter(
      (m) => m.color === pColor && (m.cls === "mistake" || m.cls === "blunder") && m.bestMove
    );
    const remaining = allBad.filter((m) => !m.fixed).map((m) => m.index);
    state.review.guidedQueue = remaining;

    if (allBad.length === 0) {
      DOM.btnGuidedMistakes.classList.add("hidden");
      DOM.btnSaveAllMistakes.classList.add("hidden");
      return;
    }

    DOM.btnGuidedMistakes.classList.remove("hidden");
    if (remaining.length > 0) {
      DOM.btnGuidedMistakes.disabled = false;
      DOM.btnGuidedMistakes.className = "btn btn-accent full-width";
      DOM.btnGuidedMistakes.textContent = `🎯 Modo Corrigir Minhas Gafes (${remaining.length})`;
    } else {
      DOM.btnGuidedMistakes.disabled = true;
      DOM.btnGuidedMistakes.className = "btn btn-primary full-width";
      DOM.btnGuidedMistakes.textContent = "🏆 Todas as gafes desta partida foram corrigidas!";
    }

    // Botão 1 clique para salvar todos os erros da partida nas caixinhas!
    DOM.btnSaveAllMistakes.classList.remove("hidden");
    DOM.btnSaveAllMistakes.disabled = false;
    DOM.btnSaveAllMistakes.textContent = `📌 Salvar Todos os Meus Erros (${allBad.length}) nas Caixinhas`;
  };

  const saveAllMistakesFromGame = () => {
    if (!state.review.analyzed) return;
    const pColor = state.review.perspective;
    const allBad = state.review.moves.filter(
      (m) => m.color === pColor && (m.cls === "mistake" || m.cls === "blunder") && m.bestMove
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
      updatePuzzleStatsUI();
      Sound.success();
      DOM.btnSaveAllMistakes.textContent = `✅ ${added} erro(s) salvos e organizados nas caixinhas!`;
      DOM.btnSaveAllMistakes.disabled = true;
    } else {
      DOM.btnSaveAllMistakes.textContent = "✅ Todos os erros desta partida já estão salvos!";
      DOM.btnSaveAllMistakes.disabled = true;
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
      updateEvalBar(20, null, state.review.analyzed);
      setCoachCard(
        "info",
        "ℹ️",
        "Posição Inicial",
        state.review.analyzed
          ? "Use as setas abaixo ou clique nos seus lances para revisar a partida."
          : "Confira se 'Você jogou de' está na sua cor e clique em 'Analisar Partida'."
      );
      DOM.coachActions.classList.add("hidden");
    } else {
      const mv = state.review.moves[safeIdx - 1];
      state.lastMove = { from: mv.from, to: mv.to };

      if (state.review.analyzed && mv.evalAfter) {
        updateEvalBar(mv.evalAfter.cp, mv.evalAfter.mate, true);

        if (!shouldShowMoveReview(mv)) {
          setCoachCard(
            "info",
            "♟️",
            `Adversário jogou ${mv.san}`,
            "Focando apenas nos seus lances. (Ligue 'Mostrar também erros do adversário' acima se quiser analisar os lances dele.)"
          );
          DOM.coachActions.classList.add("hidden");
        } else {
          const isError = mv.cls === "inaccuracy" || mv.cls === "mistake" || mv.cls === "blunder";
          state.squareBadge = mv.fixed
            ? { sq: mv.to, cls: "best", text: "✅" }
            : { sq: mv.to, cls: mv.cls, text: mv.badge };

          const showBest = !isError || mv.revealed || mv.fixed;
          if (isError && showBest && mv.bestMove) {
            state.arrows = [{ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), color: "green" }];
          }

          const who = mv.color === state.review.perspective ? "Você" : "Adversário";
          const titleSuffix = mv.fixed ? " • Corrigido ✅" : "";
          const explanation = explainMove(mv, { revealBest: showBest, isReview: true });
          setCoachCard(
            mv.fixed ? "best" : mv.cls,
            mv.fixed ? "✅" : mv.symbol,
            `${mv.label} — ${mv.san} (${who})${titleSuffix}`,
            explanation
          );

          DOM.coachActions.classList.toggle("hidden", !isError);
          if (isError) {
            DOM.btnRevealBest.classList.toggle("hidden", showBest);
            DOM.btnRetryBlunder.textContent = mv.fixed ? "🔄 Treinar de Novo" : "🎯 Tentar Corrigir";
          }
        }
      } else {
        updateEvalBar(0, null, false);
        setCoachCard("info", "♟️", `Lance ${Math.ceil(safeIdx / 2)}: ${mv.san}`, "Clique em 'Analisar Partida' para ver a avaliação.");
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
      mv.revealed = false;
      mv.fixed = false;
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

    myMoves.forEach((m) => {
      if (m.cls === "best") best++;
      else if (m.cls === "inaccuracy") inacc++;
      else if (m.cls === "mistake") mistake++;
      else if (m.cls === "blunder") blunder++;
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

    refreshGuidedButton();
  };

  const playRefutation = () => {
    if (state.review.index === 0 || !state.review.analyzed) return;
    stopRefutationAnimation();
    exitRetryMode(false);

    const mv = state.review.moves[state.review.index - 1];
    const pv = mv.evalAfter && mv.evalAfter.pv ? mv.evalAfter.pv.slice(0, 5) : [];
    if (!pv.length) {
      setCoachCard("info", "ℹ️", "Sem sequência de punição", "O motor não encontrou um golpe tático imediato além da perda posicional.");
      return;
    }

    state.review.showingRefutation = true;
    state.review.chess = new Chess(mv.fenAfter);
    let step = 0;

    setCoachCard("blunder", "⚔️", "Assistindo à consequência...", "Observe com calma no tabuleiro como o adversário pune esse erro!");

    const runStep = () => {
      if (!state.review.showingRefutation || state.activeTab !== "review") return;
      if (step >= pv.length) {
        state.review.refutationTimer = setTimeout(() => {
          goToReviewIndex(state.review.index);
        }, 2400);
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
      state.review.refutationTimer = setTimeout(runStep, 1300);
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
      ? `Faltam ${state.review.guidedQueue.length} erro(s) para corrigir: ache um lance melhor!`
      : "Encontre no tabuleiro uma jogada melhor!";

    const whyBad = explainMove(mv, { revealBest: false, isReview: false });
    setCoachCard(
      mv.cls,
      "🎯",
      `Sua vez! Você jogou ${mv.san} (${mv.label})`,
      `${whyBad} Arraste ou toque nas peças para tentar encontrar uma jogada melhor!`
    );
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
      const res = await Engine.analyze(state.review.retryChess.fen(), { depth: 9, skill: 20 });
      const check = classifyMove(mv.evalBefore, res, mv.color, playedUci, mv.bestMove);
      accepted = check.cls === "best" || check.cls === "good";
    }

    if (accepted) {
      Sound.success();
      mv.fixed = true;
      mv.revealed = true;
      state.squareBadge = { sq: to, cls: "best", text: "⭐" };
      renderMoveList();
      refreshGuidedButton();
      renderBoard();

      const msg =
        playedUci === mv.bestMove
          ? `🎉 Excelente! ${moveObj.san} era exatamente o melhor lance da posição!`
          : `✅ Muito bem! ${moveObj.san} resolve o problema e mantém sua posição firme (o Stockfish também gostava de ${bestSan}).`;

      setCoachCard("best", "🎉", "Erro corrigido!", msg);

      if (state.review.inGuidedMode) {
        if (state.review.guidedQueue.length > 0) {
          DOM.retryBannerText.textContent = `Acertou! Indo para o próximo erro (${state.review.guidedQueue.length} restante(s))...`;
          setTimeout(() => {
            if (state.review.retryMode && state.review.guidedQueue.length > 0) {
              startRetryForMove(state.review.guidedQueue[0], true);
            }
          }, 1900);
        } else {
          DOM.retryBannerText.textContent = "🏆 Parabéns! Todas as gafes foram corrigidas!";
          setTimeout(() => {
            if (state.review.retryMode) exitRetryMode(true);
          }, 2300);
        }
      } else {
        DOM.retryBannerText.textContent = "Acertou! Clique em Sair para continuar revisando.";
      }
    } else {
      Sound.error();
      state.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      renderBoard();
      DOM.retryBannerText.textContent = `❌ ${moveObj.san} ainda deixa você em desvantagem. Tente outro lance!`;

      setTimeout(() => {
        if (!state.review.retryMode || !state.review.retryChess) return;
        state.review.retryChess.undo();
        state.lastMove = null;
        state.squareBadge = null;
        renderBoard();
      }, 900);
    }
  };

  const saveCurrentMistakeToNotebook = () => {
    if (state.review.index === 0 || !state.review.analyzed) return;
    const mv = state.review.moves[state.review.index - 1];
    if (!mv || !mv.bestMove) return;

    const rec = buildMistakeRecord(mv);
    if (store.mistakes.some((m) => m.id === rec.id)) {
      alert("Esse erro já está salvo no seu Caderno de Erros!");
      return;
    }

    store.mistakes.unshift(rec);
    saveStore();
    updatePuzzleStatsUI();
    Sound.success();
    const boxName = BUCKET_TIPS[rec.bucket]?.name || "Meus Erros";
    DOM.btnSaveMistake.textContent = `✅ Salvo (${boxName})!`;
    setTimeout(() => {
      DOM.btnSaveMistake.textContent = "📌 Salvar Erro";
    }, 1800);
  };

  /* -----------------------------------------------------------------------
     10. ABA 3: JOGAR CONTRA O BOT (RITMO CALMO 1.8s + SELO MANTIDO NA PEÇA)
     ----------------------------------------------------------------------- */
  const setBotCoach = (cls, badge, title, text, showRetryBtn = false) => {
    DOM.botLiveCard.className = `card coach-card ${cls || ""}`;
    DOM.botCoachBadge.textContent = badge;
    DOM.botCoachTitle.textContent = title;
    DOM.botCoachText.textContent = text;
    DOM.botLiveActions.classList.toggle("hidden", !showRetryBtn);
  };

  const refreshBotLastMoveFeedback = () => {
    const info = state.bot.lastPlayerMoveInfo;
    if (!info || !DOM.optBotLiveCoach.checked) return;

    const showBest = DOM.optBotShowBest.checked;
    const isErr = info.cls === "inaccuracy" || info.cls === "mistake" || info.cls === "blunder";
    const explanation = explainMove(info.item, { revealBest: showBest, isReview: false });

    state.arrows =
      showBest && isErr && info.item.bestMove
        ? [{ from: info.item.bestMove.slice(0, 2), to: info.item.bestMove.slice(2, 4), color: "green" }]
        : [];

    setBotCoach(
      info.cls,
      info.symbol,
      `${info.label} — ${info.item.san}`,
      explanation,
      info.cls === "mistake" || info.cls === "blunder"
    );
    renderBoard();
  };

  const startNewBotGame = async () => {
    state.bot.moveToken++;
    const myToken = state.bot.moveToken;
    Engine.stopNow();
    state.bot.chess = new Chess();
    state.bot.thinking = false;
    state.bot.gameOver = false;
    state.bot.lastPlayerMoveInfo = null;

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
      await makeBotMove(myToken);
    } else if (DOM.optBotLiveCoach.checked || DOM.optBotEval.checked) {
      const pre = await Engine.analyze(state.bot.chess.fen(), { depth: 8, skill: 20 });
      if (myToken === state.bot.moveToken) {
        state.bot.lastEvalBeforePlayer = pre;
      }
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

    setBotCoach(c.in_checkmate() && c.turn() !== state.bot.playerColor ? "best" : "info", "🏁", title, text, false);
    return true;
  };

  const handleBotPlayerMove = async (from, to, promotion) => {
    const c = state.bot.chess;
    const fenBefore = c.fen();
    const moveObj = c.move({ from, to, promotion });
    if (!moveObj) return;

    state.bot.moveToken++;
    const myToken = state.bot.moveToken;

    const playedUci = `${from}${to}${promotion || ""}`;
    state.lastMove = { from, to };
    state.arrows = [];
    state.hintSq = null;
    state.squareBadge = null;
    state.bot.lastPlayerMoveInfo = null;
    DOM.botLiveActions.classList.add("hidden");

    if (c.in_check()) Sound.check();
    else if (moveObj.captured) Sound.capture();
    else Sound.move();

    renderBoard();

    const wantsEval = DOM.optBotEval.checked;
    const wantsCoach = DOM.optBotLiveCoach.checked;
    const wantsBest = DOM.optBotShowBest.checked;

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

      if (myToken !== state.bot.moveToken) return;

      state.bot.currentEval = evalAfter;
      if (wantsEval) updateEvalBar(evalAfter.cp, evalAfter.mate, true);

      if (wantsCoach) {
        const prevEval = state.bot.lastEvalBeforePlayer || { cp: 0, mate: null, bestMove: null, pv: [] };
        const info = classifyMove(prevEval, evalAfter, state.bot.playerColor, playedUci, prevEval.bestMove);
        const item = {
          cls: info.cls,
          fenBefore,
          fenAfter,
          bestMove: prevEval.bestMove,
          evalBefore: prevEval,
          evalAfter,
          color: state.bot.playerColor,
          san: moveObj.san
        };

        state.bot.lastPlayerMoveInfo = { ...info, to, item };
        state.squareBadge = { sq: to, cls: info.cls, text: info.badge };

        const isErr = info.cls === "inaccuracy" || info.cls === "mistake" || info.cls === "blunder";
        if (info.cls === "blunder" || info.cls === "mistake") {
          Sound.error();
        }
        if (wantsBest && isErr && prevEval.bestMove) {
          state.arrows = [{ from: prevEval.bestMove.slice(0, 2), to: prevEval.bestMove.slice(2, 4), color: "green" }];
        }

        const explanation = explainMove(item, { revealBest: wantsBest, isReview: false });
        setBotCoach(
          info.cls,
          info.symbol,
          `${info.label} — ${moveObj.san}`,
          explanation,
          info.cls === "mistake" || info.cls === "blunder"
        );
        renderBoard();
      }
      state.bot.thinking = false;
    }

    if (checkBotGameOver()) return;
    await makeBotMove(myToken);
  };

  const makeBotMove = async (myToken) => {
    const c = state.bot.chess;
    if (c.game_over()) return;

    state.bot.thinking = true;
    const depthBySkill = { 1: 2, 4: 4, 8: 7, 13: 10, 18: 13 };
    const botDepth = depthBySkill[state.bot.skill] || 5;

    const pauseMs = DOM.optBotLiveCoach.checked ? 1800 : 850;
    await new Promise((r) => setTimeout(r, pauseMs));

    if (myToken !== state.bot.moveToken || state.activeTab !== "bot" || state.bot.gameOver) {
      state.bot.thinking = false;
      return;
    }

    let uci = null;
    if (Engine.isReady()) {
      const res = await Engine.analyze(c.fen(), { depth: botDepth, skill: state.bot.skill });
      if (myToken !== state.bot.moveToken) {
        state.bot.thinking = false;
        return;
      }
      uci = res.bestMove;
    }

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
      if (c.in_check()) Sound.check();
      else if (moveObj.captured) Sound.capture();
      else Sound.move();
    }

    renderBoard();

    if (!checkBotGameOver() && (DOM.optBotEval.checked || DOM.optBotLiveCoach.checked)) {
      const preEval = await Engine.analyze(c.fen(), { depth: 9, skill: 20 });
      if (myToken === state.bot.moveToken) {
        state.bot.lastEvalBeforePlayer = preEval;
        state.bot.currentEval = preEval;
        if (DOM.optBotEval.checked) updateEvalBar(preEval.cp, preEval.mate, true);
      }
    }

    if (myToken === state.bot.moveToken) {
      state.bot.thinking = false;
    }
  };

  const undoBotTurn = async () => {
    state.bot.moveToken++;
    const myToken = state.bot.moveToken;
    Engine.stopNow();
    state.bot.thinking = false;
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
    state.bot.lastPlayerMoveInfo = null;
    setBotCoach("info", "↩️", "Lance desfeito", "Sua vez! Tente uma continuação diferente.", false);
    renderBoard();

    if (DOM.optBotEval.checked || DOM.optBotLiveCoach.checked) {
      const pre = await Engine.analyze(c.fen(), { depth: 8, skill: 20 });
      if (myToken === state.bot.moveToken) {
        state.bot.lastEvalBeforePlayer = pre;
        state.bot.currentEval = pre;
        if (DOM.optBotEval.checked) updateEvalBar(pre.cp, pre.mate, true);
      }
    }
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
      updateMistakesSubcatsUI();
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
      if (state.bot.lastPlayerMoveInfo && DOM.optBotLiveCoach.checked) {
        const info = state.bot.lastPlayerMoveInfo;
        state.squareBadge = { sq: info.to, cls: info.cls, text: info.badge };
      }
    }

    renderBoard();
  };

  /* -----------------------------------------------------------------------
     12. Eventos da Interface & Inicialização
     ----------------------------------------------------------------------- */
  const bindEvents = () => {
    DOM.navBtns.forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    DOM.btnFlip.addEventListener("click", () => {
      state.flipped = !state.flipped;
      if (state.activeTab === "review" && state.review.fens.length) {
        updatePlayerBars(
          state.flipped ? state.review.whiteName : state.review.blackName,
          state.flipped ? state.review.blackName : state.review.whiteName
        );
      }
      if (!DOM.evalWrap.classList.contains("hidden")) {
        const ev =
          state.activeTab === "bot"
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
    DOM.mistakesSubcatBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.puzzles.mistakeSubcat = btn.dataset.subcat;
        loadNextPuzzle("mistakes");
      });
    });
    DOM.btnPuzzleHint.addEventListener("click", givePuzzleHint);
    DOM.btnPuzzleSolution.addEventListener("click", playPuzzleSolution);
    DOM.btnPuzzleRetry.addEventListener("click", () => {
      if (state.puzzles.current) loadNextPuzzle(state.puzzles.category, state.puzzles.current);
    });
    DOM.btnPuzzleNext.addEventListener("click", () => loadNextPuzzle(state.puzzles.category));
    DOM.btnDeleteMistake.addEventListener("click", deleteCurrentMistake);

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
      renderMoveList();
      updateReviewSummary();
      goToReviewIndex(state.review.index);
    });
    DOM.optReviewOpponent.addEventListener("change", () => {
      renderMoveList();
      goToReviewIndex(state.review.index);
    });
    DOM.btnStartAnalysis.addEventListener("click", runFullGameAnalysis);
    DOM.btnShowRefutation.addEventListener("click", playRefutation);
    DOM.btnSaveMistake.addEventListener("click", saveCurrentMistakeToNotebook);
    DOM.btnSaveAllMistakes.addEventListener("click", saveAllMistakesFromGame);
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
      if (!state.review.guidedQueue.length) return;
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
    DOM.optBotShowBest.addEventListener("change", refreshBotLastMoveFeedback);
    DOM.optBotLiveCoach.addEventListener("change", () => {
      if (!DOM.optBotLiveCoach.checked) {
        state.squareBadge = null;
        state.arrows = [];
        setBotCoach("info", "🤖", "Avaliador ao vivo pausado", "Você está jogando sem avisos em tempo real. Pode revisar a partida toda no final!");
        renderBoard();
      } else {
        refreshBotLastMoveFeedback();
      }
    });
    DOM.optBotHints.addEventListener("change", renderBoard);

    DOM.btnBotUndo.addEventListener("click", undoBotTurn);
    DOM.btnBotRetryLast.addEventListener("click", undoBotTurn);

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
      state.bot.moveToken++;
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
    migrateStoredMistakes();
    if (store.chesscomUser) DOM.chesscomUser.value = store.chesscomUser;
    updatePuzzleStatsUI();
    setupBoardPointerEvents();
    bindEvents();
    loadNextPuzzle("tactics");
    Engine.init();
  };

  boot();
})();
