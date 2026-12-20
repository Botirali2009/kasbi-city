import { useState } from 'react';
import { Delete, History } from 'lucide-react';
import type { ThemeMode } from '../core/types';

interface CalcAppProps {
  theme: ThemeMode;
}

// Safe recursive-descent math evaluator (no eval / no Function constructor)
function evaluateMath(raw: string): number {
  const src = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\be\b/g, `(${Math.E})`)
    .replace(/\s+/g, '');

  let pos = 0;

  const peek = () => src[pos] ?? '';
  const consume = () => src[pos++] ?? '';

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Nolga bo‘lish mumkin emas');
        left /= right;
      } else left %= right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      return Math.pow(base, parsePower());
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Qavs yopilmagan');
      return val;
    }

    // Functions
    const rest = src.slice(pos);
    const fnMatch = rest.match(/^(sin|cos|tan|sqrt|ln|log|abs)\(/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length + 1;
      const arg = parseExpression();
      if (consume() !== ')') throw new Error('Funksiya qavsi yopilmagan');
      switch (fn) {
        case 'sin':
          return Math.sin((arg * Math.PI) / 180);
        case 'cos':
          return Math.cos((arg * Math.PI) / 180);
        case 'tan':
          return Math.tan((arg * Math.PI) / 180);
        case 'sqrt':
          if (arg < 0) throw new Error('Manfiy ildiz');
          return Math.sqrt(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
          return Math.log10(arg);
        case 'abs':
          return Math.abs(arg);
      }
    }

    const numMatch = rest.match(/^[0-9]+(\.[0-9]+)?/);
    if (!numMatch) throw new Error('Noto‘g‘ri ifoda');
    pos += numMatch[0].length;
    return Number(numMatch[0]);
  }

  if (!src) return 0;
  const result = parseExpression();
  if (pos !== src.length || !Number.isFinite(result)) {
    throw new Error('Noto‘g‘ri ifoda');
  }
  return result;
}

export default function CalcApp({ theme }: CalcAppProps) {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');
  const [sci, setSci] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const isDark = theme === 'dark';

  const press = (tok: string) => {
    if (tok === 'C') {
      setExpr('');
      setResult('0');
      return;
    }
    if (tok === 'BS') {
      setExpr((p) => p.slice(0, -1));
      return;
    }
    if (tok === '=') {
      if (!expr.trim()) return;
      try {
        const val = evaluateMath(expr);
        const formatted = String(Number(val.toFixed(10)));
        setResult(formatted);
        setHistory((prev) => [{ expr, res: formatted }, ...prev].slice(0, 25));
      } catch (err) {
        setResult(err instanceof Error ? err.message : 'Xato');
      }
      return;
    }
    setExpr((p) => p + tok);
  };

  const sciButtons = ['sin(', 'cos(', 'tan(', 'sqrt(', 'ln(', 'log(', '^', 'π'];
  const stdButtons = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', 'BS', '='];

  return (
    <div className={`h-full flex flex-col p-3 gap-2.5 ${isDark ? 'bg-[#070f20]' : 'bg-slate-50'}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className={`flex p-0.5 rounded-lg ${isDark ? 'bg-white/8' : 'bg-slate-200'}`}>
          <button
            type="button"
            onClick={() => setSci(false)}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
              !sci ? 'bg-blue-600 text-white' : ''
            }`}
          >
            Oddiy
          </button>
          <button
            type="button"
            onClick={() => setSci(true)}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
              sci ? 'bg-blue-600 text-white' : ''
            }`}
          >
            Ilmiy
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className={`px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer ${
            showHistory
              ? 'bg-blue-600/20 text-blue-400'
              : isDark
                ? 'hover:bg-white/10'
                : 'hover:bg-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Tarix</span>
        </button>
      </div>

      {/* Display */}
      <div
        className={`rounded-xl border px-3.5 py-3 text-right ${
          isDark ? 'bg-[#050a16] border-white/10' : 'bg-white border-slate-200'
        }`}
      >
        <div className={`text-xs font-mono-data truncate min-h-[18px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {expr || ' '}
        </div>
        <div className="text-2xl font-mono-data font-bold truncate mt-1">{result}</div>
      </div>

      {showHistory ? (
        <div className={`flex-1 rounded-xl border p-2.5 overflow-y-auto space-y-1.5 text-xs ${isDark ? 'bg-[#050a16] border-white/10' : 'bg-white border-slate-200'}`}>
          {history.length === 0 ? (
            <div className="py-10 text-center opacity-60">Hisoblash tarixi bo‘sh</div>
          ) : (
            history.map((h, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setExpr(h.res);
                  setShowHistory(false);
                }}
                className={`w-full text-right p-2 rounded-lg cursor-pointer ${
                  isDark ? 'hover:bg-white/8' : 'hover:bg-slate-100'
                }`}
              >
                <div className="font-mono-data opacity-60">{h.expr}</div>
                <div className="font-mono-data font-semibold text-blue-400">= {h.res}</div>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
          {sci && (
            <div className="grid grid-cols-4 gap-1.5">
              {sciButtons.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => press(b)}
                  className={`h-9 rounded-lg font-mono-data text-xs font-medium cursor-pointer ${
                    isDark ? 'bg-blue-500/12 hover:bg-blue-500/22 text-sky-300' : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                  }`}
                >
                  {b.replace('(', '')}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 grid grid-cols-4 gap-1.5">
            {stdButtons.map((btn) => {
              const isOp = ['÷', '×', '-', '+', '(', ')'].includes(btn);
              return (
                <button
                  key={btn}
                  type="button"
                  onClick={() => press(btn)}
                  className={`rounded-xl font-mono-data text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                    btn === '='
                      ? 'bg-blue-600 hover:bg-blue-500 text-white'
                      : btn === 'C'
                        ? 'bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white'
                        : isOp
                          ? isDark
                            ? 'bg-blue-500/15 hover:bg-blue-500/25 text-sky-300'
                            : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                          : isDark
                            ? 'bg-white/8 hover:bg-white/14 text-slate-100'
                            : 'bg-white hover:bg-slate-200 border border-slate-200 text-slate-900'
                  }`}
                >
                  {btn === 'BS' ? <Delete className="w-4 h-4" /> : btn}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
