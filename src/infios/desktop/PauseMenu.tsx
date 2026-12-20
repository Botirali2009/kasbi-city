import { LogOut, Minimize2, Play, Power, RotateCcw, Settings } from 'lucide-react';
import { InfiosLogoMark } from '../components/AppIcon';
import type { ThemeMode } from '../core/types';

interface PauseMenuProps {
  theme: ThemeMode;
  pcLabel: string;
  onResume: () => void;
  onShowDesktop: () => void;
  onOpenSettings: () => void;
  onReboot: () => void;
  onStandUp: () => void;
  onShutdown: () => void;
}

export default function PauseMenu({
  theme,
  pcLabel,
  onResume,
  onShowDesktop,
  onOpenSettings,
  onReboot,
  onStandUp,
  onShutdown,
}: PauseMenuProps) {
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
      onPointerDown={(e) => {
        e.stopPropagation();
        onResume();
      }}
    >
      <div
        className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl ${
          isDark
            ? 'bg-[#0a1328]/95 border-white/15 text-slate-100'
            : 'bg-white/95 border-slate-300 text-slate-900'
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <InfiosLogoMark className="w-9 h-9" />
          <div>
            <h2 className="text-lg font-bold leading-tight">INFIOS pauza menyusi</h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {pcLabel}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Davom etish (Esc)</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onShowDesktop}
              className={`h-10 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Ish stoli</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className={`h-10 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Sozlamalar</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onReboot}
            className={`w-full h-10 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tizimni qayta yuklash</span>
          </button>

          <div className={`border-t my-2 pt-2 space-y-2 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={onStandUp}
              className={`w-full h-10 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isDark ? 'bg-white/8 hover:bg-white/14 text-sky-300' : 'bg-sky-50 hover:bg-sky-100 text-sky-700'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Stoldan turish (Tab)</span>
            </button>

            <button
              type="button"
              onClick={onShutdown}
              className="w-full h-10 px-4 rounded-xl bg-rose-600/15 hover:bg-rose-600 text-rose-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Kompyuterni o‘chirish</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
