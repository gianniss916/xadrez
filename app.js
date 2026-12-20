import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.0.0-beta.8/+esm';

/* =========================================================
   1. PEÇAS SVG STAUNTON (Branco Off-White / Preto Café)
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
  const fill = isWhite ? '#FAF8F5' : '#1E1A17';
  const stroke = isWhite ? '#241E1A' : '#EAE4DC';
  const sw = isWhite ? '1.8' : '1.4';
  return `<svg class="piece-svg" viewBox="0 0 45 45">
    <path d="${PIECE_PATHS[piece.type]}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/* =========================================================
   2. STOCKFISH 10 REAL (WEB WORKER) + FALLBACK OFFLINE
   ========================================================= */
let sfWorker = null;
let sfReady = false;
let sfBusy = false;

function initStockfish() {
  return new Promise((resolve) => {
    if (sfReady && sfWorker) return resolve(true);
    try {
      const code = `importScripts('https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js');`;
      const blob = new Blob([code], { type: 'application/javascript' });
      sfWorker = new Worker(URL.createObjectURL(blob));
      const timer = setTimeout(() => resolve(false), 4500);
      sfWorker.onmessage = (e) => {
        if (String(e.data).includes('uciok')) {
          clearTimeout(timer);
          sfReady = true;
          resolve(true);
        }
      };
      sfWorker.onerror = () => { clearTimeout(timer); resolve(false); };
      sfWorker.postMessage('uci');
    } catch {
      resolve(false);
    }
  });
}

function evalWithStockfish(fen, depth = 8) {
  return new Promise((resolve) => {
    if (!sfReady || !sfWorker) return resolve(null);
    const turn = fen.split(' ')[1];
    let lastCp = 0;
    let bestUci = null;

    const handler = (e) => {
      const line = String(e.data);
      const cpMatch = line.match(/score cp (-?\d+)/);
      const mateMatch = line.match(/score mate (-?\d+)/);
      if (cpMatch) {
        const raw = parseInt(cpMatch[1], 10);
        lastCp = turn === 'w' ? raw : -raw;
      } else if (mateMatch) {
        const m = parseInt(mateMatch[1], 10);
        const raw = m > 0 ? 10000 - m * 10 : -10000 - m * 10;
        lastCp = turn === 'w' ? raw : -raw;
      }
      if (line.startsWith('bestmove')) {
        bestUci = line.split(' ')[1] || null;
        sfWorker.removeEventListener('message', handler);
        resolve({ cp: lastCp, bestUci });
      }
    };

    sfWorker.addEventListener('message', handler);
    sfWorker.postMessage(`position fen ${fen}`);
    sfWorker.postMessage(`go depth ${depth}`);
  });
}

// Fallback tático offline com Quiescence (captura peças penduradas mesmo offline!)
const VAL = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
function staticEval(c) {
  if (c.isCheckmate()) return c.turn() === 'w' ? -9999 : 9999;
  if (c.isDraw()) return 0;
  let s = 0;
  const b = c.board();
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      const p = b[r][col];
      if (!p) continue;
      let v = VAL[p.type];
      if (p.type === 'p') v += p.color === 'w' ? (6 - r) * 8 : (r - 1) * 8;
      if (r >= 2 && r <= 5 && col >= 2 && col <= 5 && p.type !== 'k') v += 12;
      s += p.color === 'w' ? v : -v;
    }
  }
  return s;
}

function quiesce(c, alpha, beta, isMax, qDepth = 3) {
  const stand = staticEval(c);
  if (qDepth === 0 || c.isGameOver()) return stand;
  if (isMax) {
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    const caps = c.moves({ verbose: true }).filter((m) => m.captured);
    for (const m of caps) {
      c.move(m);
      const score = quiesce(c, alpha, beta, false, qDepth - 1);
      c.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (stand <= alpha) return alpha;
    if (stand < beta) beta = stand;
    const caps = c.moves({ verbose: true }).filter((m) => m.captured);
    for (const m of caps) {
      c.move(m);
      const score = quiesce(c, alpha, beta, true, qDepth - 1);
      c.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function searchFallback(c, depth = 2) {
  const moves = c.moves({ verbose: true });
  if (!moves.length) return { cp: staticEval(c), bestUci: null, move: null };
  moves.sort((a, b) => (b.captured ? VAL[b.captured] : 0) - (a.captured ? VAL[a.captured] : 0));
  const isMax = c.turn() === 'w';
  let best = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  function ab(d, alpha, beta, maxing) {
    if (d === 0 || c.isGameOver()) return quiesce(c, alpha, beta, maxing, 3);
    const ms = c.moves({ verbose: true });
    if (maxing) {
      let v = -Infinity;
      for (const m of ms) {
        c.move(m); v = Math.max(v, ab(d - 1, alpha, beta, false)); c.undo();
        alpha = Math.max(alpha, v); if (beta <= alpha) break;
      }
      return v;
    } else {
      let v = Infinity;
      for (const m of ms) {
        c.move(m); v = Math.min(v, ab(d - 1, alpha, beta, true)); c.undo();
        beta = Math.min(beta, v); if (beta <= alpha) break;
      }
      return v;
    }
  }

  for (const m of moves) {
    c.move(m);
    const ev = ab(depth - 1, -Infinity, Infinity, !isMax);
    c.undo();
    if ((isMax && ev > bestScore) || (!isMax && ev < bestScore)) {
      bestScore = ev;
      best = m;
    }
  }
  return { cp: bestScore, bestUci: best.from + best.to + (best.promotion || ''), move: best };
}

function winChance(cp) {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function uciToSan(fen, uci) {
  if (!uci || uci.length < 4) return '';
  const tmp = new Chess(fen);
  try {
    const m = tmp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    return m ? m.san : uci;
  } catch { return uci; }
}

/* =========================================================
   3. TREINOS CURADOS (ABERTURA, RADAR, FINAIS, DEMO)
   ========================================================= */
const OPENING_DRILLS = [
  {
    title: 'Abertura Italiana (Brancas)',
    orientation: 'w',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      { expected: 'e4', reply: 'e5', tip: '1. Controle o centro imediatamente com o peão do Rei (e4).' },
      { expected: 'Nf3', reply: 'Nc6', tip: '2. Desenvolva o Cavalo atacando o peão de e5 (Cf3).' },
      { expected: 'Bc4', reply: 'Bc5', tip: '3. Desenvolva o Bispo mirando o ponto fraco f7 (Bc4).' },
      { expected: 'O-O', reply: 'Nf6', tip: '4. Regra de ouro: coloque seu Rei em segurança fazendo o Roque (O-O)!' },
      { expected: 'd3', reply: null, tip: '5. Defenda o centro (d3) e abra caminho para o seu outro Bispo.' }
    ]
  },
  {
    title: 'Defesa Sólida vs 1.e4 (Pretas)',
    orientation: 'b',
    startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    steps: [
      { expected: 'e5', reply: 'Nf3', tip: '1. Responda no centro com e5.' },
      { expected: 'Nc6', reply: 'Bc4', tip: '2. Defenda o peão de e5 desenvolvendo seu Cavalo (Cc6).' },
      { expected: 'Nf6', reply: 'd3', tip: '3. Desenvolva o outro Cavalo contra-atacando e4 (Cf6).' },
      { expected: 'Bc5', reply: 'O-O', tip: '4. Ative o Bispo de casas escuras (Bc5) preparando o roque.' },
      { expected: 'O-O', reply: null, tip: '5. Faça o Roque (O-O) antes do lance 10!' }
    ]
  },
  {
    title: 'Sistema Londres Sólido (Brancas)',
    orientation: 'w',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      { expected: 'd4', reply: 'd5', tip: '1. Ocupe o centro com d4.' },
      { expected: 'Bf4', reply: 'Nf6', tip: '2. Tire o Bispo para f4 antes de fechar a cadeia de peões.' },
      { expected: 'e3', reply: 'e6', tip: '3. Construa a pirâmide sólida com e3.' },
      { expected: 'Nf3', reply: 'Be7', tip: '4. Desenvolva o Cavalo para f3.' },
      { expected: 'Bd3', reply: 'O-O', tip: '5. Aponte o Bispo para o roque inimigo (Bd3).' },
      { expected: 'O-O', reply: null, tip: '6. Roque seguro e posição excelente!' }
    ]
  }
];

const RADAR_PUZZLES = [
  {
    title: 'Mate Pastor',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    orientation: 'b',
    lastMove: { from: 'd1', to: 'h5' },
    threatSquares: ['f7'],
    prompt: 'As Brancas jogaram Dh5! Passo 1: clique na casa ameaçada de mate em 1.',
    defendPrompt: 'Passo 2: defenda o mate arrastando ou clicando na peça certa (g6, De7 ou Df6).',
    goodMoves: ['g6', 'Qe7', 'Qf6', 'Nh6']
  },
  {
    title: 'Ataque Fegatello',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
    orientation: 'b',
    lastMove: { from: 'f3', to: 'g5' },
    threatSquares: ['f7'],
    prompt: 'As Brancas jogaram Cg5! Qual casa crítica está atacada duas vezes?',
    defendPrompt: 'Passo 2: bloqueie o bispo com d5 ou contra-ataque com Bc5!',
    goodMoves: ['d5', 'Bc5']
  },
  {
    title: 'Bispo Sniper no Canto',
    fen: 'r2qk2r/p1p2ppp/bp1p1n2/8/3P4/2N3P1/PPP1PPBP/R1BQK2R b KQkq - 0 7',
    orientation: 'b',
    lastMove: { from: 'f1', to: 'g2' },
    threatSquares: ['a8'],
    prompt: 'As Brancas jogaram Bg2! Qual peça sua ficou pendurada na diagonal longa?',
    defendPrompt: 'Passo 2: salve a Torre em a8 ou feche a diagonal (Tb8, Tc8, Bb7, c6 ou d5).',
    goodMoves: ['Rb8', 'Rc8', 'Bb7', 'c6', 'd5']
  },
  {
    title: 'Ataque Duplo de Dama',
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/2B1P2q/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
    orientation: 'w',
    lastMove: { from: 'd8', to: 'h4' },
    threatSquares: ['e4', 'f2'],
    prompt: 'As Pretas jogaram Dh4! Clique em uma das casas ameaçadas agora.',
    defendPrompt: 'Passo 2: defenda e4/f2 com Df3, De2 ou Cc3!',
    goodMoves: ['Qf3', 'Qe2', 'Nc3', 'd3']
  },
  {
    title: 'Mate do Corredor',
    fen: '4r1k1/5ppp/8/8/8/8/1Q3PPP/6K1 w - - 0 1',
    orientation: 'w',
    lastMove: { from: 'a8', to: 'e8' },
    threatSquares: ['e1', 'g1'],
    prompt: 'As Pretas trouxeram a Torre para e8! Onde está a ameaça mortal?',
    defendPrompt: 'Passo 2: evite o mate do corredor (h3, g3, Rf1 ou volte a Dama para a 1ª fileira).',
    goodMoves: ['h3', 'g3', 'Kf1', 'Qb1', 'Qc1', 'Qa1', 'f3', 'f4']
  },
  {
    title: 'Garfo de Cavalo em c2',
    fen: 'r1bqkbnr/ppp2ppp/3p4/4p3/1nB1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 1 5',
    orientation: 'w',
    lastMove: { from: 'c6', to: 'b4' },
    threatSquares: ['c2'],
    prompt: 'As Pretas jogaram Cb4! Qual casa elas ameaçam invadir dando garfo no Rei e Torre?',
    defendPrompt: 'Passo 2: defenda c2 agora (Ca3, De2, Dc3, Db3 ou Rd1)!',
    goodMoves: ['Na3', 'Qe2', 'Qc3', 'Qb3', 'Kd1']
  }
];

const ENDGAME_DRILLS = [
  { title: 'Mate de Torre', desc: 'Empurre o Rei preto para a borda e dê xeque-mate.', fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', orientation: 'w' },
  { title: 'Rei e Peão (Oposição)', desc: 'Mantenha seu Rei na frente do peão para promover.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', orientation: 'w' },
  { title: 'Simplificação Vencedora', desc: 'Troque peças quando está na frente para ganhar sem susto.', fen: '4r1k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1', orientation: 'w' },
  { title: 'Dama vs Peão na 7ª', desc: 'Impeça a promoção e aproxime seu Rei.', fen: '8/8/8/5K2/8/8/2kp4/Q7 w - - 0 1', orientation: 'w' }
];

const DEMO_GAMES = [
  {
    label: 'Partida Demo — Erros Táticos Reais',
    userColor: 'w',
    pgn: `[White "Jogador"]\n[Black "Rival_950"]\n[TimeControl "600"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 2. Nf3 {[%clk 0:09:55]} 2... Nc6 {[%clk 0:09:54]} 3. Bc4 {[%clk 0:09:50]} 3... Nf6 {[%clk 0:09:49]} 4. Nc3 {[%clk 0:09:45]} 4... Bc5 {[%clk 0:09:42]} 5. d3 {[%clk 0:09:38]} 5... O-O {[%clk 0:09:36]} 6. Bg5 {[%clk 0:09:22]} 6... h6 {[%clk 0:09:20]} 7. Bh4 {[%clk 0:09:15]} 7... g5 {[%clk 0:09:12]} 8. Nxg5 {[%clk 0:09:05]} 8... hxg5 {[%clk 0:09:00]} 9. Bxg5 {[%clk 0:08:52]} 9... Be7 {[%clk 0:08:40]} 10. Qf3 {[%clk 0:08:30]} 10... Nd4 {[%clk 0:08:15]} 11. Qg3 {[%clk 0:07:55]} 11... Nxc2+ {[%clk 0:07:40]}`
  }
];

/* =========================================================
   4. ESTADO GLOBAL & PERSISTÊNCIA
   ========================================================= */
const STORAGE_KEY = 'noxchess_state_v2';
const todayKey = new Date().toISOString().slice(0, 10);

function loadState() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  if (saved.date !== todayKey) {
    saved.date = todayKey;
    saved.plan = { opening: false, middlegame: false, endgame: false };
    saved.radarSolved = [];
    saved.coordsDoneToday = false;
  }
  return {
    username: saved.username || '',
    avatar: saved.avatar || './icon.svg',
    ratings: saved.ratings || { rapid: '--', blitz: '--', bullet: '--' },
    games: saved.games || [],
    plan: saved.plan || { opening: false, middlegame: false, endgame: false },
    radarSolved: saved.radarSolved || [],
    coordsDoneToday: !!saved.coordsDoneToday,
    coordsBest: saved.coordsBest || 0,
    showCoords: saved.showCoords !== undefined ? saved.showCoords : true,
    date: todayKey
  };
}

let state = loadState();
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* =========================================================
   5. ESTADO DO TABULEIRO E MODOS
   ========================================================= */
let currentMode = 'review';
let chess = new Chess();
let orientation = 'w';
let selectedSq = null;
let highlightSquares = {};
let currentEvalCp = 0;

// Review state (Stockfish real)
let reviewMoves = [];
let reviewFens = [];
let reviewEvals = [];
let reviewFindings = []; // { ply, played, bestSan, bestUci, severity, winLoss, evalBefore, evalAfter }
let reviewStats = { blunders: 0, mistakes: 0, inaccuracies: 0, accuracy: 0 };
let reviewIndex = 0;
let reviewGameIdx = 0;
let reviewRetryMode = false;
let reviewAnalyzing = false;
let reviewRunId = 0;

// Opening state
let openingIdx = 0;
let openingStep = 0;

// Radar state
let radarIdx = 0;
let radarStep = 1;

// Coords state (Meta 10 acertos por padrão)
let coordsGoal = 10;
let coordsRunning = false;
let coordsTarget = 'e4';
let coordsScore = 0;

// Endgame state
let endgameIdx = 0;

// Drag & Drop state
let dragState = null;

/* =========================================================
   6. API CHESS.COM
   ========================================================= */
async function syncChessCom(username) {
  const clean = username.trim().toLowerCase();
  if (!clean) return;
  const syncBtn = document.getElementById('btn-sync-top');
  const feedback = document.getElementById('connect-feedback');
  syncBtn.classList.add('spinning');
  if (feedback) feedback.textContent = 'Buscando partidas no Chess.com...';

  try {
    const [profRes, statsRes, archRes] = await Promise.all([
      fetch(`https://api.chess.com/pub/player/${clean}`),
      fetch(`https://api.chess.com/pub/player/${clean}/stats`),
      fetch(`https://api.chess.com/pub/player/${clean}/games/archives`)
    ]);
    if (!profRes.ok) throw new Error('Usuário não encontrado');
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

    if (arch.archives?.length) {
      const latestUrl = arch.archives[arch.archives.length - 1];
      const gamesData = await (await fetch(latestUrl)).json();
      state.games = (gamesData.games || [])
        .filter((g) => g.pgn && g.rules === 'chess')
        .slice(-15)
        .reverse()
        .map((g) => {
          const isWhite = g.white?.username?.toLowerCase() === clean;
          const opp = isWhite ? g.black?.username : g.white?.username;
          const res = isWhite ? g.white?.result : g.black?.result;
          return {
            label: `vs ${opp} (${res}) • ${g.time_class || ''}`,
            userColor: isWhite ? 'w' : 'b',
            pgn: g.pgn
          };
        });
    }
    saveState();
    renderAll();
    if (feedback) feedback.textContent = `Conectado! ${state.games.length} partidas importadas.`;
  } catch (err) {
    if (feedback) feedback.textContent = `Erro: ${err.message}.`;
  } finally {
    syncBtn.classList.remove('spinning');
  }
}

/* =========================================================
   7. HOME, PERFIL E RAIO-X + TREINADOR
   ========================================================= */
function renderHeaderAndHome() {
  document.getElementById('header-username').textContent = state.username || 'Jogador';
  document.getElementById('header-avatar').src = state.avatar || './icon.svg';
  document.getElementById('header-rating').textContent = `Rapid ${state.ratings.rapid}`;

  document.getElementById('today-date').textContent = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric'
  });

  document.querySelectorAll('#plan-20-40-40 .dashed-item').forEach((btn) => {
    btn.classList.toggle('done', !!state.plan[btn.dataset.plan]);
  });

  document.getElementById('card-review-subtitle').textContent = state.games.length
    ? `${state.games.length} partidas prontas para análise com Stockfish`
    : 'Conecte no Perfil ou teste agora no modo Demo';

  const solved = state.radarSolved.length;
  const total = RADAR_PUZZLES.length;
  const pct = Math.round((solved / total) * 100);
  document.getElementById('radar-progress-text').textContent = `${solved} de ${total} concluídos hoje`;
  document.getElementById('radar-progress-pct').textContent = `${pct}%`;
  const circ = 163.36;
  document.getElementById('radar-ring-circle').style.strokeDashoffset = circ - (circ * pct) / 100;

  // Rota de Hoje
  const s1 = state.coordsDoneToday;
  const s2 = state.radarSolved.length >= 3;
  const s3 = state.plan.endgame;
  document.getElementById('step-1-sub').textContent = s1 ? 'Concluído (10/10) ✓' : 'Meta: acertar 10 casas → avança';
  document.getElementById('step-2-sub').textContent = s2 ? `Concluído (${solved}/${total}) ✓` : `${solved}/3 ameaças resolvidas`;
  document.getElementById('node-step-2').classList.toggle('done', s2);
  document.getElementById('node-step-3').classList.toggle('done', s3);
  const doneSteps = [s1, s2, s3].filter(Boolean).length;
  document.getElementById('daily-route-badge').textContent = doneSteps === 3 ? 'Completo ✓' : `Etapa ${doneSteps + 1}/3`;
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
  let castledBy10 = 0, earlyQueen = 0, repeatedPiece = 0, bishopTrades = 0;
  let totalClocks = 0, openSecSum = 0, midSecSum = 0;

  games.forEach((g) => {
    const c = new Chess();
    try { c.loadPgn(g.pgn); } catch { return; }
    const myMoves = c.history({ verbose: true }).filter((m) => m.color === g.userColor);

    if (myMoves.slice(0, 10).some((m) => m.san === 'O-O' || m.san === 'O-O-O')) castledBy10++;
    if (myMoves.slice(0, 6).some((m) => m.piece === 'q')) earlyQueen++;

    const seen = new Set();
    let rep = false;
    myMoves.slice(0, 8).forEach((m) => {
      if ((m.piece === 'n' || m.piece === 'b') && seen.has(m.from)) rep = true;
      seen.add(m.to);
    });
    if (rep) repeatedPiece++;
    if (myMoves.slice(0, 12).some((m) => m.piece === 'b' && m.captured === 'n')) bishopTrades++;

    const clks = [...g.pgn.matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (clks.length >= 10) {
      totalClocks++;
      const secs = clks.map((m) => (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]));
      const mine = secs.filter((_, i) => (g.userColor === 'w' ? i % 2 === 0 : i % 2 === 1));
      if (mine.length >= 8) {
        openSecSum += Math.max(0, mine[0] - mine[Math.min(7, mine.length - 1)]);
        midSecSum += Math.max(0, mine[Math.min(7, mine.length - 1)] - mine[mine.length - 1]);
      }
    }
  });

  const n = games.length || 1;
  const metrics = [
    { key: 'castle', name: 'Roque até o lance 10', pct: Math.round((castledBy10 / n) * 100), mode: 'opening',
      tip: 'Proteger o Rei cedo evita ataques surpresa e blunders no centro.',
      coachFix: 'Você está deixando seu Rei exposto no centro. Priorize desenvolver Cavalo e Bispo para rocar antes do lance 8.' },
    { key: 'queen', name: 'Disciplina com a Dama', pct: Math.round(((n - earlyQueen) / n) * 100), mode: 'opening',
      tip: 'Evitar sair cedo com a Dama impede perder tempos sendo perseguido.',
      coachFix: 'Você tem tirado a Dama cedo demais. Desenvolva suas peças leves primeiro.' },
    { key: 'dev', name: 'Desenvolvimento Limpo', pct: Math.round(((n - repeatedPiece) / n) * 100), mode: 'opening',
      tip: 'Mexer a mesma peça várias vezes na abertura atrasa seu jogo.',
      coachFix: 'Você está mexendo a mesma peça leve duas vezes na abertura. Coloque cada peça em uma boa casa uma única vez.' }
  ];

  const sorted = [...metrics].sort((a, b) => a.pct - b.pct);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const avgOpen = totalClocks ? Math.round(openSecSum / totalClocks) : 40;
  const avgMid = totalClocks ? Math.round(midSecSum / totalClocks) : 160;

  document.getElementById('coach-summary').innerHTML = `
    <div class="coach-card">
      <h3>Diagnóstico do Treinador (${n} partidas)</h3>
      <div class="coach-points">
        <div><strong>Ponto Forte:</strong> ${strongest.name} está ótimo (${strongest.pct}%).</div>
        <div><strong>Prioridade da Semana:</strong> ${weakest.name} está em apenas <strong>${weakest.pct}%</strong>.</div>
      </div>
      <p>${weakest.coachFix}</p>
      <button class="pill-cta-dark" id="btn-coach-action" style="max-width:260px">
        <span>Treinar ${weakest.mode === 'opening' ? 'Aberturas' : 'Tática'} agora</span>
        <span class="play-dot">▶</span>
      </button>
    </div>
  `;
  document.getElementById('btn-coach-action').onclick = () => {
    currentMode = weakest.mode;
    navigateTo('train');
  };

  document.getElementById('xray-content').innerHTML = metrics.map((m) => `
    <div class="metric-card">
      <div class="metric-top"><strong>${m.name}</strong><span class="metric-val">${m.pct}%</span></div>
      <div class="bar-track"><div class="bar-fill ${m.pct >= 70 ? 'high' : ''}" style="width:${m.pct}%"></div></div>
      <p class="metric-tip">${m.tip}</p>
    </div>
  `).join('') + `
    <div class="metric-card">
      <div class="metric-top"><strong>Relógio & Par de Bispos</strong><span class="metric-val">${avgOpen}s / ${avgMid}s</span></div>
      <p class="metric-tip">Média gasta na Abertura (${avgOpen}s) vs Meio-Jogo (${avgMid}s). Trocas precoces de Bispo por Cavalo em <strong>${bishopTrades}</strong> partidas — preserve o par de bispos em posições abertas.</p>
    </div>
  `;
}

/* =========================================================
   8. TABULEIRO INTERATIVO (DRAG & DROP + CLIQUE + EVAL FLIP)
   ========================================================= */
function updateEvalBar(scoreCp) {
  currentEvalCp = scoreCp;
  const bar = document.getElementById('eval-bar');
  const fill = document.getElementById('eval-bar-fill');
  const scoreEl = document.getElementById('eval-score');

  bar.classList.toggle('flipped', orientation === 'b');

  const whitePct = winChance(scoreCp);
  fill.style.height = `${whitePct}%`;

  const isMate = Math.abs(scoreCp) > 9000;
  let txt = '0.0';
  if (isMate) txt = scoreCp > 0 ? '+M' : '-M';
  else txt = (scoreCp > 0 ? '+' : '') + (scoreCp / 100).toFixed(1);
  scoreEl.textContent = txt;

  const whiteWinning = scoreCp >= 0;
  const scoreOnTop = (orientation === 'w' && !whiteWinning) || (orientation === 'b' && whiteWinning);
  scoreEl.classList.toggle('on-top', scoreOnTop);
}

function canMovePiecesNow() {
  if (currentMode === 'coords') return false;
  if (currentMode === 'radar' && radarStep === 1) return false;
  if (currentMode === 'review' && !reviewRetryMode) return false;
  return true;
}

function renderBoard() {
  const boardEl = document.getElementById('chessboard');
  boardEl.classList.toggle('hide-coords', !state.showCoords || (currentMode === 'coords' && coordsRunning));
  boardEl.innerHTML = '';

  const files = orientation === 'w' ? ['a','b','c','d','e','f','g','h'] : ['h','g','f','e','d','c','b','a'];
  const ranks = orientation === 'w' ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];

  const legalTargets = new Set();
  if (selectedSq && canMovePiecesNow()) {
    chess.moves({ square: selectedSq, verbose: true }).forEach((m) => legalTargets.add(m.to));
  }

  ranks.forEach((r, ri) => {
    files.forEach((f, fi) => {
      const sqName = `${f}${r}`;
      const isLight = (r + f.charCodeAt(0)) % 2 !== 0;
      const piece = chess.get(sqName);
      const sq = document.createElement('div');
      sq.className = `sq ${isLight ? 'light' : 'dark'}`;
      sq.dataset.sq = sqName;
      if (selectedSq === sqName) sq.classList.add('selected');
      if (highlightSquares[sqName]) sq.classList.add(highlightSquares[sqName]);
      if (legalTargets.has(sqName)) {
        sq.classList.add('legal');
        if (piece) sq.classList.add('has-piece');
      }

      if (fi === 0) sq.innerHTML += `<span class="coord-rank">${r}</span>`;
      if (ri === 7) sq.innerHTML += `<span class="coord-file">${f}</span>`;
      if (piece) sq.innerHTML += renderPieceSVG(piece);

      sq.addEventListener('pointerdown', (e) => onSquarePointerDown(e, sqName, piece));
      boardEl.appendChild(sq);
    });
  });

  updateEvalBar(currentEvalCp);
}

function onSquarePointerDown(e, sqName, piece) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;

  // Modos de apenas clique (Coords ou Radar Passo 1)
  if (!canMovePiecesNow()) {
    handleNonMoveClick(sqName);
    return;
  }

  // Se já tem peça selecionada e clicou no destino, move direto
  if (selectedSq && selectedSq !== sqName) {
    const moved = tryMove(selectedSq, sqName);
    if (moved) return;
  }

  // Se clicou numa peça da vez, inicia seleção + drag
  if (piece && piece.color === chess.turn()) {
    e.preventDefault();
    selectedSq = sqName;
    highlightLegalOnDOM(sqName);

    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.innerHTML = renderPieceSVG(piece);
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    ghost.style.display = 'none';
    document.body.appendChild(ghost);

    dragState = {
      fromSq: sqName,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost
    };
  } else {
    selectedSq = null;
    renderBoard();
  }
}

function highlightLegalOnDOM(fromSq) {
  const legal = new Set(chess.moves({ square: fromSq, verbose: true }).map((m) => m.to));
  document.querySelectorAll('#chessboard .sq').forEach((el) => {
    const s = el.dataset.sq;
    el.classList.toggle('selected', s === fromSq);
    el.classList.toggle('legal', legal.has(s));
    if (legal.has(s) && chess.get(s)) el.classList.add('has-piece');
    else el.classList.remove('has-piece');
  });
}

window.addEventListener('pointermove', (e) => {
  if (!dragState) return;
  const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
  if (dist > 5 && !dragState.moved) {
    dragState.moved = true;
    dragState.ghost.style.display = 'block';
    const originEl = document.querySelector(`#chessboard .sq[data-sq="${dragState.fromSq}"]`);
    if (originEl) originEl.classList.add('dragging');
  }
  if (dragState.moved) {
    dragState.ghost.style.left = `${e.clientX}px`;
    dragState.ghost.style.top = `${e.clientY}px`;
  }
});

window.addEventListener('pointerup', (e) => {
  if (!dragState) return;
  const { fromSq, moved, ghost } = dragState;
  ghost.remove();
  dragState = null;

  const originEl = document.querySelector(`#chessboard .sq[data-sq="${fromSq}"]`);
  if (originEl) originEl.classList.remove('dragging');

  if (moved) {
    const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sq');
    const targetSq = targetEl?.dataset?.sq;
    if (targetSq && targetSq !== fromSq) {
      if (!tryMove(fromSq, targetSq)) {
        selectedSq = null;
        renderBoard();
      }
    } else {
      renderBoard();
    }
  }
});

function handleNonMoveClick(sq) {
  if (currentMode === 'coords') {
    if (!coordsRunning) return;
    if (sq === coordsTarget) {
      coordsScore++;
      highlightSquares = { [sq]: 'hint-good' };
      if (coordsScore >= coordsGoal) {
        coordsRunning = false;
        state.coordsDoneToday = true;
        if (coordsScore > state.coordsBest) state.coordsBest = coordsScore;
        saveState();
        renderHeaderAndHome();
        setStatus(`<span class="tag">Meta 10/10 batida!</span> Excelente visão espacial. Pronto para a próxima etapa da Rota Diária!`);
        renderBoard();
        renderCoordsControls(true);
        return;
      }
      nextCoordTarget();
    } else {
      highlightSquares = { [sq]: 'hint-threat' };
    }
    renderBoard();
    renderCoordsControls(false);
    return;
  }

  if (currentMode === 'radar' && radarStep === 1) {
    const puz = RADAR_PUZZLES[radarIdx];
    if (puz.threatSquares.includes(sq)) {
      radarStep = 2;
      highlightSquares = { [sq]: 'hint-good' };
      setStatus(`<span class="tag">Ameaça achada!</span> ${puz.defendPrompt}`);
    } else {
      highlightSquares = { [sq]: 'hint-threat', [puz.lastMove.to]: 'last-move' };
      setStatus(`<span class="tag tag-alert">Quase!</span> Olhe o último lance (${puz.lastMove.to}) e clique na casa ou peça em perigo.`);
    }
    renderBoard();
  }
}

function tryMove(from, to) {
  let move;
  try { move = chess.move({ from, to, promotion: 'q' }); } catch { return false; }
  if (!move) return false;

  selectedSq = null;
  highlightSquares = { [from]: 'last-move', [to]: 'last-move' };

  if (currentMode === 'opening') {
    const drill = OPENING_DRILLS[openingIdx];
    const step = drill.steps[openingStep];
    if (move.san === step.expected) {
      highlightSquares[to] = 'hint-good';
      renderBoard();
      if (step.reply) {
        setTimeout(() => {
          const r = chess.move(step.reply);
          highlightSquares = { [r.from]: 'last-move', [r.to]: 'last-move' };
          openingStep++;
          currentEvalCp = staticEval(chess);
          setStatus(`<span class="tag">${drill.title}</span> ${drill.steps[openingStep].tip}`);
          renderBoard();
          renderOpeningControls();
        }, 380);
      } else {
        state.plan.opening = true;
        saveState();
        renderHeaderAndHome();
        setStatus(`<span class="tag">Linha concluída!</span> Abertura 20% marcada como feita no Plano de hoje.`);
        renderOpeningControls(true);
      }
    } else {
      chess.undo();
      highlightSquares = { [to]: 'hint-threat' };
      setStatus(`<span class="tag tag-alert">Outro lance!</span> Nesta linha o lance é <strong>${step.expected}</strong>. ${step.tip}`);
      renderBoard();
    }
    return true;
  }

  if (currentMode === 'radar') {
    const puz = RADAR_PUZZLES[radarIdx];
    if (puz.goodMoves.includes(move.san)) {
      highlightSquares[to] = 'hint-good';
      if (!state.radarSolved.includes(radarIdx)) {
        state.radarSolved.push(radarIdx);
        if (state.radarSolved.length >= 3) state.plan.middlegame = true;
        saveState();
        renderHeaderAndHome();
      }
      setStatus(`<span class="tag">Correto (${move.san})!</span> Você identificou a ameaça e defendeu perfeitamente.`);
      renderBoard();
      renderRadarControls(true);
    } else {
      chess.undo();
      highlightSquares = { [to]: 'hint-threat' };
      setStatus(`<span class="tag tag-alert">Ainda não!</span> ${move.san} não neutraliza a ameaça. Tente outro lance!`);
      renderBoard();
    }
    return true;
  }

  if (currentMode === 'review' && reviewRetryMode) {
    const finding = reviewFindings.find((f) => f.ply === reviewIndex);
    const uci = move.from + move.to + (move.promotion || '');
    const isBest = finding && (uci === finding.bestUci || move.san === finding.bestSan);
    const afterEval = searchFallback(chess, 1).cp;
    const userIsWhite = orientation === 'w';
    const userWinNow = userIsWhite ? winChance(afterEval) : 100 - winChance(afterEval);
    const userWinBefore = userIsWhite ? winChance(finding.evalBefore) : 100 - winChance(finding.evalBefore);
    const isGoodEnough = isBest || (userWinBefore - userWinNow < 8);

    if (isGoodEnough) {
      reviewRetryMode = false;
      highlightSquares[to] = 'hint-good';
      currentEvalCp = afterEval;
      setStatus(`<span class="tag">Excelente (${move.san})!</span> Esse lance evita o erro da partida!`);
    } else {
      chess.undo();
      setStatus(`<span class="tag tag-alert">Ainda perde vantagem!</span> Use Xeques → Capturas → Ameaças. O Stockfish recomenda <strong>${finding.bestSan}</strong>.`);
    }
    renderBoard();
    renderReviewControls();
    return true;
  }

  if (currentMode === 'endgame') {
    currentEvalCp = staticEval(chess);
    renderBoard();
    if (chess.isCheckmate()) {
      state.plan.endgame = true;
      saveState();
      renderHeaderAndHome();
      setStatus(`<span class="tag">Xeque-Mate!</span> Final concluído e marcado no Plano 20-40-40.`);
      return true;
    }
    if (chess.isDraw()) {
      setStatus(`<span class="tag tag-alert">Empate / Afogamento!</span> Reinicie e cuidado para não afogar o Rei.`);
      return true;
    }
    setTimeout(() => {
      const reply = searchFallback(chess, 2);
      if (reply?.move) {
        chess.move(reply.move);
        highlightSquares = { [reply.move.from]: 'last-move', [reply.move.to]: 'last-move' };
        currentEvalCp = reply.cp;
        renderBoard();
      }
    }, 300);
    return true;
  }
  return true;
}

function setStatus(html) {
  document.getElementById('train-status-card').innerHTML = html;
}

/* =========================================================
   9. MODOS DE TREINO
   ========================================================= */
function switchTrainMode(mode) {
  currentMode = mode;
  selectedSq = null;
  highlightSquares = {};
  document.querySelectorAll('#train-mode-pills .mode-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.mode === mode);
  });

  if (mode === 'review') initReviewMode();
  if (mode === 'opening') initOpeningMode();
  if (mode === 'radar') initRadarMode();
  if (mode === 'coords') initCoordsMode();
  if (mode === 'endgame') initEndgameMode();
}

/* --- REVIEW COM STOCKFISH REAL --- */
async function initReviewMode() {
  const runId = ++reviewRunId;
  const games = state.games.length ? state.games : DEMO_GAMES;
  if (reviewGameIdx >= games.length) reviewGameIdx = 0;
  const g = games[reviewGameIdx];
  orientation = g.userColor;
  reviewRetryMode = false;
  reviewFindings = [];
  reviewStats = { blunders: 0, mistakes: 0, inaccuracies: 0, accuracy: 0 };

  const temp = new Chess();
  try { temp.loadPgn(g.pgn); } catch { temp.reset(); }
  reviewMoves = temp.history({ verbose: true });

  // Gera FENs de cada meio-lance
  const scan = new Chess();
  reviewFens = [scan.fen()];
  reviewMoves.forEach((m) => { scan.move(m); reviewFens.push(scan.fen()); });
  reviewEvals = new Array(reviewFens.length).fill(0);

  reviewIndex = 0;
  chess.load(reviewFens[0]);
  currentEvalCp = 0;
  reviewAnalyzing = true;
  setStatus(`<span class="tag tag-brown">Stockfish</span> Iniciando análise real da partida (${reviewMoves.length} meios-lances)...`);
  renderBoard();
  renderReviewControls();

  const hasSF = await initStockfish();
  if (runId !== reviewRunId) return;

  const limit = Math.min(reviewFens.length, 85);
  const bestUcis = new Array(limit).fill(null);

  for (let i = 0; i < limit; i++) {
    if (runId !== reviewRunId) return;
    const pct = Math.round(((i + 1) / limit) * 100);
    setStatus(`<span class="tag tag-brown">${hasSF ? 'Stockfish 10' : 'Motor Offline'}</span> Analisando partida: <strong>${pct}%</strong> (${i + 1}/${limit})...`);

    if (hasSF) {
      const res = await evalWithStockfish(reviewFens[i], 8);
      if (runId !== reviewRunId) return;
      reviewEvals[i] = res ? res.cp : 0;
      bestUcis[i] = res ? res.bestUci : null;
    } else {
      const cTmp = new Chess(reviewFens[i]);
      const res = searchFallback(cTmp, 2);
      reviewEvals[i] = res.cp;
      bestUcis[i] = res.bestUci;
    }
  }

  // Classifica erros do usuário usando Win Probability (estilo Chess.com/Lichess)
  let totalWinLoss = 0;
  let userMoveCount = 0;
  const userIsWhite = g.userColor === 'w';

  for (let i = 0; i < Math.min(reviewMoves.length, limit - 1); i++) {
    const m = reviewMoves[i];
    if (m.color !== g.userColor) continue;
    userMoveCount++;

    const evBefore = reviewEvals[i];
    const evAfter = reviewEvals[i + 1];
    const winBefore = userIsWhite ? winChance(evBefore) : 100 - winChance(evBefore);
    const winAfter = userIsWhite ? winChance(evAfter) : 100 - winChance(evAfter);
    const winLoss = Math.max(0, winBefore - winAfter);
    totalWinLoss += winLoss;

    const playedUci = m.from + m.to + (m.promotion || '');
    const bestUci = bestUcis[i];
    if (playedUci === bestUci) continue;

    let severity = null;
    if (winLoss >= 18) { severity = 'blunder'; reviewStats.blunders++; }
    else if (winLoss >= 9) { severity = 'mistake'; reviewStats.mistakes++; }
    else if (winLoss >= 4.5) { severity = 'inaccuracy'; reviewStats.inaccuracies++; }

    if (severity) {
      reviewFindings.push({
        ply: i,
        played: m.san,
        bestUci,
        bestSan: uciToSan(reviewFens[i], bestUci),
        severity,
        winLoss: Math.round(winLoss),
        evalBefore: evBefore,
        evalAfter: evAfter
      });
    }
  }

  const avgLoss = userMoveCount ? totalWinLoss / userMoveCount : 0;
  reviewStats.accuracy = Math.max(10, Math.min(99, Math.round(103.1668 * Math.exp(-0.04354 * avgLoss) - 3.1669)));
  reviewAnalyzing = false;

  reviewIndex = reviewFindings.length ? reviewFindings[0].ply : 0;
  loadReviewPosition();
}

function loadReviewPosition() {
  chess.load(reviewFens[reviewIndex] || new Chess().fen());
  currentEvalCp = reviewEvals[reviewIndex] || 0;
  highlightSquares = {};
  if (reviewIndex > 0) {
    const prev = reviewMoves[reviewIndex - 1];
    highlightSquares = { [prev.from]: 'last-move', [prev.to]: 'last-move' };
  }

  const f = reviewFindings.find((x) => x.ply === reviewIndex);
  if (f) {
    const labelMap = { blunder: 'Erro Grave (??)', mistake: 'Erro (?)', inaccuracy: 'Imprecisão (?!)' };
    const tagCls = f.severity === 'blunder' ? 'tag-alert' : 'tag-brown';
    setStatus(`<span class="tag ${tagCls}">${labelMap[f.severity]} • Lance ${Math.floor(reviewIndex / 2) + 1}</span> Você jogou <strong>${f.played}</strong> (queda de ${f.winLoss}%). Clique em <strong>Refazer Lance</strong> e encontre a melhor jogada!`);
  } else {
    setStatus(`<span class="tag">Game Review</span> Lance ${Math.floor(reviewIndex / 2)} de ${Math.ceil(reviewMoves.length / 2)} • Precisão estimada: <strong>${reviewStats.accuracy}%</strong>.`);
  }
  renderBoard();
  renderReviewControls();
}

function renderReviewControls() {
  const games = state.games.length ? state.games : DEMO_GAMES;
  const opts = games.map((g, i) => `<option value="${i}" ${i === reviewGameIdx ? 'selected' : ''}>${g.label}</option>`).join('');
  const f = reviewFindings.find((x) => x.ply === reviewIndex);

  const chipsHtml = reviewFindings.length
    ? `<div class="blunder-list">${reviewFindings.map((item) => {
        const sym = item.severity === 'blunder' ? '??' : item.severity === 'mistake' ? '?' : '?!';
        return `<button class="blunder-chip ${item.ply === reviewIndex ? 'active' : ''} sev-${item.severity}" data-ply="${item.ply}">
          ${Math.floor(item.ply / 2) + 1}. ${item.played}${sym}
        </button>`;
      }).join('')}</div>`
    : (!reviewAnalyzing ? `<p class="helper-text" style="margin-top:8px">Nenhum erro grave detectado nesta partida!</p>` : '');

  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <select id="review-game-select" class="game-select">${opts}</select>
      <div class="review-summary">
        <div class="rev-pill"><small>Precisão</small><strong>${reviewAnalyzing ? '...' : reviewStats.accuracy + '%'}</strong></div>
        <div class="rev-pill"><small>Graves ??</small><strong>${reviewStats.blunders}</strong></div>
        <div class="rev-pill"><small>Erros ?</small><strong>${reviewStats.mistakes}</strong></div>
        <div class="rev-pill"><small>Imprec. ?!</small><strong>${reviewStats.inaccuracies}</strong></div>
      </div>
      <div class="btn-row">
        <button class="action-btn" id="rev-prev">◀ Voltar</button>
        <button class="action-btn" id="rev-next">Avançar ▶</button>
        <button class="action-btn brown" id="rev-next-err">Próx. Erro</button>
      </div>
      ${f ? `
        <div class="btn-row" style="margin-top:8px">
          <button class="action-btn primary" id="rev-retry">${reviewRetryMode ? 'Arraste a peça!' : 'Refazer Lance'}</button>
          <button class="action-btn" id="rev-show-best">Ver Melhor (${f.bestSan})</button>
        </div>
        <div class="cca-bar">
          <span class="cca-chip" onclick="this.classList.toggle('checked')">1. Xeques</span>
          <span class="cca-chip" onclick="this.classList.toggle('checked')">2. Capturas</span>
          <span class="cca-chip" onclick="this.classList.toggle('checked')">3. Ameaças</span>
        </div>
      ` : ''}
      ${chipsHtml}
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
  document.getElementById('rev-next-err').onclick = () => {
    reviewRetryMode = false;
    if (!reviewFindings.length) return;
    const next = reviewFindings.find((x) => x.ply > reviewIndex) || reviewFindings[0];
    reviewIndex = next.ply;
    loadReviewPosition();
  };
  document.querySelectorAll('.blunder-chip').forEach((ch) => {
    ch.onclick = () => {
      reviewRetryMode = false;
      reviewIndex = Number(ch.dataset.ply);
      loadReviewPosition();
    };
  });
  if (f) {
    document.getElementById('rev-retry').onclick = () => {
      reviewRetryMode = true;
      setStatus(`<span class="tag">Sua vez!</span> Arraste ou clique na peça para achar o melhor lance (Xeques → Capturas → Ameaças).`);
      renderReviewControls();
    };
    document.getElementById('rev-show-best').onclick = () => {
      reviewRetryMode = false;
      chess.load(reviewFens[reviewIndex]);
      try {
        const mv = chess.move(f.bestSan);
        highlightSquares = { [mv.from]: 'hint-good', [mv.to]: 'hint-good' };
      } catch {}
      setStatus(`<span class="tag">Melhor Lance: ${f.bestSan}</span> Veja como ele protege sua posição sem perder vantagem.`);
      renderBoard();
    };
  }
}

/* --- MODO ABERTURA (20%) --- */
function initOpeningMode() {
  const d = OPENING_DRILLS[openingIdx];
  openingStep = 0;
  chess.load(d.startFen);
  orientation = d.orientation;
  currentEvalCp = 20;
  highlightSquares = {};
  setStatus(`<span class="tag tag-brown">${d.title}</span> ${d.steps[0].tip}`);
  renderBoard();
  renderOpeningControls(false);
}

function renderOpeningControls(done = false) {
  const d = OPENING_DRILLS[openingIdx];
  const pct = Math.round(((done ? d.steps.length : openingStep) / d.steps.length) * 100);
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="coord-meta">
        <span>${d.title}</span>
        <span>${done ? d.steps.length : openingStep}/${d.steps.length} lances</span>
      </div>
      <div class="progress-bar-inline"><div class="progress-bar-inline-fill" style="width:${pct}%"></div></div>
      <div class="btn-row">
        <button class="action-btn" id="op-reset">Reiniciar</button>
        <button class="action-btn primary" id="op-next">Próxima Abertura (${openingIdx + 1}/${OPENING_DRILLS.length})</button>
      </div>
    </div>
  `;
  document.getElementById('op-reset').onclick = () => initOpeningMode();
  document.getElementById('op-next').onclick = () => {
    openingIdx = (openingIdx + 1) % OPENING_DRILLS.length;
    initOpeningMode();
  };
}

/* --- MODO RADAR DE AMEAÇAS (40%) --- */
function initRadarMode() {
  const puz = RADAR_PUZZLES[radarIdx];
  chess.load(puz.fen);
  orientation = puz.orientation;
  currentEvalCp = staticEval(chess);
  radarStep = 1;
  highlightSquares = { [puz.lastMove.from]: 'last-move', [puz.lastMove.to]: 'last-move' };
  setStatus(`<span class="tag tag-brown">${puz.title}</span> ${puz.prompt}`);
  renderBoard();
  renderRadarControls(false);
}

function renderRadarControls(solvedNow = false) {
  const pct = Math.round((state.radarSolved.length / RADAR_PUZZLES.length) * 100);
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="coord-meta">
        <span>Desafio ${radarIdx + 1} de ${RADAR_PUZZLES.length}</span>
        <span>Hoje: ${state.radarSolved.length}/${RADAR_PUZZLES.length} concluídos</span>
      </div>
      <div class="progress-bar-inline"><div class="progress-bar-inline-fill" style="width:${pct}%"></div></div>
      <div class="btn-row">
        <button class="action-btn" id="radar-prev">◀ Anterior</button>
        <button class="action-btn ${solvedNow ? 'primary' : 'brown'}" id="radar-next">${solvedNow ? 'Próximo Desafio →' : 'Pular ▶'}</button>
      </div>
      ${state.radarSolved.length >= 3 ? `
        <button class="action-btn primary" id="radar-go-endgame" style="width:100%;margin-top:8px">Etapa 2 concluída! Ir para Finais →</button>
      ` : ''}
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
  const nextStage = document.getElementById('radar-go-endgame');
  if (nextStage) nextStage.onclick = () => switchTrainMode('endgame');
}

/* --- MODO COORDENADAS (META 10 ACERTOS → PRÓXIMO) --- */
function initCoordsMode() {
  chess.reset();
  orientation = 'w';
  currentEvalCp = 0;
  coordsRunning = true;
  coordsScore = 0;
  nextCoordTarget();
  highlightSquares = {};
  setStatus(`<span class="tag">Meta: 10 Acertos</span> Clique na casa indicada para completar a Etapa 1 da Rota de Hoje.`);
  renderBoard();
  renderCoordsControls(false);
}

function nextCoordTarget() {
  const f = 'abcdefgh'[Math.floor(Math.random() * 8)];
  const r = 1 + Math.floor(Math.random() * 8);
  coordsTarget = `${f}${r}`;
}

function renderCoordsControls(finished = false) {
  const pct = Math.min(100, Math.round((coordsScore / coordsGoal) * 100));
  document.getElementById('train-mode-controls').innerHTML = `
    <div class="control-card">
      <div class="coord-meta">
        <span>Meta: ${coordsScore}/${coordsGoal}</span>
        <span>Lado: ${orientation === 'w' ? 'Brancas' : 'Pretas'}</span>
      </div>
      <div class="progress-bar-inline"><div class="progress-bar-inline-fill" style="width:${pct}%"></div></div>
      <div class="coord-target">
        <div class="big-sq">${finished ? '10/10 ✓' : coordsTarget.toUpperCase()}</div>
      </div>
      <div class="btn-row">
        ${finished
          ? `<button class="action-btn primary" id="btn-coords-next-stage">Ir para Radar de Ameaças →</button>
             <button class="action-btn" id="btn-coords-again">Fazer mais 10</button>`
          : `<button class="action-btn" id="btn-flip-coords">Virar Tabuleiro</button>
             <button class="action-btn" id="btn-coords-again">Reiniciar</button>`
        }
      </div>
    </div>
  `;
  const nextBtn = document.getElementById('btn-coords-next-stage');
  if (nextBtn) nextBtn.onclick = () => switchTrainMode('radar');
  const againBtn = document.getElementById('btn-coords-again');
  if (againBtn) againBtn.onclick = () => initCoordsMode();
  const flipBtn = document.getElementById('btn-flip-coords');
  if (flipBtn) flipBtn.onclick = () => {
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard();
    renderCoordsControls(false);
  };
}

/* --- MODO FINAIS ESSENCIAIS (40%) --- */
function initEndgameMode() {
  const d = ENDGAME_DRILLS[endgameIdx];
  chess.load(d.fen);
  orientation = d.orientation;
  currentEvalCp = staticEval(chess);
  highlightSquares = {};
  setStatus(`<span class="tag tag-brown">${d.title}</span> ${d.desc}`);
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
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`view-${viewName}`).classList.add('active');
  document.querySelectorAll('.app-nav .nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewName);
  });
  if (viewName === 'train') switchTrainMode(currentMode);
  if (viewName === 'xray') renderXRay();
  if (viewName === 'profile') renderProfile();
}

document.querySelectorAll('.app-nav .nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => navigateTo(btn.dataset.view));
});

document.querySelectorAll('#train-mode-pills .mode-pill').forEach((pill) => {
  pill.addEventListener('click', () => switchTrainMode(pill.dataset.mode));
});

// Plano 20-40-40 agora ABRE O TREINO real de cada fase!
document.querySelectorAll('#plan-20-40-40 .dashed-item').forEach((item) => {
  item.addEventListener('click', () => {
    const key = item.dataset.plan;
    if (key === 'opening') currentMode = 'opening';
    if (key === 'middlegame') currentMode = 'radar';
    if (key === 'endgame') currentMode = 'endgame';
    navigateTo('train');
  });
});

document.getElementById('btn-start-review').onclick = () => { currentMode = 'review'; navigateTo('train'); };
document.getElementById('card-radar-trigger').onclick = () => { currentMode = 'radar'; navigateTo('train'); };
document.getElementById('btn-go-coords').onclick = () => { currentMode = 'coords'; navigateTo('train'); };
document.getElementById('btn-go-radar').onclick = () => { currentMode = 'radar'; navigateTo('train'); };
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
  syncChessCom(document.getElementById('input-chess-username').value);
};
document.getElementById('toggle-coords').onchange = (e) => {
  state.showCoords = e.target.checked;
  saveState();
  renderBoard();
};
document.getElementById('btn-reset-progress').onclick = () => {
  state.plan = { opening: false, middlegame: false, endgame: false };
  state.radarSolved = [];
  state.coordsDoneToday = false;
  saveState();
  renderHeaderAndHome();
};

function renderAll() {
  renderHeaderAndHome();
  renderProfile();
  renderXRay();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

renderAll();
