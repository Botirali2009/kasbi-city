import { useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Moon, Power, Search, Sun } from 'lucide-react';
import AppIcon, { InfiosLogoMark } from '../components/AppIcon';
import { searchApps } from '../core/appRegistry';
import type { AppId, InfiosProfile, ThemeMode } from '../core/types';

interface StartMenuProps {
  theme: ThemeMode;
  profile: InfiosProfile;
  pcLabel: string;
  initialQuery?: string;
  onLaunch: (appId: AppId) => void;
  onToggleTheme: () => void;
  onStandUp: () => void;
  onShutdown: () => void;
  onClose: () => void;
}

export default function StartMenu({
  theme,
  profile,
  pcLabel,
  initialQuery = '',
  onLaunch,
  onToggleTheme,
  onStandUp,
  onShutdown,
  onClose,
}: StartMenuProps) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => searchApps(query), [query]);

  return (
    <div
      className={`fixed bottom-16 left-1/2 -translate-x-1/2 z-[90] w-[min(640px,calc(100vw-24px))] rounded-2xl border backdrop-blur-2xl overflow-hidden shadow-2xl ${
        isDark
          ? 'bg-[#091224]/92 border-white/15 text-slate-100'
          : 'bg-white/94 border-slate-300/80 text-slate-900'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header & Search */}
      <div className={`p-4 pb-3 border-b ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <InfiosLogoMark className="w-6 h-6" />
            <span className="text-sm font-bold tracking-tight">INFIOS</span>
            <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              · {pcLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/8 hover:bg-white/14 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Yorug‘' : 'Qorong‘i'}</span>
          </button>
        </div>
        <div
          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${
            isDark
              ? 'bg-[#060c19] border-white/12 focus-within:border-blue-400'
              : 'bg-slate-50 border-slate-300 focus-within:border-blue-500'
          }`}
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Dasturlarni qidirish..."
            className="w-full bg-transparent text-sm focus:outline-none select-text"
          />
        </div>
      </div>

      {/* App Grid */}
      <div className="p-4 max-h-[min(410px,54vh)] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className={`py-10 text-center text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            “{query}” bo‘yicha dastur topilmadi.
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filtered.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => {
                  onLaunch(app.id);
                  onClose();
                }}
                className={`group flex flex-col items-center gap-2 p-3 rounded-xl text-center transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                }`}
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-md transition-transform duration-150 group-hover:scale-105"
                  style={{ backgroundColor: app.accent }}
                >
                  <AppIcon id={app.id} className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium leading-tight">{app.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        className={`px-4 py-2.5 flex items-center justify-between gap-2 border-t ${
          isDark ? 'bg-[#060c19]/80 border-white/10' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onLaunch('settings');
            onClose();
          }}
          className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
            isDark ? 'hover:bg-white/10' : 'hover:bg-slate-200/70'
          }`}
        >
          <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">
            {profile.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="text-left leading-tight">
            <div className="text-xs font-semibold">{profile.displayName}</div>
            <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {profile.role}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onStandUp}
            title="Stoldan turish (Tab)"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-200' : 'hover:bg-slate-200 text-slate-700'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Turish</span>
          </button>
          <button
            type="button"
            onClick={onShutdown}
            title="Kompyuterni o‘chirish"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">O‘chirish</span>
          </button>
        </div>
      </div>
    </div>
  );
}
