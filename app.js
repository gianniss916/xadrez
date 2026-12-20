import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.0.0-beta.8/+esm';

/* =========================================================
   1. PEÇAS SVG STAUNTON (Claras em Bege / Escuras em Café)
   ========================================================= */
const PIECE_PATHS = {
  p: 'M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z',
  r: 'M9 39h27v-3H9v3zm3-3v-4h21v4H12zm-1-22V9h4v2h5V9h5v2h5V9h4v5l-3 3H14l-3-3zm4 3h15v12.5H15V17zm-3 15.5l1.5-2.5h18l1.5 2.5H12z',
  n: 'M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3',
  b: 'M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2zm6-4c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2zM25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
  q: 'M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26zm0 0c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z',
  k: 'M22.5 11.63V6M20 8h5M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z'
};

function renderPieceSVG(piece) {
  const isWhite = piece.color === 'w';
  const fill = isWhite ? '#FDF9F3' : '#231C18';
  const stroke = isWhite ? '#2E231D' : '#EAE0D5';
  const sw = isWhite ? '1.8' : '1.4';
  return `<svg class="piece-svg" viewBox="0 0 45 45">
    <path d="${PIECE_PATHS[piece.type]}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/* =========================================================
   2. MOTOR TÁTICO EMBUTIDO (Alpha-Beta + PSTs — 100% Offline)
   ========================================================= */
const VAL = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const CENTER_BONUS = [
  0,0,0,0,0,0,0,0,
  0,5,5,5,5,5,5,0,
  0,5,15,20,20,15,5,0,
  0,5,20,30,30,20,5,0,
  0,5,20,30,30,20,5,0,
  0,5,15,20,20,15,5,0,
  0,5,5,5,5,5,5,0,
  0,0,0,0,0,0,0,0
];

function evaluateBoard(chess) {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -9999 : 9999;
  if (chess.isDraw()) return 0;
  let score = 0;
  const board = chess.board();
  let wBishops = 0, bBishops = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const idx = r * 8 + c;
      let v = VAL[p.type] + (p.type !== 'k' ? CENTER_BONUS[idx] * 0.6 : 0);
      if (p.type === 'p') v += p.color === 'w' ? (6 - r) * 8 : (r - 1) * 8;
      if (p.type === 'b') p.color === 'w' ? wBishops++ : bBishops++;
      score += p.color === 'w' ? v : -v;
    }
  }
  if (wBishops >= 2) score += 35; // Par de Bispos (Vídeo 1)
  if (bBishops >= 2) score -= 35;
  return score;
}

function searchBestMove(chess, depth = 2) {
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;
  moves.sort((a, b) => (b.captured ? VAL[b.captured] : 0) - (a.captured ? VAL[a.captured] : 0));

  const isMax = chess.turn() === 'w';
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  function alphabeta(d, alpha, beta, maximizing) {
    if (d === 0 || chess.isGameOver()) return evaluateBoard(chess);
    const ms = chess.moves({ verbose: true });
    ms.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));
    if (maximizing) {
      let maxEval = -Infinity;
      for (const m of ms) {
        chess.move(m);
        const ev = alphabeta(d - 1, alpha, beta, false);
        chess.undo();
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of ms) {
        chess.move(m);
        const ev = alphabeta(d - 1, alpha, beta, true);
        chess.undo();
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  for (const m of moves) {
    chess.move(m);
    const ev = alphabeta(depth - 1, -Infinity, Infinity, !isMax);
    chess.undo();
    if ((isMax && ev > bestScore) || (!isMax && ev < bestScore)) {
      bestScore = ev;
      bestMove = m;
    }
  }
  return { move: bestMove, score: bestScore };
}

/* =========================================================
   3. DADOS CURADOS (VÍDEO 1: RADAR, FINAIS & DEMO CHESS.COM)
   ========================================================= */
const RADAR_PUZZLES = [
  {
    title: 'Ameaça de Mate Pastor',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    orientation: 'b',
    lastMove: { from: 'd1', to: 'h5' },
    threatSquares: ['f7'],
    prompt: 'As Brancas acabaram de jogar Dh5! Passo 1: clique na casa/peça ameaçada de mate.',
    defendPrompt: 'Exato! f7 está sob ataque de mate. Passo 2: jogue a defesa correta!',
    goodMoves: ['g6', 'Qe7', 'Qf6', 'Nh6']
  },
  {
    title: 'Ataque Fegatello (Contra-ataque)',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
    orientation: 'b',
    lastMove: { from: 'f3', to: 'g5' },
    threatSquares: ['f7'],
    prompt: 'As Brancas jogaram Cg5! Qual casa crítica das Pretas está sendo atacada duas vezes?',
    defendPrompt: 'Boa! f7 está sob ataque. Bloqueie com d5 ou contra-ataque com Bc5 (dica do Vídeo 1)!',
    goodMoves: ['d5', 'Bc5']
  },
  {
    title: 'Bispo Sniper no Canto',
    fen: 'r2qk2r/p1p2ppp/bp1p1n2/8/3P4/2N3P1/PPP1PPBP/R1BQK2R b KQkq - 0 7',
    orientation: 'b',
    lastMove: { from: 'f1', to: 'g2' },
    threatSquares: ['a8'],
    prompt: 'As Brancas fianchetaram Bg2! Qual peça sua ficou pendurada na diagonal longa?',
    defendPrompt: 'Olho de águia! O bispo sniper mirava a Torre em a8. Salve ou bloqueie agora!',
    goodMoves: ['Rb8', 'Rc8', 'Bb7', 'c6', 'd5']
  },
  {
    title: 'Dama Agressiva (Ataque Duplo)',
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/2B1P2q/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
    orientation: 'w',
    lastMove: { from: 'd8', to: 'h4' },
    threatSquares: ['e4', 'f2'],
    prompt: 'As Pretas jogaram Dh4! Clique em uma das casas ameaçadas pela Dama.',
    defendPrompt: 'Perfeito! Ela ameaçava e4 com xeque e f2. Defenda com Df3, De2 ou Cc3!',
    goodMoves: ['Qf3', 'Qe2', 'Nc3', 'd3']
  }
];

const ENDGAME_DRILLS = [
  {
    title: 'Mate de Torre (Técnica da Caixa)',
    desc: 'Empurre o Rei preto para a borda e dê xeque-mate com sua Torre.',
    fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1',
    orientation: 'w'
  },
  {
    title: 'Rei e Peão — Oposição',
    desc: 'Ative seu Rei à frente do peão para garantir a promoção.',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    orientation: 'w'
  },
  {
    title: 'Simplificação (Estilo Carlsen)',
    desc: 'Você está ganho: troque peças para anular contra-jogo e vencer fácil.',
    fen: '4r1k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    orientation: 'w'
  },
  {
    title: 'Dama vs Peão na 7ª Fileira',
    desc: 'Aproxime seu Rei e impeça a promoção adversária.',
    fen: '8/8/8/5K2/8/8/2kp4/Q7 w - - 0 1',
    orientation: 'w'
  }
];

const DEMO_GAMES = [
  {
    label: 'Partida Demo — Erro Tático na Abertura',
    userColor: 'w',
    pgn: `[White "Jogador"]\n[Black "Rival_950"]\n[TimeControl "600"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 2. Nf3 {[%clk 0:09:55]} 2... Nc6 {[%clk 0:09:54]} 3. Bc4 {[%clk 0:09:50]} 3... Nf6 {[%clk 0:09:49]} 4. Nc3 {[%clk 0:09:45]} 4... Bc5 {[%clk 0:09:42]} 5. O-O {[%clk 0:09:38]} 5... O-O {[%clk 0:09:36]} 6. d3 {[%clk 0:09:30]} 6... d6 {[%clk 0:09:27]} 7. Bg5 {[%clk 0:09:22]} 7... h6 {[%clk 0:09:20]} 8. Bh4 {[%clk 0:09:15]} 8... g5 {[%clk 0:09:12]} 9. Nxg5 {[%clk 0:09:05]} 9... hxg5 {[%clk 0:09:00]} 10. Bxg5 {[%clk 0:08:52]} 10... Kg7 {[%clk 0:08:40]}`
  }
];

/* =========================================================
   4. ESTADO GLOBAL & PERSISTÊNCIA
   ========================================================= */
const STORAGE_KEY = 'noxchess_state_v1';
const todayKey = new Date().toISOString().slice(0, 10);

function loadState() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  if (saved.date !== todayKey) {
    saved.date = todayKey;
    saved.plan = { opening: false, middlegame: false, endgame: false };
    saved.radarSolved = [];
  }
  return {
    username: saved.username || '',
    avatar: saved.avatar || './icon.svg',
    ratings: saved.ratings || { rapid: '--', blitz: '--', bullet: '--' },
    games: saved.games || [],
    plan: saved.plan || { opening: false, middlegame: false, endgame: false },
    radarSolved: saved.radarSolved || [],
    coordsBest: saved.coordsBest || 0,
    showCoords: saved.showCoords !== undefined ? saved.showCoords : true,
    date: todayKey
  };
}

let state = loadState();
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* =========================================================
   5. ESTADO DO TABULEIRO E MODOS DE TREINO
   ========================================================= */
let currentMode = 'review';
let chess = new Chess();
let orientation = 'w';
let selectedSq = null;
let highlightSquares = {}; // { e4: 'last-move' | 'hint-good' | 'hint-threat' }

// Review state
let reviewMoves = [];
let reviewIndex = 0;
let reviewGameIdx = 0;
let reviewAnalysis = []; // { ply, evalBefore, evalAfter, drop, bestSan }
let reviewRetryMode = false;

// Radar state
let radarIdx = 0;
let radarStep = 1; // 1 = clicar na ameaça, 2 = jogar a defesa

// Coords state
let coordsRunning = false;
let coordsTarget = 'e4';
let coordsScore = 0;
let coordsTime = 30;
let coordsTimer = null;

// Endgame state
let endgameIdx = 0;

/* =========================================================
   6. INTEGRAÇÃO API PÚBLICA DO CHESS.COM
   ========================================================= */
async function syncChessCom(username) {
  const clean = username.trim().toLowerCase();
  if (!clean) return;
  const syncBtn = document.getElementById('btn-sync-top');
  const feedback = document.getElementById('connect-feedback');
  syncBtn.classList.add('spinning');
  if (feedback) feedback.textContent = 'Buscando perfil e últimas partidas no Chess.com...';

  try {
    const [profRes, statsRes, archRes] = await Promise.all([
      fetch(`https://api.chess.com/pub/player/${clean}`),
      fetch(`https://api.chess.com/pub/player/${clean}/stats`),
      fetch(`https://api.chess.com/pub/player/${clean}/games/archives`)
    ]);

    if (!profRes.ok) throw new Error('Usuário não encontrado no Chess.com');
    const prof = await profRes.json();
    const stats = statsRes.ok ? await statsRes.json() : {};
    const arch = archRes.ok ? await archRes.json() : { archives: [] };

    state.username = prof.username || clean;
    state.avatar = prof.avatar || './icon.svg';
    state.ratings = {
      rapid: stats.chess_rapid?.last?.rating || '--',
      blitz: stats.chess_blitz?.last?.rating || '--',
      bullet: stats.chess_bullet?.last?.rating || '--'
    };

    if (arch.archives && arch.archives.length) {
      const latestUrl = arch.archives[arch.archives.length - 1];
      const gamesRes = await fetch(latestUrl);
      const gamesData = await gamesRes.json();
      const recent = (gamesData.games || [])
        .filter((g) => g.pgn && g.rules === 'chess')
        .slice(-12)
        .reverse()
        .map((g) => {
          const isWhite = g.white?.username?.toLowerCase() === clean;
          const opp = isWhite ? g.black?.username : g.white?.username;
          const res = isWhite ? g.white?.result : g.black?.result;
          return {
            label: `vs ${opp} (${res}) • ${g.time_class || ''}`,
            userColor: isWhite ? 'w' : 'b',
            pgn: g.pgn,
            result: res,
            timeClass: g.time_class
          };
        });
      state.games = recent;
    }

    saveState();
    renderAll();
    if (feedback) feedback.textContent = `Conectado! ${state.games.length} partidas recentes importadas.`;
  } catch (err) {
    if (feedback) feedback.textContent = `Erro: ${err.message}. Verifique o nick.`;
  } finally {
    syncBtn.classList.remove('spinning');
  }
}

/* =========================================================
   7. RENDERIZAÇÃO DA HOME, PERFIL E RAIO-X
   ========================================================= */
function renderHeaderAndHome() {
  document.getElementById('header-username').textContent = state.username || 'Jogador';
  document.getElementById('header-avatar').src = state.avatar || './icon.svg';
  document.getElementById('header-rating').textContent = `Rapid ${state.ratings.rapid}`;

  const now = new Date();
  document.getElementById('today-date').textContent = now.toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric'
  });

  // Plano 20-40-40
  document.querySelectorAll('#plan-20-40-40 .dashed-item').forEach((btn) => {
    const key = btn.dataset.plan;
    btn.classList.toggle('done', !!state.plan[key]);
  });

  // Subtítulo do Card Azul
  const sub = document.getElementById('card-review-subtitle');
  sub.textContent = state.games.length
    ? `${state.games.length} partidas sincronizadas prontas para análise`
    : 'Conecte no Perfil ou teste agora no modo Demo';

  // Progresso do Radar (Anel SVG)
  const solved = state.radarSolved.length;
  const total = RADAR_PUZZLES.length;
  const pct = Math.round((solved / total) * 100);
  document.getElementById('radar-progress-text').textContent = `${solved} de ${total} concluídos`;
  document.getElementById('radar-progress-pct').textContent = `${pct}%`;
  const circ = 163.36;
  document.getElementById('radar-ring-circle').style.strokeDashoffset = circ - (circ * pct) / 100;
}

function renderProfile() {
  document.getElementById('input-chess-username').value = state.username || '';
  document.getElementById('toggle-coords').checked = state.showCoords;
  document.getElementById('profile-stats').innerHTML = `
    <div class="stat-box"><small>Rapid</small><strong>${state.ratings.rapid}</strong></div>
    <div class="stat-box"><small>Blitz</small><strong>${state.ratings.blitz}</strong></div>
    <div class="stat-box"><small>Bullet</small><strong>${state.ratings.bullet}</strong></div>
  `;
}

function renderXRay() {
  const games = state.games.length ? state.games : DEMO_GAMES;
  let castledBy10 = 0;
  let earlyQueen = 0;
  let repeatedPiece = 0;
  let bishopTrades = 0;
  let totalClocksParsed = 0;
  let openingTimeSum = 0;
  let midTimeSum = 0;

  games.forEach((g) => {
    const c = new Chess();
    try { c.loadPgn(g.pgn); } catch { return; }
    const hist = c.history({ verbose: true });
    const myMoves = hist.filter((m) => m.color === g.userColor);

    if (myMoves.slice(0, 10).some((m) => m.san === 'O-O' || m.san === 'O-O-O')) castledBy10++;
    if (myMoves.slice(0, 6).some((m) => m.piece === 'q')) earlyQueen++;

    // Checa se mexeu mesma peça leve 2x nos primeiros 8 lances
    const movedTargets = new Set();
    let rep = false;
    myMoves.slice(0, 8).forEach((m) => {
      if ((m.piece === 'n' || m.piece === 'b') && movedTargets.has(m.from)) rep = true;
      movedTargets.add(m.to);
    });
    if (rep) repeatedPiece++;

    // Checa troca de bispo por cavalo nos primeiros 12 lances
    if (myMoves.slice(0, 12).some((m) => m.piece === 'b' && m.captured === 'n')) bishopTrades++;

    // Relógio nos PGNs do Chess.com
    const clkMatches = [...g.pgn.matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (clkMatches.length >= 10) {
      totalClocksParsed++;
      const secs = clkMatches.map((m) => (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]));
      const mySecs = secs.filter((_, i) => (g.userColor === 'w' ? i % 2 === 0 : i % 2 === 1));
      if (mySecs.length >= 8) {
        openingTimeSum += Math.max(0, mySecs[0] - mySecs[Math.min(7, mySecs.length - 1)]);
        midTimeSum += Math.max(0, mySecs[Math.min(7, mySecs.length - 1)] - mySecs[mySecs.length - 1]);
      }
    }
  });

  const n = games.length || 1;
  const pctCastle = Math.round((castledBy10 / n) * 100);
  const pctNoEarlyQ = Math.round(((n - earlyQueen) / n) * 100);
  const pctDev = Math.round(((n - repeatedPiece) / n) * 100);
  const avgOpenSec = totalClocksParsed ? Math.round(openingTimeSum / totalClocksParsed) : 45;
  const avgMidSec = totalClocksParsed ? Math.round(midTimeSum / totalClocksParsed) : 180;

  document.getElementById('xray-content').innerHTML = `
    <div class="metric-card">
      <div class="metric-top"><strong>Roque até o lance 10</strong><span class="metric-val">${pctCastle}%</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pctCastle}%"></div></div>
      <p class="metric-tip">Regra de Ouro: proteger o Rei cedo evita ataques surpresa e blunders no centro.</p>
    </div>
    <div class="metric-card">
      <div class="metric-top"><strong>Disciplina com a Dama</strong><span class="metric-val">${pctNoEarlyQ}%</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pctNoEarlyQ}%"></div></div>
      <p class="metric-tip">Você evitou tirar a Dama antes do lance 6 em ${n - earlyQueen} de ${n} partidas.</p>
    </div>
    <div class="metric-card">
      <div class="metric-top"><strong>Desenvolvimento Limpo</strong><span class="metric-val">${pctDev}%</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pctDev}%"></div></div>
      <p class="metric-tip">Evite mexer o mesmo Cavalo ou Bispo duas vezes antes de desenvolver todas as peças.</p>
    </div>
    <div class="metric-card">
      <div class="metric-top"><strong>Par de Bispos & Relógio</strong><span class="metric-val">${avgOpenSec}s / ${avgMidSec}s</span></div>
      <p class="metric-tip">Média gasta na Abertura (${avgOpenSec}s) vs Meio-Jogo (${avgMidSec}s). Trocas precoces de Bispo por Cavalo detectadas em <strong>${bishopTrades}</strong> partidas — guarde o par de bispos em posições abertas!</p>
    </div>
  `;
}

/* =========================================================
   8. TABULEIRO INTERATIVO
   ========================================================= */
function updateEvalBar(scoreCp) {
  const clamped = Math.max(-600, Math.min(600, scoreCp));
  const whitePct = 50 + (clamped / 600) * 45;
  document.getElementById('eval-bar-fill').style.height = `${whitePct}%`;
  const val = (scoreCp / 100).toFixed(1);
  document.getElementById('eval-score').textContent = scoreCp > 0 ? `+${val}` : val;
}

function renderBoard() {
  const boardEl = document.getElementById('chessboard');
  boardEl.classList.toggle('hide-coords', !state.showCoords || (currentMode === 'coords' && coordsRunning));
  boardEl.innerHTML = '';

  const files = orientation === 'w' ? ['a','b','c','d','e','f','g','h'] : ['h','g','f','e','d','c','b','a'];
  const ranks = orientation === 'w' ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];

  const legalTargets = new Set();
  if (selectedSq) {
    chess.moves({ square: selectedSq, verbose: true }).forEach((m) => legalTargets.add(m.to));
  }

  ranks.forEach((r, ri) => {
    files.forEach((f, fi) => {
      const sqName = `${f}${r}`;
      const isLight = (r + f.charCodeAt(0)) % 2 !== 0;
      const piece = chess.get(sqName);
      const sq = document.createElement('div');
      sq.className = `sq ${isLight ? 'light' : 'dark'}`;
      if (selectedSq === sqName) sq.classList.add('selected');
      if (highlightSquares[sqName]) sq.classList.add(highlightSquares[sqName]);
      if (legalTargets.has(sqName)) {
        sq.classList.add('legal');
        if (piece) sq.classList.add('has-piece');
      }

      if (fi === 0) sq.innerHTML += `<span class="coord-rank">${r}</span>`;
      if (ri === 7) sq.innerHTML += `<span class="coord-file">${f}</span>`;
      if (piece) sq.innerHTML += renderPieceSVG(piece);

      sq.addEventListener('click', () => handleSquareClick(sqName));
      boardEl.appendChild(sq);
    });
  });

  if (currentMode !== 'coords') {
    updateEvalBar(evaluateBoard(chess));
  }
}

function handleSquareClick(sq) {
  // MODO COORDENADAS
  if (currentMode === 'coords') {
    if (!coordsRunning) return;
    if (sq === coordsTarget) {
      coordsScore++;
      highlightSquares = { [sq]: 'hint-good' };
      nextCoordTarget();
    } else {
      highlightSquares = { [sq]: 'hint-threat' };
    }
    renderBoard();
    renderCoordsControls();
    return;
  }

  // MODO RADAR - PASSO 1 (IDENTIFICAR AMEAÇA)
  if (currentMode === 'radar' && radarStep === 1) {
    const puz = RADAR_PUZZLES[radarIdx];
    if (puz.threatSquares.includes(sq)) {
      radarStep = 2;
      highlightSquares = { [sq]: 'hint-good' };
      setStatus(`<span class="tag tag-blue">Ameaça achada!</span> ${puz.defendPrompt}`);
    } else {
      highlightSquares = { [sq]: 'hint-threat', [puz.lastMove.to]: 'last-move' };
      setStatus(`<span class="tag tag-berry">Quase!</span> Olhe o último lance do oponente (${puz.lastMove.to}) e veja qual peça sua ficou sem defesa ou em perigo.`);
    }
    renderBoard();
    return;
  }

  // MOVIMENTAÇÃO NORMAL (REVIEW RETRY, RADAR PASSO 2, FINAIS)
  if (currentMode === 'review' && !reviewRetryMode) return;

  const piece = chess.get(sq);
  if (selectedSq && selectedSq !== sq) {
    const moveAttempt = tryMove(selectedSq, sq);
    if (moveAttempt) return;
  }
  if (piece && piece.color === chess.turn()) {
    selectedSq = sq;
    renderBoard();
  } else {
    selectedSq = null;
    renderBoard();
  }
}

function tryMove(from, to) {
  let move;
  try {
    move = chess.move({ from, to, promotion: 'q' });
  } catch {
    return false;
  }
  if (!move) return false;
  selectedSq = null;
  highlightSquares = { [from]: 'last-move', [to]: 'last-move' };

  if (currentMode === 'radar') {
    const puz = RADAR_PUZZLES[radarIdx];
    if (puz.goodMoves.includes(move.san)) {
      highlightSquares[to] = 'hint-good';
      if (!state.radarSolved.includes(radarIdx)) {
        state.radarSolved.push(radarIdx);
        if (state.radarSolved.length >= 2) state.plan.middlegame = true;
        saveState();
        renderHeaderAndHome();
      }
      setStatus(`<span class="tag tag-blue">Excelente! (${move.san})</span> Você viu a ameaça e respondeu certo!`);
    } else {
      chess.undo();
      highlightSquares = { [to]: 'hint-threat' };
      setStatus(`<span class="tag tag-berry">Ainda não!</span> ${move.san} não resolve a ameaça principal. Tente outro lance!`);
    }
    renderBoard();
    return true;
  }

  if (currentMode === 'review' && reviewRetryMode) {
    const info = reviewAnalysis.find((a) => a.ply === reviewIndex);
    const evalAfterTry = evaluateBoard(chess);
    const userIsWhite = orientation === 'w';
    const good = info && (move.san === info.bestSan || (userIsWhite ? evalAfterTry >= info.evalBefore - 60 : evalAfterTry <= info.evalBefore + 60));
    if (good) {
      reviewRetryMode = false;
      highlightSquares[to] = 'hint-good';
      setStatus(`<span class="tag tag-blue">Acertou! (${move.san})</span> Muito melhor do que o lance da partida!`);
    } else {
      chess.undo();
      setStatus(`<span class="tag tag-berry">Tente de novo!</span> Use o checklist Xeques → Capturas → Ameaças. Dica: o motor sugere <strong>${info?.bestSan || 'outro lance'}</strong>.`);
    }
    renderBoard();
    return true;
  }

  if (currentMode === 'endgame') {
    renderBoard();
    if (chess.isCheckmate()) {
      state.plan.endgame = true;
      saveState();
      renderHeaderAndHome();
      setStatus(`<span class="tag tag-blue">Xeque-Mate!</span> Final concluído com sucesso!`);
      return true;
    }
    if (chess.isDraw()) {
      setStatus(`<span class="tag tag-berry">Empate / Afogamento!</span> Cuidado com afogamento (Vídeo 1). Reinicie e tente de novo!`);
      return true;
    }
    setTimeout(() => {
      const reply = searchBestMove(chess, 2);
      if (reply?.move) {
        chess.move(reply.move);
        highlightSquares = { [reply.move.from]: 'last-move', [reply.move.to]: 'last-move' };
        renderBoard();
      }
    }, 320);
    return true;
  }
  return true;
}

function setStatus(html) {
  document.getElementById('train-status-card').innerHTML = html;
}

/* =========================================================
   9. MODOS DE TREINO (REVIEW / RADAR / COORDS / FINAIS)
   ========================================================= */
function switchTrainMode(mode) {
  currentMode = mode;
  stopCoordsTimer();
  selectedSq = null;
  highlightSquares = {};
  document.querySelectorAll('#train-mode-pills .mode-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.mode === mode);
  });

  if (mode === 'review') initReviewMode();
  if (mode === 'radar') initRadarMode();
  if (mode === 'coords') initCoordsMode();
  if (mode === 'endgame') initEndgameMode();
}

/* --- MODO REVIEW CHESS.COM --- */
function initReviewMode() {
  const games = state.games.length ? state.games : DEMO_GAMES;
  if (reviewGameIdx >= games.length) reviewGameIdx = 0;
  const g = games[reviewGameIdx];
  orientation = g.userColor;
  reviewRetryMode = false;

  const temp = new Chess();
  try { temp.loadPgn(g.pgn); } catch { temp.reset(); }
  reviewMoves = temp.history({ verbose: true });

  // Analisa erros do usuário com motor embutido (rápido)
  reviewAnalysis = [];
  const scan = new Chess();
  reviewMoves.forEach((m, i) => {
    const evBefore = evaluateBoard(scan);
    const isUserTurn = m.color === g.userColor;
    let bestSan = m.san;
    if (isUserTurn && i >= 4 && i <= 45) {
      const best = searchBestMove(scan, 1);
      if (best?.move) bestSan = best.move.san;
    }
    scan.move(m);
    const evAfter = evaluateBoard(scan);
    const drop = g.userColor === 'w' ? (evBefore - evAfter) : (evAfter - evBefore);
    if (isUserTurn && drop >= 130) {
      reviewAnalysis.push({ ply: i, played: m.san, bestSan, drop, evalBefore: evBefore });
    }
  });

  reviewIndex = reviewAnalysis.length ? reviewAnalysis[0].ply : 0;
  loadReviewPosition();
}

function loadReviewPosition() {
  chess.reset();
  for (let i = 0; i < reviewIndex; i++) chess.move(reviewMoves[i]);
  highlightSquares = {};
  if (reviewIndex > 0) {
    const prev = reviewMoves[reviewIndex - 1];
    highlightSquares = { [prev.from]: 'last-move', [prev.to]: 'last-move' };
  }

  const blunderHere = reviewAnalysis.find((a) => a.ply === reviewIndex);
  if (blunderHere) {
    setStatus(`<span class="tag tag-berry">Blunder no lance ${Math.floor(reviewIndex / 2) + 1}</span> Você jogou <strong>${blunderHere.played}</strong> (perdeu ~${(blunderHere.drop / 100).toFixed(1)} pts). Clique em <strong>Refazer Lance</strong> e ache a melhor jogada!`);
  } else {
    setStatus(`<span class="tag">Game Review</span> Lance ${Math.floor(reviewIndex / 2)} de ${Math.ceil(reviewMoves.length / 2)} • <strong>${reviewAnalysis.length}</strong> erros críticos detectados nesta partida.`);
  }
  renderBoard();
  renderReviewControls();
}

function renderReviewControls() {
  const games = state.games.length ? state.games : DEMO_GAMES;
  const opts = games.map((g, i) => `<option value="${i}" ${i === reviewGameIdx ? 'selected' : ''}>${g.label}</option>`).join('');
  const blunderHere = reviewAnalysis.find((a) => a.ply === reviewIndex);

  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <select id="review-game-select" class="game-select">${opts}</select>
      <div class="btn-row">
        <button class="action-btn" id="rev-prev">◀ Voltar</button>
        <button class="action-btn" id="rev-next">Avançar ▶</button>
        <button class="action-btn blue" id="rev-next-blunder">Próx. Erro</button>
      </div>
      ${blunderHere ? `
        <div class="btn-row" style="margin-top:8px">
          <button class="action-btn primary" id="rev-retry">${reviewRetryMode ? 'Jogue no Tabuleiro!' : 'Refazer este Lance'}</button>
          <button class="action-btn beige" id="rev-show-best">Ver Melhor (${blunderHere.bestSan})</button>
        </div>
        <div class="cca-bar">
          <span class="cca-chip" onclick="this.classList.toggle('checked')">1. Xeques</span>
          <span class="cca-chip" onclick="this.classList.toggle('checked')">2. Capturas</span>
          <span class="cca-chip" onclick="this.classList.toggle('checked')">3. Ameaças</span>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('review-game-select').onchange = (e) => {
    reviewGameIdx = Number(e.target.value);
    initReviewMode();
  };
  document.getElementById('rev-prev').onclick = () => {
    reviewRetryMode = false;
    if (reviewIndex > 0) { reviewIndex--; loadReviewPosition(); }
  };
  document.getElementById('rev-next').onclick = () => {
    reviewRetryMode = false;
    if (reviewIndex < reviewMoves.length) { reviewIndex++; loadReviewPosition(); }
  };
  document.getElementById('rev-next-blunder').onclick = () => {
    reviewRetryMode = false;
    if (!reviewAnalysis.length) return;
    const next = reviewAnalysis.find((a) => a.ply > reviewIndex) || reviewAnalysis[0];
    reviewIndex = next.ply;
    loadReviewPosition();
  };
  if (blunderHere) {
    document.getElementById('rev-retry').onclick = () => {
      reviewRetryMode = true;
      setStatus(`<span class="tag tag-blue">Sua vez!</span> Use o checklist CCA (Xeques → Capturas → Ameaças) e faça o lance no tabuleiro.`);
      renderReviewControls();
    };
    document.getElementById('rev-show-best').onclick = () => {
      reviewRetryMode = false;
      chess.move(blunderHere.bestSan);
      const last = chess.history({ verbose: true }).pop();
      highlightSquares = { [last.from]: 'hint-good', [last.to]: 'hint-good' };
      setStatus(`<span class="tag">Melhor Lance: ${blunderHere.bestSan}</span> Observe como ele melhora suas peças e evita a perda de material.`);
      renderBoard();
    };
  }
}

/* --- MODO RADAR DE AMEAÇAS --- */
function initRadarMode() {
  const puz = RADAR_PUZZLES[radarIdx];
  chess.load(puz.fen);
  orientation = puz.orientation;
  radarStep = 1;
  highlightSquares = { [puz.lastMove.from]: 'last-move', [puz.lastMove.to]: 'last-move' };
  setStatus(`<span class="tag tag-brown">${puz.title}</span> ${puz.prompt}`);
  renderBoard();
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="btn-row">
        <button class="action-btn" id="radar-prev">◀ Anterior</button>
        <button class="action-btn primary" id="radar-next">Próximo Radar ▶</button>
      </div>
    </div>
  `;
  document.getElementById('radar-prev').onclick = () => {
    radarIdx = (radarIdx - 1 + RADAR_PUZZLES.length) % RADAR_PUZZLES.length;
    initRadarMode();
  };
  document.getElementById('radar-next').onclick = () => {
    radarIdx = (radarIdx + 1) % RADAR_PUZZLES.length;
    initRadarMode();
  };
}

/* --- MODO COORDENADAS --- */
function initCoordsMode() {
  chess.reset();
  orientation = 'w';
  coordsRunning = false;
  coordsScore = 0;
  coordsTime = 30;
  setStatus(`<span class="tag tag-blue">Visão Espacial</span> Clique rápido na casa pedida sem olhar as letras! Acaba com o "bispo sniper" esquecido.`);
  renderBoard();
  renderCoordsControls();
}

function nextCoordTarget() {
  const f = 'abcdefgh'[Math.floor(Math.random() * 8)];
  const r = 1 + Math.floor(Math.random() * 8);
  coordsTarget = `${f}${r}`;
}

function stopCoordsTimer() {
  if (coordsTimer) clearInterval(coordsTimer);
  coordsTimer = null;
  coordsRunning = false;
}

function renderCoordsControls() {
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="coord-meta">
        <span>Tempo: ${coordsTime}s</span>
        <span>Pontos: ${coordsScore} (Recorde: ${state.coordsBest})</span>
      </div>
      <div class="coord-target">
        <div class="big-sq">${coordsRunning ? coordsTarget.toUpperCase() : '—'}</div>
      </div>
      <div class="btn-row">
        <button class="action-btn blue" id="btn-start-coords">${coordsRunning ? 'Reiniciar' : 'Começar 30s'}</button>
        <button class="action-btn" id="btn-flip-coords">Virar (${orientation === 'w' ? 'Brancas' : 'Pretas'})</button>
      </div>
    </div>
  `;
  document.getElementById('btn-start-coords').onclick = () => {
    stopCoordsTimer();
    coordsRunning = true;
    coordsScore = 0;
    coordsTime = 30;
    nextCoordTarget();
    highlightSquares = {};
    renderBoard();
    renderCoordsControls();
    coordsTimer = setInterval(() => {
      coordsTime--;
      if (coordsTime <= 0) {
        stopCoordsTimer();
        if (coordsScore > state.coordsBest) state.coordsBest = coordsScore;
        state.plan.opening = true;
        saveState();
        renderHeaderAndHome();
        setStatus(`<span class="tag tag-blue">Tempo esgotado!</span> Você acertou <strong>${coordsScore}</strong> casas em 30s!`);
        renderBoard();
      }
      renderCoordsControls();
    }, 1000);
  };
  document.getElementById('btn-flip-coords').onclick = () => {
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard();
    renderCoordsControls();
  };
}

/* --- MODO FINAIS ESSENCIAIS (40%) --- */
function initEndgameMode() {
  const d = ENDGAME_DRILLS[endgameIdx];
  chess.load(d.fen);
  orientation = d.orientation;
  highlightSquares = {};
  setStatus(`<span class="tag">${d.title}</span> ${d.desc}`);
  renderBoard();
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="btn-row">
        <button class="action-btn" id="end-reset">Reiniciar</button>
        <button class="action-btn primary" id="end-next">Próximo Final (${endgameIdx + 1}/${ENDGAME_DRILLS.length})</button>
      </div>
    </div>
  `;
  document.getElementById('end-reset').onclick = () => initEndgameMode();
  document.getElementById('end-next').onclick = () => {
    endgameIdx = (endgameIdx + 1) % ENDGAME_DRILLS.length;
    initEndgameMode();
  };
}

/* =========================================================
   10. NAVEGAÇÃO & EVENTOS
   ========================================================= */
function navigateTo(viewName) {
  stopCoordsTimer();
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`view-${viewName}`).classList.add('active');
  document.querySelectorAll('.floating-nav .nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewName);
  });
  if (viewName === 'train') switchTrainMode(currentMode);
  if (viewName === 'xray') renderXRay();
  if (viewName === 'profile') renderProfile();
}

document.querySelectorAll('.floating-nav .nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => navigateTo(btn.dataset.view));
});

document.querySelectorAll('#train-mode-pills .mode-pill').forEach((pill) => {
  pill.addEventListener('click', () => switchTrainMode(pill.dataset.mode));
});

document.querySelectorAll('#plan-20-40-40 .dashed-item').forEach((item) => {
  item.addEventListener('click', () => {
    const key = item.dataset.plan;
    state.plan[key] = !state.plan[key];
    saveState();
    renderHeaderAndHome();
  });
});

document.getElementById('btn-start-review').onclick = () => { currentMode = 'review'; navigateTo('train'); };
document.getElementById('card-radar-trigger').onclick = () => { currentMode = 'radar'; navigateTo('train'); };
document.getElementById('btn-go-coords').onclick = () => { currentMode = 'coords'; navigateTo('train'); };
document.getElementById('btn-go-endgame').onclick = () => { currentMode = 'endgame'; navigateTo('train'); };
document.getElementById('btn-go-xray').onclick = () => navigateTo('xray');
document.getElementById('btn-refresh-xray').onclick = () => {
  if (state.username) syncChessCom(state.username);
  else renderXRay();
};

document.getElementById('btn-sync-top').onclick = () => {
  if (state.username) syncChessCom(state.username);
  else navigateTo('profile');
};

document.getElementById('btn-connect-chess').onclick = () => {
  const nick = document.getElementById('input-chess-username').value;
  syncChessCom(nick);
};

document.getElementById('toggle-coords').onchange = (e) => {
  state.showCoords = e.target.checked;
  saveState();
  renderBoard();
};

document.getElementById('btn-reset-progress').onclick = () => {
  state.plan = { opening: false, middlegame: false, endgame: false };
  state.radarSolved = [];
  saveState();
  renderHeaderAndHome();
  alert('Progresso diário zerado!');
};

function renderAll() {
  renderHeaderAndHome();
  renderProfile();
  renderXRay();
}

// Registrar Service Worker (PWA)
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

renderAll();
