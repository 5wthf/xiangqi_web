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

  const state = {
    board: CORE.makeInitialBoard(),
    selected: null,
    turn: 'r',
    humanColor: 'r',
    gameStarted: false,
    gameOver: false,
    aiBusy: false,
    aiPreviewMove: null,
    aiLastMove: null,
    checkWarning: '',
    statusText: '已就绪，点击开始对局',
    history: [],
  };

  let aiTimer1 = null;
  let aiTimer2 = null;
  const STORAGE_KEY = 'xiangqi_local_save_v2';

  function setStatus(text) {
    state.statusText = text;
    statusEl.textContent = text;
  }

  function setResultBanner(text, kind = '') {
    if (!text) {
      resultBannerEl.hidden = true;
      resultBannerEl.textContent = '';
      resultBannerEl.className = 'result-banner';
      return;
    }
    resultBannerEl.hidden = false;
    resultBannerEl.textContent = text;
    resultBannerEl.className = `result-banner ${kind}`.trim();
  }

  function setCheckBanner(text) {
    state.checkWarning = text;
    if (!text) {
      checkBannerEl.hidden = true;
      checkBannerEl.textContent = '';
      return;
    }
    checkBannerEl.hidden = false;
    checkBannerEl.textContent = text;
  }

  function refreshDifficultyDesc() {
    const cfg = CORE.getDifficultyConfig(difficultyEl.value || '2');
    difficultyDescEl.textContent = `${CORE.DIFFICULTY_NOTE[difficultyEl.value || '2']} 搜索深度 ${cfg.depth}，候选步数 ${cfg.beam}，随机度 ${Math.round(cfg.randomness * 100)}%。`;
  }

  function makeSnapshot() {
    return {
      board: CORE.cloneBoard(state.board),
      turn: state.turn,
      gameOver: state.gameOver,
      aiLastMove: CORE.cloneMove(state.aiLastMove),
    };
  }

  function restoreSnapshot(snapshot) {
    state.board = CORE.cloneBoard(snapshot.board);
    state.turn = snapshot.turn;
    state.gameOver = snapshot.gameOver;
    state.aiLastMove = CORE.cloneMove(snapshot.aiLastMove);
    state.selected = null;
    state.aiPreviewMove = null;
    state.aiBusy = false;
    const computerColor = CORE.getComputerColor(state.humanColor);
    setCheckBanner(!state.gameOver && CORE.isInCheck(state.board, state.turn)
      ? (state.turn === state.humanColor ? '你被将军了' : '电脑被将军了')
      : '');
    if (state.gameOver) {
      updateGameOverBanner();
    } else {
      setResultBanner('');
      if (state.turn === state.humanColor) {
        setStatus('轮到你走');
      } else {
        setStatus('轮到电脑走');
      }
    }
    saveState();
    render();
    maybeStartComputerTurn();
  }

  function resetHistory() {
    state.history = [makeSnapshot()];
  }

  function pushHistory() {
    state.history.push(makeSnapshot());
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
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !CORE.isValidBoard(data.board)) return false;

      state.humanColor = data.humanColor === 'b' ? 'b' : 'r';
      sideEl.value = state.humanColor;
      state.gameStarted = Boolean(data.gameStarted);
      state.gameOver = Boolean(data.gameOver);
      state.turn = data.turn === 'b' ? 'b' : 'r';
      state.aiLastMove = CORE.cloneMove(data.aiLastMove);
      state.board = CORE.cloneBoard(data.board);
      state.selected = null;
      state.aiPreviewMove = null;
      state.aiBusy = false;
      state.history = Array.isArray(data.history) && data.history.length
        ? data.history.map((snap) => ({
          board: CORE.cloneBoard(snap.board),
          turn: snap.turn === 'b' ? 'b' : 'r',
          gameOver: Boolean(snap.gameOver),
          aiLastMove: CORE.cloneMove(snap.aiLastMove),
        }))
        : [makeSnapshot()];
      if (data.difficulty && ['1', '2', '3'].includes(String(data.difficulty))) {
        difficultyEl.value = String(data.difficulty);
      }
      refreshDifficultyDesc();
      state.statusText = typeof data.status === 'string' && data.status.trim()
        ? data.status
        : (state.gameOver ? '对局已结束' : (state.turn === state.humanColor ? '轮到你走' : '轮到电脑走'));
      statusEl.textContent = state.statusText;
      setCheckBanner(!state.gameOver && CORE.isInCheck(state.board, state.turn)
        ? (state.turn === state.humanColor ? '你被将军了' : '电脑被将军了')
        : '');
      if (state.gameOver) updateGameOverBanner();
      else setResultBanner('');
      return true;
    } catch (_) {
      return false;
    }
  }

  function updateGameOverBanner() {
    const sideToMove = state.turn;
    if (CORE.isInCheck(state.board, sideToMove)) {
      const winner = sideToMove === state.humanColor ? '电脑' : '你';
      setStatus(`将死，${winner}获胜`);
      setResultBanner(winner === '你' ? '你获胜' : '电脑获胜', winner === '你' ? 'win' : 'loss');
    } else {
      setStatus('和棋（无子可走）');
      setResultBanner('和棋', 'check');
    }
  }

  function endIfNoMoves(sideToMove) {
    const legal = CORE.generateLegalMoves(state.board, sideToMove);
    if (legal.length > 0) return false;
    state.gameOver = true;
    state.aiBusy = false;
    state.aiPreviewMove = null;
    updateGameOverBanner();
    saveState();
    render();
    return true;
  }

  function clearAiTimers() {
    if (aiTimer1) window.clearTimeout(aiTimer1);
    if (aiTimer2) window.clearTimeout(aiTimer2);
    aiTimer1 = null;
    aiTimer2 = null;
  }

  function render() {
    state.selected = state.selected;
    RENDER.drawGame(canvas, state);
  }

  function maybeStartComputerTurn() {
    if (!state.gameStarted || state.gameOver || state.aiBusy) return;
    const computerColor = CORE.getComputerColor(state.humanColor);
    if (state.turn !== computerColor) return;
    window.setTimeout(aiMove, 150);
  }

  function aiMove() {
    const computerColor = CORE.getComputerColor(state.humanColor);
    if (state.gameOver || state.turn !== computerColor || state.aiBusy) return;
    const config = CORE.getDifficultyConfig(difficultyEl.value || '2');

    state.aiBusy = true;
    state.aiPreviewMove = null;
    state.checkWarning = '';
    setCheckBanner('');
    setResultBanner('');
    setStatus('电脑思考中...');
    saveState();
    render();

    aiTimer1 = window.setTimeout(() => {
      const move = CORE.chooseComputerMove(state.board, computerColor, difficultyEl.value || '2');
      if (!move) {
        state.aiBusy = false;
        endIfNoMoves(computerColor);
        return;
      }

      state.aiPreviewMove = move;
      const fromText = `${move[0][1] + 1}路${move[0][0] + 1}线`;
      const toText = `${move[1][1] + 1}路${move[1][0] + 1}线`;
      setStatus(`电脑准备走子：${fromText} -> ${toText}`);
      saveState();
      render();

      aiTimer2 = window.setTimeout(() => {
        state.aiPreviewMove = null;
        pushHistory();
        state.board = CORE.applyMove(state.board, move);
        state.aiLastMove = CORE.cloneMove(move);
        state.turn = state.humanColor;
        state.aiBusy = false;
        state.checkWarning = CORE.isInCheck(state.board, state.humanColor)
          ? '你被将军了'
          : '';
        setCheckBanner(state.checkWarning);

        if (endIfNoMoves(state.humanColor)) return;

        setStatus(state.checkWarning ? '将军！轮到你' : '轮到你走');
        saveState();
        render();
      }, 900);
    }, 450);
  }

  function startGame() {
    if (state.gameStarted) {
      setStatus('对局已经开始');
      maybeStartComputerTurn();
      return;
    }
    state.gameStarted = true;
    if (state.history.length === 0) resetHistory();
    saveState();
    setStatus(state.humanColor === 'r' ? '对局开始，你先走' : '对局开始，电脑先手');
    render();
    maybeStartComputerTurn();
  }

  function restartGame() {
    clearAiTimers();
    state.board = CORE.makeInitialBoard();
    state.selected = null;
    state.turn = 'r';
    state.gameOver = false;
    state.aiBusy = false;
    state.aiPreviewMove = null;
    state.aiLastMove = null;
    state.checkWarning = '';
    state.gameStarted = false;
    state.history = [makeSnapshot()];
    setCheckBanner('');
    setResultBanner('');
    setStatus('已就绪，点击开始对局');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // ignore
    }
    saveState();
    render();
  }

  function undoMove() {
    if (state.aiBusy) {
      clearAiTimers();
      state.aiBusy = false;
    }
    if (state.history.length <= 1) {
      setStatus('没有可悔的棋步');
      return;
    }
    state.history.pop();
    const snapshot = state.history[state.history.length - 1];
    restoreSnapshot(snapshot);
  }

  function humanMove(move) {
    pushHistory();
    state.gameStarted = true;
    state.board = CORE.applyMove(state.board, move);
    state.aiLastMove = null;
    state.turn = CORE.getComputerColor(state.humanColor);
    state.checkWarning = '';
    setCheckBanner('');
    setResultBanner('');
    saveState();
    render();

    if (endIfNoMoves(state.turn)) return;
    setStatus('电脑思考中...');
    maybeStartComputerTurn();
  }

  function onCanvasClick(evt) {
    if (state.gameOver || state.turn !== state.humanColor || state.aiBusy) return;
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
        render();
      }
      return;
    }

    const [sr, sc] = state.selected;
    if (piece && piece[0] === state.humanColor) {
      state.selected = [r, c];
      render();
      return;
    }

    const move = [[sr, sc], [r, c]];
    const legal = CORE.generateLegalMoves(state.board, state.humanColor);
    const ok = legal.some((m) => CORE.sameMove(m, move));
    if (!ok) {
      setStatus('不合法走法，请重试');
      render();
      return;
    }

    state.selected = null;
    humanMove(move);
  }

  function refreshDifficultyDescSafe() {
    refreshDifficultyDesc();
  }

  function sideChanged() {
    state.humanColor = sideEl.value === 'b' ? 'b' : 'r';
    restartGame();
  }

  function init() {
    refreshDifficultyDescSafe();
    if (!loadState()) {
      state.history = [makeSnapshot()];
      setStatus('已就绪，点击开始对局');
      setResultBanner('');
      setCheckBanner('');
      saveState();
    }
    render();
    maybeStartComputerTurn();
  }

  canvas.addEventListener('click', onCanvasClick);
  undoBtn.addEventListener('click', undoMove);
  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', restartGame);
  difficultyEl.addEventListener('change', () => {
    refreshDifficultyDescSafe();
    if (!state.gameOver) setStatus('难度已更新，继续对局');
    saveState();
  });
  sideEl.addEventListener('change', sideChanged);

  init();
})();
