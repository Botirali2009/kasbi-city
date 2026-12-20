import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ThemeMode } from '../core/types';
import { loadArcadeScores, saveArcadeScores } from '../storage/vfs';

interface ArcadeAppProps {
  theme: ThemeMode;
  active: boolean;
}

type GameTab = '2048' | 'snake';

// --- 2048 Helpers ---
function emptyBoard(): number[][] {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(board: number[][]): number[][] {
  const next = board.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRow(row: number[]): { next: number[]; gained: number } {
  const nums = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { next: out, gained };
}

function moveBoard(board: number[][], dir: 'left' | 'right' | 'up' | 'down'): { board: number[][]; gained: number; moved: boolean } {
  const next = emptyBoard();
  let gained = 0;
  let moved = false;

  for (let i = 0; i < 4; i++) {
    let line: number[];
    if (dir === 'left') line = board[i];
    else if (dir === 'right') line = [...board[i]].reverse();
    else if (dir === 'up') line = [board[0][i], board[1][i], board[2][i], board[3][i]];
    else line = [board[3][i], board[2][i], board[1][i], board[0][i]];

    const { next: sl, gained: g } = slideRow(line);
    gained += g;
    if (sl.some((v, idx) => v !== line[idx])) moved = true;

    const finalLine = dir === 'right' || dir === 'down' ? [...sl].reverse() : sl;
    if (dir === 'left' || dir === 'right') next[i] = finalLine;
    else {
      for (let r = 0; r < 4; r++) next[r][i] = finalLine[r];
    }
  }
  return { board: next, gained, moved };
}

function canMove(board: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) return true;
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: 'bg-slate-800/40 text-transparent',
  2: 'bg-slate-200 text-slate-900',
  4: 'bg-sky-200 text-slate-900',
  8: 'bg-sky-400 text-white',
  16: 'bg-blue-500 text-white',
  32: 'bg-blue-600 text-white',
  64: 'bg-indigo-600 text-white',
  128: 'bg-cyan-500 text-white',
  256: 'bg-teal-500 text-white',
  512: 'bg-emerald-500 text-white',
  1024: 'bg-amber-500 text-white',
  2048: 'bg-rose-500 text-white',
};

const SNAKE_GRID = 16;

export default function ArcadeApp({ theme, active }: ArcadeAppProps) {
  const [game, setGame] = useState<GameTab>('2048');
  const [best, setBest] = useState({ game2048: 0, snake: 0 });
  const isDark = theme === 'dark';

  // 2048 state
  const [board, setBoard] = useState<number[][]>(() => addRandomTile(addRandomTile(emptyBoard())));
  const [score2048, setScore2048] = useState(0);
  const [over2048, setOver2048] = useState(false);

  // Snake state
  const [snake, setSnake] = useState<Array<[number, number]>>([[7, 8], [6, 8], [5, 8]]);
  const [food, setFood] = useState<[number, number]>([11, 8]);
  const [snakeScore, setSnakeScore] = useState(0);
  const [snakeOver, setSnakeOver] = useState(false);
  const [snakeRunning, setSnakeRunning] = useState(false);
  const dirRef = useRef<[number, number]>([1, 0]);
  const pendingDirRef = useRef<[number, number]>([1, 0]);

  useEffect(() => {
    void loadArcadeScores().then(setBest);
  }, []);

  const updateBest = useCallback(
    (key: 'game2048' | 'snake', val: number) => {
      setBest((prev) => {
        if (val <= prev[key]) return prev;
        const next = { ...prev, [key]: val };
        void saveArcadeScores(next);
        return next;
      });
    },
    [],
  );

  const reset2048 = () => {
    setBoard(addRandomTile(addRandomTile(emptyBoard())));
    setScore2048(0);
    setOver2048(false);
  };

  const resetSnake = () => {
    setSnake([[7, 8], [6, 8], [5, 8]]);
    setFood([11, 8]);
    dirRef.current = [1, 0];
    pendingDirRef.current = [1, 0];
    setSnakeScore(0);
    setSnakeOver(false);
    setSnakeRunning(true);
  };

  const step2048 = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (over2048) return;
      setBoard((prev) => {
        const res = moveBoard(prev, dir);
        if (!res.moved) return prev;
        const nextBoard = addRandomTile(res.board);
        setScore2048((s) => {
          const ns = s + res.gained;
          updateBest('game2048', ns);
          return ns;
        });
        if (!canMove(nextBoard)) setOver2048(true);
        return nextBoard;
      });
    },
    [over2048, updateBest],
  );

  // Keyboard controls when window is active
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
      if (game === '2048') {
        if (e.key === 'ArrowLeft' || e.key === 'a') step2048('left');
        else if (e.key === 'ArrowRight' || e.key === 'd') step2048('right');
        else if (e.key === 'ArrowUp' || e.key === 'w') step2048('up');
        else if (e.key === 'ArrowDown' || e.key === 's') step2048('down');
      } else if (game === 'snake') {
        const [cx, cy] = dirRef.current;
        if ((e.key === 'ArrowLeft' || e.key === 'a') && cx !== 1) pendingDirRef.current = [-1, 0];
        else if ((e.key === 'ArrowRight' || e.key === 'd') && cx !== -1) pendingDirRef.current = [1, 0];
        else if ((e.key === 'ArrowUp' || e.key === 'w') && cy !== 1) pendingDirRef.current = [0, -1];
        else if ((e.key === 'ArrowDown' || e.key === 's') && cy !== -1) pendingDirRef.current = [0, 1];
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, game, step2048]);

  // Snake tick
  useEffect(() => {
    if (!active || game !== 'snake' || !snakeRunning || snakeOver) return;
    const id = window.setInterval(() => {
      dirRef.current = pendingDirRef.current;
      const [dx, dy] = dirRef.current;
      setSnake((prev) => {
        const head: [number, number] = [prev[0][0] + dx, prev[0][1] + dy];
        if (
          head[0] < 0 ||
          head[1] < 0 ||
          head[0] >= SNAKE_GRID ||
          head[1] >= SNAKE_GRID ||
          prev.some((p) => p[0] === head[0] && p[1] === head[1])
        ) {
          setSnakeOver(true);
          setSnakeRunning(false);
          return prev;
        }
        const ate = head[0] === food[0] && head[1] === food[1];
        const next = ate ? [head, ...prev] : [head, ...prev.slice(0, -1)];
        if (ate) {
          setSnakeScore((s) => {
            const ns = s + 10;
            updateBest('snake', ns);
            return ns;
          });
          // spawn new food
          let fx = Math.floor(Math.random() * SNAKE_GRID);
          let fy = Math.floor(Math.random() * SNAKE_GRID);
          let guard = 0;
          while (next.some((p) => p[0] === fx && p[1] === fy) && guard < 100) {
            fx = Math.floor(Math.random() * SNAKE_GRID);
            fy = Math.floor(Math.random() * SNAKE_GRID);
            guard++;
          }
          setFood([fx, fy]);
        }
        return next;
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [active, game, snakeRunning, snakeOver, food, updateBest]);

  return (
    <div className={`h-full flex flex-col p-4 gap-4 text-xs ${isDark ? 'bg-[#070f20]' : 'bg-slate-50'}`}>
      {/* Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className={`flex p-1 rounded-xl ${isDark ? 'bg-white/8' : 'bg-slate-200'}`}>
          <button
            type="button"
            onClick={() => setGame('2048')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              game === '2048' ? 'bg-blue-600 text-white' : ''
            }`}
          >
            2048
          </button>
          <button
            type="button"
            onClick={() => setGame('snake')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              game === 'snake' ? 'bg-blue-600 text-white' : ''
            }`}
          >
            Iloncha
          </button>
        </div>

        <div className="flex items-center gap-3 font-mono-data">
          <div>
            <span className="opacity-60 mr-1">Hisob:</span>
            <span className="font-bold text-blue-400">
              {game === '2048' ? score2048 : snakeScore}
            </span>
          </div>
          <div>
            <span className="opacity-60 mr-1">Rekord:</span>
            <span className="font-bold">
              {game === '2048' ? best.game2048 : best.snake}
            </span>
          </div>
          <button
            type="button"
            onClick={() => (game === '2048' ? reset2048() : resetSnake())}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${
              isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-200 hover:bg-slate-300'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{game === 'snake' && !snakeRunning && !snakeOver ? 'Boshlash' : 'Qayta'}</span>
          </button>
        </div>
      </div>

      {/* Game Area */}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 min-h-0">
        {game === '2048' ? (
          <>
            <div className="w-full max-w-[320px] aspect-square rounded-2xl p-2.5 bg-[#0b162e] border border-white/10 grid grid-cols-4 gap-2">
              {board.flatMap((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`${r}-${c}`}
                    className={`rounded-xl flex items-center justify-center font-mono-data text-lg font-bold transition-colors ${
                      TILE_COLORS[val] ?? 'bg-purple-600 text-white'
                    }`}
                  >
                    {val || ''}
                  </div>
                )),
              )}
            </div>
            {over2048 && (
              <div className="text-rose-400 font-semibold">O‘yin tugadi. “Qayta” tugmasini bosing.</div>
            )}
            <div className="opacity-65">Boshqaruv: strelkalar yoki W / A / S / D</div>
          </>
        ) : (
          <>
            <div
              className="w-full max-w-[320px] aspect-square rounded-2xl bg-[#050a16] border border-white/10 grid p-1.5 gap-[2px]"
              style={{ gridTemplateColumns: `repeat(${SNAKE_GRID}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: SNAKE_GRID * SNAKE_GRID }).map((_, idx) => {
                const x = idx % SNAKE_GRID;
                const y = Math.floor(idx / SNAKE_GRID);
                const isHead = snake[0][0] === x && snake[0][1] === y;
                const isBody = snake.some((p, i) => i > 0 && p[0] === x && p[1] === y);
                const isFood = food[0] === x && food[1] === y;
                return (
                  <div
                    key={idx}
                    className={`rounded-[3px] ${
                      isHead
                        ? 'bg-blue-400'
                        : isBody
                          ? 'bg-blue-600'
                          : isFood
                            ? 'bg-emerald-400'
                            : 'bg-white/[0.03]'
                    }`}
                  />
                );
              })}
            </div>
            {!snakeRunning && !snakeOver && (
              <button
                type="button"
                onClick={resetSnake}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
              >
                O‘yinni boshlash
              </button>
            )}
            {snakeOver && (
              <div className="text-rose-400 font-semibold">To‘qnashuv! Yana urinib ko‘ring.</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
