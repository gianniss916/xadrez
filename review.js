/* =========================================================================
   ChessCoach v3.1 — REVIEW (Boletim, Gráfico, Miss, Ver Ideia e Explorar)
   ========================================================================= */

(() => {
  "use strict";

  const CC = window.CC;
  const DOM = CC.DOM;
  const st = CC.state;
  const rev = st.review;

  /* --- Classificação Estilo Chess.com (Livro, Brilhante, Miss, Blunder) --- */
  const classifyMove = (mv) => {
    const { evalBefore, evalAfter, color, uci, bestMove, isBook, fenAfter, captured, pieceType, to, index } = mv;
    const sign = color === "w" ? 1 : -1;
    const moverCpBefore = (evalBefore.cp || 0) * sign;
    const moverCpAfter = (evalAfter.cp || 0) * sign;
    const winBefore = CC.cpToWinPct(moverCpBefore);
    const winAfter = CC.cpToWinPct(moverCpAfter);
    const winDrop = Math.max(0, winBefore - winAfter);

    const hadMate = evalBefore.mate !== null && evalBefore.mate * sign > 0;
    const hasMateAfter = evalAfter.mate !== null && evalAfter.mate * sign > 0;
    const allowedMate = evalAfter.mate !== null && evalAfter.mate * sign < 0;
    const wasAlreadyMated = evalBefore.mate !== null && evalBefore.mate * sign < 0;
    const moveNum = Math.floor(index / 2) + 1;

    if (isBook && winDrop <= 14 && !allowedMate) {
      return { cls: "book", winDrop: 0, symbol: "📖", label: "Lance de Livro", badge: "📖" };
    }

    let isBrilliant = false;
    if (moveNum > 4 && (uci === bestMove || winDrop <= 2.5) && moverCpBefore < 650 && moverCpAfter >= -30 && !allowedMate) {
      const pv = evalAfter.pv || [];
      if (pv.length > 0 && pv[0].length >= 4) {
        const sim = new Chess(fenAfter);
        const reply = sim.move({ from: pv[0].slice(0, 2), to: pv[0].slice(2, 4), promotion: pv[0][4] || "q" });
        if (reply && reply.captured) {
          const lostVal = CC.PIECE_VALUES[reply.captured] || 0;
          const gainedVal = captured ? (CC.PIECE_VALUES[captured] || 0) : 0;
          if (lostVal >= 3 && lostVal - gainedVal >= 2 && (reply.to === to || (CC.PIECE_VALUES[pieceType] || 0) >= 3)) {
            isBrilliant = true;
          }
        }
      }
    }

    // Chance Perdida (Miss ❌): tinha tática/mate vencedor, não achou, mas manteve posição jogável/boa!
    const isMiss =
      !allowedMate &&
      ((hadMate && !hasMateAfter && moverCpAfter >= 50) ||
        (moverCpBefore >= 200 && winDrop >= 13 && moverCpAfter >= -30));

    let cls = "good";
    if (isBrilliant) cls = "brilliant";
    else if (uci === bestMove || (winDrop <= 3.8 && !allowedMate)) cls = "best";
    else if (allowedMate && !wasAlreadyMated) cls = "blunder";
    else if (isMiss) cls = "miss";
    else if (hadMate && !hasMateAfter && winDrop > 14) cls = "blunder";
    else if (winDrop <= 9.0) cls = "good";
    else if (winDrop <= 15.5) cls = "inaccuracy";
    else if (winDrop <= 23.5 || moverCpAfter > -110) cls = winDrop > 28 ? "blunder" : "mistake";
    else cls = "blunder";

    const meta = {
      brilliant: { symbol: "!!", label: "Lance Brilhante", badge: "!!" },
      best: { symbol: "⭐", label: "Ótimo lance", badge: "⭐" },
      good: { symbol: "✓", label: "Bom lance", badge: "✓" },
      inaccuracy: { symbol: "?!", label: "Imprecisão", badge: "?!" },
      miss: { symbol: "❌", label: "Chance Perdida", badge: "✕" },
      mistake: { symbol: "?", label: "Erro", badge: "?" },
      blunder: { symbol: "??", label: "Gafe (Blunder)", badge: "??" }
    }[cls];

    return { cls, winDrop, ...meta };
  };

  /* --- Explicações em Português (Jogada + Por que o Melhor Lance funciona) --- */
  const explainPlayedMove = (mv) => {
    const { cls, fenAfter, evalBefore, evalAfter, color, san, openingName } = mv;
    const sign = color === "w" ? 1 : -1;

    if (cls === "book") return `Lance clássico de teoria${openingName ? ` (${openingName})` : ""}. Desenvolvimento sólido!`;
    if (cls === "brilliant") return `Jogada brilhante (${san})! Você sacrificou material com precisão tática para assumir o controle!`;
    if (cls === "best") return `Excelente! ${san} foi uma das melhores jogadas possíveis nessa posição.`;
    if (cls === "good") return `Bom lance (${san}). Mantém sua posição sólida e equilibrada.`;
    if (cls === "miss") {
      if (evalBefore.mate !== null && evalBefore.mate * sign > 0) {
        return `Seu lance ${san} não perdeu o jogo, mas deixou escapar um xeque-mate forçado! Clique em "🎯 Tentar" ou "▶️ Ver Ideia".`;
      }
      return `Seu lance ${san} mantém a posição jogável, mas deixou passar uma chance tática forte! Clique em "🎯 Tentar" ou "▶️ Ver Ideia".`;
    }

    if (evalAfter.mate !== null && evalAfter.mate * sign < 0) {
      const m = Math.abs(evalAfter.mate);
      return `Cuidado! ${san} permite xeque-mate forçado em ${m} lance${m > 1 ? "s" : ""}. Veja em "⚔️ Ver Punição".`;
    }

    const pv = evalAfter.pv || [];
    if (pv.length > 0) {
      const sim = new Chess(fenAfter);
      const oppColor = color === "w" ? "b" : "w";
      const diffStart = CC.calcMaterial(sim, color) - CC.calcMaterial(sim, oppColor);
      let firstCap = null, capSq = null;

      for (let i = 0; i < Math.min(4, pv.length); i++) {
        const u = pv[i];
        const m = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
        if (!m) break;
        if (i === 0 && m.captured) { firstCap = CC.PIECE_NAMES_PT[m.captured]; capSq = m.to; }
      }
      const lostMat = diffStart - (CC.calcMaterial(sim, color) - CC.calcMaterial(sim, oppColor));
      if (firstCap && lostMat >= 2) {
        return `Você deixou seu ${firstCap} em ${capSq} vulnerável e perde material na sequência! Clique em "⚔️ Ver Punição" ou "🎯 Tentar".`;
      }
      if (lostMat >= 2) {
        return `Esse lance permite um golpe tático do adversário que faz você perder material. Assista em "⚔️ Ver Punição"!`;
      }
    }

    if (cls === "blunder") return `Gafe importante com ${san}: entregou uma vantagem grande ao adversário.`;
    if (cls === "mistake") return `Erro com ${san}: sua posição piorou e deu boas chances ao oponente.`;
    return `Imprecisão com ${san}: havia uma continuação mais ativa.`;
  };

  const explainBestMoveWhy = (mv) => {
    if (!mv.bestMove || mv.bestMove.length < 4) return "";
    const fen = mv.fenBefore;
    const sign = mv.color === "w" ? 1 : -1;
    const oppColor = mv.color === "w" ? "b" : "w";
    const bestSan = CC.uciToSan(fen, mv.bestMove);
    const pv = mv.evalBefore && mv.evalBefore.pv && mv.evalBefore.pv.length ? mv.evalBefore.pv : [mv.bestMove];
    const lineText = CC.pvToSanLine(fen, pv, 4);

    if (mv.evalBefore && mv.evalBefore.mate !== null && mv.evalBefore.mate * sign > 0) {
      const m = Math.abs(mv.evalBefore.mate);
      return `💡 Por que ${bestSan} era o melhor: inicia xeque-mate forçado em ${m} lance${m > 1 ? "s" : ""}! (${lineText})`;
    }

    const sim = new Chess(fen);
    const matBefore = CC.calcMaterial(sim, mv.color) - CC.calcMaterial(sim, oppColor);
    const firstMove = sim.move({ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), promotion: mv.bestMove[4] || "q" });
    if (!firstMove) return `💡 Melhor lance: ${bestSan}.`;

    let oppTakesMovedPiece = false;
    for (let i = 1; i < Math.min(5, pv.length); i++) {
      const u = pv[i];
      if (!u || u.length < 4) break;
      const m = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!m) break;
      if (i === 1 && m.captured && m.to === firstMove.to) oppTakesMovedPiece = true;
    }
    const matGain = (CC.calcMaterial(sim, mv.color) - CC.calcMaterial(sim, oppColor)) - matBefore;

    if (oppTakesMovedPiece && matGain >= 1) {
      return `💡 Por que ${bestSan} funciona: parece entregar a peça, mas se o adversário capturar, você contra-ataca e sai ganhando na sequência! (${lineText})`;
    }
    if (firstMove.captured && matGain >= 1) {
      return `💡 Por que ${bestSan} era o melhor: captura o ${CC.PIECE_NAMES_PT[firstMove.captured]} adversário e garante vantagem material! (${lineText})`;
    }
    if (matGain >= 2) {
      return `💡 Por que ${bestSan} era o melhor: cria um golpe tático que ganha material nos próximos lances! (${lineText})`;
    }
    if (firstMove.san === "O-O" || firstMove.san === "O-O-O") {
      return `💡 Por que ${bestSan} era o melhor: protege seu Rei com o roque e ativa a Torre para o centro!`;
    }
    if (mv.evalAfter && mv.evalAfter.pv && mv.evalAfter.pv.length) {
      const simPun = new Chess(mv.fenAfter);
      const p0 = simPun.move({ from: mv.evalAfter.pv[0].slice(0, 2), to: mv.evalAfter.pv[0].slice(2, 4), promotion: mv.evalAfter.pv[0][4] || "q" });
      if (p0 && p0.captured) {
        return `💡 Por que ${bestSan} era o melhor: defende sua peça atacada (ou contra-ataca antes) e evita perder material! (${lineText})`;
      }
    }
    if (firstMove.san.includes("+")) {
      return `💡 Por que ${bestSan} era o melhor: dá xeque ganhando tempo e forçando a defesa do adversário! (${lineText})`;
    }
    return `💡 Por que ${bestSan} era o melhor: coloca seu ${CC.PIECE_NAMES_PT[firstMove.piece]} numa casa mais ativa e mantém o controle (${lineText}).`;
  };

  /* --- Caixinhas Automáticas de Erros --- */
  const detectHangingOrTactic = (mv) => {
    const pv = (mv.evalAfter && mv.evalAfter.pv) || [];
    if (pv.length > 0) {
      const sim = new Chess(mv.fenAfter);
      const oppColor = mv.color === "w" ? "b" : "w";
      const diffStart = CC.calcMaterial(sim, mv.color) - CC.calcMaterial(sim, oppColor);
      for (let i = 0; i < Math.min(4, pv.length); i++) {
        const u = pv[i];
        if (!sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })) break;
      }
      if (diffStart - (CC.calcMaterial(sim, mv.color) - CC.calcMaterial(sim, oppColor)) >= 2) return true;
    }
    if (mv.bestMove && mv.bestMove.length >= 4) {
      const tmp = new Chess(mv.fenBefore);
      const bestObj = tmp.move({ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), promotion: mv.bestMove[4] || "q" });
      if (bestObj && bestObj.captured) return true;
    }
    return false;
  };

  const buildMistakeRecord = (mv) => {
    const id = `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`;
    const moveNum = Math.floor(mv.index / 2) + 1;
    const sign = mv.color === "w" ? 1 : -1;
    const who = mv.color === "w" ? "Brancas" : "Pretas";

    const hasMissedMate = mv.evalBefore && mv.evalBefore.mate !== null && mv.evalBefore.mate * sign > 0;
    const mateIn = hasMissedMate ? Math.abs(mv.evalBefore.mate) : null;
    const totalMat = CC.calcMaterial(new Chess(mv.fenBefore), "w") + CC.calcMaterial(new Chess(mv.fenBefore), "b");
    const isTactic = detectHangingOrTactic(mv);

    let bucket = "meio_jogo", theme = "🧠 Meio-Jogo", seq = [mv.bestMove];
    if (hasMissedMate) {
      bucket = "mate";
      theme = mateIn <= 5 ? `💀 Mate em ${mateIn} perdido` : "💀 Mate perdido";
      if (mv.evalBefore.pv && mv.evalBefore.pv.length >= 1 && mateIn <= 5) {
        const verify = new Chess(mv.fenBefore);
        const validSeq = [];
        for (let i = 0; i < Math.min(mv.evalBefore.pv.length, mateIn * 2 - 1); i++) {
          const u = mv.evalBefore.pv[i];
          if (!u || u.length < 4 || !verify.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })) break;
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

    return {
      id, category: "mistakes", bucket, rating: 0, hits: 0,
      isMateMissed: Boolean(hasMissedMate), theme,
      title: `Corrija sua jogada (${mv.san})`,
      desc: `${who} jogam (Lance ${moveNum}). Na partida você jogou ${mv.san} (${mv.label}). Encontre um lance melhor!`,
      fen: mv.fenBefore, moves: seq
    };
  };

  /* --- Controle de Animações e Modos Especiais --- */
  const stopAnimations = () => {
    if (rev.animTimer) { clearTimeout(rev.animTimer); rev.animTimer = null; }
    rev.animating = false;
  };

  const exitSpecialReviewModes = (restore = true) => {
    stopAnimations();
    rev.retryMode = false;
    rev.retryChess = null;
    rev.exploreMode = false;
    rev.exploreChess = null;
    DOM.btnToggleExplore.classList.remove("explore-on");
    DOM.btnToggleExplore.textContent = "🧪 Explorar";
    DOM.retryBanner.classList.add("hidden");
    if (restore && rev.fens.length) goToReviewIndex(rev.index);
  };

  const setCoachCard = (cls, badge, title, text, bestWhyText = "") => {
    DOM.coachBox.className = `glass-card coach-card ${cls || ""}`;
    DOM.coachBadge.textContent = badge;
    DOM.coachTitle.textContent = title;
    DOM.coachText.textContent = text;
    if (bestWhyText) {
      DOM.coachBestWhy.textContent = bestWhyText;
      DOM.coachBestWhy.classList.remove("hidden");
    } else {
      DOM.coachBestWhy.classList.add("hidden");
    }
  };

  /* --- Carregar PGN, Lista, Gráfico e Boletim --- */
  const loadPgnIntoReview = async (pgnText, forcedPerspective = null, gameUrl = null, autoAnalyze = true) => {
    exitSpecialReviewModes(false);
    rev.abortAnalysis = true;

    const parser = new Chess();
    const cleanPgn = pgnText.replace(/\{[^}]*\}/g, "").trim();
    if (!parser.load_pgn(cleanPgn, { sloppy: true })) {
      CC.showToast("⚠️ PGN inválido. Copie o texto completo da partida.");
      return;
    }

    const history = parser.history({ verbose: true });
    if (!history.length) { CC.showToast("⚠️ Esse PGN não contém lances."); return; }

    const header = parser.header();
    rev.gameUrl = gameUrl;
    rev.whiteName = header.White || "Brancas";
    rev.blackName = header.Black || "Pretas";

    let perspective = forcedPerspective;
    if (!perspective && CC.store.chesscomUser) {
      const u = CC.store.chesscomUser.toLowerCase();
      if ((header.Black || "").toLowerCase() === u) perspective = "b";
      else if ((header.White || "").toLowerCase() === u) perspective = "w";
    }
    rev.perspective = perspective || "w";
    DOM.reviewPerspective.value = rev.perspective;
    st.flipped = rev.perspective === "b";

    const book = window.OPENING_BOOK || {};
    const replay = new Chess();
    const fens = [replay.fen()];
    const sanPrefix = [];
    let lastKnownOpening = "";

    const moves = history.map((m, idx) => {
      const fenBefore = replay.fen();
      const totalMatBefore = CC.calcMaterial(replay, "w") + CC.calcMaterial(replay, "b");
      replay.move(m);
      const fenAfter = replay.fen();
      fens.push(fenAfter);

      sanPrefix.push(m.san);
      const bookOpening = book[sanPrefix.join(" ")] || null;
      if (bookOpening) lastKnownOpening = bookOpening;

      return {
        index: idx, san: m.san, from: m.from, to: m.to,
        uci: `${m.from}${m.to}${m.promotion || ""}`,
        color: m.color, pieceType: m.piece, captured: m.captured || null,
        totalMatBefore, fenBefore, fenAfter,
        isBook: Boolean(bookOpening), openingName: bookOpening || lastKnownOpening,
        evalBefore: null, evalAfter: null, bestMove: null,
        cls: null, symbol: "", label: "", badge: "", winDrop: 0,
        revealed: false, fixed: false
      };
    });

    rev.moves = moves;
    rev.fens = fens;
    rev.evals = [];
    rev.index = 0;
    rev.analyzed = false;
    rev.analyzing = false;

    DOM.reviewEmpty.classList.add("hidden");
    DOM.reviewActive.classList.remove("hidden");
    DOM.boardReviewBar.classList.remove("hidden");
    DOM.reviewReportCard.classList.add("hidden");
    DOM.coachActions.classList.add("hidden");
    DOM.coachBestWhy.classList.add("hidden");
    DOM.btnReanalyze.classList.add("hidden");

    renderMoveList();
    goToReviewIndex(0);

    if (autoAnalyze) {
      await CC.Engine.waitUntilReady();
      if (rev.moves === moves) runFullGameAnalysis();
    }
  };

  const renderMoveList = () => {
    DOM.moveList.innerHTML = "";
    const myColor = rev.perspective;

    for (let i = 0; i < rev.moves.length; i += 2) {
      const numEl = document.createElement("div");
      numEl.className = "move-num";
      numEl.textContent = `${Math.floor(i / 2) + 1}.`;
      DOM.moveList.appendChild(numEl);

      [rev.moves[i], rev.moves[i + 1]].forEach((mv) => {
        if (!mv) { DOM.moveList.appendChild(document.createElement("div")); return; }
        const btn = document.createElement("button");
        btn.className = "move-chip";
        btn.dataset.idx = mv.index + 1;

        let tagHtml = "";
        if (rev.analyzed && mv.cls && mv.color === myColor) {
          tagHtml = mv.fixed
            ? `<span class="move-tag best">✅</span>`
            : `<span class="move-tag ${mv.cls}">${mv.badge}</span>`;
        }
        btn.innerHTML = `<span>${mv.san}</span>${tagHtml}`;
        btn.addEventListener("click", () => { exitSpecialReviewModes(false); goToReviewIndex(mv.index + 1); });
        DOM.moveList.appendChild(btn);
      });
    }
  };

  const renderEvalGraph = () => {
    const svg = DOM.evalGraph;
    svg.innerHTML = "";
    const evals = rev.evals;
    if (!evals.length) return;

    const W = 300, H = 72, n = evals.length;
    const points = evals.map((ev, i) => {
      const x = n > 1 ? (i / (n - 1)) * W : 0;
      let wp = 50;
      if (ev.mate !== null && ev.mate !== undefined) wp = ev.mate > 0 ? 96 : 4;
      else wp = Math.max(4, Math.min(96, CC.cpToWinPct(ev.cp || 0)));
      return { x, y: H - (wp / 100) * H };
    });

    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    poly.setAttribute("points", `0,${H} ` + points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") + ` ${W},${H}`);
    poly.setAttribute("fill", "rgba(237, 230, 216, 0.80)");
    svg.appendChild(poly);

    const mid = document.createElementNS("http://www.w3.org/2000/svg", "line");
    mid.setAttribute("x1", "0"); mid.setAttribute("y1", String(H / 2));
    mid.setAttribute("x2", String(W)); mid.setAttribute("y2", String(H / 2));
    mid.setAttribute("stroke", "rgba(156, 134, 116, 0.55)");
    mid.setAttribute("stroke-width", "1"); mid.setAttribute("stroke-dasharray", "3 3");
    svg.appendChild(mid);

    const curX = n > 1 ? (rev.index / (n - 1)) * W : 0;
    const cursor = document.createElementNS("http://www.w3.org/2000/svg", "line");
    cursor.setAttribute("x1", curX.toFixed(1)); cursor.setAttribute("y1", "0");
    cursor.setAttribute("x2", curX.toFixed(1)); cursor.setAttribute("y2", String(H));
    cursor.setAttribute("stroke", "#26c2a3"); cursor.setAttribute("stroke-width", "2.2");
    svg.appendChild(cursor);
  };

  const phaseAccToGrade = (arr) => {
    if (!arr.length) return "—";
    let sum = 0;
    arr.forEach((m) => {
      sum += m.cls === "book" ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * m.winDrop) - 3.1669));
    });
    const avg = sum / arr.length;
    if (avg >= 88) return "⭐ Excelente";
    if (avg >= 76) return "✓ Bom";
    if (avg >= 62) return "?! Regular";
    if (avg >= 48) return "? Difícil";
    return "?? Atenção";
  };

  const refreshSaveErrorsButton = () => {
    if (!rev.analyzed) { DOM.btnSaveAllMistakes.classList.add("hidden"); return; }
    const allBad = rev.moves.filter(
      (m) => m.color === rev.perspective && (m.cls === "mistake" || m.cls === "blunder" || m.cls === "miss") && m.bestMove
    );
    if (!allBad.length) { DOM.btnSaveAllMistakes.classList.add("hidden"); return; }

    DOM.btnSaveAllMistakes.classList.remove("hidden");
    const unsaved = allBad.filter((mv) => !CC.store.mistakes.some((m) => m.id === `err_${mv.fenBefore.split(" ")[0]}_${mv.bestMove}`)).length;
    DOM.btnSaveAllMistakes.disabled = unsaved === 0;
    DOM.btnSaveAllMistakes.textContent = unsaved > 0
      ? `📌 Salvar ${unsaved} Erro(s) no Meu Treino`
      : "✅ Todos os erros já salvos no Treino";
  };

  const updateReportCard = () => {
    if (!rev.analyzed) return;
    const myMoves = rev.moves.filter((m) => m.color === rev.perspective);
    let book = 0, brilliant = 0, best = 0, miss = 0, mistake = 0, blunder = 0, totalScore = 0;
    const opening = [], middle = [], endgame = [];

    myMoves.forEach((m) => {
      if (m.cls === "book") book++;
      else if (m.cls === "brilliant") brilliant++;
      else if (m.cls === "best") best++;
      else if (m.cls === "miss") miss++;
      else if (m.cls === "mistake") mistake++;
      else if (m.cls === "blunder") blunder++;

      totalScore += m.cls === "book" ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * m.winDrop) - 3.1669));
      const moveNum = Math.floor(m.index / 2) + 1;
      if (moveNum <= 10) opening.push(m);
      else if (m.totalMatBefore <= 26) endgame.push(m);
      else middle.push(m);
    });

    const acc = myMoves.length ? Math.round(totalScore / myMoves.length) : 0;
    const perfEst = Math.max(400, Math.min(2600, Math.round((CC.getUserCalibratedRating() + (acc - 70) * 14) / 50) * 50));

    DOM.reportPerfRating.textContent = `~${perfEst}`;
    DOM.sumAccuracy.textContent = `${acc}%`;
    DOM.gradeOpening.textContent = phaseAccToGrade(opening);
    DOM.gradeMiddle.textContent = phaseAccToGrade(middle);
    DOM.gradeEndgame.textContent = phaseAccToGrade(endgame);
    DOM.sumBook.textContent = book;
    DOM.sumBrilliant.textContent = brilliant;
    DOM.sumBest.textContent = best;
    DOM.sumMiss.textContent = miss;
    DOM.sumMistake.textContent = mistake;
    DOM.sumBlunder.textContent = blunder;

    DOM.reviewReportCard.classList.remove("hidden");
    renderEvalGraph();
    refreshSaveErrorsButton();
  };

  const goToReviewIndex = (idx) => {
    stopAnimations();
    const safeIdx = Math.max(0, Math.min(rev.fens.length - 1, idx));
    rev.index = safeIdx;
    rev.chess = new Chess(rev.fens[safeIdx]);
    CC.clearSelection();
    st.hintSq = null;
    st.arrows = [];
    st.squareBadge = null;

    DOM.moveList.querySelectorAll(".move-chip").forEach((el) => {
      const active = parseInt(el.dataset.idx, 10) === safeIdx;
      el.classList.toggle("active", active);
      if (active) {
        const box = DOM.moveList;
        box.scrollTop = Math.max(0, el.offsetTop - box.offsetTop - box.clientHeight / 2);
      }
    });

    if (rev.analyzed) renderEvalGraph();

    if (safeIdx === 0) {
      st.lastMove = null;
      DOM.boardMoveIndicator.textContent = "Início";
      DOM.openingPill.classList.add("hidden");
      CC.updateEvalBar(20, null, rev.analyzed);
      setCoachCard(
        "info", "🔍",
        rev.analyzing ? "Analisando sua partida..." : "Posição Inicial",
        rev.analyzed
          ? "Use ◀ ▶ para navegar ou clique em '⚡ Próximo Momento-Chave' para ir direto aos lances decisivos."
          : "Aguarde alguns segundos enquanto o Stockfish gera o Boletim da sua partida."
      );
      DOM.coachActions.classList.add("hidden");
    } else {
      const mv = rev.moves[safeIdx - 1];
      const moveNum = Math.floor(mv.index / 2) + 1;
      const isMine = mv.color === rev.perspective;
      st.lastMove = { from: mv.from, to: mv.to };

      if (mv.openingName) {
        DOM.openingPill.textContent = `📖 ${mv.openingName}`;
        DOM.openingPill.classList.remove("hidden");
      } else {
        DOM.openingPill.classList.add("hidden");
      }

      if (rev.analyzed && mv.evalAfter) {
        CC.updateEvalBar(mv.evalAfter.cp, mv.evalAfter.mate, true);

        if (!isMine) {
          DOM.boardMoveIndicator.textContent = `${moveNum}... ${mv.san}`;
          setCoachCard("info", "♟️", `Adversário jogou ${mv.san}`, "Focando apenas nos seus lances. Avance para ver sua resposta ou clique em 🧪 Explorar.");
          DOM.coachActions.classList.add("hidden");
        } else {
          const isError = mv.cls === "inaccuracy" || mv.cls === "miss" || mv.cls === "mistake" || mv.cls === "blunder";
          DOM.boardMoveIndicator.textContent = `${moveNum}. ${mv.san} ${mv.fixed ? "✅" : mv.badge}`;
          st.squareBadge = mv.fixed
            ? { sq: mv.to, cls: "best", text: "✅" }
            : { sq: mv.to, cls: mv.cls, text: mv.badge };

          const showBest = mv.revealed || mv.fixed;
          if (isError && showBest && mv.bestMove) {
            st.arrows = [{ from: mv.bestMove.slice(0, 2), to: mv.bestMove.slice(2, 4), color: "green" }];
          }

          setCoachCard(
            mv.fixed ? "best" : mv.cls,
            mv.fixed ? "✅" : mv.symbol,
            `${mv.label} — ${mv.san}${mv.fixed ? " • Corrigido ✅" : ""}`,
            explainPlayedMove(mv),
            isError && showBest ? explainBestMoveWhy(mv) : ""
          );

          DOM.coachActions.classList.toggle("hidden", !isError);
          if (isError) {
            DOM.btnRetryBlunder.textContent = mv.fixed ? "↻ Tentar de novo" : "🎯 Tentar outro lance";
            DOM.btnShowRefutation.classList.toggle("hidden", mv.cls === "miss");
          }
        }
      } else {
        DOM.boardMoveIndicator.textContent = `${moveNum}. ${mv.san}`;
        CC.updateEvalBar(0, null, false);
        setCoachCard("info", "⏳", `Lance ${moveNum}: ${mv.san}`, "Aguardando término da análise...");
        DOM.coachActions.classList.add("hidden");
      }
    }

    DOM.topName.textContent = st.flipped ? rev.whiteName : rev.blackName;
    DOM.bottomName.textContent = st.flipped ? rev.blackName : rev.whiteName;
    CC.renderBoard();
  };

  const runFullGameAnalysis = async () => {
    if (rev.analyzing || !rev.fens.length) return;
    if (!(await CC.Engine.waitUntilReady())) { CC.showToast("⚠️ Motor Stockfish indisponível."); return; }

    exitSpecialReviewModes(false);
    rev.analyzing = true;
    rev.abortAnalysis = false;
    DOM.reviewProgressWrap.classList.remove("hidden");

    const evals = [];
    for (let i = 0; i < rev.fens.length; i++) {
      if (rev.abortAnalysis) break;
      const pct = Math.round(((i + 1) / rev.fens.length) * 100);
      DOM.reviewProgressFill.style.width = `${pct}%`;
      DOM.reviewProgressPct.textContent = `${pct}%`;
      DOM.reviewProgressText.textContent = `Analisando lance ${i} de ${rev.fens.length - 1}...`;

      const tmp = new Chess(rev.fens[i]);
      if (tmp.in_checkmate()) {
        const wWon = tmp.turn() === "b";
        evals.push({ cp: wWon ? 10000 : -10000, mate: wWon ? 0 : -0, bestMove: null, pv: [] });
      } else if (tmp.in_draw()) {
        evals.push({ cp: 0, mate: null, bestMove: null, pv: [] });
      } else {
        evals.push(await CC.Engine.analyze(rev.fens[i], { depth: 10 }));
      }
    }

    rev.analyzing = false;
    DOM.reviewProgressWrap.classList.add("hidden");
    if (rev.abortAnalysis || evals.length < rev.fens.length) return;

    rev.evals = evals;
    rev.moves.forEach((mv, idx) => {
      mv.evalBefore = evals[idx];
      mv.evalAfter = evals[idx + 1];
      mv.bestMove = evals[idx].bestMove;
      Object.assign(mv, classifyMove(mv), { revealed: false, fixed: false });
    });

    rev.analyzed = true;
    DOM.btnReanalyze.classList.remove("hidden");

    if (rev.gameUrl && !CC.store.reviewedGameUrls.includes(rev.gameUrl)) {
      CC.store.reviewedGameUrls.push(rev.gameUrl);
    }
    if (!CC.store.cycle.reviewDone) {
      CC.store.cycle.reviewDone = true;
      if (CC.Home) CC.Home.checkCycleCompletion();
    }
    CC.saveStore();
    if (CC.Home) CC.Home.renderHomeGamesList();

    renderMoveList();
    updateReportCard();
    goToReviewIndex(rev.perspective === "b" && rev.moves.length >= 2 ? 2 : 1);
    CC.Sound.success();
  };

  /* --- Momento-Chave, Ver Ideia, Punição, Tentar e Explorar --- */
  const jumpToNextKeyMove = () => {
    if (!rev.analyzed) return;
    exitSpecialReviewModes(false);
    const isKey = (m) =>
      m.color === rev.perspective &&
      (m.cls === "blunder" || m.cls === "mistake" || m.cls === "miss" || m.cls === "brilliant");

    let next = rev.moves.find((m) => m.index + 1 > rev.index && isKey(m));
    if (!next) {
      next = rev.moves.find((m) => isKey(m));
      if (next) CC.showToast("Voltando para o 1º momento-chave!");
    }
    if (!next) { CC.showToast("⭐ Nenhum erro grave nessa partida! Jogaço!"); return; }
    goToReviewIndex(next.index + 1);
  };

  const animatePvLine = (startFen, pv, colorsPair, title, text, bestWhy, cardCls, badge) => {
    rev.animating = true;
    rev.chess = new Chess(startFen);
    let step = 0;
    setCoachCard(cardCls, badge, title, text, bestWhy);

    const runStep = () => {
      if (!rev.animating || st.activeTab !== "review") return;
      if (step >= pv.length) {
        rev.animTimer = setTimeout(() => goToReviewIndex(rev.index), 2300);
        return;
      }
      const u = pv[step];
      const played = rev.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!played) { goToReviewIndex(rev.index); return; }

      st.lastMove = { from: u.slice(0, 2), to: u.slice(2, 4) };
      st.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), color: colorsPair[step % 2] }];
      st.squareBadge = null;
      if (played.captured) CC.Sound.capture();
      else CC.Sound.move();
      CC.renderBoard();

      step++;
      rev.animTimer = setTimeout(runStep, 1250);
    };
    runStep();
  };

  const playBestMoveLine = () => {
    if (rev.index === 0 || !rev.analyzed) return;
    exitSpecialReviewModes(false);
    const mv = rev.moves[rev.index - 1];
    if (!mv || !mv.bestMove) return;
    mv.revealed = true;
    const pv = mv.evalBefore && mv.evalBefore.pv && mv.evalBefore.pv.length ? mv.evalBefore.pv.slice(0, 5) : [mv.bestMove];
    animatePvLine(
      mv.fenBefore, pv, ["green", "blue"],
      `Ideia do melhor lance (${CC.uciToSan(mv.fenBefore, mv.bestMove)})`,
      "Observe no tabuleiro por que essa continuação funciona!",
      explainBestMoveWhy(mv), "best", "▶️"
    );
  };

  const playRefutation = () => {
    if (rev.index === 0 || !rev.analyzed) return;
    exitSpecialReviewModes(false);
    const mv = rev.moves[rev.index - 1];
    const pv = mv.evalAfter && mv.evalAfter.pv ? mv.evalAfter.pv.slice(0, 5) : [];
    if (!pv.length) { CC.showToast("Sem sequência de punição imediata."); return; }
    animatePvLine(
      mv.fenAfter, pv, ["red", "orange"],
      "Assistindo à punição...",
      "Veja como o adversário aproveita o seu erro!",
      "", "blunder", "⚔️"
    );
  };

  const startRetryForCurrentMove = () => {
    if (rev.index === 0) return;
    exitSpecialReviewModes(false);
    const mv = rev.moves[rev.index - 1];
    if (!mv) return;

    rev.retryMode = true;
    rev.retryMoveIdx = rev.index - 1;
    rev.retryChess = new Chess(mv.fenBefore);
    st.flipped = mv.color === "b";
    CC.clearSelection();
    st.lastMove = null; st.arrows = []; st.squareBadge = null;

    DOM.coachActions.classList.add("hidden");
    DOM.coachBestWhy.classList.add("hidden");
    DOM.retryBanner.classList.remove("hidden");
    DOM.retryBannerText.textContent = "Arraste uma peça no tabuleiro para achar um lance melhor!";
    setCoachCard(mv.cls, "🎯", `Sua chance! Você jogou ${mv.san}`, explainPlayedMove(mv));
    CC.renderBoard();
  };

  const handleReviewRetryMove = async (from, to, promotion) => {
    const mv = rev.moves[rev.retryMoveIdx];
    if (!mv || !rev.retryChess) return;

    const playedUci = `${from}${to}${promotion || ""}`;
    const moveObj = rev.retryChess.move({ from, to, promotion });
    if (!moveObj) return;

    st.lastMove = { from, to };
    CC.renderBoard();

    let accepted = playedUci === mv.bestMove;
    if (!accepted) {
      DOM.retryBannerText.textContent = "Avaliando sua tentativa...";
      const res = await CC.Engine.analyze(rev.retryChess.fen(), { depth: 9 });
      const check = classifyMove({ ...mv, uci: playedUci, isBook: false, evalAfter: res, fenAfter: rev.retryChess.fen() });
      accepted = check.cls === "best" || check.cls === "good" || check.cls === "brilliant";
    }

    if (accepted) {
      CC.Sound.success();
      mv.fixed = true;
      mv.revealed = true;
      st.squareBadge = { sq: to, cls: "best", text: "⭐" };
      renderMoveList();
      CC.renderBoard();
      setCoachCard(
        "best", "🎉", "Lance corrigido!",
        playedUci === mv.bestMove
          ? `🎉 Espetacular! ${moveObj.san} era exatamente o melhor lance!`
          : `✅ Muito bem! ${moveObj.san} resolve o problema e mantém sua posição firme!`,
        explainBestMoveWhy(mv)
      );
      DOM.retryBannerText.textContent = "Acertou! Clique em 'Voltar à partida' ou '⚡ Próximo Momento-Chave'.";
    } else {
      CC.Sound.error();
      st.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      CC.renderBoard();
      DOM.retryBannerText.textContent = `❌ ${moveObj.san} ainda perde vantagem. Tente outro!`;
      setTimeout(() => {
        if (!rev.retryMode || !rev.retryChess) return;
        rev.retryChess.undo();
        st.lastMove = null; st.squareBadge = null;
        CC.renderBoard();
      }, 850);
    }
  };

  const toggleExploreMode = () => {
    if (!rev.fens.length) return;
    if (rev.exploreMode) { exitSpecialReviewModes(true); return; }
    exitSpecialReviewModes(false);
    rev.exploreMode = true;
    rev.exploreChess = new Chess(rev.fens[rev.index]);
    CC.clearSelection();
    st.arrows = []; st.squareBadge = null;

    DOM.btnToggleExplore.classList.add("explore-on");
    DOM.btnToggleExplore.textContent = "✕ Sair Explorar";
    DOM.coachActions.classList.add("hidden");
    DOM.coachBestWhy.classList.add("hidden");
    DOM.retryBanner.classList.remove("hidden");
    DOM.retryBannerText.textContent = "🧪 Modo Explorar: teste qualquer lance (ex: 'e se ele tomar minha torre?')";
    setCoachCard("brilliant", "🧪", "Explorando livremente", "Arraste qualquer peça do lado da vez. O Stockfish avalia e mostra a melhor resposta ao vivo!");
    CC.renderBoard();
  };

  const handleExploreMove = async (from, to, promotion) => {
    const c = rev.exploreChess;
    if (!c) return;
    const mv = c.move({ from, to, promotion });
    if (!mv) return;

    st.lastMove = { from, to }; st.arrows = []; st.squareBadge = null;
    if (c.in_check()) CC.Sound.check();
    else if (mv.captured) CC.Sound.capture();
    else CC.Sound.move();
    CC.renderBoard();

    if (c.in_checkmate()) {
      CC.updateEvalBar(c.turn() === "b" ? 10000 : -10000, 0, true);
      setCoachCard("best", "🏁", `Xeque-mate após ${mv.san}!`, `Vitória das ${c.turn() === "b" ? "Brancas" : "Pretas"} nessa variante.`);
      return;
    }

    setCoachCard("brilliant", "🧪", `Testando ${mv.san}...`, "Calculando melhor resposta do Stockfish...");
    const fenNow = c.fen();
    const res = await CC.Engine.analyze(fenNow, { depth: 10 });
    if (!rev.exploreMode || rev.exploreChess.fen() !== fenNow) return;

    CC.updateEvalBar(res.cp, res.mate, true);
    if (res.bestMove) {
      const bestSan = CC.uciToSan(fenNow, res.bestMove);
      const pvText = CC.pvToSanLine(fenNow, res.pv, 4);
      st.arrows = [{ from: res.bestMove.slice(0, 2), to: res.bestMove.slice(2, 4), color: "blue" }];
      setCoachCard(
        "brilliant", "🧪",
        `Após ${mv.san} (${CC.formatEvalText(res.cp, res.mate)})`,
        `Melhor resposta: ${bestSan}. Continuação: ${pvText}. Continue movendo ou clique em "Voltar à partida".`
      );
      CC.renderBoard();
    }
  };

  const saveAllMistakesFromGame = () => {
    if (!rev.analyzed) return;
    const allBad = rev.moves.filter(
      (m) => m.color === rev.perspective && (m.cls === "mistake" || m.cls === "blunder" || m.cls === "miss") && m.bestMove
    );
    let added = 0;
    allBad.forEach((mv) => {
      const rec = buildMistakeRecord(mv);
      if (!CC.store.mistakes.some((m) => m.id === rec.id)) {
        CC.store.mistakes.unshift(rec);
        added++;
      }
    });

    if (added > 0) {
      CC.saveStore();
      if (CC.Train) CC.Train.updateMistakesUI();
      if (CC.Home) CC.Home.renderHomeUI();
      refreshSaveErrorsButton();
      CC.Sound.success();
      CC.showToast(`📌 ${added} erro(s) salvos nas caixinhas!`);
    } else {
      CC.showToast("✅ Todos os erros desta partida já estão salvos!");
    }
  };

  CC.Review = {
    stopAnimations, exitSpecialReviewModes, loadPgnIntoReview,
    renderMoveList, renderEvalGraph, updateReportCard, goToReviewIndex,
    runFullGameAnalysis, jumpToNextKeyMove, playBestMoveLine, playRefutation,
    startRetryForCurrentMove, handleReviewRetryMove, toggleExploreMode,
    handleExploreMove, saveAllMistakesFromGame
  };
})();
