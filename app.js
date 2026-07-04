const h = React.createElement;
const { useState, useEffect, useCallback } = React;

/* ============================== Game logic ============================== */

const SIZES = [
  { rows: 4, cols: 5, label: "4 x 5" },
  { rows: 6, cols: 8, label: "6 x 8" },
  { rows: 8, cols: 10, label: "8 x 10" },
];

function createSolvedTiles(rows, cols) {
  const n = rows * cols;
  const tiles = [];
  for (let i = 1; i < n; i++) tiles.push(i);
  tiles.push(0); // 0 = empty space
  return tiles;
}

function getNeighborIndices(index, rows, cols) {
  const r = Math.floor(index / cols);
  const c = index % cols;
  const result = [];
  if (r > 0) result.push(index - cols);
  if (r < rows - 1) result.push(index + cols);
  if (c > 0) result.push(index - 1);
  if (c < cols - 1) result.push(index + 1);
  return result;
}

function isAdjacent(indexA, indexB, rows, cols) {
  return getNeighborIndices(indexA, rows, cols).includes(indexB);
}

function isSolved(tiles) {
  for (let i = 0; i < tiles.length - 1; i++) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[tiles.length - 1] === 0;
}

function shuffleTiles(rows, cols) {
  const moveCount = Math.max(400, rows * cols * 30);
  let arr = createSolvedTiles(rows, cols);
  let blank = arr.length - 1;
  let lastBlank = -1;

  for (let m = 0; m < moveCount; m++) {
    const neighbors = getNeighborIndices(blank, rows, cols).filter(
      (n) => n !== lastBlank
    );
    const next = neighbors[Math.floor(Math.random() * neighbors.length)];
    arr[blank] = arr[next];
    arr[next] = 0;
    lastBlank = blank;
    blank = next;
  }

  // Extremely unlikely, but guard against landing back on solved state.
  if (isSolved(arr)) {
    return shuffleTiles(rows, cols);
  }
  return arr;
}

/* ============================== Audio (synthesized, no files needed) ============================== */

let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playBuzzer() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(90, ctx.currentTime + 0.28);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.32, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
  } catch (e) {
    /* audio not available; fail silently */
  }
}

function playTada() {
  try {
    const ctx = getAudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.13;
      const isLast = i === notes.length - 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (isLast ? 0.9 : 0.28));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (isLast ? 1 : 0.32));

      // Add a soft fifth above for a fuller "ta-da" chord feel.
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.value = freq * 1.5;
      gain2.gain.setValueAtTime(0.0001, t);
      gain2.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain2.gain.exponentialRampToValueAtTime(0.0001, t + (isLast ? 0.9 : 0.28));
      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(t);
      osc2.stop(t + (isLast ? 1 : 0.32));
    });
  } catch (e) {
    /* audio not available; fail silently */
  }
}

/* ============================== Layout helpers ============================== */

const MAX_BOARD_WIDTH = 720;
const MIN_CELL = 30;

function computeCellSize(rows, cols) {
  const availW = Math.min(window.innerWidth * 0.9, MAX_BOARD_WIDTH);
  const availH = window.innerHeight * 0.62;
  const cell = Math.floor(Math.min(availW / cols, availH / rows));
  return Math.max(cell, MIN_CELL);
}

/* ============================== Components ============================== */

function SizeSelectScreen({ onSelect }) {
  return h(
    "div",
    { className: "app-card" },
    h("h1", { className: "jumbly-title" }, "Jumbly"),
    h(
      "p",
      { className: "jumbly-subtitle" },
      "Pick a board size, then slide the numbered blocks back into order."
    ),
    h(
      "div",
      { className: "size-grid" },
      SIZES.map((size) => {
        const total = size.rows * size.cols;
        return h(
          "button",
          {
            key: size.label,
            className: "size-card",
            onClick: () => onSelect(size.rows, size.cols),
          },
          h(
            "div",
            {
              className: "mini-grid",
              style: {
                gridTemplateColumns: `repeat(${size.cols}, 1fr)`,
              },
            },
            Array.from({ length: total }).map((_, i) =>
              h("div", {
                key: i,
                className: "mini-cell" + (i === total - 1 ? " empty" : ""),
              })
            )
          ),
          h("div", { className: "dims" }, size.label),
          h("div", { className: "count" }, `${total - 1} blocks`)
        );
      })
    )
  );
}

function GameScreen({ rows, cols, onRestart }) {
  const [tiles, setTiles] = useState(() => shuffleTiles(rows, cols));
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const [shakeIndex, setShakeIndex] = useState(null);
  const [cellSize, setCellSize] = useState(() => computeCellSize(rows, cols));

  useEffect(() => {
    function onResize() {
      setCellSize(computeCellSize(rows, cols));
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [rows, cols]);

  const handleTileClick = useCallback(
    (index) => {
      if (won) return;
      const blank = tiles.indexOf(0);
      if (index === blank) return;

      if (isAdjacent(index, blank, rows, cols)) {
        const next = tiles.slice();
        next[blank] = next[index];
        next[index] = 0;
        setTiles(next);
        setMoves((m) => m + 1);
        if (isSolved(next)) {
          setWon(true);
          playTada();
        }
      } else {
        playBuzzer();
        setShakeIndex(index);
        setTimeout(() => setShakeIndex(null), 300);
      }
    },
    [tiles, won, rows, cols]
  );

  const boardWidth = cellSize * cols;
  const boardHeight = cellSize * rows;
  const gap = Math.max(3, Math.round(cellSize * 0.06));
  const fontSize = Math.round(cellSize * 0.42);

  return h(
    "div",
    { className: "app-card" },
    h("h1", { className: "jumbly-title" }, "Jumbly"),
    h(
      "div",
      { className: "game-header" },
      h(
        "div",
        { className: "stats" },
        h("span", null, "Size: ", h("b", null, `${rows} x ${cols}`)),
        h("span", null, "Moves: ", h("b", null, String(moves)))
      ),
      h(
        "button",
        { className: "back-link", onClick: onRestart },
        "← Change size"
      )
    ),
    h(
      "div",
      {
        className: "board-wrapper",
        style: { width: boardWidth + "px", height: boardHeight + "px" },
      },
      tiles.map((value, index) => {
        if (value === 0) return null;
        const r = Math.floor(index / cols);
        const c = index % cols;
        const top = r * cellSize + gap / 2;
        const left = c * cellSize + gap / 2;
        const size = cellSize - gap;
        return h(
          "div",
          {
            key: value,
            className: "tile" + (shakeIndex === index ? " shake" : ""),
            style: {
              top: top + "px",
              left: left + "px",
              width: size + "px",
              height: size + "px",
              fontSize: fontSize + "px",
            },
            onClick: () => handleTileClick(index),
          },
          value
        );
      }),
      won &&
        h(
          "div",
          { className: "win-overlay" },
          h("p", { className: "win-text" }, "You won!"),
          h(
            "p",
            { className: "win-moves" },
            `Solved in ${moves} move${moves === 1 ? "" : "s"}`
          ),
          h(
            "a",
            {
              className: "start-again-link",
              href: "#",
              onClick: (e) => {
                e.preventDefault();
                onRestart();
              },
            },
            "Start again"
          )
        )
    )
  );
}

function App() {
  const [config, setConfig] = useState(null); // null = size-select screen

  const handleSelect = (rows, cols) => setConfig({ rows, cols });
  const handleRestart = () => setConfig(null);

  if (!config) {
    return h(SizeSelectScreen, { onSelect: handleSelect });
  }
  return h(GameScreen, {
    key: `${config.rows}x${config.cols}-${Date.now()}`,
    rows: config.rows,
    cols: config.cols,
    onRestart: handleRestart,
  });
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(h(App));
