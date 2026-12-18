/* =========================================================================
   ChessCoach v3.2 — MAIN (Aquecimento no Seu Ritmo + Explicação do Lance)
   ========================================================================= */

(() => {
  "use strict";

  const CC = window.CC;
  const DOM = CC.DOM;
  const st = CC.state;
  const tr = st.train;

  /* -----------------------------------------------------------------------
     1. Migração de Erros & Helpers das Caixinhas
     ----------------------------------------------------------------------- */
  const migrateMistakes = () => {
    let changed = false;
    CC.store.mistakes.forEach((m) => {
      if (!m.bucket) {
        try {
          const c = new Chess(m.fen);
          const totalMat = CC.calcMaterial(c, "w") + CC.calcMaterial(c, "b");
          const moveCount = parseInt((m.fen || "").split(" ")[5] || "15", 10);
          m.bucket = moveCount <= 10 ? "abertura" : totalMat <= 26 ? "final" : "meio_jogo";
        } catch { m.bucket = "meio_jogo"; }
        changed = true;
      }
      if (typeof m.hits !== "number") { m.hits = 0; changed = true; }
    });
    if (changed) CC.saveStore();
  };

  const getBucketCounts = () => {
    const counts = { all: CC.store.mistakes.length, abertura: 0, mate: 0, tatica: 0, final: 0, meio_jogo: 0 };
    CC.store.mistakes.forEach((m) => {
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

  /* -----------------------------------------------------------------------
     2. Explicador Automático do Exercício ("Por que esse era o melhor lance?")
     ----------------------------------------------------------------------- */
  const explainPuzzleWhy = (pz) => {
    if (!pz || !pz.fen || !pz.moves || !pz.moves.length) return "";
    const sim = new Chess(pz.fen);
    const moverColor = sim.turn();
    const oppColor = moverColor === "w" ? "b" : "w";
    const matStart = CC.calcMaterial(sim, moverColor) - CC.calcMaterial(sim, oppColor);

    const playedList = [];
    for (let i = 0; i < pz.moves.length; i++) {
      const u = pz.moves[i];
      if (!u || u.length < 4) break;
      const mv = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!mv) break;
      playedList.push(mv);
    }

    const first = playedList[0];
    if (!first) return "";

    const lineStr = playedList.map((m) => m.san).join(" → ");
    const matEnd = CC.calcMaterial(sim, moverColor) - CC.calcMaterial(sim, oppColor);
    const matGain = matEnd - matStart;
    const isMate = sim.in_checkmate();

    if (isMate) {
      const total = Math.ceil(playedList.length / 2);
      const sac = playedList.some((m, i) => i % 2 === 1 && m.captured && (CC.PIECE_VALUES[m.captured] || 0) >= 3);
      return sac
        ? `Por que funcionou: com sacrifício forçado (${lineStr}), você tirou todas as defesas e aplicou xeque-mate em ${total} lance${total > 1 ? "s" : ""}!`
        : `Por que funcionou: sequência forçada (${lineStr}) que tirou todas as casas de fuga do Rei adversário — xeque-mate!`;
    }

    if (first.san === "O-O" || first.san === "O-O-O") {
      return `Por que ${first.san} era o melhor: coloca seu Rei em segurança com o roque e traz a Torre para o jogo!`;
    }

    if (first.flags && first.flags.includes("p")) {
      return `Por que ${first.san} era o melhor: promove seu peão e cria vantagem decisiva!`;
    }

    const myCaptures = playedList.filter((m, i) => i % 2 === 0 && m.captured);
    if (matGain >= 2 && myCaptures.length > 0) {
      const biggest = myCaptures.sort((a, b) => (CC.PIECE_VALUES[b.captured] || 0) - (CC.PIECE_VALUES[a.captured] || 0))[0];
      const capName = CC.PIECE_NAMES_PT[biggest.captured];
      if (playedList.length >= 3 && first.san.includes("+")) {
        return `Por que funcionou: ${first.san} deu xeque obrigando o Rei a sair e permitiu ganhar o ${capName} adversário (${lineStr})!`;
      }
      if (playedList.length >= 3) {
        return `Por que funcionou: golpe tático (${lineStr}) que quebra a defesa adversária e ganha o ${capName} (+${matGain} pts)!`;
      }
      return `Por que ${first.san} era o melhor: o ${capName} adversário estava sem proteção (ou em desvantagem) — ganho limpo de material!`;
    }

    if (first.san.includes("+")) {
      return `Por que ${first.san} era o melhor: dá xeque ganhando tempo e tomando a iniciativa da posição!`;
    }

    const pName = CC.PIECE_NAMES_PT[first.piece];
    return `Por que ${first.san} era o melhor: coloca seu ${pName} numa casa mais ativa/segura, defendendo sua posição e preparando contra-ataque.`;
  };

  /* -----------------------------------------------------------------------
     3. TELA 1: HOJE (Perfil Chess.com, Ciclos Reversíveis e Partidas)
     ----------------------------------------------------------------------- */
  const renderHomeUI = () => {
    const user = CC.store.chesscomUser;
    if (user) {
      DOM.homeGreeting.textContent = user;
      DOM.homeSubtitle.textContent = "Conta conectada • Exercícios calibrados para o seu rating.";
      DOM.homeConnectRow.classList.add("hidden");
      DOM.btnChangeUser.classList.remove("hidden");
      DOM.homeRatingsStrip.classList.remove("hidden");
      DOM.ratingRapid.textContent = CC.store.ratings.rapid || "--";
      DOM.ratingBlitz.textContent = CC.store.ratings.blitz || "--";
      DOM.sessionsTodayCount.textContent = CC.store.sessionsToday;
    } else {
      DOM.homeGreeting.textContent = "Conecte sua conta";
      DOM.homeSubtitle.textContent = "Puxe seu rating e suas últimas partidas do Chess.com automaticamente.";
      DOM.homeConnectRow.classList.remove("hidden");
      DOM.btnChangeUser.classList.add("hidden");
      DOM.homeRatingsStrip.classList.add("hidden");
    }

    DOM.warmupSize.value = String(CC.store.warmupSize || 10);

    const c = CC.store.cycle;
    DOM.cycleHeading.textContent = `Ciclo #${c.num} do dia`;

    DOM.stepWarmup.classList.toggle("done", c.warmupDone);
    DOM.btnToggleWarmupDone.textContent = c.warmupDone ? "✓" : "1";
    DOM.btnStartWarmup.textContent = c.warmupDone ? "Refazer" : "Começar";
    DOM.btnStartWarmup.className = c.warmupDone ? "btn mini" : "btn primary mini";

    const qty = CC.store.warmupSize || 10;
    const weak = getWeakestBucket();
    DOM.stepWarmupDesc.textContent = weak
      ? `${qty} exercícios (foco em ${CC.BUCKET_TIPS[weak.key].name}, com ${weak.count} erro(s) salvos)`
      : `${qty} exercícios calibrados para nível ~${CC.getUserCalibratedRating()}`;

    DOM.stepPlay.classList.toggle("done", c.playedDone);
    DOM.btnTogglePlayDone.textContent = c.playedDone ? "✓" : "2";
    DOM.btnMarkPlayed.textContent = c.playedDone ? "✓ Feito" : "✓ Já joguei";

    DOM.stepReview.classList.toggle("done", c.reviewDone);
    DOM.btnToggleReviewDone.textContent = c.reviewDone ? "✓" : "3";
    DOM.stepReviewBadge.textContent = c.reviewDone ? "✓ Revisada" : "Pendente";
  };

  const checkCycleCompletion = () => {
    const c = CC.store.cycle;
    if (c.warmupDone && c.playedDone && c.reviewDone && !c.counted) {
      c.counted = true;
      CC.store.sessionsToday += 1;
      CC.saveStore();
      CC.Sound.success();
      CC.showToast(`🏆 Ciclo #${c.num} concluído! Clique em "Novo Ciclo" quando quiser fazer outro!`);
    } else {
      CC.saveStore();
    }
    renderHomeUI();
  };

  const startNewCycle = () => {
    CC.store.cycle = { num: CC.store.cycle.num + 1, warmupDone: false, playedDone: false, reviewDone: false, counted: false };
    CC.saveStore();
    renderHomeUI();
    CC.showToast(`↻ Ciclo #${CC.store.cycle.num} iniciado!`);
  };

  const undoCycleAction = () => {
    const c = CC.store.cycle;
    if (c.warmupDone || c.playedDone || c.reviewDone) {
      if (c.counted && CC.store.sessionsToday > 0) CC.store.sessionsToday--;
      CC.store.cycle = { num: c.num, warmupDone: false, playedDone: false, reviewDone: false, counted: false };
      CC.saveStore();
      renderHomeUI();
      CC.showToast(`↶ Passos do Ciclo #${c.num} limpos!`);
    } else if (c.num > 1) {
      CC.store.cycle.num -= 1;
      CC.saveStore();
      renderHomeUI();
      CC.showToast(`↶ Voltou para o Ciclo #${CC.store.cycle.num}`);
    } else {
      CC.showToast("Já está no Ciclo #1 limpo!");
    }
  };

  const connectAndLoadChessCom = async (usernameRaw = null) => {
    const username = (usernameRaw !== null ? usernameRaw : DOM.homeUserInput.value).trim().toLowerCase();
    if (!username) { CC.showToast("Digite seu usuário do Chess.com"); return; }

    DOM.btnHomeConnect.disabled = true;
    DOM.btnRefreshGames.disabled = true;
    DOM.homeGamesList.innerHTML = `<p class="sub">Buscando perfil e últimas partidas de <strong>${username}</strong>...</p>`;

    try {
      const statsRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats`);
      if (!statsRes.ok) throw new Error("Usuário não encontrado no Chess.com");
      const stats = await statsRes.json();

      CC.store.chesscomUser = username;
      CC.store.ratings.rapid = stats.chess_rapid?.last?.rating || null;
      CC.store.ratings.blitz = stats.chess_blitz?.last?.rating || null;
      CC.saveStore();
      renderHomeUI();

      const archRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
      const archData = archRes.ok ? await archRes.json() : { archives: [] };
      const archives = archData.archives || [];

      let games = [];
      for (let i = archives.length - 1; i >= Math.max(0, archives.length - 2) && games.length < 12; i--) {
        const gRes = await fetch(archives[i]);
        if (!gRes.ok) continue;
        const gData = await gRes.json();
        games = games.concat((gData.games || []).filter((g) => g.pgn).reverse());
      }

      st.homeGames = games.slice(0, 12);
      renderHomeGamesList();
    } catch (err) {
      DOM.homeGamesList.innerHTML = `<p class="sub">⚠️ ${err.message}. Para jogos contra robôs do Chess.com, use "📋 Colar PGN".</p>`;
    } finally {
      DOM.btnHomeConnect.disabled = false;
      DOM.btnRefreshGames.disabled = false;
    }
  };

  const renderHomeGamesList = () => {
    if (!st.homeGames.length) {
      DOM.homeGamesList.innerHTML = `<p class="sub">Nenhuma partida pública recente encontrada. Use "📋 Colar PGN" para partidas contra robôs!</p>`;
      return;
    }

    const user = CC.store.chesscomUser.toLowerCase();
    DOM.homeGamesList.innerHTML = "";

    st.homeGames.forEach((g) => {
      const isWhite = g.white.username.toLowerCase() === user;
      const opp = isWhite ? g.black : g.white;
      const me = isWhite ? g.white : g.black;
      const resMap = {
        win: "🟢 Vitória", checkmated: "🔴 Derrota", resigned: "🔴 Derrota", timeout: "🔴 Tempo",
        agreed: "⚪ Empate", stalemate: "⚪ Empate", repetition: "⚪ Empate", insufficient: "⚪ Empate"
      };
      const resLabel = resMap[me.result] || me.result;
      const dateStr = g.end_time ? new Date(g.end_time * 1000).toLocaleDateString("pt-BR") : "";
      const isReviewed = g.url && CC.store.reviewedGameUrls.includes(g.url);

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
        if (!CC.store.cycle.playedDone) {
          CC.store.cycle.playedDone = true;
          CC.saveStore();
          renderHomeUI();
        }
        switchTab("review");
        CC.Review.loadPgnIntoReview(g.pgn, isWhite ? "w" : "b", g.url || null, true);
      });
      DOM.homeGamesList.appendChild(btn);
    });
  };

  /* -----------------------------------------------------------------------
     4. TELA 3: TREINO (Meus Erros, Academia e Aquecimento no Seu Ritmo)
     ----------------------------------------------------------------------- */
  const updateMistakesUI = () => {
    const counts = getBucketCounts();
    DOM.mistakesCount.textContent = counts.all;
    Object.entries(counts).forEach(([k, val]) => {
      if (DOM.subCounts[k]) DOM.subCounts[k].textContent = val;
    });

    const showMistakes = tr.mode === "mistakes" && !tr.warmupActive;
    DOM.mistakesSubcatsWrap.classList.toggle("hidden", !showMistakes);
    DOM.academySubcatsWrap.classList.toggle("hidden", tr.mode !== "academy" || tr.warmupActive);

    DOM.trainModeBtns.forEach((b) => b.classList.toggle("active", b.dataset.mode === tr.mode));
    DOM.mistakesSubcatBtns.forEach((b) => b.classList.toggle("active", b.dataset.subcat === tr.mistakeSubcat));
    DOM.academySubcatBtns.forEach((b) => b.classList.toggle("active", b.dataset.cat === tr.academyCat));

    const weak = getWeakestBucket();
    if (showMistakes && weak) {
      const info = CC.BUCKET_TIPS[weak.key];
      DOM.mistakesDiagnosis.textContent = `📊 Maior ponto de melhoria: ${info.name} (${weak.count} erro${weak.count > 1 ? "s" : ""}). Dica: ${info.tip}`;
      DOM.mistakesDiagnosis.classList.remove("hidden");
    } else {
      DOM.mistakesDiagnosis.classList.add("hidden");
    }
  };

  const setPuzzleFeedback = (type, title, detail = "") => {
    if (!title) {
      DOM.puzzleFeedback.className = "feedback-box hidden";
      DOM.puzzleFeedback.innerHTML = "";
      return;
    }
    DOM.puzzleFeedback.className = `feedback-box ${type}`;
    DOM.puzzleFeedback.innerHTML = detail
      ? `<div>${title}</div><div style="font-weight:500;opacity:0.92;margin-top:5px;font-size:12.5px">💡 ${detail}</div>`
      : title;
  };

  const updateNextButtonLabel = () => {
    if (tr.warmupActive) {
      const isLast = tr.warmupIndex >= tr.warmupQueue.length - 1;
      if (tr.solvedCurrent) {
        DOM.btnPuzzleNext.textContent = isLast
          ? "🏁 Concluir Aquecimento"
          : `Próximo (${tr.warmupIndex + 2}/${tr.warmupQueue.length}) →`;
      } else {
        DOM.btnPuzzleNext.textContent = isLast ? "Finalizar →" : "Pular →";
      }
    } else {
      DOM.btnPuzzleNext.textContent = "Próximo →";
    }
  };

  const showSolvedExplanation = async (pz, headerText, type = "success") => {
    let why = explainPuzzleWhy(pz);
    setPuzzleFeedback(type, headerText, why);

    // Se for um erro real de partida com 1 lance, busca também a continuação curta no Stockfish!
    if (pz.category === "mistakes" && pz.moves.length === 1 && CC.Engine.isReady()) {
      const fenAfter = tr.chess.fen();
      const res = await CC.Engine.analyze(fenAfter, { depth: 8 });
      if (tr.current === pz && res.pv && res.pv.length) {
        const cont = CC.pvToSanLine(fenAfter, res.pv, 3);
        if (cont) {
          setPuzzleFeedback(type, headerText, `${why} Continuação provável: ${cont}.`);
        }
      }
    }
  };

  const startWarmupSession = () => {
    const targetCount = parseInt(CC.store.warmupSize || 10, 10);
    const queue = [];
    const usedIds = new Set();
    const addUnique = (pz) => { if (pz && !usedIds.has(pz.id)) { usedIds.add(pz.id); queue.push(pz); } };

    const weak = getWeakestBucket();
    if (weak) {
      CC.store.mistakes
        .filter((m) => (m.bucket || "meio_jogo") === weak.key)
        .sort((a, b) => (a.hits || 0) - (b.hits || 0))
        .slice(0, Math.ceil(targetCount * 0.5))
        .forEach(addUnique);
    }

    CC.store.mistakes
      .filter((m) => !usedIds.has(m.id))
      .sort((a, b) => (a.hits || 0) - (b.hits || 0))
      .slice(0, Math.ceil(targetCount * 0.35))
      .forEach(addUnique);

    const myRating = CC.getUserCalibratedRating();
    const academySorted = [...(window.CHESS_PUZZLES || [])].sort(
      (a, b) => Math.abs(a.rating - myRating) - Math.abs(b.rating - myRating)
    );
    for (const p of academySorted) {
      if (queue.length >= targetCount) break;
      addUnique(p);
    }

    if (!queue.length) { CC.showToast("⚠️ Nenhum exercício encontrado (confira o puzzles.js)."); return; }

    tr.warmupActive = true;
    tr.warmupQueue = queue;
    tr.warmupIndex = 0;

    switchTab("train");
    loadTrainPuzzle(queue[0]);
  };

  const getTrainList = () => {
    if (tr.mode === "mistakes") {
      const sub = tr.mistakeSubcat;
      const filtered = sub === "all"
        ? [...CC.store.mistakes]
        : CC.store.mistakes.filter((m) => (m.bucket || "meio_jogo") === sub);
      return filtered.sort((a, b) => (a.hits || 0) - (b.hits || 0));
    }
    const all = Array.isArray(window.CHESS_PUZZLES) ? window.CHESS_PUZZLES : [];
    const cat = tr.academyCat;
    if (cat === "recommended") {
      const r = CC.getUserCalibratedRating();
      return [...all].sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r));
    }
    if (cat === "mixed") return [...all];
    return all.filter((p) => p.category === cat).sort((a, b) => a.rating - b.rating);
  };

  const loadTrainPuzzle = (forceSpecific = null) => {
    updateMistakesUI();
    DOM.warmupBanner.classList.toggle("hidden", !tr.warmupActive);
    if (tr.warmupActive) {
      DOM.warmupSub.textContent = `Exercício ${tr.warmupIndex + 1} de ${tr.warmupQueue.length}`;
    }

    let chosen = forceSpecific;
    const list = tr.warmupActive ? tr.warmupQueue : getTrainList();

    if (!chosen) {
      if (!list.length) {
        tr.current = null;
        tr.chess = new Chess();
        st.flipped = false;
        CC.clearSelection();
        st.arrows = []; st.hintSq = null; st.lastMove = null; st.squareBadge = null;
        DOM.btnDeleteMistake.classList.add("hidden");
        DOM.openingPill.classList.add("hidden");

        DOM.puzzleThemeBadge.textContent = tr.mode === "mistakes" ? "Meus Erros" : "Aviso";
        DOM.puzzleDiffLabel.textContent = tr.mode === "mistakes" ? "0 salvos" : "";
        DOM.puzzleTitle.textContent = tr.mode === "mistakes" ? "Nenhum erro nesta caixinha ainda" : "Exercícios não carregados";
        DOM.puzzleDesc.textContent = tr.mode === "mistakes"
          ? "Revise uma partida do Chess.com e clique em 'Salvar Erros no Meu Treino' para treinar suas próprias gafes aqui!"
          : "Confira no GitHub se o arquivo puzzles.js está salvo com esse nome exato.";
        setPuzzleFeedback(null, "");
        updateNextButtonLabel();
        DOM.topName.textContent = "Adversário";
        DOM.bottomName.textContent = "Você";
        CC.renderBoard();
        return;
      }

      if (tr.mode === "mistakes") {
        const others = list.filter((p) => !tr.current || p.id !== tr.current.id);
        chosen = others.length ? others[0] : list[0];
      } else if (tr.academyCat === "mixed") {
        const pool = list.filter((p) => !tr.current || p.id !== tr.current.id);
        chosen = pool[Math.floor(Math.random() * pool.length)] || list[0];
      } else {
        const unsolved = list.filter((p) => !CC.store.solvedIds.includes(p.id));
        if (unsolved.length) chosen = unsolved[0];
        else {
          const others = list.filter((p) => !tr.current || p.id !== tr.current.id);
          chosen = others.length ? others[0] : list[0];
        }
      }
    }

    tr.current = chosen;
    tr.chess = new Chess(chosen.fen);
    tr.step = 0; tr.hintLevel = 0; tr.failedOnce = false; tr.locked = false; tr.solvedCurrent = false;

    const playerTurn = tr.chess.turn();
    st.flipped = playerTurn === "b";
    CC.clearSelection();
    st.lastMove = null; st.hintSq = null; st.arrows = []; st.squareBadge = null;
    DOM.openingPill.classList.add("hidden");

    const totalMoves = Math.ceil(chosen.moves.length / 2);
    const sideLabel = playerTurn === "w" ? "Brancas jogam" : "Pretas jogam";
    const isMistake = chosen.category === "mistakes";

    if (!tr.warmupActive && tr.mode === "academy" && tr.academyCat === "mixed") {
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

    DOM.btnDeleteMistake.classList.toggle("hidden", !isMistake || tr.warmupActive);
    setPuzzleFeedback(null, "");
    updateNextButtonLabel();

    if (tr.warmupActive) {
      DOM.puzzleProgressNote.textContent = `Aquecimento do Ciclo #${CC.store.cycle.num}`;
    } else if (isMistake) {
      DOM.puzzleProgressNote.textContent = `${list.length} erro(s) nesta caixinha • Refaça quantas vezes quiser!`;
    } else {
      const solved = list.filter((p) => CC.store.solvedIds.includes(p.id)).length;
      DOM.puzzleProgressNote.textContent = `Resolvidos: ${solved} de ${list.length} • Calibrado para nível ~${CC.getUserCalibratedRating()}`;
    }

    CC.updateEvalBar(0, null, false);
    DOM.topName.textContent = playerTurn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)";
    DOM.bottomName.textContent = playerTurn === "w" ? "Você (Brancas)" : "Você (Pretas)";
    CC.renderBoard();
  };

  const handleTrainMove = (from, to, promotion) => {
    const pz = tr.current;
    if (!pz) return;

    const expectedUci = pz.moves[tr.step];
    const playedUci = `${from}${to}${promotion || ""}`;
    const test = new Chess(tr.chess.fen());
    const moveObj = test.move({ from, to, promotion });
    if (!moveObj) return;

    const isLastMove = tr.step >= pz.moves.length - 1;
    const isMate = (pz.category && pz.category.startsWith("mate")) || pz.isMateMissed;
    const isCorrect =
      playedUci === expectedUci ||
      (playedUci.slice(0, 4) === expectedUci.slice(0, 4) && (!expectedUci[4] || playedUci[4] === expectedUci[4])) ||
      (isLastMove && isMate && test.in_checkmate());

    if (!isCorrect) {
      tr.failedOnce = true;
      CC.Sound.error();
      setPuzzleFeedback("error", "❌ Não é esse. Tente outro lance ou clique em Dica!");
      tr.chess.move({ from, to, promotion });
      st.lastMove = { from, to };
      st.squareBadge = { sq: to, cls: "blunder", text: "✕" };
      tr.locked = true;
      CC.renderBoard();
      setTimeout(() => {
        tr.chess.undo();
        st.lastMove = null; st.squareBadge = null; tr.locked = false;
        CC.renderBoard();
      }, 650);
      return;
    }

    tr.chess.move({ from, to, promotion });
    st.lastMove = { from, to };
    st.hintSq = null; st.arrows = []; tr.hintLevel = 0;
    st.squareBadge = { sq: to, cls: "best", text: "⭐" };

    if (tr.chess.in_check()) CC.Sound.check();
    else if (moveObj.captured) CC.Sound.capture();
    else CC.Sound.move();

    tr.step++;
    CC.renderBoard();

    if (tr.step >= pz.moves.length || tr.chess.in_checkmate()) {
      tr.solvedCurrent = true;
      CC.Sound.success();

      if (pz.category === "mistakes") {
        pz.hits = (pz.hits || 0) + 1;
        DOM.puzzleDiffLabel.textContent = `Acertado ${pz.hits}x`;
      } else if (!CC.store.solvedIds.includes(pz.id)) {
        CC.store.solvedIds.push(pz.id);
      }
      CC.saveStore();
      updateMistakesUI();
      updateNextButtonLabel();

      // Mostra a explicação do PORQUÊ funcionou e aguarda você clicar em Próximo!
      const isLastWarmup = tr.warmupActive && tr.warmupIndex >= tr.warmupQueue.length - 1;
      const header = isLastWarmup
        ? "🔥 Último exercício concluído! Clique em 'Concluir Aquecimento' quando terminar de ler."
        : "🎉 Perfeito! Leia a ideia abaixo e clique em Próximo quando estiver pronto:";
      showSolvedExplanation(pz, header, "success");
      return;
    }

    const rem = Math.ceil((pz.moves.length - tr.step) / 2);
    setPuzzleFeedback("info", `✅ Ótimo lance! Faltam ${rem} lance${rem > 1 ? "s" : ""}...`);
    tr.locked = true;

    setTimeout(() => {
      if (st.activeTab !== "train" || tr.current !== pz) return;
      const reply = pz.moves[tr.step];
      if (reply) {
        const rm = tr.chess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
        if (rm) {
          st.lastMove = { from: reply.slice(0, 2), to: reply.slice(2, 4) };
          st.squareBadge = null;
          if (rm.captured) CC.Sound.capture();
          else CC.Sound.move();
        }
      }
      tr.step++;
      tr.locked = false;
      CC.renderBoard();
    }, 520);
  };

  /* -----------------------------------------------------------------------
     5. Navegação Entre Abas & Eventos
     ----------------------------------------------------------------------- */
  const switchTab = (tabName) => {
    CC.Review.exitSpecialReviewModes(false);
    CC.clearSelection();
    st.arrows = []; st.hintSq = null; st.squareBadge = null;
    st.activeTab = tabName;

    DOM.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    const isHoje = tabName === "hoje";
    DOM.viewHoje.classList.toggle("hidden", !isHoje);
    DOM.viewWorkspace.classList.toggle("hidden", isHoje);
    DOM.panelReview.classList.toggle("active", tabName === "review");
    DOM.panelTrain.classList.toggle("active", tabName === "train");
    DOM.boardReviewBar.classList.toggle("hidden", tabName !== "review" || !st.review.fens.length);

    if (tabName === "hoje") {
      renderHomeUI();
    } else if (tabName === "review") {
      if (st.review.fens.length) CC.Review.goToReviewIndex(st.review.index);
      else {
        CC.updateEvalBar(0, null, false);
        DOM.openingPill.classList.add("hidden");
        DOM.topName.textContent = "Pretas";
        DOM.bottomName.textContent = "Brancas";
        CC.renderBoard();
      }
    } else if (tabName === "train") {
      if (!tr.warmupActive && !tr.current) {
        tr.mode = CC.store.mistakes.length > 0 ? "mistakes" : "academy";
        loadTrainPuzzle();
      } else if (tr.current) {
        updateMistakesUI();
        updateNextButtonLabel();
        CC.updateEvalBar(0, null, false);
        DOM.openingPill.classList.add("hidden");
        const turn = tr.chess.turn();
        st.flipped = turn === "b";
        DOM.topName.textContent = turn === "w" ? "Adversário (Pretas)" : "Adversário (Brancas)";
        DOM.bottomName.textContent = turn === "w" ? "Você (Brancas)" : "Você (Pretas)";
        CC.renderBoard();
      }
    }
  };

  const openPgnModal = () => { DOM.pgnModal.classList.remove("hidden"); DOM.pgnInput.focus(); };
  const closePgnModal = () => DOM.pgnModal.classList.add("hidden");

  const bindEvents = () => {
    DOM.navBtns.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
    DOM.btnSound.addEventListener("click", () => { DOM.btnSound.textContent = CC.Sound.toggle() ? "🔊" : "🔇"; });

    DOM.btnFlip.addEventListener("click", () => {
      st.flipped = !st.flipped;
      if (st.activeTab === "review" && st.review.fens.length) {
        DOM.topName.textContent = st.flipped ? st.review.whiteName : st.review.blackName;
        DOM.bottomName.textContent = st.flipped ? st.review.blackName : st.review.whiteName;
        const ev = (st.review.index > 0 && st.review.moves[st.review.index - 1].evalAfter) || { cp: 0, mate: null };
        if (st.review.analyzed) CC.updateEvalBar(ev.cp, ev.mate, true);
      }
      CC.renderBoard();
    });

    // Modal PGN
    DOM.btnOpenPgnTop.addEventListener("click", openPgnModal);
    DOM.btnHomePgn.addEventListener("click", openPgnModal);
    DOM.btnEmptyPgn.addEventListener("click", openPgnModal);
    DOM.btnClosePgn.addEventListener("click", closePgnModal);
    DOM.pgnModal.addEventListener("click", (e) => { if (e.target === DOM.pgnModal) closePgnModal(); });
    DOM.btnModalSample.addEventListener("click", () => { DOM.pgnInput.value = CC.SAMPLE_PGN; });
    DOM.btnLoadPgn.addEventListener("click", () => {
      const txt = DOM.pgnInput.value.trim();
      if (!txt) return;
      closePgnModal();
      switchTab("review");
      CC.Review.loadPgnIntoReview(txt, null, null, true);
    });

    // Hoje
    DOM.btnHomeConnect.addEventListener("click", () => connectAndLoadChessCom());
    DOM.homeUserInput.addEventListener("keydown", (e) => { if (e.key === "Enter") connectAndLoadChessCom(); });
    DOM.btnChangeUser.addEventListener("click", () => {
      DOM.homeUserInput.value = CC.store.chesscomUser;
      DOM.homeConnectRow.classList.remove("hidden");
      DOM.homeUserInput.focus();
    });
    DOM.btnRefreshGames.addEventListener("click", () => {
      if (CC.store.chesscomUser) connectAndLoadChessCom(CC.store.chesscomUser);
      else CC.showToast("Conecte seu usuário do Chess.com primeiro!");
    });
    DOM.btnDecSessions.addEventListener("click", () => {
      if (CC.store.sessionsToday > 0) {
        CC.store.sessionsToday -= 1;
        CC.saveStore();
        renderHomeUI();
        CC.showToast("Ciclos de hoje ajustados.");
      }
    });
    DOM.warmupSize.addEventListener("change", () => {
      CC.store.warmupSize = parseInt(DOM.warmupSize.value, 10) || 10;
      CC.saveStore();
      renderHomeUI();
    });
    DOM.btnStartWarmup.addEventListener("click", startWarmupSession);
    DOM.btnPrevCycle.addEventListener("click", undoCycleAction);
    DOM.btnNewCycle.addEventListener("click", startNewCycle);

    DOM.btnToggleWarmupDone.addEventListener("click", () => { CC.store.cycle.warmupDone = !CC.store.cycle.warmupDone; checkCycleCompletion(); });
    const togglePlay = () => { CC.store.cycle.playedDone = !CC.store.cycle.playedDone; checkCycleCompletion(); };
    DOM.btnTogglePlayDone.addEventListener("click", togglePlay);
    DOM.btnMarkPlayed.addEventListener("click", togglePlay);
    const toggleRev = () => { CC.store.cycle.reviewDone = !CC.store.cycle.reviewDone; checkCycleCompletion(); };
    DOM.btnToggleReviewDone.addEventListener("click", toggleRev);
    DOM.stepReviewBadge.addEventListener("click", toggleRev);

    // Revisão
    DOM.btnGoHomeGames.addEventListener("click", () => switchTab("hoje"));
    DOM.btnLoadSample.addEventListener("click", () => CC.Review.loadPgnIntoReview(CC.SAMPLE_PGN, "w", null, true));
    DOM.btnReanalyze.addEventListener("click", CC.Review.runFullGameAnalysis);
    DOM.reviewPerspective.addEventListener("change", () => {
      st.review.perspective = DOM.reviewPerspective.value;
      st.flipped = st.review.perspective === "b";
      CC.Review.renderMoveList();
      CC.Review.updateReportCard();
      CC.Review.goToReviewIndex(st.review.index);
    });
    DOM.btnNextKey.addEventListener("click", CC.Review.jumpToNextKeyMove);
    DOM.btnToggleExplore.addEventListener("click", CC.Review.toggleExploreMode);
    DOM.btnRetryBlunder.addEventListener("click", CC.Review.startRetryForCurrentMove);
    DOM.btnShowBestLine.addEventListener("click", CC.Review.playBestMoveLine);
    DOM.btnShowRefutation.addEventListener("click", CC.Review.playRefutation);
    DOM.btnExitRetry.addEventListener("click", () => CC.Review.exitSpecialReviewModes(true));
    DOM.btnSaveAllMistakes.addEventListener("click", CC.Review.saveAllMistakesFromGame);

    DOM.evalGraph.addEventListener("click", (e) => {
      if (!st.review.analyzed || !st.review.fens.length) return;
      const rect = DOM.evalGraph.getBoundingClientRect();
      const targetIdx = Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * (st.review.fens.length - 1));
      CC.Review.exitSpecialReviewModes(false);
      CC.Review.goToReviewIndex(targetIdx);
    });

    DOM.btnMoveStart.addEventListener("click", () => { CC.Review.exitSpecialReviewModes(false); CC.Review.goToReviewIndex(0); });
    DOM.btnMovePrev.addEventListener("click", () => { CC.Review.exitSpecialReviewModes(false); CC.Review.goToReviewIndex(st.review.index - 1); });
    DOM.btnMoveNext.addEventListener("click", () => { CC.Review.exitSpecialReviewModes(false); CC.Review.goToReviewIndex(st.review.index + 1); });
    DOM.btnMoveEnd.addEventListener("click", () => { CC.Review.exitSpecialReviewModes(false); CC.Review.goToReviewIndex(st.review.fens.length - 1); });

    window.addEventListener("keydown", (e) => {
      if (st.activeTab !== "review" || st.review.retryMode || st.review.exploreMode) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowLeft") CC.Review.goToReviewIndex(st.review.index - 1);
      if (e.key === "ArrowRight") CC.Review.goToReviewIndex(st.review.index + 1);
    });

    // Treino
    DOM.btnExitWarmup.addEventListener("click", () => { tr.warmupActive = false; loadTrainPuzzle(); });
    DOM.trainModeBtns.forEach((b) => b.addEventListener("click", () => { tr.warmupActive = false; tr.mode = b.dataset.mode; loadTrainPuzzle(); }));
    DOM.mistakesSubcatBtns.forEach((b) => b.addEventListener("click", () => { tr.mistakeSubcat = b.dataset.subcat; loadTrainPuzzle(); }));
    DOM.academySubcatBtns.forEach((b) => b.addEventListener("click", () => { tr.academyCat = b.dataset.cat; loadTrainPuzzle(); }));

    DOM.btnPuzzleHint.addEventListener("click", () => {
      const pz = tr.current;
      if (!pz || tr.solvedCurrent || tr.locked) return;
      const exp = pz.moves[tr.step];
      if (!exp) return;
      tr.failedOnce = true;
      const from = exp.slice(0, 2), to = exp.slice(2, 4);
      if (tr.hintLevel === 0) {
        tr.hintLevel = 1; st.hintSq = from;
        setPuzzleFeedback("info", `💡 Dica: mexa a peça destacada em ${from.toUpperCase()}.`);
      } else {
        st.hintSq = from; st.arrows = [{ from, to, color: "blue" }];
        setPuzzleFeedback("info", `💡 Dica completa: jogue de ${from.toUpperCase()} para ${to.toUpperCase()}.`);
      }
      CC.renderBoard();
    });

    DOM.btnPuzzleSolution.addEventListener("click", () => {
      const pz = tr.current;
      if (!pz || tr.solvedCurrent || tr.locked) return;
      tr.failedOnce = true; tr.locked = true;
      setPuzzleFeedback("info", "👁️ Mostrando a sequência correta...");
      const playStep = () => {
        if (st.activeTab !== "train" || tr.current !== pz) return;
        if (tr.step >= pz.moves.length) {
          tr.locked = false; tr.solvedCurrent = true;
          updateNextButtonLabel();
          showSolvedExplanation(pz, "👁️ Solução exibida! Entenda a ideia antes de seguir:", "info");
          return;
        }
        const u = pz.moves[tr.step];
        st.arrows = [{ from: u.slice(0, 2), to: u.slice(2, 4), color: "green" }];
        tr.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        st.lastMove = { from: u.slice(0, 2), to: u.slice(2, 4) };
        st.squareBadge = null;
        CC.Sound.move();
        tr.step++;
        CC.renderBoard();
        setTimeout(playStep, 900);
      };
      playStep();
    });

    DOM.btnPuzzleRetry.addEventListener("click", () => { if (tr.current) loadTrainPuzzle(tr.current); });

    DOM.btnPuzzleNext.addEventListener("click", () => {
      if (tr.warmupActive) {
        const nextIdx = tr.warmupIndex + 1;
        if (nextIdx < tr.warmupQueue.length) {
          tr.warmupIndex = nextIdx;
          loadTrainPuzzle(tr.warmupQueue[nextIdx]);
        } else {
          tr.warmupActive = false;
          CC.store.cycle.warmupDone = true;
          CC.saveStore();
          checkCycleCompletion();
          CC.showToast("🔥 Aquecimento concluído! Agora partiu jogar no Chess.com!");
          switchTab("hoje");
        }
      } else {
        loadTrainPuzzle();
      }
    });

    DOM.btnDeleteMistake.addEventListener("click", () => {
      const pz = tr.current;
      if (!pz || pz.category !== "mistakes") return;
      CC.store.mistakes = CC.store.mistakes.filter((m) => m.id !== pz.id);
      CC.saveStore();
      updateMistakesUI();
      CC.showToast("🗑️ Erro removido da lista!");
      loadTrainPuzzle();
    });
  };

  CC.Home = { renderHomeUI, renderHomeGamesList, checkCycleCompletion };
  CC.Train = { updateMistakesUI, handleTrainMove };

  const boot = () => {
    migrateMistakes();
    CC.setupBoardPointerEvents();
    bindEvents();
    updateMistakesUI();
    renderHomeUI();
    CC.Engine.init();
    if (CC.store.chesscomUser) connectAndLoadChessCom(CC.store.chesscomUser);
  };

  boot();
})();
