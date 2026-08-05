const screens = document.querySelectorAll(".screen");
const screenButtons = document.querySelectorAll("[data-screen]");
const pointDisplays = document.querySelectorAll("[data-points]");
const levelDisplays = document.querySelectorAll("[data-level]");
const progressKey = "pixelPartyProgress";

let activeScreen = "home";
let progress = loadProgress();

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey));
    return { points: Number(saved?.points) || 0 };
  } catch {
    return { points: 0 };
  }
}

function currentLevel() {
  return Math.floor(progress.points / 10) + 1;
}

function saveProgress() {
  try {
    localStorage.setItem(progressKey, JSON.stringify(progress));
  } catch {
    // Progress still works for the session if storage is unavailable.
  }
}

function renderProgress() {
  const level = currentLevel();
  pointDisplays.forEach((display) => {
    display.textContent = progress.points;
  });
  levelDisplays.forEach((display) => {
    display.textContent = level;
  });
  document.body.classList.remove("theme-0", "theme-1", "theme-2", "theme-3");
  document.body.classList.add(`theme-${(level - 1) % 4}`);
}

function awardPoint() {
  progress.points += 1;
  saveProgress();
  renderProgress();
}

function showScreen(id) {
  activeScreen = id;
  screens.forEach((screen) => screen.classList.toggle("active", screen.id === id));
  if (id !== "breaker") breaker.paused = true;
  if (id === "breaker") breaker.paused = false;
  updateBreakerPauseLabel();
}

screenButtons.forEach((button) => {
  button.addEventListener("click", () => showScreen(button.dataset.screen));
});
renderProgress();

const tttBoard = document.querySelector("#ttt-board");
const tttStatus = document.querySelector("#ttt-status");
const tttReset = document.querySelector("#ttt-reset");
const wins = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];
let ttt = Array(9).fill("");
let tttLocked = false;
let tttAiTimer = null;
let tttPointAwarded = false;

function winner(board) {
  for (const line of wins) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.includes("") ? null : "draw";
}

function scoreBoard(board, depth) {
  const result = winner(board);
  if (result === "O") return 10 - depth;
  if (result === "X") return depth - 10;
  if (result === "draw") return 0;
  return null;
}

function bestMove(board, aiTurn = true, depth = 0) {
  const score = scoreBoard(board, depth);
  if (score !== null) return { score };
  let best = { score: aiTurn ? -Infinity : Infinity, index: -1 };
  board.forEach((cell, index) => {
    if (cell) return;
    board[index] = aiTurn ? "O" : "X";
    const move = bestMove(board, !aiTurn, depth + 1);
    board[index] = "";
    if (aiTurn ? move.score > best.score : move.score < best.score) {
      best = { score: move.score, index };
    }
  });
  return best;
}

function openMoves(board) {
  return board.map((cell, index) => cell ? null : index).filter((index) => index !== null);
}

function randomMove(board) {
  const moves = openMoves(board);
  return moves[Math.floor(Math.random() * moves.length)] ?? -1;
}

function imperfectAiMove(board) {
  const smartMove = bestMove([...board]).index;
  if (Math.random() < 0.62) return smartMove;
  const moves = openMoves(board).filter((index) => index !== smartMove);
  return moves.length ? moves[Math.floor(Math.random() * moves.length)] : randomMove(board);
}

function renderTtt() {
  tttBoard.innerHTML = "";
  ttt.forEach((cell, index) => {
    const button = document.createElement("button");
    button.className = "ttt-cell";
    button.textContent = cell;
    button.setAttribute("aria-label", `Cell ${index + 1}`);
    button.addEventListener("click", () => playTtt(index));
    tttBoard.appendChild(button);
  });
  const result = winner(ttt);
  tttLocked = Boolean(result) || Boolean(tttAiTimer);
  if (result === "X" && !tttPointAwarded) {
    tttPointAwarded = true;
    awardPoint();
  }
  tttStatus.textContent = result === "X" ? "You win. +1 point." : result === "O" ? "AI wins." : result === "draw" ? "Draw game." : tttAiTimer ? "AI is thinking..." : "Your turn.";
}

function playTtt(index) {
  if (tttLocked || ttt[index]) return;
  ttt[index] = "X";
  renderTtt();
  if (!winner(ttt)) {
    const delay = 1000 + Math.floor(Math.random() * 1001);
    tttAiTimer = window.setTimeout(() => {
      const move = imperfectAiMove([...ttt]);
      if (move >= 0 && !winner(ttt)) ttt[move] = "O";
      tttAiTimer = null;
      renderTtt();
    }, delay);
    renderTtt();
  }
}

tttReset.addEventListener("click", () => {
  if (tttAiTimer) window.clearTimeout(tttAiTimer);
  tttAiTimer = null;
  ttt = Array(9).fill("");
  tttPointAwarded = false;
  renderTtt();
});
renderTtt();

const canvas = document.querySelector("#breaker-canvas");
const ctx = canvas.getContext("2d");
const breakerScore = document.querySelector("#breaker-score");
const breakerLives = document.querySelector("#breaker-lives");
const breakerPause = document.querySelector("#breaker-pause");
const breakerReset = document.querySelector("#breaker-reset");
const breaker = {
  ball: { x: 360, y: 330, dx: 4, dy: -4, r: 8 },
  paddle: { x: 300, y: 426, w: 120, h: 14, speed: 0 },
  bricks: [],
  score: 0,
  lives: 3,
  paused: true,
  over: false,
  wonRound: false
};

function cssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

function resetBricks() {
  breaker.bricks = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 9; col++) {
      breaker.bricks.push({ x: 44 + col * 72, y: 44 + row * 28, w: 56, h: 16, hit: false });
    }
  }
}

function resetBall() {
  breaker.ball = { x: canvas.width / 2, y: 330, dx: 4, dy: -4, r: 8 };
  breaker.paddle.x = canvas.width / 2 - breaker.paddle.w / 2;
}

function resetBreaker() {
  breaker.score = 0;
  breaker.lives = 3;
  breaker.over = false;
  breaker.wonRound = false;
  breaker.paused = activeScreen !== "breaker";
  resetBricks();
  resetBall();
  updateBreakerPauseLabel();
}

function updateBreakerPauseLabel() {
  breakerPause.textContent = breaker.paused ? "Resume" : "Pause";
}

function drawBreaker() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = cssVar("--canvas-bg") || "#fff3d8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  breaker.bricks.forEach((brick, index) => {
    if (brick.hit) return;
    ctx.fillStyle = [cssVar("--accent"), cssVar("--mint"), cssVar("--blue"), cssVar("--coral"), "#ff8bd2"][index % 5];
    ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
  });
  ctx.fillStyle = cssVar("--text") || "#2f1f19";
  ctx.fillRect(breaker.paddle.x, breaker.paddle.y, breaker.paddle.w, breaker.paddle.h);
  ctx.beginPath();
  ctx.arc(breaker.ball.x, breaker.ball.y, breaker.ball.r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffcf5a";
  ctx.fill();
  if (breaker.paused || breaker.over) {
    ctx.fillStyle = "rgba(255, 248, 232, 0.72)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = cssVar("--text") || "#2f1f19";
    ctx.font = "bold 34px Arial";
    ctx.textAlign = "center";
    ctx.fillText(breaker.over ? "Game Over" : "Paused", canvas.width / 2, canvas.height / 2);
  }
}

function stepBreaker() {
  requestAnimationFrame(stepBreaker);
  breakerScore.textContent = breaker.score;
  breakerLives.textContent = breaker.lives;
  if (activeScreen !== "breaker" || breaker.paused || breaker.over) {
    drawBreaker();
    return;
  }
  const ball = breaker.ball;
  const paddle = breaker.paddle;
  paddle.x = Math.max(0, Math.min(canvas.width - paddle.w, paddle.x + paddle.speed));
  ball.x += ball.dx;
  ball.y += ball.dy;
  if (ball.x < ball.r || ball.x > canvas.width - ball.r) ball.dx *= -1;
  if (ball.y < ball.r) ball.dy *= -1;
  if (ball.y + ball.r > paddle.y && ball.x > paddle.x && ball.x < paddle.x + paddle.w) {
    ball.dy = -Math.abs(ball.dy);
    ball.dx += (ball.x - (paddle.x + paddle.w / 2)) * 0.035;
  }
  breaker.bricks.forEach((brick) => {
    if (brick.hit) return;
    const hit = ball.x > brick.x && ball.x < brick.x + brick.w && ball.y - ball.r < brick.y + brick.h && ball.y + ball.r > brick.y;
    if (hit) {
      brick.hit = true;
      ball.dy *= -1;
      breaker.score += 10;
    }
  });
  if (breaker.bricks.every((brick) => brick.hit)) {
    awardPoint();
    breaker.wonRound = true;
    resetBricks();
    resetBall();
  }
  if (ball.y > canvas.height) {
    breaker.lives -= 1;
    if (breaker.lives <= 0) breaker.over = true;
    resetBall();
  }
  drawBreaker();
}

breakerPause.addEventListener("click", () => {
  breaker.paused = !breaker.paused;
  updateBreakerPauseLabel();
});
breakerReset.addEventListener("click", resetBreaker);
canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  breaker.paddle.x = ((event.clientX - rect.left) / rect.width) * canvas.width - breaker.paddle.w / 2;
});
canvas.addEventListener("touchmove", (event) => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  breaker.paddle.x = ((event.touches[0].clientX - rect.left) / rect.width) * canvas.width - breaker.paddle.w / 2;
}, { passive: false });
window.addEventListener("keydown", (event) => {
  if (activeScreen === "breaker" && event.key === "ArrowLeft") breaker.paddle.speed = -8;
  if (activeScreen === "breaker" && event.key === "ArrowRight") breaker.paddle.speed = 8;
});
window.addEventListener("keyup", () => {
  breaker.paddle.speed = 0;
});
resetBreaker();
stepBreaker();

const board2048 = document.querySelector("#twenty48-board");
const score2048 = document.querySelector("#twenty48-score");
const status2048 = document.querySelector("#twenty48-status");
const pause2048 = document.querySelector("#twenty48-pause");
const resetButton2048 = document.querySelector("#twenty48-reset");
let grid2048 = [];
let scoreValue2048 = 0;
let paused2048 = false;
let touchStart = null;
let won2048 = false;

function emptyCells() {
  return grid2048.map((value, index) => value ? null : index).filter((index) => index !== null);
}

function addTile() {
  const empty = emptyCells();
  if (!empty.length) return;
  grid2048[empty[Math.floor(Math.random() * empty.length)]] = Math.random() > 0.1 ? 2 : 4;
}

function render2048(message = "Use arrow keys or swipe.") {
  board2048.innerHTML = "";
  grid2048.forEach((value) => {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.value = value || "";
    tile.textContent = value || "";
    board2048.appendChild(tile);
  });
  score2048.textContent = scoreValue2048;
  status2048.textContent = paused2048 ? "Paused." : message;
}

function reset2048() {
  grid2048 = Array(16).fill(0);
  scoreValue2048 = 0;
  paused2048 = false;
  won2048 = false;
  addTile();
  addTile();
  render2048();
  pause2048.textContent = "Pause";
}

function compress(line) {
  const values = line.filter(Boolean);
  const next = [];
  for (let i = 0; i < values.length; i++) {
    if (values[i] === values[i + 1]) {
      const merged = values[i] * 2;
      scoreValue2048 += merged;
      next.push(merged);
      i++;
    } else {
      next.push(values[i]);
    }
  }
  while (next.length < 4) next.push(0);
  return next;
}

function move2048(direction) {
  if (activeScreen !== "twenty48" || paused2048) return;
  const old = grid2048.join(",");
  const next = Array(16).fill(0);
  for (let i = 0; i < 4; i++) {
    const line = [];
    for (let j = 0; j < 4; j++) {
      const index = direction === "left" || direction === "right" ? i * 4 + j : j * 4 + i;
      line.push(grid2048[index]);
    }
    if (direction === "right" || direction === "down") line.reverse();
    const merged = compress(line);
    if (direction === "right" || direction === "down") merged.reverse();
    for (let j = 0; j < 4; j++) {
      const index = direction === "left" || direction === "right" ? i * 4 + j : j * 4 + i;
      next[index] = merged[j];
    }
  }
  grid2048 = next;
  if (grid2048.join(",") !== old) addTile();
  if (!won2048 && grid2048.some((value) => value >= 2048)) {
    won2048 = true;
    awardPoint();
    render2048("2048 reached. +1 point.");
    return;
  }
  render2048(canMove2048() ? "Use arrow keys or swipe." : "No moves left.");
}

function canMove2048() {
  if (emptyCells().length) return true;
  for (let i = 0; i < 16; i++) {
    const right = i % 4 !== 3 && grid2048[i] === grid2048[i + 1];
    const down = i < 12 && grid2048[i] === grid2048[i + 4];
    if (right || down) return true;
  }
  return false;
}

pause2048.addEventListener("click", () => {
  paused2048 = !paused2048;
  pause2048.textContent = paused2048 ? "Resume" : "Pause";
  render2048();
});
resetButton2048.addEventListener("click", reset2048);
window.addEventListener("keydown", (event) => {
  const keys = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  if (keys[event.key]) {
    event.preventDefault();
    move2048(keys[event.key]);
  }
});
board2048.addEventListener("touchstart", (event) => {
  touchStart = event.touches[0];
});
board2048.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - touchStart.clientX;
  const dy = end.clientY - touchStart.clientY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  move2048(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  touchStart = null;
});
reset2048();
