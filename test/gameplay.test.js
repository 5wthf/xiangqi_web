const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { createContext, Script } = require('node:vm');

const project = join(__dirname, '..');
const page = readFileSync(join(project, 'index.html'), 'utf8');
const scripts = Array.from(page.matchAll(/<script src="\.\/([^"/]+)"><\/script>/g), ([, name]) => (
  new Script(readFileSync(join(project, name), 'utf8'), { filename: name })
));
const storageKey = 'xiangqi_local_save_v2';
const redOpening = [[6, 4], [5, 4]];
const ready = '已就绪，点击开始对局';

function makeElement() {
  const handlers = new Map();
  const children = [];
  return {
    children,
    hidden: false,
    textContent: '',
    addEventListener(event, handler) { handlers.set(event, handler); },
    appendChild(child) { children.push(child); },
    emit(event, payload) { handlers.get(event)(payload); },
  };
}

function bootGame(storage = new Map()) {
  const elements = new Map(Array.from(page.matchAll(/\bid="([^"]+)"/g), ([, id]) => [id, makeElement()]));
  const element = (id) => elements.get(id);
  element('side').value = 'r';
  element('difficulty').value = '1';

  const canvas = element('board');
  canvas.width = 640;
  canvas.height = 704;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 704 });
  const drawing = { canvas };
  for (const name of ['clearRect', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fillText', 'arc', 'fill', 'strokeRect', 'setLineDash']) {
    drawing[name] = () => {};
  }
  canvas.getContext = () => drawing;

  let now = 0;
  let timerId = 0;
  const timers = new Map();
  const window = {
    setTimeout(callback, delay) {
      timers.set(++timerId, { callback, due: now + delay });
      return timerId;
    },
    clearTimeout: (id) => timers.delete(id),
  };
  const browser = createContext({
    window,
    document: { getElementById: element, createElement: makeElement },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  new Script('Math.random = () => 0.5;').runInContext(browser);
  for (const script of scripts) script.runInContext(browser);

  return {
    core: window.XQCore,
    storage,
    element,
    state: () => JSON.parse(storage.get(storageKey)),
    status: () => element('status').textContent,
    tap: (id) => element(id).emit('click'),
    pending: () => timers.size,
    chooseSide(side) {
      element('side').value = side;
      element('side').emit('change');
    },
    move(squares) {
      for (const [row, col] of squares) {
        const [clientX, clientY] = window.XQRender.boardToPixel(row, col);
        canvas.emit('click', { clientX, clientY });
      }
    },
    advance(ms) {
      const end = now + ms;
      while (timers.size > 0) {
        const [id, timer] = [...timers].sort((first, second) => first[1].due - second[1].due)[0];
        if (timer.due > end) break;
        now = timer.due;
        timers.delete(id);
        timer.callback();
      }
      now = end;
    },
  };
}

function savedGame(board, fields = {}) {
  return new Map([[storageKey, JSON.stringify({ board, turn: 'r', gameStarted: true, ...fields })]]);
}

function positionWithRooks(first, second) {
  const board = Array.from({ length: 10 }, () => Array(9).fill(null));
  board[0][4] = 'bK';
  board[9][4] = 'rK';
  board[6][4] = 'rP';
  for (const [row, col] of [first, second]) board[row][col] = 'rR';
  return board;
}

test('red can move only after starting, then the computer replies once', () => {
  const game = bootGame();
  game.move(redOpening);
  assert.equal(game.status(), ready);
  assert.equal(game.state().gameStarted, false);
  assert.equal(game.state().board[6][4], 'rP');
  assert.equal(game.pending(), 0);

  game.tap('startBtn');
  game.move(redOpening);
  assert.equal(game.state().board[5][4], 'rP');
  assert.equal(game.state().turn, 'b');
  game.advance(2000);
  assert.equal(game.state().turn, 'r');
  assert.ok(game.state().aiLastMove);
  assert.equal(game.state().history.length, 3);
  assert.equal(game.pending(), 0);
});

test('refreshing just after starting restores the active turn', () => {
  const game = bootGame();
  game.tap('startBtn');
  assert.equal(game.state().status, '对局开始，你先走');
  const resumed = bootGame(game.storage);
  assert.equal(resumed.state().gameStarted, true);
  assert.equal(resumed.status(), '轮到你走');
  assert.equal(resumed.pending(), 0);
});

test('undo during the first computer turn leaves its move scheduled', () => {
  const game = bootGame();
  game.chooseSide('b');
  game.tap('startBtn');
  game.tap('startBtn');
  assert.equal(game.pending(), 1);
  game.advance(200);
  assert.match(game.status(), /电脑思考中/);
  game.tap('undoBtn');
  assert.equal(game.status(), '没有可悔的棋步');
  assert.equal(game.pending(), 1);
  game.advance(2000);
  assert.equal(game.state().turn, 'b');
  assert.ok(game.state().aiLastMove);
  assert.equal(game.state().history.length, 2);
  assert.equal(game.pending(), 0);
});

for (const [phase, elapsed] of [['start delay', 50], ['thinking delay', 200], ['preview', 700]]) {
  test(`restart cancels a computer move during the ${phase}`, () => {
    const game = bootGame();
    const initialBoard = game.state().board;
    game.chooseSide('b');
    game.tap('startBtn');
    game.advance(elapsed);
    assert.equal(game.pending(), 1);
    game.tap('restartBtn');
    game.advance(2000);
    assert.equal(game.pending(), 0);
    assert.equal(game.status(), ready);
    assert.equal(game.state().gameStarted, false);
    assert.equal(game.state().aiLastMove, null);
    assert.deepEqual(game.state().board, initialBoard);
  });
}

test('changing sides cancels a pending computer move', () => {
  const game = bootGame();
  game.chooseSide('b');
  game.tap('startBtn');
  game.advance(700);
  assert.match(game.status(), /电脑准备走子/);
  game.chooseSide('r');
  game.advance(2000);
  assert.equal(game.state().gameStarted, false);
  assert.equal(game.state().humanColor, 'r');
  assert.equal(game.state().aiLastMove, null);
  assert.equal(game.pending(), 0);
});

test('successive undos pop exactly one completed move and replace pending computer work', () => {
  const game = bootGame();
  const initial = game.state();
  game.tap('startBtn');
  game.move(redOpening);
  const afterRed = game.state();
  game.advance(2000);
  const afterBlack = game.state();
  game.move(game.core.generateLegalMoves(afterBlack.board, 'r')[0]);
  game.advance(700);
  assert.match(game.status(), /电脑准备走子/);

  game.tap('undoBtn');
  assert.deepEqual(game.state().board, afterBlack.board);
  assert.deepEqual(game.state().aiLastMove, afterBlack.aiLastMove);
  assert.equal(game.state().turn, 'r');
  assert.equal(game.pending(), 0);

  game.tap('undoBtn');
  assert.deepEqual(game.state().board, afterRed.board);
  assert.equal(game.state().turn, 'b');
  assert.equal(game.pending(), 1);

  game.tap('undoBtn');
  assert.deepEqual(game.state().board, initial.board);
  assert.equal(game.state().turn, 'r');
  game.advance(2000);
  assert.deepEqual(game.state().board, initial.board);
  assert.equal(game.pending(), 0);
});

test('a refresh during preview resumes the computer turn once', () => {
  const game = bootGame();
  game.tap('startBtn');
  game.move(redOpening);
  game.advance(700);
  assert.match(game.status(), /电脑准备走子/);
  const resumed = bootGame(game.storage);
  assert.equal(resumed.status(), '轮到电脑走');
  assert.equal(resumed.pending(), 1);
  resumed.advance(2000);
  assert.equal(resumed.state().turn, 'r');
  assert.equal(resumed.state().history.length, 3);
  assert.equal(resumed.pending(), 0);
});

test('legacy history with a stale tail continues at the correct undo position', () => {
  const game = bootGame();
  const initial = game.state();
  game.tap('startBtn');
  game.move(redOpening);
  const current = game.state();
  const duplicate = { board: current.board, turn: current.turn, gameOver: false, aiLastMove: null };
  const resumed = bootGame(savedGame(current.board, { ...current, history: [...current.history, duplicate] }));
  assert.deepEqual(resumed.state().board, current.board);
  resumed.tap('undoBtn');
  assert.deepEqual(resumed.state().board, initial.board);
  assert.equal(resumed.state().turn, 'r');
  assert.equal(resumed.pending(), 0);
});

test('legacy saves without history keep the current board and have no moves to undo', () => {
  const game = bootGame();
  const board = game.core.applyMove(game.state().board, redOpening);
  const resumed = bootGame(savedGame(board, { turn: 'b' }));
  assert.deepEqual(resumed.state().board, structuredClone(board));
  resumed.tap('undoBtn');
  assert.equal(resumed.status(), '没有可悔的棋步');
  assert.equal(resumed.pending(), 1);
});

test('damaged saves leave a fresh game instead of partial state', () => {
  const game = bootGame();
  const initial = game.state().board;
  const board = game.core.applyMove(initial, redOpening);
  for (const damage of [{ history: [{}] }, { aiLastMove: [[6, 4], [10, 4]] }, { turn: 'x' }]) {
    const resumed = bootGame(savedGame(board, { humanColor: 'b', turn: 'b', difficulty: '3', ...damage }));
    assert.equal(resumed.status(), ready);
    assert.equal(resumed.state().gameStarted, false);
    assert.equal(resumed.state().humanColor, 'r');
    assert.deepEqual(resumed.state().board, initial);
    assert.equal(resumed.pending(), 0);
  }
  const malformedBoard = structuredClone(board);
  malformedBoard[0][0] = 'unknown';
  assert.deepEqual(bootGame(savedGame(malformedBoard)).state().board, initial);
});

test('old saves with stale AI moves before start recover a fresh board and keep preferences', () => {
  const game = bootGame();
  const initial = game.state().board;
  const board = game.core.applyMove(initial, redOpening);
  const resumed = bootGame(savedGame(board, { gameStarted: false, humanColor: 'b', turn: 'b', difficulty: '3' }));
  assert.deepEqual(resumed.state().board, initial);
  assert.equal(resumed.state().turn, 'r');
  assert.equal(resumed.state().humanColor, 'b');
  assert.equal(resumed.state().difficulty, '3');
  assert.equal(resumed.pending(), 0);
});

for (const { reason, label, board, move } of [
  { reason: 'stalemate', label: '困毙', board: positionWithRooks([1, 3], [2, 5]), move: [[2, 5], [1, 5]] },
  { reason: 'checkmate', label: '将死', board: positionWithRooks([1, 1], [2, 0]), move: [[2, 0], [0, 0]] },
]) {
  test(`${reason} gives the win to the other side in live play and after refresh`, () => {
    const game = bootGame(savedGame(board));
    game.move(move);
    const terminal = game.state();
    assert.equal(terminal.gameOver, true);
    assert.deepEqual({ ...game.core.getGameResult(terminal.board, 'b') }, { winner: 'r', reason });
    assert.equal(game.status(), `${label}，你获胜`);
    assert.equal(game.element('resultBanner').className, 'result-banner win');
    assert.equal(game.pending(), 0);

    const resumed = bootGame(savedGame(terminal.board, { ...terminal, humanColor: 'b', status: '和棋' }));
    assert.equal(resumed.status(), `${label}，电脑获胜`);
    assert.equal(resumed.element('resultBanner').className, 'result-banner loss');
    assert.equal(resumed.pending(), 0);
    resumed.tap('undoBtn');
    assert.deepEqual(resumed.state().board, board);
    assert.equal(resumed.state().gameOver, false);
  });
}

test('AI prefers a winning stalemate over a nonterminal move', () => {
  const { core } = bootGame();
  const board = positionWithRooks([1, 3], [2, 5]);
  const move = core.chooseComputerMove(board, 'r', '1');
  const result = core.getGameResult(core.applyMove(board, move), 'b');
  assert.deepEqual({ ...result }, { winner: 'r', reason: 'stalemate' });
});

test('difficulty labels and details use the same configured search depths', () => {
  const game = bootGame();
  const descriptions = game.element('difficultyList').children.map((item) => item.textContent);
  assert.deepEqual(descriptions.map((text) => Number(text.match(/搜索深度 (\d+)/)[1])), [1, 3, 4]);
  for (const [index, [key, config]] of Object.entries(game.core.DIFFICULTY_CONFIG).entries()) {
    assert.ok(descriptions[index].startsWith(config.label));
    const selector = game.element('difficulty');
    selector.value = key;
    selector.emit('change');
    assert.match(game.element('difficultyDesc').textContent, new RegExp(`搜索深度 ${config.depth}，`));
  }
});

test('README is valid UTF-8 with its original bilingual heading', () => {
  const readme = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(join(project, 'README.md')));
  assert.ok(readme.startsWith('## Overview / 项目简介'));
});

test('opening move counts match reference values through four plies', () => {
  const { core } = bootGame();
  const counts = [0, 0, 0, 0];
  function countMoves(board, turn, ply) {
    const moves = core.generateLegalMoves(board, turn);
    counts[ply] += moves.length;
    if (ply === counts.length - 1) return;
    const nextTurn = core.getComputerColor(turn);
    for (const move of moves) countMoves(core.applyMove(board, move), nextTurn, ply + 1);
  }
  countMoves(core.makeInitialBoard(), 'r', 0);
  assert.deepEqual(counts, [44, 1920, 79666, 3290240]);
});
