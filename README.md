## Overview / 项目简介

This is a pure front-end Chinese chess game built with `HTML + CSS + JavaScript`. It runs entirely in the browser and does not depend on Python, Node.js, or any local backend.

这是一个纯前端的中国象棋人机对战小游戏，使用 `HTML + CSS + JavaScript` 构建，完全在浏览器中运行，不依赖 Python、Node.js 或任何本地后端。

## Features / 功能

- Human vs AI play / 人机对战
- Rule validation for all standard Xiangqi pieces / 完整基础规则校验
- Check, checkmate, and stalemate display / 将军、将死、困毙显示
- Difficulty levels with different AI behavior / 三档难度 AI
- Move preview and turn hints for the computer / 电脑走子预览与提示
- Red/black side selection / 可切换红方或黑方
- Start-game button / 支持“开始对局”
- Undo / 支持悔棋
- Auto save and resume after refresh / 浏览器自动存档，刷新后可续局

## Visual Style / 美术风格

- Warm parchment-like board / 暖色宣纸感棋盘
- Gold-brown grid lines / 金棕色线条
- Circular pieces with large Chinese characters / 圆形棋子与大号汉字
- Blue selection frame / 蓝色选中框
- Green and orange move hints / 绿色与橙色走子提示
- Clear status, check, and result banners / 独立状态条、将军提示、结果提示

## Rules / 规则说明

- Supports rook, horse, cannon, pawn, elephant, advisor, and general / 支持车、马、炮、兵、相、士、将/帅
- Includes horse-leg blocking, elephant-eye blocking, cannon capture rules, and flying-general restriction / 包含蹩马腿、塞象眼、炮架吃子、将帅照面等规则
- Prevents illegal self-check moves / 禁止送将
- The side to move loses if it has no legal move, whether by checkmate or stalemate / 轮到走棋的一方无合法着法时判负，分别显示将死或困毙

## Difficulty / 难度说明

- Easy: shallower search, more randomness, weaker play / 简单：搜索更浅，随机性更高，更容易失误
- Normal: balanced search and speed / 普通：平衡速度与棋力
- Hard: deeper search, less randomness, stronger play / 困难：搜索更深，随机性更低，棋力更强

## Undo / 悔棋逻辑

- Undo uses snapshot history / 悔棋使用“快照历史栈”
- A full snapshot is saved before each real move / 每次真实落子前都会保存完整局面
- Each undo restores the position immediately before the last completed move / 每次悔棋恢复最近一次实际落子前的局面
- If it becomes the computer's turn after undo, the AI resumes automatically / 若悔棋后轮到电脑，会自动继续走子

## Save & Resume / 存档与续局

- Game state is stored in `localStorage` / 对局状态会保存在浏览器 `localStorage`
- Refreshing restores the saved position and resumes the current turn / 刷新页面会恢复局面并继续当前回合
- An invalid save starts a fresh game / 存档损坏时会回到初始棋盘
- Restarting replaces the saved match with a fresh setup / 点击“重新开始”会将存档重置为待开局状态

Storage key / 缓存键名: `xiangqi_local_save_v2`

## Project Structure / 项目结构

```text
.
├─ index.html      # Page structure / 页面结构
├─ style.css       # UI styling / 页面样式
├─ app-core.js     # Rules, AI, difficulty config / 规则、AI、难度配置
├─ app-render.js   # Canvas rendering / 画布渲染
├─ app-game.js     # Game flow, undo, storage / 对局控制、悔棋、存档
├─ app.js          # Compatibility stub / 兼容占位文件
└─ README.md
```

## Run Locally / 本地运行

1. Open `index.html` directly in a browser. / 直接用浏览器打开 `index.html`
2. Or serve the folder with any static file server. / 或使用任意静态服务器托管该目录

Examples / 示例:
- VS Code Live Server
- `http-server`
- GitHub Pages

## Controls / 操作方式

- Choose a side before starting / 先选择执子颜色
- Click `Start Game` to begin. Red moves first / 点击「开始对局」后方可走棋，红方先行
- Click one of your pieces, then click a target square / 先点击自己的棋子，再点击目标位置
- Click `Undo` to revert one completed move / 点击「悔棋」可回退一个已完成的棋步
- Click `Restart` to reset the board, then click `Start Game` for the new match / 点击「重新开始」重置棋盘，再点「开始对局」开新局

## Tests / 测试

Run the regression tests with `node --test` from the project directory. / 在项目目录运行 `node --test` 执行回归测试。

## Tech Stack / 技术栈

- HTML
- CSS
- Vanilla JavaScript
- Canvas 2D
- localStorage

## Future Ideas / 后续可扩展

- Smooth move animation / 走子动画
- Sound effects / 吃子音效
- Stronger evaluation / 更强的局面评估
- Opening book / 开局库
