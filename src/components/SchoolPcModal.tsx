import { useEffect, useRef, useState } from 'react';
import type { PcSession } from '../types/scene';

interface SchoolPcModalProps {
  session: PcSession;
  onStandUp: (shutdown?: boolean) => void;
}

type DesktopApp = 'desktop' | 'schedule' | 'code' | 'terminal' | 'notepad' | 'calc';

const BELL_SCHEDULE = [
  { lesson: '1-dars', time: '08:30 – 09:15', note: 'Matematika / Fizika' },
  { lesson: '2-dars', time: '09:20 – 10:05', note: 'Informatika va AT' },
  { lesson: '3-dars', time: '10:15 – 11:00', note: 'Ingliz tili / IELTS' },
  { lesson: '4-dars', time: '11:10 – 11:55', note: 'Kimyo / Biologiya' },
  { lesson: '5-dars', time: '12:05 – 12:50', note: 'Ona tili va Adabiyot' },
  { lesson: '6-dars', time: '13:00 – 13:45', note: "To'garak / Olimpiada" },
];

const DIRECTORY = [
  { floor: '1-qavat', rooms: "101-103 Aniq fanlar · 113 Hamshira · 104 Kimyo · 106 Fizika · 107-109 Gumanitar · 111 Fizika · Ma'muriyat" },
  { floor: '2-qavat', rooms: '204 Fizika · 205 Biologiya · 206 & 209 Informatika · 210 Psixolog · 211 Biologiya · 212 Kimyo' },
  { floor: '3-qavat', rooms: "301-306 Sinflar · 309 Kimyo · 310 O'qituvchilar · 311 Fizika · 312 Biologiya" },
  { floor: 'Chap blok', rooms: '1-qavat: Oshxona · 2-qavat: Faollar zali, Kutubxona, Robototexnika, Katta Informatika' },
  { floor: "O'ng blok", rooms: "Sport zali, Boks ringi, Shtanga zali, Shaxmat va Tennis, Kiyinish xonalari" },
];

const CODE_PRESETS: Array<{ title: string; code: string }> = [
  {
    title: 'Fibonachchi',
    code: `// Kasbi Informatika - Fibonachchi
const n = 10;
const fib = [0, 1];
for (let i = 2; i < n; i++) {
  fib.push(fib[i - 1] + fib[i - 2]);
}
print("Fibonachchi: " + fib.join(", "));`,
  },
  {
    title: 'Fizika',
    code: `// Erkin tushish (g = 9.81 m/s^2)
const g = 9.81;
for (let t = 1; t <= 4; t++) {
  print("t=" + t + "s -> v=" + (g * t).toFixed(1) + " m/s, h=" + (0.5 * g * t * t).toFixed(1) + "m");
}`,
  },
  {
    title: 'Tub sonlar',
    code: `// 1..50 tub sonlar
const p = [];
for (let n = 2; n <= 50; n++) {
  let ok = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) ok = false;
  if (ok) p.push(n);
}
print("Tub sonlar: " + p.join(", "));`,
  },
];

function formatClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function SchoolPcModal({ session, onStandUp }: SchoolPcModalProps) {
  const [openApp, setOpenApp] = useState<DesktopApp>('desktop');
  const [startOpen, setStartOpen] = useState(false);
  const [clock, setClock] = useState(formatClock);

  // Code Studio state
  const [code, setCode] = useState(CODE_PRESETS[0].code);
  const [codeOut, setCodeOut] = useState<string[]>(['KasbiOS JS Engine tayyor. "Run" tugmasini bosing.']);

  // Notepad state (persisted per physical PC in localStorage)
  const noteKey = `kasbi_pc_note_${session.id}`;
  const [note, setNote] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem(noteKey) ??
        `Kompyuter: ${session.label}\nEslatma: Bu yerga dars konspektini yozib saqlashingiz mumkin.\n`
      );
    } catch {
      return `Kompyuter: ${session.label}\n`;
    }
  });
  const [noteSaved, setNoteSaved] = useState(false);

  // Terminal state
  const [termInput, setTermInput] = useState('');
  const [termLines, setTermLines] = useState<string[]>([
    `KasbiOS 2.5 LTS (${session.id})`,
    'Buyruqlar uchun "help" yozing.',
  ]);
  const termEndRef = useRef<HTMLDivElement | null>(null);

  // Calculator state
  const [calcExpr, setCalcExpr] = useState('');
  const [calcRes, setCalcRes] = useState('0');

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Stand up cleanly on Tab (NEVER hijack Escape — zero pointer-lock Esc collision!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        onStandUp(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onStandUp]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [termLines]);

  const runCode = () => {
    const logs: string[] = [];
    const print = (...args: unknown[]) => logs.push(args.map((a) => String(a)).join(' '));
    try {
      const fn = new Function('print', '"use strict";\n' + code);
      fn(print);
      setCodeOut(logs.length > 0 ? logs : ["Bajarildi (chiqish bo'sh)."]);
    } catch (err) {
      setCodeOut([`Xato: ${err instanceof Error ? err.message : String(err)}`]);
    }
  };

  const saveNote = () => {
    try {
      window.localStorage.setItem(noteKey, note);
      setNoteSaved(true);
      window.setTimeout(() => setNoteSaved(false), 1200);
    } catch {
      // Ignore storage error
    }
  };

  const runTerminalCmd = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    const low = cmd.toLowerCase();
    const out: string[] = [`student@kasbi:~$ ${cmd}`];

    if (low === 'help') {
      out.push('Mavjud buyruqlar: help, neofetch, whoami, ls, rooms, date, clear, poweroff, exit');
    } else if (low === 'whoami') {
      out.push(`student (${session.label})`);
    } else if (low === 'date') {
      out.push(new Date().toLocaleString('uz-UZ'));
    } else if (low === 'ls') {
      out.push('Dars_jadvali.app   Kod_Studio.app   Bloknot.txt   Kalkulyator.app');
    } else if (low === 'rooms') {
      DIRECTORY.forEach((d) => out.push(`[${d.floor}] ${d.rooms}`));
    } else if (low === 'neofetch') {
      out.push('OS: KasbiOS 2.5 LTS (x86_64)');
      out.push(`Host: ${session.label}`);
      out.push('CPU: Intel Core i5-12400 (12) @ 4.4GHz');
      out.push('RAM: 2.1 GiB / 16.0 GiB');
      out.push('School: Kasbi tuman ixtisoslashtirilgan maktabi');
    } else if (low === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    } else if (low === 'poweroff' || low === 'shutdown') {
      onStandUp(true);
      return;
    } else if (low === 'exit') {
      onStandUp(false);
      return;
    } else {
      out.push(`Buyruq topilmadi: "${cmd}". "help" yozing.`);
    }

    setTermLines((prev) => [...prev.slice(-40), ...out]);
    setTermInput('');
  };

  const handleCalcPress = (token: string) => {
    if (token === 'C') {
      setCalcExpr('');
      setCalcRes('0');
      return;
    }
    if (token === 'BS') {
      setCalcExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (token === '=') {
      if (!calcExpr.trim() || !/^[0-9+\-*/().%\s]+$/.test(calcExpr)) {
        setCalcRes('Xato');
        return;
      }
      try {
        const val = Function(`"use strict"; return (${calcExpr});`)();
        setCalcRes(typeof val === 'number' && Number.isFinite(val) ? String(Number(val.toFixed(8))) : 'Xato');
      } catch {
        setCalcRes('Xato');
      }
      return;
    }
    setCalcExpr((prev) => prev + token);
  };

  const { rect } = session;

  const desktopIcons: Array<{ id: DesktopApp; title: string; color: string; short: string }> = [
    { id: 'code', title: 'Kod Studio', color: 'bg-sky-500', short: '</>' },
    { id: 'schedule', title: 'Dars jadvali', color: 'bg-emerald-500', short: 'JD' },
    { id: 'terminal', title: 'Terminal', color: 'bg-slate-800 border border-emerald-400/50', short: '>_' },
    { id: 'notepad', title: 'Bloknot', color: 'bg-amber-500', short: 'TXT' },
    { id: 'calc', title: 'Kalkulyator', color: 'bg-indigo-500', short: '+=' },
  ];

  const appTitleMap: Record<DesktopApp, string> = {
    desktop: '',
    schedule: 'Dars jadvali va xonalar',
    code: 'Kasbi Kod Studio',
    terminal: 'KasbiOS Terminal',
    notepad: 'Bloknot',
    calc: 'Kalkulyator',
  };

  return (
    <>
      {/* Diegetic OS Screen — aligned pixel-for-pixel inside the physical 3D monitor bezel! */}
      <div
        className="fixed z-40 overflow-hidden flex flex-col select-none shadow-[0_0_28px_rgba(56,189,248,0.22)] ring-1 ring-slate-900/90"
        style={{
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          background: 'linear-gradient(135deg, #0b1e3b 0%, #16396b 52%, #0a182e 100%)',
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (startOpen) setStartOpen(false);
        }}
      >
        {/* Subtle decorative wallpaper light arcs */}
        <div
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #38bdf8 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute left-10 bottom-10 w-44 h-44 rounded-full opacity-15"
          style={{ background: 'radial-gradient(circle, #f59e0b 0%, transparent 70%)' }}
        />

        {/* Desktop Area */}
        <div className="relative flex-1 overflow-hidden p-2.5 flex">
          {/* Desktop Shortcut Icons Column */}
          <div className="flex flex-col gap-2 w-20 shrink-0 z-10">
            {desktopIcons.map((ic) => (
              <button
                key={ic.id}
                type="button"
                onClick={() => {
                  setOpenApp(ic.id);
                  setStartOpen(false);
                }}
                className={`group flex flex-col items-center gap-1 p-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                  openApp === ic.id ? 'bg-white/20' : 'hover:bg-white/12'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg ${ic.color} flex items-center justify-center text-[11px] font-mono-data font-bold text-white shadow-md`}
                >
                  {ic.short}
                </div>
                <span className="text-[10px] leading-tight font-medium text-white drop-shadow">
                  {ic.title}
                </span>
              </button>
            ))}
          </div>

          {/* Center Desktop Watermark when no app window is open */}
          {openApp === 'desktop' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
              <div className="w-14 h-14 rounded-full border-2 border-sky-400/50 flex items-center justify-center mb-2.5 bg-sky-500/10">
                <span className="text-sm font-bold tracking-wider text-sky-200">KM</span>
              </div>
              <div className="text-sm sm:text-base font-semibold tracking-tight text-white/95">
                {session.label}
              </div>
              <div className="text-[11px] text-sky-200/75 mt-1">
                Chapdagi dasturlardan birini oching
              </div>
            </div>
          )}

          {/* Active OS Application Window inside the 3D Monitor */}
          {openApp !== 'desktop' && (
            <div className="flex-1 ml-2 rounded-lg border border-white/15 bg-[#0c1422]/96 shadow-2xl flex flex-col overflow-hidden z-20 min-w-0">
              {/* OS Window Title Bar */}
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#132036] border-b border-white/10 shrink-0">
                <span className="text-[11px] font-semibold text-white truncate">
                  {appTitleMap[openApp]} — {session.label}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenApp('desktop')}
                    title="Yig'ish"
                    className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-xs text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    –
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenApp('desktop')}
                    title="Oynani yopish"
                    className="w-5 h-5 rounded bg-white/10 hover:bg-rose-600 text-xs text-white flex items-center justify-center cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* Window Body */}
              <div className="flex-1 overflow-y-auto p-2.5 text-xs">
                {openApp === 'schedule' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {BELL_SCHEDULE.map((row) => (
                        <div
                          key={row.lesson}
                          className="flex items-center justify-between rounded bg-white/5 border border-white/8 px-2.5 py-1.5"
                        >
                          <div>
                            <div className="font-semibold text-white text-[11px]">{row.lesson}</div>
                            <div className="text-[10px] text-slate-400">{row.note}</div>
                          </div>
                          <span className="text-[10px] font-mono-data text-sky-300">{row.time}</span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1">
                      {DIRECTORY.map((d) => (
                        <div key={d.floor} className="rounded bg-white/5 border border-white/8 px-2.5 py-1.5 text-[11px]">
                          <span className="font-semibold text-amber-300 mr-1.5">{d.floor}:</span>
                          <span className="text-slate-300">{d.rooms}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {openApp === 'code' && (
                  <div className="flex flex-col h-full gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {CODE_PRESETS.map((p) => (
                          <button
                            key={p.title}
                            type="button"
                            onClick={() => setCode(p.code)}
                            className="px-2 py-0.5 rounded bg-white/8 hover:bg-white/15 text-[10px] text-slate-200 cursor-pointer"
                          >
                            {p.title}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={runCode}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Run
                      </button>
                    </div>
                    <textarea
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      spellCheck={false}
                      className="flex-1 min-h-[100px] w-full rounded bg-[#070d17] border border-white/12 p-2 font-mono-data text-[11px] text-sky-100 focus:outline-none focus:border-sky-500 resize-none select-text"
                    />
                    <div className="rounded bg-[#060a12] border border-white/10 p-2 max-h-24 overflow-y-auto font-mono-data text-[11px] text-emerald-300">
                      {codeOut.map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </div>
                  </div>
                )}

                {openApp === 'terminal' && (
                  <div className="flex flex-col h-full bg-[#050910] rounded border border-white/10 p-2 font-mono-data text-[11px]">
                    <div className="flex-1 overflow-y-auto space-y-0.5 text-emerald-300">
                      {termLines.map((l, idx) => (
                        <div key={idx} className="break-words">
                          {l}
                        </div>
                      ))}
                      <div ref={termEndRef} />
                    </div>
                    <form
                      className="flex items-center gap-1.5 pt-1.5 mt-1.5 border-t border-white/10"
                      onSubmit={(e) => {
                        e.preventDefault();
                        runTerminalCmd(termInput);
                      }}
                    >
                      <span className="text-sky-400 shrink-0">student@kasbi:~$</span>
                      <input
                        type="text"
                        value={termInput}
                        onChange={(e) => setTermInput(e.target.value)}
                        autoFocus
                        placeholder="help, neofetch, rooms..."
                        className="flex-1 bg-transparent text-white focus:outline-none select-text text-[11px]"
                      />
                    </form>
                  </div>
                )}

                {openApp === 'notepad' && (
                  <div className="flex flex-col h-full gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">Mahalliy xotiraga saqlanadi</span>
                      <button
                        type="button"
                        onClick={saveNote}
                        className="px-2.5 py-0.5 rounded bg-[#1f53bd] hover:bg-[#2563eb] text-[11px] font-medium text-white cursor-pointer"
                      >
                        {noteSaved ? 'Saqlandi' : 'Saqlash'}
                      </button>
                    </div>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="flex-1 w-full rounded bg-[#070d17] border border-white/12 p-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500 resize-none select-text"
                    />
                  </div>
                )}

                {openApp === 'calc' && (
                  <div className="max-w-[230px] mx-auto space-y-2">
                    <div className="rounded bg-[#070d17] border border-white/12 px-2.5 py-2 text-right">
                      <div className="text-[10px] font-mono-data text-slate-400 truncate">{calcExpr || '0'}</div>
                      <div className="text-lg font-mono-data font-bold text-white truncate">{calcRes}</div>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', 'BS', '='].map(
                        (btn) => (
                          <button
                            key={btn}
                            type="button"
                            onClick={() => handleCalcPress(btn)}
                            className={`h-8 rounded font-mono-data text-xs font-semibold cursor-pointer ${
                              btn === '='
                                ? 'bg-[#1f53bd] hover:bg-[#2563eb] text-white'
                                : btn === 'C'
                                  ? 'bg-rose-600/80 hover:bg-rose-600 text-white'
                                  : ['/', '*', '-', '+', '(', ')'].includes(btn)
                                    ? 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-200'
                                    : 'bg-white/10 hover:bg-white/18 text-white'
                            }`}
                          >
                            {btn === 'BS' ? 'DEL' : btn}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Start Menu Popover inside Monitor */}
          {startOpen && (
            <div
              className="absolute left-2 bottom-2 z-30 w-48 rounded-lg border border-white/15 bg-[#0c1627]/98 shadow-2xl p-2 space-y-1"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-400 border-b border-white/10">
                KasbiOS 2.5
              </div>
              {desktopIcons.map((ic) => (
                <button
                  key={ic.id}
                  type="button"
                  onClick={() => {
                    setOpenApp(ic.id);
                    setStartOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-white/10 text-[11px] text-slate-100 cursor-pointer"
                >
                  {ic.title}
                </button>
              ))}
              <div className="border-t border-white/10 pt-1 mt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => onStandUp(false)}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-white/10 text-[11px] text-sky-300 cursor-pointer"
                >
                  Stoldan turish (Tab)
                </button>
                <button
                  type="button"
                  onClick={() => onStandUp(true)}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-rose-600/80 text-[11px] text-rose-200 hover:text-white cursor-pointer"
                >
                  Kompyuterni o'chirish
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Authentic Bottom Taskbar inside 3D Monitor */}
        <div
          className="h-8 bg-[#080f1c]/96 border-t border-white/12 px-2 flex items-center justify-between gap-2 shrink-0 z-30"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setStartOpen((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                startOpen ? 'bg-[#2563eb] text-white' : 'bg-[#1f53bd] hover:bg-[#2563eb] text-white'
              }`}
            >
              KasbiOS
            </button>
            {openApp !== 'desktop' && (
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-slate-200 truncate">
                {appTitleMap[openApp]}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStandUp(false)}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-sky-600 text-[10px] font-medium text-slate-100 transition-colors cursor-pointer"
            >
              Turish (Tab)
            </button>
            <button
              type="button"
              onClick={() => onStandUp(true)}
              title="Kompyuterni o'chirish"
              className="px-2 py-0.5 rounded bg-rose-600/25 hover:bg-rose-600 text-[10px] font-medium text-rose-200 hover:text-white transition-colors cursor-pointer"
            >
              O'chirish
            </button>
            <span className="text-[10px] font-mono-data text-slate-300 pl-1 border-l border-white/12">
              {clock}
            </span>
          </div>
        </div>
      </div>

      {/* Subtle hint right at bottom edge below monitor so Tab exit is always obvious */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
        <div className="rounded-lg bg-[#0d1624]/88 border border-white/15 px-3 py-1 text-[11px] text-slate-200">
          Stoldan turish: <span className="font-mono-data font-semibold text-sky-300">Tab</span> yoki ekrandan tashqariga bosing
        </div>
      </div>
    </>
  );
}
