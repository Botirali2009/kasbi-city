import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { APP_REGISTRY } from '../core/appRegistry';
import { FLOOR_DIRECTORY, getCityLocations, getSchoolLiveStatus } from '../core/gameBridge';
import { WALLPAPERS } from '../core/theme';
import type { AppId, AppLaunchPayload, InfiosSettings, ThemeMode, WallpaperId } from '../core/types';
import { BELL_SCHEDULE } from '../../sim/schedule';
import {
  joinPath,
  normalizePath,
  pcScope,
  vfsCopy,
  vfsDelete,
  vfsGet,
  vfsListAll,
  vfsListDir,
  vfsMkdir,
  vfsMove,
  vfsSearch,
  vfsWriteFile,
} from '../storage/vfs';

interface TerminalAppProps {
  pcId: string;
  pcLabel: string;
  settings: InfiosSettings;
  launchPayload?: AppLaunchPayload;
  launchSeq?: number;
  bootStartedAt: number;
  onOpenApp: (appId: AppId, payload?: AppLaunchPayload) => void;
  onCloseApp: (appId: AppId) => void;
  onMinimizeApp: (appId: AppId) => void;
  onUpdateSettings: (next: InfiosSettings) => void;
  onStandUp: () => void;
}

interface TermLine {
  text: string;
  color?: 'default' | 'accent' | 'ok' | 'warn' | 'err' | 'muted';
}

interface TermTab {
  id: string;
  title: string;
  cwd: string;
  lines: TermLine[];
  history: string[];
  historyIdx: number;
}

const COMMAND_LIST = [
  'help', 'pwd', 'ls', 'cd', 'tree', 'mkdir', 'touch', 'cat', 'nano',
  'cp', 'mv', 'rm', 'find', 'clear', 'whoami', 'date', 'time', 'uptime',
  'sysinfo', 'neofetch', 'history', 'apps', 'open', 'close', 'minimize',
  'net', 'city', 'school', 'theme', 'wallpaper', 'run', 'echo', 'exit',
];

function createTab(idx: number, pcId: string): TermTab {
  return {
    id: `t-${idx}`,
    title: `Shell ${idx}`,
    cwd: '/home/student',
    lines: [
      { text: `INFI Shell — ${pcId}`, color: 'accent' },
      { text: 'Mavjud buyruqlar uchun "help" yozing. Taklifni qabul qilish: →', color: 'muted' },
    ],
    history: [],
    historyIdx: -1,
  };
}

function splitChained(input: string): string[] {
  return input
    .split('&&')
    .map((s) => s.trim())
    .filter(Boolean);
}

function tokenize(cmd: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ' ' || ch === '\t') {
      if (cur) {
        out.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export default function TerminalApp({
  pcId,
  pcLabel,
  settings,
  launchPayload,
  launchSeq,
  bootStartedAt,
  onOpenApp,
  onCloseApp,
  onMinimizeApp,
  onUpdateSettings,
  onStandUp,
}: TerminalAppProps) {
  const scope = pcScope(pcId);
  const [tabs, setTabs] = useState<TermTab[]>(() => [createTab(1, pcId)]);
  const [activeTabId, setActiveTabId] = useState('t-1');
  const [input, setInput] = useState('');
  const [tabSeq, setTabSeq] = useState(2);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [activeTab.lines.length, activeTabId]);

  const suggestion = useMemo(() => {
    const trimmed = input.trimStart();
    if (!trimmed || trimmed.includes(' ')) return '';
    return COMMAND_LIST.find((c) => c.startsWith(trimmed.toLowerCase()) && c !== trimmed.toLowerCase()) ?? '';
  }, [input]);

  const appendToTab = useCallback((tabId: string, additions: TermLine[], nextCwd?: string, pushedHistory?: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        return {
          ...t,
          cwd: nextCwd ?? t.cwd,
          lines: [...t.lines.slice(-260), ...additions],
          history: pushedHistory ? [...t.history.slice(-80), pushedHistory] : t.history,
          historyIdx: -1,
        };
      }),
    );
  }, []);

  const executeSingle = useCallback(
    async (
      rawCmd: string,
      cwdRef: { value: string },
      stdin: string | null,
      historySnapshot: string[],
    ): Promise<{ lines: TermLine[]; cleared?: boolean }> => {
      const tokens = tokenize(rawCmd);
      if (tokens.length === 0) return { lines: [] };
      const cmd = tokens[0].toLowerCase();
      const args = tokens.slice(1);
      const resolve = (p: string) => normalizePath(p, cwdRef.value);

      const filterLines = (arr: TermLine[]): TermLine[] => arr;

      switch (cmd) {
        case 'help':
          return {
            lines: [
              { text: 'Fayl tizimi: pwd, ls, cd, tree, mkdir, touch, cat, nano, cp, mv, rm, find', color: 'accent' },
              { text: 'Tizim: whoami, date, time, uptime, sysinfo, neofetch, history, clear, exit', color: 'default' },
              { text: 'Dasturlar: apps, open <app>, close <app>, minimize <app>, run <fayl.infi>', color: 'default' },
              { text: 'Maktab/Tarmoq: school schedule|map, city map|status|locations, net status|hosts|ping', color: 'default' },
              { text: 'Ko‘rinish: theme dark|light, wallpaper <nom>, echo <matn>, | (pipe), > / >>, &&', color: 'muted' },
            ],
          };
        case 'clear':
          return { lines: [], cleared: true };
        case 'pwd':
          return { lines: [{ text: cwdRef.value }] };
        case 'whoami':
          return { lines: [{ text: `${settings.profile.displayName} (${pcLabel})` }] };
        case 'echo':
          return { lines: [{ text: args.join(' ') || (stdin ?? '') }] };
        case 'grep': {
          const pat = (args[0] ?? '').toLowerCase();
          const source = stdin ?? '';
          const matched = source
            .split('\n')
            .filter((l) => l.toLowerCase().includes(pat))
            .map((text) => ({ text }));
          return { lines: matched };
        }
        case 'date':
          return { lines: [{ text: new Date().toLocaleDateString('uz-UZ') }] };
        case 'time':
          return { lines: [{ text: `Maktab vaqti: ${getSchoolLiveStatus().time}` }] };
        case 'uptime': {
          const sec = Math.max(1, Math.floor((Date.now() - bootStartedAt) / 1000));
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          return { lines: [{ text: `Ish vaqti: ${m} daq ${s} son` }] };
        }
        case 'sysinfo':
        case 'neofetch':
          return {
            lines: [
              { text: '  ___ _  _ ___ ___ ___  ___', color: 'accent' },
              { text: ' |_ _| \\| | __|_ _/ _ \\/ __|   INFIOS Desktop (simulyatsiya)', color: 'accent' },
              { text: '  | || .` | _| | | (_) \\__ \\   Host: ' + pcLabel, color: 'ok' },
              { text: ' |___|_|\\_|_| |___\\___/|___/   ID: ' + pcId, color: 'ok' },
              { text: `Mavzu: ${settings.theme} · Fon: ${settings.wallpaper}`, color: 'muted' },
              { text: 'Xotira: IndexedDB VFS · Kod: Web Worker Sandbox', color: 'muted' },
            ],
          };
        case 'history':
          return { lines: historySnapshot.map((h, i) => ({ text: `${i + 1}  ${h}` })) };
        case 'ls': {
          const target = args[0] ? resolve(args[0]) : cwdRef.value;
          const entries = await vfsListDir(scope, target);
          if (entries.length === 0) return { lines: [{ text: '(bo‘sh)', color: 'muted' }] };
          return {
            lines: entries.map((e) => ({
              text: e.type === 'folder' ? `${e.name}/` : e.name,
              color: e.type === 'folder' ? 'accent' : 'default',
            })),
          };
        }
        case 'cd': {
          const target = args[0] ? resolve(args[0]) : '/home/student';
          const node = await vfsGet(scope, target);
          if (!node || node.type !== 'folder') {
            return { lines: [{ text: `Papka topilmadi: ${target}`, color: 'err' }] };
          }
          cwdRef.value = target;
          return { lines: [] };
        }
        case 'tree': {
          const base = args[0] ? resolve(args[0]) : cwdRef.value;
          const all = await vfsListAll(scope);
          const sub = all
            .filter((n) => n.path === base || n.path.startsWith(base === '/' ? '/' : `${base}/`))
            .sort((a, b) => a.path.localeCompare(b.path, 'uz'));
          return {
            lines: sub.slice(0, 80).map((n) => ({
              text: n.path,
              color: n.type === 'folder' ? 'accent' : 'default',
            })),
          };
        }
        case 'mkdir':
          if (!args[0]) return { lines: [{ text: 'Foydalanish: mkdir <papka>', color: 'warn' }] };
          await vfsMkdir(scope, resolve(args[0]));
          return { lines: [{ text: `Papka yaratildi: ${resolve(args[0])}`, color: 'ok' }] };
        case 'touch':
          if (!args[0]) return { lines: [{ text: 'Foydalanish: touch <fayl>', color: 'warn' }] };
          await vfsWriteFile(scope, resolve(args[0]), '');
          return { lines: [{ text: `Fayl yaratildi: ${resolve(args[0])}`, color: 'ok' }] };
        case 'cat': {
          if (!args[0]) return { lines: [{ text: 'Foydalanish: cat <fayl>', color: 'warn' }] };
          const node = await vfsGet(scope, resolve(args[0]));
          if (!node || node.type !== 'file') {
            return { lines: [{ text: `Fayl topilmadi: ${args[0]}`, color: 'err' }] };
          }
          return {
            lines: (node.content ?? '').split('\n').map((text) => ({ text })),
          };
        }
        case 'nano': {
          if (!args[0]) return { lines: [{ text: 'Foydalanish: nano <fayl>', color: 'warn' }] };
          const p = resolve(args[0]);
          const existing = await vfsGet(scope, p);
          if (!existing) await vfsWriteFile(scope, p, '');
          onOpenApp('notes', { notePath: p });
          return { lines: [{ text: `INFI Notes ochildi: ${p}`, color: 'ok' }] };
        }
        case 'cp':
          if (args.length < 2) return { lines: [{ text: 'Foydalanish: cp <manba> <manzil>', color: 'warn' }] };
          await vfsCopy(scope, resolve(args[0]), resolve(args[1]));
          return { lines: [{ text: 'Nusxalandi.', color: 'ok' }] };
        case 'mv':
          if (args.length < 2) return { lines: [{ text: 'Foydalanish: mv <manba> <manzil>', color: 'warn' }] };
          await vfsMove(scope, resolve(args[0]), resolve(args[1]));
          return { lines: [{ text: 'Ko‘chirildi.', color: 'ok' }] };
        case 'rm':
          if (!args[0]) return { lines: [{ text: 'Foydalanish: rm <nom>', color: 'warn' }] };
          await vfsDelete(scope, resolve(args[0]));
          return { lines: [{ text: `O‘chirildi: ${args[0]}`, color: 'ok' }] };
        case 'find': {
          const hits = await vfsSearch(scope, args[0] ?? '');
          return {
            lines: hits.length
              ? hits.map((h) => ({ text: h.path, color: h.type === 'folder' ? 'accent' : 'default' }))
              : [{ text: 'Topilmadi', color: 'muted' }],
          };
        }
        case 'apps':
          return {
            lines: APP_REGISTRY.map((a) => ({ text: `${a.id.padEnd(10)} — ${a.title}`, color: 'default' })),
          };
        case 'open': {
          const target = APP_REGISTRY.find((a) => a.id === args[0]?.toLowerCase());
          if (!target) return { lines: [{ text: 'Dastur topilmadi. "apps" buyrug‘ini ko‘ring.', color: 'err' }] };
          onOpenApp(target.id);
          return { lines: [{ text: `${target.title} ochildi.`, color: 'ok' }] };
        }
        case 'close': {
          const target = APP_REGISTRY.find((a) => a.id === args[0]?.toLowerCase());
          if (!target) return { lines: [{ text: 'Dastur topilmadi.', color: 'err' }] };
          onCloseApp(target.id);
          return { lines: [{ text: `${target.title} yopildi.`, color: 'ok' }] };
        }
        case 'minimize': {
          const target = APP_REGISTRY.find((a) => a.id === args[0]?.toLowerCase());
          if (!target) return { lines: [{ text: 'Dastur topilmadi.', color: 'err' }] };
          onMinimizeApp(target.id);
          return { lines: [{ text: `${target.title} yig‘ildi.`, color: 'ok' }] };
        }
        case 'theme': {
          const mode = args[0]?.toLowerCase();
          if (mode !== 'dark' && mode !== 'light') {
            return { lines: [{ text: 'Foydalanish: theme dark | light', color: 'warn' }] };
          }
          onUpdateSettings({ ...settings, theme: mode as ThemeMode });
          return { lines: [{ text: `Mavzu o‘zgartirildi: ${mode}`, color: 'ok' }] };
        }
        case 'wallpaper': {
          const wp = args[0]?.toLowerCase();
          const hit = WALLPAPERS.find((w) => w.id === wp);
          if (!hit) {
            return {
              lines: [
                {
                  text: `Mavjud fonlar: ${WALLPAPERS.map((w) => w.id).join(', ')}`,
                  color: 'warn',
                },
              ],
            };
          }
          onUpdateSettings({ ...settings, wallpaper: hit.id as WallpaperId });
          return { lines: [{ text: `Fon rasmi o‘zgartirildi: ${hit.label}`, color: 'ok' }] };
        }
        case 'school': {
          const sub = args[0]?.toLowerCase() ?? 'schedule';
          if (sub === 'schedule') {
            const st = getSchoolLiveStatus();
            return {
              lines: [
                { text: `Vaqt: ${st.time} (${st.phase})`, color: 'accent' },
                ...BELL_SCHEDULE.map((b) => ({ text: `${b.lesson} · ${b.time} · ${b.note}` })),
              ],
            };
          }
          if (sub === 'map') {
            return {
              lines: FLOOR_DIRECTORY.map((d) => ({ text: `${d.floor}: ${d.rooms}` })),
            };
          }
          return { lines: [{ text: 'Foydalanish: school schedule | map', color: 'warn' }] };
        }
        case 'city': {
          const sub = args[0]?.toLowerCase() ?? 'status';
          if (sub === 'status') {
            const st = getSchoolLiveStatus();
            return {
              lines: [
                { text: `Kasbi maktabi — ${st.dayIndex}-kun, ${st.time} (${st.phase})`, color: 'ok' },
              ],
            };
          }
          if (sub === 'locations' || sub === 'map') {
            return {
              lines: getCityLocations().map((s) => ({ text: `${s.id.padEnd(16)} ${s.label}` })),
            };
          }
          return { lines: [{ text: 'Foydalanish: city map | status | locations', color: 'warn' }] };
        }
        case 'net': {
          const sub = args[0]?.toLowerCase() ?? 'status';
          if (sub === 'status') {
            const on = typeof navigator !== 'undefined' ? navigator.onLine : true;
            return {
              lines: [
                { text: `Brauzer tarmog‘i: ${on ? 'Ulangan' : 'Oflayn'}`, color: on ? 'ok' : 'warn' },
                { text: 'Maktab virtual tarmog‘i: simulyatsiya (mahalliy)', color: 'muted' },
              ],
            };
          }
          if (sub === 'hosts') {
            return {
              lines: [
                { text: 'infios-srv   — Ichki fayl server (virtual)' },
                { text: 'library-01   — Elektron kutubxona (virtual)' },
                { text: 'sielta.uz    — Tashqi ta’lim platformasi' },
                { text: 'infinity-games.duckdns.org — Tashqi o‘yin portali' },
              ],
            };
          }
          if (sub === 'ping') {
            const host = args[1] ?? 'infios-srv';
            return {
              lines: [
                { text: `${host} manziliga simulyatsiya ping:`, color: 'accent' },
                { text: `Javob (virtual): vaqt=12ms holat=ok` },
                { text: `Eslatma: haqiqiy ICMP ping brauzerda mavjud emas.`, color: 'muted' },
              ],
            };
          }
          return { lines: [{ text: 'Foydalanish: net status | hosts | ping <host>', color: 'warn' }] };
        }
        case 'run': {
          if (!args[0]) return { lines: [{ text: 'Foydalanish: run <skript.infi>', color: 'warn' }] };
          const p = resolve(args[0]);
          const node = await vfsGet(scope, p);
          if (!node || node.type !== 'file') {
            return { lines: [{ text: `Skript topilmadi: ${p}`, color: 'err' }] };
          }
          const scriptLines = (node.content ?? '')
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith('#'));
          const collected: TermLine[] = [{ text: `Skript ishga tushdi: ${p}`, color: 'accent' }];
          for (const sl of scriptLines) {
            const r = await executeSingle(sl, cwdRef, null, historySnapshot);
            collected.push(...r.lines);
          }
          return { lines: filterLines(collected) };
        }
        case 'exit':
          onStandUp();
          return { lines: [] };
        default:
          return {
            lines: [{ text: `Buyruq topilmadi: "${cmd}". "help" yozing.`, color: 'err' }],
          };
      }
    },
    [bootStartedAt, onCloseApp, onMinimizeApp, onOpenApp, onStandUp, onUpdateSettings, pcId, pcLabel, scope, settings],
  );

  const runCommandLine = useCallback(
    async (raw: string) => {
      const cmdText = raw.trim();
      if (!cmdText) return;
      const tabId = activeTab.id;
      const cwdRef = { value: activeTab.cwd };
      const historySnapshot = [...activeTab.history, cmdText];

      const segments = splitChained(cmdText);
      const out: TermLine[] = [{ text: `${settings.profile.displayName}@infios:${cwdRef.value}$ ${cmdText}`, color: 'accent' }];

      try {
        for (const seg of segments) {
          // Handle output redirection (> or >>)
          let redirMode: 'write' | 'append' | null = null;
          let redirPath = '';
          let execSeg = seg;
          const appendIdx = seg.indexOf('>>');
          const writeIdx = appendIdx === -1 ? seg.indexOf('>') : -1;
          if (appendIdx !== -1) {
            redirMode = 'append';
            execSeg = seg.slice(0, appendIdx).trim();
            redirPath = seg.slice(appendIdx + 2).trim();
          } else if (writeIdx !== -1) {
            redirMode = 'write';
            execSeg = seg.slice(0, writeIdx).trim();
            redirPath = seg.slice(writeIdx + 1).trim();
          }

          // Handle pipes (|)
          const pipeParts = execSeg.split('|').map((s) => s.trim()).filter(Boolean);
          let stdin: string | null = null;
          let lastLines: TermLine[] = [];
          let cleared = false;

          for (const part of pipeParts) {
            const res = await executeSingle(part, cwdRef, stdin, historySnapshot);
            if (res.cleared) {
              cleared = true;
              lastLines = [];
              stdin = '';
              continue;
            }
            lastLines = res.lines;
            stdin = lastLines.map((l) => l.text).join('\n');
          }

          if (cleared) {
            setTabs((prev) =>
              prev.map((t) =>
                t.id === tabId
                  ? { ...t, lines: [], history: historySnapshot, historyIdx: -1, cwd: cwdRef.value }
                  : t,
              ),
            );
            setInput('');
            return;
          }

          if (redirMode && redirPath) {
            const target = normalizePath(redirPath, cwdRef.value);
            const textBody = lastLines.map((l) => l.text).join('\n') + '\n';
            if (redirMode === 'append') {
              const prev = await vfsGet(scope, target);
              await vfsWriteFile(scope, target, `${prev?.content ?? ''}${textBody}`);
            } else {
              await vfsWriteFile(scope, target, textBody);
            }
            out.push({ text: `Yozildi: ${target}`, color: 'ok' });
          } else {
            out.push(...lastLines);
          }
        }
      } catch (err) {
        out.push({ text: `Xato: ${err instanceof Error ? err.message : String(err)}`, color: 'err' });
      }

      appendToTab(tabId, out, cwdRef.value, cmdText);
      setInput('');
    },
    [activeTab, appendToTab, executeSingle, scope, settings.profile.displayName],
  );

  // Run script passed via launchPayload
  useEffect(() => {
    if (!launchPayload?.runScript) return;
    void runCommandLine(`run "${launchPayload.runScript}"`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchPayload?.runScript, launchSeq]);

  const colorMap: Record<NonNullable<TermLine['color']>, string> = {
    default: 'text-slate-100',
    accent: 'text-sky-400',
    ok: 'text-emerald-400',
    warn: 'text-amber-300',
    err: 'text-rose-400',
    muted: 'text-slate-400',
  };

  return (
    <div
      className="h-full flex flex-col bg-[#050a14] text-slate-100 font-mono-data text-xs"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Tab bar */}
      <div className="h-8 bg-[#091224] border-b border-white/10 px-2 flex items-center gap-1 overflow-x-auto shrink-0">
        {tabs.map((t) => (
          <div
            key={t.id}
            onClick={() => setActiveTabId(t.id)}
            className={`h-6 px-2.5 rounded-md flex items-center gap-2 cursor-pointer shrink-0 ${
              t.id === activeTabId ? 'bg-blue-600/30 text-white' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            <span>{t.title}</span>
            {tabs.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = tabs.filter((x) => x.id !== t.id);
                  setTabs(next);
                  if (activeTabId === t.id) setActiveTabId(next[0].id);
                }}
                className="hover:text-rose-400 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const nt = createTab(tabSeq, pcId);
            setTabSeq((n) => n + 1);
            setTabs((prev) => [...prev, nt]);
            setActiveTabId(nt.id);
          }}
          title="Yangi oyna"
          className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 text-slate-300 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Output */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1 leading-relaxed select-text">
        {activeTab.lines.map((line, i) => (
          <div key={i} className={`whitespace-pre-wrap break-words ${colorMap[line.color ?? 'default']}`}>
            {line.text}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Suggestion chip */}
      {suggestion && (
        <div className="px-3 pb-1 flex items-center gap-2 text-[11px] text-slate-400">
          <span>Taklif:</span>
          <button
            type="button"
            onClick={() => setInput(suggestion)}
            className="px-2 py-0.5 rounded bg-blue-600/20 text-sky-300 cursor-pointer"
          >
            {suggestion} (→)
          </button>
        </div>
      )}

      {/* Input */}
      <form
        className="px-3 py-2.5 border-t border-white/10 flex items-center gap-2 bg-[#070d1a]"
        onSubmit={(e) => {
          e.preventDefault();
          void runCommandLine(input);
        }}
      >
        <span className="text-sky-400 shrink-0">
          {activeTab.cwd}$
        </span>
        <input
          ref={inputRef}
          type="text"
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' && suggestion && e.currentTarget.selectionStart === input.length) {
              e.preventDefault();
              setInput(suggestion);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const h = activeTab.history;
              if (h.length === 0) return;
              const nextIdx = activeTab.historyIdx === -1 ? h.length - 1 : Math.max(0, activeTab.historyIdx - 1);
              setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: nextIdx } : t)));
              setInput(h[nextIdx]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const h = activeTab.history;
              if (activeTab.historyIdx === -1) return;
              const nextIdx = activeTab.historyIdx + 1;
              if (nextIdx >= h.length) {
                setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: -1 } : t)));
                setInput('');
              } else {
                setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: nextIdx } : t)));
                setInput(h[nextIdx]);
              }
            }
          }}
          placeholder="help, ls, school schedule, neofetch..."
          className="flex-1 bg-transparent text-white focus:outline-none select-text"
        />
      </form>
    </div>
  );
}
