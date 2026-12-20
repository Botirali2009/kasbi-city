import AppIcon from '../components/AppIcon';
import { APP_MAP } from '../core/appRegistry';
import type { ThemeMode, WindowState } from '../core/types';

interface AltTabSwitcherProps {
  theme: ThemeMode;
  windows: WindowState[];
  selectedIndex: number;
  onSelect: (windowId: string) => void;
}

export default function AltTabSwitcher({
  theme,
  windows,
  selectedIndex,
  onSelect,
}: AltTabSwitcherProps) {
  if (windows.length === 0) return null;
  const isDark = theme === 'dark';

  return (
    <div className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/35 backdrop-blur-sm pointer-events-none">
      <div
        className={`pointer-events-auto flex items-center gap-2.5 p-4 rounded-2xl border shadow-2xl max-w-[90vw] overflow-x-auto ${
          isDark
            ? 'bg-[#091224]/92 border-white/15 text-slate-100'
            : 'bg-white/95 border-slate-300 text-slate-900'
        }`}
      >
        {windows.map((w, idx) => {
          const def = APP_MAP[w.appId];
          const selected = idx === selectedIndex;
          return (
            <button
              key={w.windowId}
              type="button"
              onClick={() => onSelect(w.windowId)}
              className={`w-28 p-3 rounded-xl flex flex-col items-center gap-2 transition-colors cursor-pointer shrink-0 ${
                selected
                  ? 'bg-blue-600/25 ring-2 ring-blue-400'
                  : isDark
                    ? 'hover:bg-white/10'
                    : 'hover:bg-slate-100'
              }`}
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: def.accent }}
              >
                <AppIcon id={w.appId} className="w-5 h-5" />
              </div>
              <span className="text-xs font-medium truncate w-full text-center">{w.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
