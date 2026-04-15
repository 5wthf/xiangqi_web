(() => {
  const CORE = window.XQCore;

  function boardToPixel(r, c) {
    return [32 + c * 72, 32 + r * 72];
  }

  function pixelToBoard(canvas, x, y) {
    const c = Math.round((x - 32) / 72);
    const r = Math.round((y - 32) / 72);
    if (r < 0 || r >= CORE.BOARD_ROWS || c < 0 || c >= CORE.BOARD_COLS) return null;
    const [px, py] = boardToPixel(r, c);
    if (Math.abs(px - x) <= 30 && Math.abs(py - y) <= 30) return [r, c];
    return null;
  }

  function drawBoard(ctx) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = '#efd8a9';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.strokeStyle = '#6f4f1d';
    ctx.lineWidth = 2;

    for (let r = 0; r < CORE.BOARD_ROWS; r += 1) {
      const y = 32 + r * 72;
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(32 + 72 * (CORE.BOARD_COLS - 1), y);
      ctx.stroke();
    }

    for (let c = 0; c < CORE.BOARD_COLS; c += 1) {
      const x = 32 + c * 72;
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x, 32 + 72 * 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, 32 + 72 * 5);
      ctx.lineTo(x, 32 + 72 * 9);
      ctx.stroke();
    }

    ctx.beginPath();
    let p = boardToPixel(0, 3);
    let q = boardToPixel(2, 5);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    p = boardToPixel(0, 5);
    q = boardToPixel(2, 3);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    p = boardToPixel(7, 3);
    q = boardToPixel(9, 5);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    p = boardToPixel(7, 5);
    q = boardToPixel(9, 3);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    ctx.stroke();

    ctx.fillStyle = '#7f5a20';
    ctx.font = 'bold 34px KaiTi';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('楚河', 32 + 72 * 2, 32 + 72 * 4.5);
    ctx.fillText('汉界', 32 + 72 * 6, 32 + 72 * 4.5);
  }

  function drawMoveHint(ctx, move, color, lineColor) {
    if (!move) return;
    const [[fr, fc], [tr, tc]] = move;
    const [sx, sy] = boardToPixel(fr, fc);
    const [tx, ty] = boardToPixel(tr, tc);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(sx - 32, sy - 32, 64, 64);
    ctx.strokeRect(tx - 32, ty - 32, 64, 64);
    ctx.setLineDash([]);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPieces(ctx, state) {
    for (let r = 0; r < CORE.BOARD_ROWS; r += 1) {
      for (let c = 0; c < CORE.BOARD_COLS; c += 1) {
        const piece = state.board[r][c];
        if (!piece) continue;
        const [x, y] = boardToPixel(r, c);
        const color = piece[0] === 'r' ? '#b22222' : '#111';
        ctx.fillStyle = '#fdf5e6';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = 'bold 28px KaiTi';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(CORE.PIECE_TEXT[piece], x, y + 1);
      }
    }

    if (state.selected) {
      const [r, c] = state.selected;
      const [x, y] = boardToPixel(r, c);
      ctx.strokeStyle = '#2459c3';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 30, y - 30, 60, 60);
    }

    if (state.aiLastMove) drawMoveHint(ctx, state.aiLastMove, '#c96b00', '#d97706');
    if (state.aiPreviewMove) drawMoveHint(ctx, state.aiPreviewMove, '#0c8f44', '#16a34a');
  }

  function drawGame(canvas, state) {
    const ctx = canvas.getContext('2d');
    drawBoard(ctx);
    drawPieces(ctx, state);
  }

  window.XQRender = {
    boardToPixel,
    pixelToBoard,
    drawGame,
  };
})();
