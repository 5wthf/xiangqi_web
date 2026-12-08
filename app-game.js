(() => {
  const CORE = window.XQCore;
  const RENDER = window.XQRender;

  const canvas = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const resultBannerEl = document.getElementById('resultBanner');
  const checkBannerEl = document.getElementById('checkBanner');
  const sideEl = document.getElementById('side');
  const undoBtn = document.getElementById('undoBtn');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const difficultyEl = document.getElementById('difficulty');
  const difficultyDescEl = document.getElementById('difficultyDesc');
  const difficultyListEl = document.getElementById('difficultyList');

  const READY_STATUS = '已就绪，点击开始对局';
  const STORAGE_KEY = 'xiangqi_local_save_v2';
  const state = {
    board: CORE.makeInitialBoard(),
    selected: null,
    turn: 'r',
    humanColor: 'r',
    gameStarted: false,
    gameOver: false,
    aiPreviewMove: null,
    aiLastMove: null,
    statusText: READY_STATUS,
    history: [],
  };
  let computerTimer = null;

  function setStatus(text) {
    state.statusText = text;
    statusEl.textContent = text;
  }

  function setResultBanner(text, kind = '') {
    resultBannerEl.hidden = !text;
    resultBannerEl.textContent = text;
    resultBannerEl.className = kind ? `result-banner ${kind}` : 'result-banner';
  }

  function setCheckBanner(text) {
    checkBannerEl.hidden = !text;
    checkBannerEl.textContent = text;
  }

  function refreshDifficultyDesc() {
    const key = difficultyEl.value || '2';
    const cfg = CORE.getDifficultyConfig(key);
    difficultyDescEl.textContent = `${CORE.DIFFICULTY_NOTE[key]} 搜索深度 ${cfg.depth}，候选步数 ${cfg.beam}，随机度 ${Math.round(cfg.randomness * 100)}%。`;
  }

  function renderDifficultyList() {
    for (const cfg of Object.values(CORE.DIFFICULTY_CONFIG)) {
      const item = document.createElement('li');
      item.textContent = `${cfg.label}：搜索深度 ${cfg.depth}，最多搜索 ${cfg.beam} 个候选着法。`;
      difficultyListEl.appendChild(item);
    }
  }

  function makeSnapshot() {
    return {
      board: CORE.cloneBoard(state.board),
      turn: state.turn,
      gameOver: state.gameOver,
      aiLastMove: CORE.cloneMove(state.aiLastMove),
    };
  }

  function saveState() {
    const payload = {
      board: state.board,
      turn: state.turn,
      humanColor: state.humanColor,
      gameStarted: state.gameStarted,
      gameOver: state.gameOver,
      aiLastMove: state.aiLastMove,
      history: state.history,
      difficulty: difficultyEl.value,
      status: state.statusText,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Keep the game playable when storage is unavailable.
    }
  }

  function isValidSavedMove(move) {
    if (move == null) return true;
    return Array.isArray(move) && move.length === 2 && move.every((square) => (
      Array.isArray(square) && square.length === 2 &&
      Number.isInteger(square[0]) && square[0] >= 0 && square[0] < CORE.BOARD_ROWS &&
      Number.isInteger(square[1]) && square[1] >= 0 && square[1] < CORE.BOARD_COLS
    ));
  }

  function isValidSnapshot(snapshot) {
    return snapshot && CORE.isValidBoard(snapshot.board) &&
      (snapshot.turn === 'r' || snapshot.turn === 'b') && isValidSavedMove(snapshot.aiLastMove);
  }

  function samePosition(first, second) {
    return first.turn === second.turn && first.board.every((row, r) => (
      row.every((piece, c) => piece === second.board[r][c])
    ));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!isValidSnapshot(data) || typeof data.gameStarted !== 'boolean') return;
      const history = data.history == null ? [] : data.history;
      if (!Array.isArray(history) || !history.every(isValidSnapshot)) return;

      // Keep the oldest snapshot as a baseline. Legacy undo could leave
      // the current position at the end of the history as well.
      while (history.length > 1 && samePosition(history[history.length - 1], data)) {
        history.pop();
      }

      const difficulty = data.difficulty;
      const validDifficulty = (typeof difficulty === 'string' || typeof difficulty === 'number') &&
        Object.prototype.hasOwnProperty.call(CORE.DIFFICULTY_CONFIG, difficulty);
      state.humanColor = data.humanColor === 'b' ? 'b' : 'r';
      sideEl.value = state.humanColor;
      if (validDifficulty) difficultyEl.value = String(difficulty);
      // An old timer could leave pieces moved in a save marked as unstarted.
      if (!data.gameStarted) return;
      state.gameStarted = true;
      state.board = data.board;
      state.turn = data.turn;
      state.aiLastMove = CORE.cloneMove(data.aiLastMove);
      state.history = history;
    } catch (_) {
      // Malformed or unavailable storage leaves the initial game intact.
    }
  }

  function updateGameStatus() {
    const result = state.gameStarted ? CORE.getGameResult(state.board, state.turn) : null;
    state.gameOver = Boolean(result);
    if (result) {
      const playerWon = result.winner === state.humanColor;
      const winner = playerWon ? '你' : '电脑';
      const reason = result.reason === 'checkmate' ? '将死' : '困毙';
      setCheckBanner('');
      setStatus(`${reason}，${winner}获胜`);
      setResultBanner(`${winner}获胜`, playerWon ? 'win' : 'loss');
      return;
    }

    setResultBanner('');
    if (!state.gameStarted) {
      setCheckBanner('');
      setStatus(READY_STATUS);
      return;
    }

    const humanTurn = state.turn === state.humanColor;
    const inCheck = CORE.isInCheck(state.board, state.turn);
    const checkedSide = humanTurn ? '你' : '电脑';
    setCheckBanner(inCheck ? `${checkedSide}被将军了` : '');
    setStatus(humanTurn ? (inCheck ? '将军！轮到你' : '轮到你走') : '轮到电脑走');
  }

  function cancelComputerTurn() {
    if (computerTimer !== null) window.clearTimeout(computerTimer);
    computerTimer = null;
    state.aiPreviewMove = null;
  }

  function isComputerTurn() {
    return state.gameStarted && !state.gameOver && state.turn !== state.humanColor;
  }

  function scheduleComputerStep(step, delay) {
    computerTimer = window.setTimeout(() => {
      computerTimer = null;
      if (isComputerTurn()) step();
    }, delay);
  }

  function maybeStartComputerTurn() {
    if (isComputerTurn() && computerTimer === null) {
      scheduleComputerStep(startComputerTurn, 150);
    }
  }

  function startComputerTurn() {
    setStatus('电脑思考中...');
    scheduleComputerStep(previewComputerMove, 450);
  }

  function previewComputerMove() {
    const move = CORE.chooseComputerMove(state.board, state.turn, difficultyEl.value);
    if (!move) {
      updateGameStatus();
      saveAndRender();
      return;
    }

    state.aiPreviewMove = move;
    const fromText = `${move[0][1] + 1}路${move[0][0] + 1}线`;
    const toText = `${move[1][1] + 1}路${move[1][0] + 1}线`;
    setStatus(`电脑准备走子：${fromText} -> ${toText}`);
    RENDER.drawGame(canvas, state);
    scheduleComputerStep(() => commitMove(move), 900);
  }

  function saveAndRender() {
    saveState();
    RENDER.drawGame(canvas, state);
  }

  function commitMove(move) {
    state.history.push(makeSnapshot());
    state.board = CORE.applyMove(state.board, move);
    state.aiLastMove = state.turn === state.humanColor ? null : CORE.cloneMove(move);
    state.aiPreviewMove = null;
    state.selected = null;
    state.turn = CORE.getComputerColor(state.turn);
    updateGameStatus();
    saveAndRender();
    maybeStartComputerTurn();
  }

  function startGame() {
    if (state.gameStarted) return;
    state.gameStarted = true;
    setStatus(state.humanColor === 'r' ? '对局开始，你先走' : '对局开始，电脑先手');
    saveAndRender();
    maybeStartComputerTurn();
  }

  function restartGame() {
    cancelComputerTurn();
    state.board = CORE.makeInitialBoard();
    state.selected = null;
    state.turn = 'r';
    state.gameStarted = false;
    state.gameOver = false;
    state.aiLastMove = null;
    state.history = [makeSnapshot()];
    updateGameStatus();
    saveAndRender();
  }

  function undoMove() {
    if (state.history.length <= 1) {
      setStatus('没有可悔的棋步');
      return;
    }

    cancelComputerTurn();
    const snapshot = state.history.pop();
    state.board = snapshot.board;
    state.turn = snapshot.turn;
    state.aiLastMove = CORE.cloneMove(snapshot.aiLastMove);
    state.selected = null;
    updateGameStatus();
    saveAndRender();
    maybeStartComputerTurn();
  }

  function onCanvasClick(evt) {
    if (!state.gameStarted || state.gameOver || state.turn !== state.humanColor) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (evt.clientX - rect.left) * scaleX;
    const y = (evt.clientY - rect.top) * scaleY;
    const pos = RENDER.pixelToBoard(canvas, x, y);
    if (!pos) return;
    const [r, c] = pos;
    const piece = state.board[r][c];

    if (!state.selected) {
      if (piece && piece[0] === state.humanColor) {
        state.selected = [r, c];
        setStatus('请选择落点');
        RENDER.drawGame(canvas, state);
      }
      return;
    }

    const [sr, sc] = state.selected;
    if (piece && piece[0] === state.humanColor) {
      state.selected = [r, c];
      RENDER.drawGame(canvas, state);
      return;
    }

    const move = [[sr, sc], [r, c]];
    const legal = CORE.generateLegalMoves(state.board, state.humanColor);
    if (!legal.some((m) => CORE.sameMove(m, move))) {
      setStatus('不合法走法，请重试');
      RENDER.drawGame(canvas, state);
      return;
    }

    commitMove(move);
  }

  function sideChanged() {
    state.humanColor = sideEl.value === 'b' ? 'b' : 'r';
    restartGame();
  }

  function init() {
    loadState();
    refreshDifficultyDesc();
    renderDifficultyList();
    updateGameStatus();
    if (state.history.length === 0) state.history = [makeSnapshot()];
    saveAndRender();
    maybeStartComputerTurn();
  }

  canvas.addEventListener('click', onCanvasClick);
  undoBtn.addEventListener('click', undoMove);
  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', restartGame);
  difficultyEl.addEventListener('change', () => {
    refreshDifficultyDesc();
    if (state.gameStarted && !state.gameOver && state.turn === state.humanColor) {
      setStatus('难度已更新，继续对局');
    }
    saveState();
  });
  sideEl.addEventListener('change', sideChanged);

  init();
})();
