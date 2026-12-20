import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Save, Square, Trash2 } from 'lucide-react';
import type { AppLaunchPayload, ThemeMode } from '../core/types';
import { pcScope, vfsGet, vfsWriteFile } from '../storage/vfs';

interface CodeAppProps {
  pcId: string;
  theme: ThemeMode;
  launchPayload?: AppLaunchPayload;
  launchSeq?: number;
  onNotify: (title: string, msg: string, category?: 'fayl') => void;
}

const PRESETS: Array<{ title: string; path: string; code: string }> = [
  {
    title: 'Fibonachchi',
    path: '/home/student/Dasturlar/fibonachchi.js',
    code: `// Fibonachchi ketma-ketligi
const n = 10;
const fib = [0, 1];
for (let i = 2; i < n; i++) {
  fib.push(fib[i - 1] + fib[i - 2]);
}
print("Fibonachchi (" + n + "): " + fib.join(", "));`,
  },
  {
    title: 'Fizika',
    path: '/home/student/Dasturlar/fizika.js',
    code: `// Erkin tushish (g = 9.81 m/s^2)
const g = 9.81;
for (let t = 1; t <= 5; t++) {
  const v = (g * t).toFixed(1);
  const h = (0.5 * g * t * t).toFixed(1);
  print("t=" + t + "s -> v=" + v + " m/s, h=" + h + " m");
}`,
  },
  {
    title: 'Tub sonlar',
    path: '/home/student/Dasturlar/tub_sonlar.js',
    code: `// 1..60 oralig'idagi tub sonlar
const primes = [];
for (let n = 2; n <= 60; n++) {
  let ok = true;
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) ok = false;
  }
  if (ok) primes.push(n);
}
print("Tub sonlar: " + primes.join(", "));`,
  },
];

function highlightLine(line: string): string {
  const esc = line
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  if (esc.trimStart().startsWith('//')) {
    return `<span style="color:#64748b">${esc}</span>`;
  }
  return esc
    .replace(/(".*?"|'.*?')/g, '<span style="color:#7dd3fc">$1</span>')
    .replace(/\b(const|let|var|for|while|if|else|return|function|true|false|null)\b/g, '<span style="color:#60a5fa;font-weight:600">$1</span>')
    .replace(/\b(print|Math|Number|String|Array)\b/g, '<span style="color:#34d399">$1</span>')
    .replace(/\b(\d+(\.\d+)?)\b/g, '<span style="color:#fbbf24">$1</span>');
}

export default function CodeApp({ pcId, theme, launchPayload, launchSeq, onNotify }: CodeAppProps) {
  const scope = pcScope(pcId);
  const [filePath, setFilePath] = useState(PRESETS[0].path);
  const [code, setCode] = useState(PRESETS[0].code);
  const [output, setOutput] = useState<Array<{ text: string; isError?: boolean }>>([
    { text: 'INFI Code tayyor. Kod ajratilgan Web Worker ichida ishga tushadi.' },
  ]);
  const [running, setRunning] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<number | null>(null);
  const scrollPreRef = useRef<HTMLPreElement | null>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!launchPayload?.openPath) return;
    let alive = true;
    void (async () => {
      const node = await vfsGet(scope, launchPayload.openPath!);
      if (alive && node && node.type === 'file') {
        setFilePath(node.path);
        setCode(node.content ?? '');
      }
    })();
    return () => {
      alive = false;
    };
  }, [launchPayload, launchSeq, scope]);

  const stopWorker = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setRunning(false);
  };

  useEffect(() => {
    return () => stopWorker();
  }, []);

  const runInSandbox = () => {
    stopWorker();
    setRunning(true);
    setOutput([]);

    // Isolated Worker with no DOM/window/localStorage access + strict 2s timeout
    const workerSource = `
      self.onmessage = function(e) {
        const logs = [];
        const print = function() {
          const parts = Array.prototype.slice.call(arguments).map(function(x) {
            return typeof x === 'object' ? JSON.stringify(x) : String(x);
          });
          logs.push(parts.join(' '));
          if (logs.length > 200) throw new Error('Chiqish limiti oshib ketdi (200 qator)');
        };
        const console = { log: print, warn: print, error: print };
        try {
          const userFn = new Function('print', 'console', '"use strict";\\n' + e.data);
          userFn(print, console);
          self.postMessage({ ok: true, logs: logs });
        } catch (err) {
          self.postMessage({ ok: false, logs: logs, error: err && err.message ? err.message : String(err) });
        }
      };
    `;

    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    workerRef.current = worker;

    timerRef.current = window.setTimeout(() => {
      stopWorker();
      URL.revokeObjectURL(url);
      setOutput([{ text: 'Vaqt limiti tugadi (2 soniya). Ehtimol cheksiz sikl mavjud.', isError: true }]);
    }, 2000);

    worker.onmessage = (ev: MessageEvent<{ ok: boolean; logs: string[]; error?: string }>) => {
      stopWorker();
      URL.revokeObjectURL(url);
      const lines = ev.data.logs.map((text) => ({ text }));
      if (!ev.data.ok) {
        lines.push({ text: `Xato: ${ev.data.error ?? 'Noma’lum xato'}`, isError: true } as {
          text: string;
          isError?: boolean;
        });
      } else if (lines.length === 0) {
        lines.push({ text: 'Bajarildi (chiqish bo‘sh).' });
      }
      setOutput(lines);
    };

    worker.onerror = (err) => {
      stopWorker();
      URL.revokeObjectURL(url);
      setOutput([{ text: `Worker xatosi: ${err.message}`, isError: true }]);
    };

    worker.postMessage(code);
  };

  const handleSave = async () => {
    await vfsWriteFile(scope, filePath, code);
    onNotify('Kod saqlandi', filePath, 'fayl');
  };

  const lines = useMemo(() => code.split('\n'), [code]);
  const highlightedHtml = useMemo(
    () => lines.map(highlightLine).join('\n') + '\n',
    [lines],
  );

  return (
    <div className="h-full flex flex-col text-xs">
      {/* Toolbar */}
      <div className={`px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-100 border-slate-200'}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => {
                setFilePath(p.path);
                setCode(p.code);
              }}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                isDark ? 'bg-white/8 hover:bg-white/15' : 'bg-white hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleSave()}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${
              isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-white hover:bg-slate-200 border border-slate-300'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Saqlash</span>
          </button>
          {running ? (
            <button
              type="button"
              onClick={stopWorker}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>To‘xtatish</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={runInSandbox}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Ishga tushirish</span>
            </button>
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 min-h-0 flex bg-[#060c19] text-slate-100 overflow-hidden relative">
        <div className="w-10 shrink-0 py-3 pr-2 text-right font-mono-data text-[11px] leading-6 text-slate-500 select-none bg-[#040812] border-r border-white/8 overflow-hidden">
          {lines.map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <div className="flex-1 relative overflow-hidden">
          <pre
            ref={scrollPreRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-3 font-mono-data text-[12px] leading-6 whitespace-pre pointer-events-none overflow-hidden"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={(e) => {
              if (scrollPreRef.current) {
                scrollPreRef.current.scrollTop = e.currentTarget.scrollTop;
                scrollPreRef.current.scrollLeft = e.currentTarget.scrollLeft;
              }
            }}
            spellCheck={false}
            className="absolute inset-0 w-full h-full p-3 font-mono-data text-[12px] leading-6 bg-transparent text-transparent caret-sky-300 resize-none focus:outline-none select-text overflow-auto whitespace-pre"
          />
        </div>
      </div>

      {/* Console Output */}
      <div className="h-36 shrink-0 border-t border-white/10 bg-[#040812] text-slate-200 flex flex-col">
        <div className="px-3 py-1.5 border-b border-white/8 flex items-center justify-between text-[11px] text-slate-400">
          <span>Konsol natijasi (ajratilgan Web Worker)</span>
          <button
            type="button"
            onClick={() => setOutput([])}
            className="flex items-center gap-1 hover:text-slate-200 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Tozalash</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 font-mono-data text-[12px] space-y-1">
          {output.map((line, i) => (
            <div key={i} className={line.isError ? 'text-rose-400' : 'text-emerald-300'}>
              {line.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
