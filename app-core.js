(() => {
  const BOARD_ROWS = 10;
  const BOARD_COLS = 9;

  const PIECE_VALUE = {
    K: 10000,
    A: 120,
    B: 120,
    N: 260,
    R: 500,
    C: 280,
    P: 90,
  };

  const PIECE_TEXT = {
    rK: '帅', bK: '将',
    rA: '仕', bA: '士',
    rB: '相', bB: '象',
    rN: '马', bN: '马',
    rR: '车', bR: '车',
    rC: '炮', bC: '炮',
    rP: '兵', bP: '卒',
  };

  const DIFFICULTY_CONFIG = {
    '1': { label: '简单', depth: 1, beam: 8, randomness: 0.22, evalScale: 0.85 },
    '2': { label: '普通', depth: 3, beam: 16, randomness: 0.08, evalScale: 1.0 },
    '3': { label: '困难', depth: 4, beam: 28, randomness: 0.0, evalScale: 1.18 },
  };

  const DIFFICULTY_NOTE = {
    '1': '当前难度：简单，浅层搜索，偏随机。',
    '2': '当前难度：普通，中层搜索，速度和棋力均衡。',
    '3': '当前难度：困难，更深搜索，随机性低，更强。',
  };

  function cloneBoard(board) {
    return board.map((row) => row.slice());
  }

  function cloneMove(move) {
    return move ? [move[0].slice(), move[1].slice()] : null;
  }

  function makeInitialBoard() {
    const board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));
    board[0] = ['bR', 'bN', 'bB', 'bA', 'bK', 'bA', 'bB', 'bN', 'bR'];
    board[2][1] = 'bC';
    board[2][7] = 'bC';
    [0, 2, 4, 6, 8].forEach((c) => { board[3][c] = 'bP'; });

    board[9] = ['rR', 'rN', 'rB', 'rA', 'rK', 'rA', 'rB', 'rN', 'rR'];
    board[7][1] = 'rC';
    board[7][7] = 'rC';
    [0, 2, 4, 6, 8].forEach((c) => { board[6][c] = 'rP'; });
    return board;
  }

  function isValidBoard(board) {
    if (!Array.isArray(board) || board.length !== BOARD_ROWS) return false;
    for (const row of board) {
      if (!Array.isArray(row) || row.length !== BOARD_COLS) return false;
      for (const cell of row) {
        if (cell === null) continue;
        if (typeof cell !== 'string' || !Object.prototype.hasOwnProperty.call(PIECE_TEXT, cell)) return false;
      }
    }
    return true;
  }

  function inBoard(r, c) {
    return r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS;
  }

  function inPalace(color, r, c) {
    if (color === 'r') return r >= 7 && r <= 9 && c >= 3 && c <= 5;
    return r >= 0 && r <= 2 && c >= 3 && c <= 5;
  }

  function crossedRiver(color, r) {
    return color === 'r' ? r <= 4 : r >= 5;
  }

  function getComputerColor(humanColor) {
    return humanColor === 'r' ? 'b' : 'r';
  }

  function locateKing(board, color) {
    const target = color + 'K';
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS; c += 1) {
        if (board[r][c] === target) return [r, c];
      }
    }
    return null;
  }

  function kingsFaceToFace(board) {
    const rk = locateKing(board, 'r');
    const bk = locateKing(board, 'b');
    if (!rk || !bk) return false;
    if (rk[1] !== bk[1]) return false;
    const col = rk[1];
    const step = rk[0] < bk[0] ? 1 : -1;
    for (let r = rk[0] + step; r !== bk[0]; r += step) {
      if (board[r][col] !== null) return false;
    }
    return true;
  }

  function addMoveIfValid(moves, board, color, nr, nc) {
    if (!inBoard(nr, nc)) return;
    const target = board[nr][nc];
    if (!target || target[0] !== color) moves.push([nr, nc]);
  }

  function generatePseudoMovesForPiece(board, r, c) {
    const piece = board[r][c];
    if (!piece) return [];
    const color = piece[0];
    const kind = piece[1];
    const moves = [];

    if (kind === 'K') {
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        if (inPalace(color, nr, nc)) addMoveIfValid(moves, board, color, nr, nc);
      });
      const enemyK = color === 'r' ? 'bK' : 'rK';
      for (let nr = r - 1; nr >= 0; nr -= 1) {
        if (board[nr][c] === null) continue;
        if (board[nr][c] === enemyK) moves.push([nr, c]);
        break;
      }
      for (let nr = r + 1; nr < BOARD_ROWS; nr += 1) {
        if (board[nr][c] === null) continue;
        if (board[nr][c] === enemyK) moves.push([nr, c]);
        break;
      }
    } else if (kind === 'A') {
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        if (inPalace(color, nr, nc)) addMoveIfValid(moves, board, color, nr, nc);
      });
    } else if (kind === 'B') {
      [[-2, -2], [-2, 2], [2, -2], [2, 2]].forEach(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        const er = r + dr / 2;
        const ec = c + dc / 2;
        if (!inBoard(nr, nc)) return;
        if (board[er][ec] !== null) return;
        if (color === 'r' && nr < 5) return;
        if (color === 'b' && nr > 4) return;
        addMoveIfValid(moves, board, color, nr, nc);
      });
    } else if (kind === 'N') {
      const options = [
        [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
      ];
      options.forEach(([dr, dc, lr, lc]) => {
        const nr = r + dr;
        const nc = c + dc;
        const legR = r + lr;
        const legC = c + lc;
        if (!inBoard(nr, nc)) return;
        if (board[legR][legC] !== null) return;
        addMoveIfValid(moves, board, color, nr, nc);
      });
    } else if (kind === 'R') {
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
        let nr = r + dr;
        let nc = c + dc;
        while (inBoard(nr, nc)) {
          const target = board[nr][nc];
          if (!target) {
            moves.push([nr, nc]);
          } else {
            if (target[0] !== color) moves.push([nr, nc]);
            break;
          }
          nr += dr;
          nc += dc;
        }
      });
    } else if (kind === 'C') {
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
        let nr = r + dr;
        let nc = c + dc;
        let jumped = false;
        while (inBoard(nr, nc)) {
          const target = board[nr][nc];
          if (!jumped) {
            if (!target) {
              moves.push([nr, nc]);
            } else {
              jumped = true;
            }
          } else if (target) {
            if (target[0] !== color) moves.push([nr, nc]);
            break;
          }
          nr += dr;
          nc += dc;
        }
      });
    } else if (kind === 'P') {
      const step = color === 'r' ? -1 : 1;
      addMoveIfValid(moves, board, color, r + step, c);
      if (crossedRiver(color, r)) {
        addMoveIfValid(moves, board, color, r, c - 1);
        addMoveIfValid(moves, board, color, r, c + 1);
      }
    }

    return moves;
  }

  function applyMove(board, move) {
    const [[r1, c1], [r2, c2]] = move;
    const next = cloneBoard(board);
    next[r2][c2] = next[r1][c1];
    next[r1][c1] = null;
    return next;
  }

  function isInCheck(board, color) {
    const king = locateKing(board, color);
    if (!king) return true;
    if (kingsFaceToFace(board)) return true;
    const enemy = color === 'r' ? 'b' : 'r';
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS; c += 1) {
        const piece = board[r][c];
        if (!piece || piece[0] !== enemy) continue;
        const pseudo = generatePseudoMovesForPiece(board, r, c);
        for (const [nr, nc] of pseudo) {
          if (nr === king[0] && nc === king[1]) return true;
        }
      }
    }
    return false;
  }

  function generateLegalMoves(board, color) {
    const legal = [];
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS; c += 1) {
        const piece = board[r][c];
        if (!piece || piece[0] !== color) continue;
        const pseudo = generatePseudoMovesForPiece(board, r, c);
        for (const [nr, nc] of pseudo) {
          const move = [[r, c], [nr, nc]];
          const next = applyMove(board, move);
          if (!isInCheck(next, color)) legal.push(move);
        }
      }
    }
    return legal;
  }

  function getGameResult(board, turn, legalMoves = generateLegalMoves(board, turn)) {
    if (legalMoves.length > 0) return null;
    return {
      winner: getComputerColor(turn),
      reason: isInCheck(board, turn) ? 'checkmate' : 'stalemate',
    };
  }

  function evaluateBoard(board) {
    let score = 0;
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS; c += 1) {
        const piece = board[r][c];
        if (!piece) continue;
        const color = piece[0];
        const kind = piece[1];
        let value = PIECE_VALUE[kind];
        if (kind === 'P') {
          if (color === 'r' && r <= 4) value += 25;
          if (color === 'b' && r >= 5) value += 25;
        }
        score += color === 'r' ? value : -value;
      }
    }
    const redMobility = generateLegalMoves(board, 'r').length;
    const blackMobility = generateLegalMoves(board, 'b').length;
    score += (redMobility - blackMobility) * 2;
    return score;
  }

  function orderMoves(board, color, moves, config) {
    return moves
      .map((mv) => {
        const [from, to] = mv;
        const target = board[to[0]][to[1]];
        let score = 0;
        if (target) score += PIECE_VALUE[target[1]] * 10 - PIECE_VALUE[board[from[0]][from[1]][1]];
        const centerBonus = 4 - Math.abs(4 - to[1]) + (color === 'r' ? 4 - Math.abs(4 - (9 - to[0])) : 4 - Math.abs(4 - to[0]));
        score += centerBonus;
        if (config.randomness > 0) score += (Math.random() - 0.5) * config.randomness * 20;
        return { mv, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((item) => item.mv);
  }

  function getDifficultyConfig(key) {
    return DIFFICULTY_CONFIG[String(key) || '2'] || DIFFICULTY_CONFIG['2'];
  }

  function minimax(board, depth, alpha, beta, color, config) {
    const legal = generateLegalMoves(board, color);
    const result = getGameResult(board, color, legal);
    if (result) return { score: result.winner === 'r' ? 99999 : -99999, move: null };
    if (depth === 0) return { score: evaluateBoard(board) * config.evalScale, move: null };

    const ordered = orderMoves(board, color, legal, config);
    const slice = ordered.slice(0, Math.max(1, config.beam));
    let bestMove = null;

    if (color === 'r') {
      let bestScore = -Infinity;
      for (const move of slice) {
        const next = applyMove(board, move);
        const { score } = minimax(next, depth - 1, alpha, beta, 'b', config);
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) break;
      }
      return { score: bestScore, move: bestMove };
    }

    let bestScore = Infinity;
    for (const move of slice) {
      const next = applyMove(board, move);
      const { score } = minimax(next, depth - 1, alpha, beta, 'r', config);
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
      beta = Math.min(beta, bestScore);
      if (beta <= alpha) break;
    }
    return { score: bestScore, move: bestMove };
  }

  function chooseComputerMove(board, color, difficultyKey) {
    const config = getDifficultyConfig(difficultyKey);
    const result = minimax(board, config.depth, -Infinity, Infinity, color, config);
    return result.move;
  }

  window.XQCore = {
    BOARD_ROWS,
    BOARD_COLS,
    PIECE_TEXT,
    DIFFICULTY_CONFIG,
    DIFFICULTY_NOTE,
    cloneBoard,
    cloneMove,
    makeInitialBoard,
    isValidBoard,
    getComputerColor,
    getDifficultyConfig,
    sameMove: (a, b) => a[0][0] === b[0][0] && a[0][1] === b[0][1] && a[1][0] === b[1][0] && a[1][1] === b[1][1],
    generateLegalMoves,
    getGameResult,
    isInCheck,
    applyMove,
    chooseComputerMove,
  };
})();
