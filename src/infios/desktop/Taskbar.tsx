import { Bell, Moon, Search, Sun, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import AppIcon, { InfiosLogoMark } from '../components/AppIcon';
import { APP_MAP } from '../core/appRegistry';
import type { ThemeMode, WindowState } from '../core/types';

interface TaskbarProps {
  theme: ThemeMode;
  windows: WindowState[];
  activeWindowId: string | null;
  startOpen: boolean;
  notifOpen: boolean;
  volumeOpen: boolean;
  unreadCount: number;
  volume: number;
  muted: boolean;
  online: boolean;
  clockText: string;
  onToggleStart: () => void;
  onOpenSearch: () => void;
  onWindowButtonClick: (win: WindowState) => void;
  onToggleNotifications: () => void;
  onToggleVolume: () => void;
  onSetVolume: (v: number) => void;
  onToggleMute: () => void;
  onToggleTheme: () => void;
}

export default function Taskbar({
  theme,
  windows,
  activeWindowId,
  startOpen,
  notifOpen,
  volumeOpen,
  unreadCount,
  volume,
  muted,
  online,
  clockText,
  onToggleStart,
  onOpenSearch,
  onWindowButtonClick,
  onToggleNotifications,
  onToggleVolume,
  onSetVolume,
  onToggleMute,
  onToggleTheme,
}: TaskbarProps) {
  const isDark = theme === 'dark';

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 h-14 z-[80] border-t backdrop-blur-2xl px-3 flex items-center justify-between gap-2 select-none ${
        isDark
          ? 'bg-[#071022]/86 border-white/12 text-slate-100'
          : 'bg-white/84 border-slate-300/80 text-slate-900'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Left spacer / offline label */}
      <div className="hidden md:flex items-center gap-2 w-40 text-xs shrink-0">
        {online ? (
          <span className={`flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <Wifi className="w-3.5 h-3.5 text-sky-400" />
            <span>Tarmoq tayyor</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-amber-400">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Oflayn rejim</span>
          </span>
        )}
      </div>

      {/* Centered Dock */}
      <div className="flex items-center justify-center gap-1.5 min-w-0 flex-1 overflow-x-auto">
        <button
          type="button"
          onClick={onToggleStart}
          title="Boshlash menyusi"
          className={`h-10 px-3 rounded-xl flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
            startOpen
              ? 'bg-blue-600/25 ring-1 ring-blue-400/50'
              : isDark
                ? 'hover:bg-white/10'
                : 'hover:bg-slate-200/80'
          }`}
        >
          <InfiosLogoMark className="w-6 h-6" />
          <span className="text-xs font-semibold hidden sm:inline">INFIOS</span>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          title="Qidirish"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200/80 text-slate-600'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        {windows.length > 0 && (
          <div className={`w-px h-6 mx-0.5 shrink-0 ${isDark ? 'bg-white/12' : 'bg-slate-300'}`} />
        )}

        {windows.map((w) => {
          const def = APP_MAP[w.appId];
          const isActive = w.windowId === activeWindowId && !w.minimized;
          return (
            <button
              key={w.windowId}
              type="button"
              onClick={() => onWindowButtonClick(w)}
              title={w.title}
              className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? isDark
                    ? 'bg-white/14'
                    : 'bg-blue-500/15'
                  : isDark
                    ? 'hover:bg-white/10'
                    : 'hover:bg-slate-200/80'
              }`}
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                style={{ backgroundColor: def.accent, opacity: w.minimized ? 0.65 : 1 }}
              >
                <AppIcon id={w.appId} className="w-4 h-4" />
              </div>
              <span
                className={`absolute bottom-0.5 h-0.5 rounded-full transition-all ${
                  isActive
                    ? 'w-4 bg-blue-400'
                    : w.minimized
                      ? 'w-1.5 bg-slate-400'
                      : 'w-2.5 bg-sky-300/70'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* System Tray */}
      <div className="flex items-center justify-end gap-1 shrink-0 relative md:w-40">
        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Yorug‘ mavzu' : 'Qorong‘i mavzu'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200/80 text-slate-700'
          }`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleVolume}
          title="Ovoz"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            volumeOpen
              ? 'bg-blue-600/25 text-blue-400'
              : isDark
                ? 'hover:bg-white/10 text-slate-300'
                : 'hover:bg-slate-200/80 text-slate-700'
          }`}
        >
          {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleNotifications}
          title="Bildirishnomalar"
          className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            notifOpen
              ? 'bg-blue-600/25 text-blue-400'
              : isDark
                ? 'hover:bg-white/10 text-slate-300'
                : 'hover:bg-slate-200/80 text-slate-700'
          }`}
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-blue-500" />
          )}
        </button>

        <div className="pl-2 pr-1 text-right font-mono-data text-xs font-medium leading-none">
          {clockText}
        </div>

        {/* Volume Popover */}
        {volumeOpen && (
          <div
            className={`absolute bottom-14 right-0 w-56 rounded-xl border p-3.5 shadow-2xl backdrop-blur-2xl ${
              isDark
                ? 'bg-[#091224]/95 border-white/15 text-slate-100'
                : 'bg-white/95 border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold">Ovoz balandligi</span>
              <span className="text-xs font-mono-data text-blue-400">
                {muted ? 'O‘chirilgan' : `${volume}%`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                  isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-100 hover:bg-slate-200'
                }`}
              >
                {muted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => onSetVolume(Number(e.target.value))}
                className="flex-1 accent-blue-500 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
