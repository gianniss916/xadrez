/* =========================================================
   ChessCoach — Banco de Exercícios Verificados
   Categorias: tactics, mate1, mate2, mate3, mate4, mate5
   Formato dos lances: UCI (ex: "e2e4", "e7e8q")
   Índices pares = lance do jogador | Ímpares = resposta do app
   ========================================================= */

window.CHESS_PUZZLES = [
  /* ===================== TÁTICAS ===================== */
  {
    id: "t_01",
    category: "tactics",
    rating: 500,
    theme: "Peça Pendurada",
    title: "Capture a peça sem defesa",
    desc: "Brancas jogam. O adversário deixou um cavalo totalmente sem proteção!",
    fen: "r1bqkb1r/pppp1ppp/8/4n3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4",
    moves: ["f3e5"]
  },
  {
    id: "t_02",
    category: "tactics",
    rating: 550,
    theme: "Dama Pendurada",
    title: "Olho aberto na Dama!",
    desc: "Brancas jogam. A Dama preta saiu cedo demais e ficou desprotegida.",
    fen: "rnb1kbnr/pppp1ppp/8/4p1q1/3PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 1 3",
    moves: ["c1g5"]
  },
  {
    id: "t_03",
    category: "tactics",
    rating: 650,
    theme: "Garfo de Cavalo",
    title: "Ataque duplo no Rei e na Torre",
    desc: "Brancas jogam. Use seu Cavalo para dar xeque e ganhar a Torre.",
    fen: "r3k2r/ppp2ppp/2n2q2/1N2p3/4P3/8/PPPP1PPP/R1BQK2R w KQkq - 0 1",
    moves: ["b5c7", "e8e7", "c7a8"]
  },
  {
    id: "t_04",
    category: "tactics",
    rating: 750,
    theme: "Garfo de Dama",
    title: "Xeque duplo na Torre",
    desc: "Brancas jogam. Encontre a casa onde a Dama dá xeque e ataca a Torre preta.",
    fen: "4k3/pp3ppp/8/8/7r/8/PP3PPP/3Q2K1 w - - 0 1",
    moves: ["d1a4", "e8f8", "a4h4"]
  },
  {
    id: "t_05",
    category: "tactics",
    rating: 850,
    theme: "Cravada Fatal",
    title: "Crave a Dama no Rei",
    desc: "Brancas jogam. Prenda a Dama adversária na diagonal do Rei.",
    fen: "6k1/pp4pp/4q3/8/8/1P6/P5PP/5BK1 w - - 0 1",
    moves: ["f1c4", "e6c4", "b3c4"]
  },
  {
    id: "t_06",
    category: "tactics",
    rating: 950,
    theme: "Espeto (Raio-X)",
    title: "Atravesse o Rei para ganhar a Dama",
    desc: "Brancas jogam. Dê xeque no Rei para capturar a Dama que está atrás dele.",
    fen: "8/2k3q1/8/8/8/8/6PP/R5K1 w - - 0 1",
    moves: ["a1a7", "c7d6", "a7g7"]
  },
  {
    id: "t_07",
    category: "tactics",
    rating: 1050,
    theme: "Ataque Descoberto",
    title: "Xeque descoberto para ganhar a Dama",
    desc: "Brancas jogam. Mova o Bispo dando xeque para liberar a Torre na Dama preta.",
    fen: "6k1/pp2qppp/8/8/4B3/8/PP3PPP/4R1K1 w - - 0 1",
    moves: ["e4h7", "g8h7", "e1e7"]
  },
  {
    id: "t_08",
    category: "tactics",
    rating: 1150,
    theme: "Remover o Defensor",
    title: "Elimine quem protege a Dama",
    desc: "Brancas jogam. O Cavalo preto é a única peça que protege a Dama.",
    fen: "6k1/pp4pp/5n2/3q4/8/8/PP4PP/3Q1RK1 w - - 0 1",
    moves: ["f1f6", "g7f6", "d1d5"]
  },

  /* ===================== MATE EM 1 ===================== */
  {
    id: "m1_01",
    category: "mate1",
    rating: 400,
    theme: "Mate do Corredor",
    title: "Mate em 1 • Corredor",
    desc: "Brancas jogam. O Rei preto está preso atrás dos próprios peões.",
    fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    moves: ["d1d8"]
  },
  {
    id: "m1_02",
    category: "mate1",
    rating: 450,
    theme: "Beijo da Morte",
    title: "Mate em 1 • Dama protegida",
    desc: "Brancas jogam. Encoste a Dama no Rei preto com a proteção do seu Rei.",
    fen: "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1",
    moves: ["g1g7"]
  },
  {
    id: "m1_03",
    category: "mate1",
    rating: 500,
    theme: "Mate do Pastor",
    title: "Mate em 1 • Ponto fraco f7",
    desc: "Brancas jogam. A casa f7 só está protegida pelo Rei adversário.",
    fen: "r1bqk1nr/pppp1ppp/2n5/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    moves: ["h5f7"]
  },
  {
    id: "m1_04",
    category: "mate1",
    rating: 550,
    theme: "Mate da Escadinha",
    title: "Mate em 1 • Duas Torres",
    desc: "Brancas jogam. Uma Torre fecha a coluna g; dê o golpe final na coluna h.",
    fen: "8/8/8/7k/8/8/1K4R1/R7 w - - 0 1",
    moves: ["a1h1"]
  },
  {
    id: "m1_05",
    category: "mate1",
    rating: 600,
    theme: "Mate Árabe",
    title: "Mate em 1 • Torre e Cavalo",
    desc: "Brancas jogam. O Cavalo em f6 tira a fuga do Rei e protege o lance vencedor.",
    fen: "7k/R7/5N2/8/8/8/8/6K1 w - - 0 1",
    moves: ["a7h7"]
  },
  {
    id: "m1_06",
    category: "mate1",
    rating: 650,
    theme: "Mate Sufocado",
    title: "Mate em 1 • Cavalo solitário",
    desc: "Brancas jogam. O Rei preto está completamente cercado pelas próprias peças.",
    fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1",
    moves: ["g5f7"]
  },
  {
    id: "m1_07",
    category: "mate1",
    rating: 700,
    theme: "Mate da Ópera",
    title: "Mate em 1 • Torre e Bispo",
    desc: "Brancas jogam. Use a proteção do Bispo em g5 para dar mate na 8ª fileira.",
    fen: "4kb1r/ppp2ppp/8/6B1/8/8/PPP2PPP/3R2K1 w k - 0 1",
    moves: ["d1d8"]
  },
  {
    id: "m1_08",
    category: "mate1",
    rating: 750,
    theme: "Diagonal Letal",
    title: "Mate em 1 • Pretas jogam",
    desc: "Pretas jogam. Combine sua Dama com o Bispo na grande diagonal.",
    fen: "6k1/1b3ppp/8/8/8/5q2/5P1P/R5K1 b - - 0 1",
    moves: ["f3g2"]
  },

  /* ===================== MATE EM 2 ===================== */
  {
    id: "m2_01",
    category: "mate2",
    rating: 700,
    theme: "Sacrifício no Corredor",
    title: "Mate em 2 • Atraia a Torre",
    desc: "Brancas jogam. Sacrifique a Dama para limpar a 8ª fileira.",
    fen: "3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1",
    moves: ["e2e8", "d8e8", "e1e8"]
  },
  {
    id: "m2_02",
    category: "mate2",
    rating: 750,
    theme: "Mate de Anastácia",
    title: "Mate em 2 • Sacrifício na coluna h",
    desc: "Brancas jogam. Puxe o Rei preto para h7 e finalize com a Torre.",
    fen: "7k/4Npp1/8/7Q/8/3R4/8/6K1 w - - 0 1",
    moves: ["h5h7", "h8h7", "d3h3"]
  },
  {
    id: "m2_03",
    category: "mate2",
    rating: 800,
    theme: "Mate Sufocado",
    title: "Mate em 2 • Feche o Rei no canto",
    desc: "Brancas jogam. Obrigue a Torre preta a tampar a fuga do próprio Rei.",
    fen: "5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1",
    moves: ["b3g8", "f8g8", "h6f7"]
  },
  {
    id: "m2_04",
    category: "mate2",
    rating: 900,
    theme: "Corredor com Pretas",
    title: "Mate em 2 • Pretas jogam",
    desc: "Pretas jogam. Desvie a Torre branca da defesa da primeira fileira.",
    fen: "4r1k1/4qppp/8/8/8/8/5PPP/2R3K1 b - - 0 1",
    moves: ["e7e1", "c1e1", "e8e1"]
  },
  {
    id: "m2_05",
    category: "mate2",
    rating: 950,
    theme: "Partida da Ópera (Morphy)",
    title: "Mate em 2 • Clássico Histórico",
    desc: "Brancas jogam. O sacrifício de Dama mais famoso da história do xadrez!",
    fen: "4kb1r/p1pn1ppp/4q3/6B1/8/1Q6/PPP2PPP/2KR4 w k - 0 1",
    moves: ["b3b8", "d7b8", "d1d8"]
  },
  {
    id: "m2_06",
    category: "mate2",
    rating: 1050,
    theme: "Mate de Boden",
    title: "Mate em 2 • Bispos Cruzados",
    desc: "Brancas jogam. Abra a diagonal a6-c8 com um sacrifício de Dama.",
    fen: "2kr4/pp1n4/2p5/8/5B2/2Q5/PP3PPP/5BK1 w - - 0 1",
    moves: ["c3c6", "b7c6", "f1a6"]
  },

  /* ===================== MATE EM 3 ===================== */
  {
    id: "m3_01",
    category: "mate3",
    rating: 1000,
    theme: "Mate de Philidor",
    title: "Mate em 3 • Xeque Duplo",
    desc: "Brancas jogam. Comece com um xeque duplo para empurrar o Rei ao canto.",
    fen: "5rk1/5Npp/8/8/8/1Q6/8/6K1 w - - 0 1",
    moves: ["f7h6", "g8h8", "b3g8", "f8g8", "h6f7"]
  },
  {
    id: "m3_02",
    category: "mate3",
    rating: 1100,
    theme: "Bateria Tripla",
    title: "Mate em 3 • Demolição no Corredor",
    desc: "Brancas jogam. Use todas as peças pesadas na coluna e sem dar respiro.",
    fen: "2rr2k1/5ppp/8/8/8/4Q3/4RPPP/4R1K1 w - - 0 1",
    moves: ["e3e8", "d8e8", "e2e8", "c8e8", "e1e8"]
  },
  {
    id: "m3_03",
    category: "mate3",
    rating: 1200,
    theme: "Mate de Damiano",
    title: "Mate em 3 • Sacrifício de Torre",
    desc: "Brancas jogam. Sacrifique a Torre para trazer a Dama com xeque na coluna h.",
    fen: "5rk1/5pp1/6P1/7R/8/8/4Q3/6K1 w - - 0 1",
    moves: ["h5h8", "g8h8", "e2h5", "h8g8", "h5h7"]
  },
  {
    id: "m3_04",
    category: "mate3",
    rating: 1300,
    theme: "Anastácia Completa",
    title: "Mate em 3 • Cavalo, Dama e Torre",
    desc: "Brancas jogam. Empurre o Rei para h8 com o Cavalo e prepare o sacrifício.",
    fen: "5rk1/5ppp/8/3N3Q/8/3R4/8/6K1 w - - 0 1",
    moves: ["d5e7", "g8h8", "h5h7", "h8h7", "d3h3"]
  },

  /* ===================== MATE EM 4 ===================== */
  {
    id: "m4_01",
    category: "mate4",
    rating: 1300,
    theme: "Sufocado em 4",
    title: "Mate em 4 • Sequência de Philidor",
    desc: "Brancas jogam. O Bispo em a3 corta f8. Execute a sequência completa de 4 lances!",
    fen: "r6k/6pp/8/6N1/8/BQ6/8/6K1 w - - 0 1",
    moves: ["g5f7", "h8g8", "f7h6", "g8h8", "b3g8", "a8g8", "h6f7"]
  },
  {
    id: "m4_02",
    category: "mate4",
    rating: 1400,
    theme: "Anastácia com Bloqueio",
    title: "Mate em 4 • Quebre a defesa",
    desc: "Brancas jogam. Mesmo com o Bispo preto tentando bloquear na coluna h, há mate forçado.",
    fen: "5rk1/5ppp/8/3N4/4Q3/R7/8/3b2K1 w - - 0 1",
    moves: ["d5e7", "g8h8", "e4h7", "h8h7", "a3h3", "d1h5", "h3h5"]
  },
  {
    id: "m4_03",
    category: "mate4",
    rating: 1500,
    theme: "Anastácia com Pretas",
    title: "Mate em 4 • Pretas jogam",
    desc: "Pretas jogam. Inicie com xeque de Cavalo e leve a sequência até o mate final.",
    fen: "3B2k1/8/r7/4q3/3n4/8/5PPP/5RK1 b - - 0 1",
    moves: ["d4e2", "g1h1", "e5h2", "h1h2", "a6h6", "d8h4", "h6h4"]
  },

  /* ===================== MATE EM 5 ===================== */
  {
    id: "m5_01",
    category: "mate5",
    rating: 1550,
    theme: "Philidor em 5",
    title: "Mate em 5 • Abertura da Diagonal",
    desc: "Brancas jogam. Coloque a Dama na diagonal letal com xeque e execute todos os 5 lances!",
    fen: "r5k1/6pp/8/6N1/2p5/B7/8/2Q3K1 w - - 0 1",
    moves: ["c1c4", "g8h8", "g5f7", "h8g8", "f7h6", "g8h8", "c4g8", "a8g8", "h6f7"]
  },
  {
    id: "m5_02",
    category: "mate5",
    rating: 1700,
    theme: "Caçada de Damiano",
    title: "Mate em 5 • Caça ao Rei",
    desc: "Brancas jogam. O Rei preto tentará fugir por f8 e e7, mas o seu Cavalo em c7 fecha a armadilha!",
    fen: "4r1k1/2Np1pp1/6P1/4P2R/8/8/4Q3/6K1 w - - 0 1",
    moves: ["h5h8", "g8h8", "e2h5", "h8g8", "h5h7", "g8f8", "h7h8", "f8e7", "h8e8"]
  },
  {
    id: "m5_03",
    category: "mate5",
    rating: 1850,
    theme: "Philidor em 5 (Pretas)",
    title: "Mate em 5 • Pretas jogam",
    desc: "Pretas jogam. Entre na diagonal com xeque e complete os 5 movimentos sem errar.",
    fen: "2q3k1/8/b7/2P5/6n1/8/6PP/R5K1 b - - 0 1",
    moves: ["c8c5", "g1h1", "g4f2", "h1g1", "f2h3", "g1h1", "c5g1", "a1g1", "h3f2"]
  }
];
