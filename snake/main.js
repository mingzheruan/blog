(function () {
  "use strict";

  const localStorageHighScoreKey = "snake-high-score";

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function randomInt(minInclusive, maxInclusive) {
    return Math.floor(Math.random() * (maxInclusive - minInclusive + 1)) + minInclusive;
  }

  class SnakeGame {
    constructor(canvas, overlayEl, scoreEl, highScoreEl, pauseBtn, restartBtn) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.overlayEl = overlayEl;
      this.scoreEl = scoreEl;
      this.highScoreEl = highScoreEl;
      this.pauseBtn = pauseBtn;
      this.restartBtn = restartBtn;

      // Grid and timing
      this.cellSizePx = 20;
      this.cols = 30;
      this.rows = 30;
      this.baseStepIntervalMs = 130;
      this.minStepIntervalMs = 60;

      // State
      this.snake = [];
      this.direction = { x: 1, y: 0 };
      this.nextDirection = { x: 1, y: 0 };
      this.food = { x: 10, y: 10 };
      this.score = 0;
      this.highScore = Number(localStorage.getItem(localStorageHighScoreKey) || 0);
      this.isRunning = false;
      this.isPaused = false;
      this.isGameOver = false;

      // Timing helpers
      this.lastTimestamp = 0;
      this.accumulatorMs = 0;

      // Bindings
      this.gameLoop = this.gameLoop.bind(this);
      this.onKeyDown = this.onKeyDown.bind(this);

      // Setup
      this.setupCanvasSize();
      this.attachEvents();
      this.updateHighScoreUI();
      this.startNewGame();
    }

    setupCanvasSize() {
      const maxCssSize = Math.min(window.innerWidth * 0.9, 640);
      const devicePixelRatio = window.devicePixelRatio || 1;

      const cols = Math.floor(maxCssSize / this.cellSizePx);
      this.cols = clamp(cols, 12, 40);
      this.rows = this.cols;

      const px = this.cols * this.cellSizePx;
      this.canvas.width = Math.floor(px * devicePixelRatio);
      this.canvas.height = Math.floor(px * devicePixelRatio);
      this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }

    attachEvents() {
      window.addEventListener("resize", () => {
        const wasRunning = this.isRunning && !this.isPaused && !this.isGameOver;
        this.setupCanvasSize();
        if (wasRunning) {
          // Keep playing with new size
          this.draw();
        }
      });

      document.addEventListener("keydown", this.onKeyDown);

      this.pauseBtn.addEventListener("click", () => {
        this.togglePause();
      });

      this.restartBtn.addEventListener("click", () => {
        this.startNewGame();
      });

      // Touch controls (swipe)
      let touchStartX = 0;
      let touchStartY = 0;
      const touchThreshold = 18; // pixels

      this.canvas.addEventListener("touchstart", (e) => {
        const t = e.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
      }, { passive: true });

      this.canvas.addEventListener("touchend", (e) => {
        const t = e.changedTouches[0];
        const dx = t.clientX - touchStartX;
        const dy = t.clientY - touchStartY;
        if (Math.abs(dx) < touchThreshold && Math.abs(dy) < touchThreshold) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          // horizontal
          if (dx > 0) this.setNextDirection(1, 0); else this.setNextDirection(-1, 0);
        } else {
          // vertical
          if (dy > 0) this.setNextDirection(0, 1); else this.setNextDirection(0, -1);
        }
      }, { passive: true });
    }

    onKeyDown(e) {
      const key = e.key;
      if (key === " " || key === "Spacebar") {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (key === "Enter") {
        e.preventDefault();
        this.startNewGame();
        return;
      }

      switch (key) {
        case "ArrowUp":
        case "w":
        case "W":
          this.setNextDirection(0, -1); break;
        case "ArrowDown":
        case "s":
        case "S":
          this.setNextDirection(0, 1); break;
        case "ArrowLeft":
        case "a":
        case "A":
          this.setNextDirection(-1, 0); break;
        case "ArrowRight":
        case "d":
        case "D":
          this.setNextDirection(1, 0); break;
      }
    }

    setNextDirection(x, y) {
      // Prevent reversing directly
      const isOpposite = (this.direction.x + x === 0) && (this.direction.y + y === 0);
      if (isOpposite) return;
      this.nextDirection = { x, y };
    }

    startNewGame() {
      this.score = 0;
      this.updateScoreUI();
      this.isGameOver = false;
      this.isPaused = false;
      this.isRunning = true;
      this.direction = { x: 1, y: 0 };
      this.nextDirection = { x: 1, y: 0 };
      this.accumulatorMs = 0;
      this.lastTimestamp = 0;

      const startX = Math.floor(this.cols / 3);
      const startY = Math.floor(this.rows / 2);
      this.snake = [
        { x: startX, y: startY },
        { x: startX - 1, y: startY },
        { x: startX - 2, y: startY },
      ];

      this.spawnFood();
      this.hideOverlay();
      this.pauseBtn.textContent = "暂停";

      window.requestAnimationFrame(this.gameLoop);
    }

    togglePause() {
      if (!this.isRunning || this.isGameOver) return;
      this.isPaused = !this.isPaused;
      this.pauseBtn.textContent = this.isPaused ? "继续" : "暂停";
      if (!this.isPaused) {
        this.lastTimestamp = performance.now();
        window.requestAnimationFrame(this.gameLoop);
        this.hideOverlay();
      } else {
        this.showOverlay("已暂停\n按空格继续");
      }
    }

    stepIntervalMs() {
      const speedUp = Math.min(50, this.score * 2);
      return Math.max(this.minStepIntervalMs, this.baseStepIntervalMs - speedUp);
    }

    gameLoop(ts) {
      if (!this.isRunning || this.isPaused || this.isGameOver) return;
      if (this.lastTimestamp === 0) this.lastTimestamp = ts;
      const delta = ts - this.lastTimestamp;
      this.lastTimestamp = ts;
      this.accumulatorMs += delta;

      const stepMs = this.stepIntervalMs();
      while (this.accumulatorMs >= stepMs) {
        this.tick();
        this.accumulatorMs -= stepMs;
      }

      this.draw();
      window.requestAnimationFrame(this.gameLoop);
    }

    tick() {
      // Apply the buffered direction at the start of a tick
      this.direction = this.nextDirection;

      const head = this.snake[0];
      const newHead = { x: head.x + this.direction.x, y: head.y + this.direction.y };

      // Collisions: wall
      if (newHead.x < 0 || newHead.x >= this.cols || newHead.y < 0 || newHead.y >= this.rows) {
        this.endGame();
        return;
      }

      // Collisions: self
      for (let i = 0; i < this.snake.length; i++) {
        const segment = this.snake[i];
        if (segment.x === newHead.x && segment.y === newHead.y) {
          this.endGame();
          return;
        }
      }

      // Move
      this.snake.unshift(newHead);

      // Food
      if (newHead.x === this.food.x && newHead.y === this.food.y) {
        this.score += 1;
        this.updateScoreUI();
        this.spawnFood();
      } else {
        this.snake.pop();
      }
    }

    endGame() {
      this.isGameOver = true;
      this.isRunning = false;
      this.isPaused = false;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        localStorage.setItem(localStorageHighScoreKey, String(this.highScore));
        this.updateHighScoreUI();
      }
      this.pauseBtn.textContent = "暂停";
      this.showOverlay(`游戏结束\n分数：${this.score}\n回车重新开始`);
    }

    updateScoreUI() {
      this.scoreEl.textContent = String(this.score);
    }

    updateHighScoreUI() {
      this.highScoreEl.textContent = String(this.highScore);
    }

    showOverlay(text) {
      this.overlayEl.textContent = text;
      this.overlayEl.classList.remove("hidden");
      // Center overlay over canvas
      const rect = this.canvas.getBoundingClientRect();
      this.overlayEl.style.left = `${rect.left + rect.width / 2}px`;
      this.overlayEl.style.top = `${rect.top + rect.height / 2}px`;
      this.overlayEl.style.transform = "translate(-50%, -50%)";
      this.overlayEl.style.position = "absolute";
    }

    hideOverlay() {
      this.overlayEl.classList.add("hidden");
    }

    spawnFood() {
      // Try random cells until not on snake
      for (let attempts = 0; attempts < 1000; attempts++) {
        const x = randomInt(0, this.cols - 1);
        const y = randomInt(0, this.rows - 1);
        const onSnake = this.snake.some(seg => seg.x === x && seg.y === y);
        if (!onSnake) {
          this.food = { x, y };
          return;
        }
      }
      // Fallback (should never happen unless grid is full)
      this.food = { x: 0, y: 0 };
    }

    draw() {
      const ctx = this.ctx;
      const w = this.cols * this.cellSizePx;
      const h = this.rows * this.cellSizePx;

      // Clear
      ctx.clearRect(0, 0, w, h);

      // Grid (subtle)
      ctx.fillStyle = "#0b0f14";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#131a24";
      ctx.lineWidth = 1;
      for (let x = 0; x <= this.cols; x++) {
        ctx.beginPath();
        ctx.moveTo(x * this.cellSizePx + 0.5, 0);
        ctx.lineTo(x * this.cellSizePx + 0.5, h);
        ctx.stroke();
      }
      for (let y = 0; y <= this.rows; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * this.cellSizePx + 0.5);
        ctx.lineTo(w, y * this.cellSizePx + 0.5);
        ctx.stroke();
      }

      // Food
      ctx.fillStyle = "#f85149";
      this.drawCell(this.food.x, this.food.y, 0.15);

      // Snake
      for (let i = 0; i < this.snake.length; i++) {
        const seg = this.snake[i];
        const isHead = i === 0;
        ctx.fillStyle = isHead ? "#3fb950" : "#2ea043";
        this.drawCell(seg.x, seg.y, 0.1);
      }
    }

    drawCell(gridX, gridY, paddingRatio = 0) {
      const pad = this.cellSizePx * paddingRatio;
      const x = gridX * this.cellSizePx + pad;
      const y = gridY * this.cellSizePx + pad;
      const size = this.cellSizePx - pad * 2;
      this.ctx.fillRect(x, y, size, size);
    }
  }

  function main() {
    const canvas = document.getElementById("game");
    const overlayEl = document.getElementById("overlay");
    const scoreEl = document.getElementById("score");
    const highScoreEl = document.getElementById("highScore");
    const pauseBtn = document.getElementById("pauseBtn");
    const restartBtn = document.getElementById("restartBtn");

    // eslint-disable-next-line no-new
    new SnakeGame(canvas, overlayEl, scoreEl, highScoreEl, pauseBtn, restartBtn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();