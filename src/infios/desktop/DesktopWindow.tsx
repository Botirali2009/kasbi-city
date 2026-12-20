import { useRef, type ReactNode } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import AppIcon from '../components/AppIcon';
import { APP_MAP } from '../core/appRegistry';
import type { ThemeMode, WindowState } from '../core/types';
import { TASKBAR_HEIGHT } from '../core/windowManager';

interface DesktopWindowProps {
  win: WindowState;
  active: boolean;
  theme: ThemeMode;
  onFocus: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onClose: (id: string) => void;
  onUpdateRect: (id: string, x: number, y: number, w: number, h: number) => void;
  children: ReactNode;
}

type ResizeDir = 'e' | 's' | 'w' | 'n' | 'se' | 'sw' | 'ne' | 'nw';

export default function DesktopWindow({
  win,
  active,
  theme,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  onUpdateRect,
  children,
}: DesktopWindowProps) {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const def = APP_MAP[win.appId];
  const isDark = theme === 'dark';

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || win.maximized) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    onFocus(win.windowId);
    const startX = e.clientX;
    const startY = e.clientY;
    dragRef.current = { startX, startY, x: win.x, y: win.y, w: win.width, h: win.height };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      onUpdateRect(win.windowId, d.x + (ev.clientX - d.startX), d.y + (ev.clientY - d.startY), d.w, d.h);
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (dir: ResizeDir) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || win.maximized) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus(win.windowId);
    const startX = e.clientX;
    const startY = e.clientY;
    const base = { x: win.x, y: win.y, w: win.width, h: win.height };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let { x, y, w, h } = base;
      if (dir.includes('e')) w = base.w + dx;
      if (dir.includes('s')) h = base.h + dy;
      if (dir.includes('w')) {
        const nextW = Math.max(def.minWidth, base.w - dx);
        x = base.x + (base.w - nextW);
        w = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(def.minHeight, base.h - dy);
        y = base.y + (base.h - nextH);
        h = nextH;
      }
      onUpdateRect(win.windowId, x, y, w, h);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (win.minimized) return null;

  const style: React.CSSProperties = win.maximized
    ? {
        left: 0,
        top: 0,
        width: '100%',
        height: `calc(100% - ${TASKBAR_HEIGHT}px)`,
        zIndex: win.zIndex,
        borderRadius: 0,
      }
    : {
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  const shellClass = isDark
    ? active
      ? 'bg-[#0b1326]/95 border-blue-400/35 text-slate-100 shadow-[0_24px_70px_rgba(2,6,23,0.7)]'
      : 'bg-[#0b1326]/86 border-white/12 text-slate-200 shadow-[0_14px_40px_rgba(2,6,23,0.45)]'
    : active
      ? 'bg-white/95 border-blue-500/35 text-slate-900 shadow-[0_20px_55px_rgba(15,23,42,0.22)]'
      : 'bg-white/88 border-slate-300/80 text-slate-700 shadow-[0_10px_30px_rgba(15,23,42,0.12)]';

  const headerClass = isDark
    ? 'bg-[#0f1a33]/92 border-b border-white/10'
    : 'bg-slate-100/92 border-b border-slate-200';

  return (
    <div
      className={`fixed flex flex-col border backdrop-blur-xl overflow-hidden transition-shadow duration-150 ${
        win.maximized ? '' : 'rounded-xl'
      } ${shellClass}`}
      style={style}
      onPointerDown={() => {
        if (!active) onFocus(win.windowId);
      }}
    >
      {/* Titlebar */}
      <div
        className={`h-10 shrink-0 px-3 flex items-center justify-between gap-2 select-none ${headerClass} ${
          win.maximized ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
        onPointerDown={startDrag}
        onDoubleClick={() => onToggleMaximize(win.windowId)}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: def.accent }}
          >
            <AppIcon id={win.appId} className="w-3.5 h-3.5" />
          </div>
          <span className="text-[13px] font-semibold truncate">{win.title}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onMinimize(win.windowId)}
            title="Yig‘ish"
            className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200 text-slate-600'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleMaximize(win.windowId)}
            title={win.maximized ? 'Tiklash' : 'Kattalashtirish'}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200 text-slate-600'
            }`}
          >
            {win.maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onClose(win.windowId)}
            title="Yopish"
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* App Content */}
      <div className="flex-1 min-h-0 overflow-hidden relative">{children}</div>

      {/* Resize Handles */}
      {!win.maximized && (
        <>
          <div onPointerDown={startResize('e')} className="absolute right-0 top-2 bottom-2 w-1.5 cursor-ew-resize" />
          <div onPointerDown={startResize('w')} className="absolute left-0 top-2 bottom-2 w-1.5 cursor-ew-resize" />
          <div onPointerDown={startResize('s')} className="absolute left-2 right-2 bottom-0 h-1.5 cursor-ns-resize" />
          <div onPointerDown={startResize('n')} className="absolute left-2 right-2 top-0 h-1 cursor-ns-resize" />
          <div onPointerDown={startResize('se')} className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize" />
          <div onPointerDown={startResize('sw')} className="absolute left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize" />
          <div onPointerDown={startResize('ne')} className="absolute right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize" />
          <div onPointerDown={startResize('nw')} className="absolute left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize" />
        </>
      )}
    </div>
  );
}
