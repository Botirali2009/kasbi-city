import { useMemo, useState } from 'react';
import { MapPin, Navigation, Search } from 'lucide-react';
import type { Spot } from '../../types/scene';
import { getCityLocations } from '../core/gameBridge';
import type { ThemeMode } from '../core/types';

interface CityMapAppProps {
  theme: ThemeMode;
  onTeleport: (spot: Spot) => void;
}

export default function CityMapApp({ theme, onTeleport }: CityMapAppProps) {
  const spots = useMemo(() => getCityLocations(), []);
  const [group, setGroup] = useState<'all' | Spot['group']>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Spot | null>(spots[0] ?? null);
  const isDark = theme === 'dark';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return spots.filter((s) => {
      if (group !== 'all' && s.group !== group) return false;
      if (!q) return true;
      return s.label.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
    });
  }, [spots, group, query]);

  // Project 3D (x, z) coordinates onto SVG viewbox
  const mapX = (x: number) => 200 + (x / 90) * 170;
  const mapY = (z: number) => 170 + (z / 95) * 145;

  return (
    <div className="h-full flex flex-col sm:flex-row text-xs overflow-hidden">
      {/* Left list */}
      <aside className={`w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r flex flex-col max-h-[45%] sm:max-h-full ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div className="p-2.5 space-y-2 border-b border-white/10">
          <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border ${isDark ? 'bg-[#050b18] border-white/12' : 'bg-white border-slate-300'}`}>
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Manzil qidirish..."
              className="w-full bg-transparent focus:outline-none select-text"
            />
          </div>
          <div className="flex gap-1">
            {([
              ['all', 'Barchasi'],
              ['tashqi', 'Tashqi'],
              ['asosiy', 'Asosiy'],
              ['bloklar', 'Bloklar'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setGroup(id)}
                className={`flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                  group === id ? 'bg-blue-600 text-white' : isDark ? 'bg-white/6 hover:bg-white/12' : 'bg-slate-200 hover:bg-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s)}
              className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 cursor-pointer transition-colors ${
                selected?.id === s.id
                  ? 'bg-blue-600/20 text-blue-400 font-semibold'
                  : isDark
                    ? 'hover:bg-white/8'
                    : 'hover:bg-slate-200/70'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{s.label}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Right Interactive Map */}
      <div className="flex-1 min-w-0 flex flex-col p-4 gap-3 overflow-hidden">
        <div className={`flex-1 rounded-2xl border relative overflow-hidden ${isDark ? 'bg-[#050b18] border-white/10' : 'bg-slate-100 border-slate-200'}`}>
          <svg viewBox="0 0 400 320" className="w-full h-full">
            {/* Simplified architectural footprints */}
            <rect x="135" y="160" width="130" height="32" rx="4" fill={isDark ? '#102247' : '#bfdbfe'} opacity="0.7" />
            <rect x="75" y="120" width="48" height="75" rx="4" fill={isDark ? '#102247' : '#bfdbfe'} opacity="0.55" />
            <rect x="278" y="125" width="48" height="70" rx="4" fill={isDark ? '#102247' : '#bfdbfe'} opacity="0.55" />
            <rect x="295" y="55" width="60" height="55" rx="4" fill={isDark ? '#0b3a2f' : '#bbf7d0'} opacity="0.55" />

            {filtered.map((s) => {
              const cx = mapX(s.x);
              const cy = mapY(s.z);
              const isSel = selected?.id === s.id;
              return (
                <g key={s.id} className="cursor-pointer" onClick={() => setSelected(s)}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel ? 7 : 4.5}
                    fill={isSel ? '#3b82f6' : isDark ? '#7dd3fc' : '#0284c7'}
                    stroke={isSel ? '#ffffff' : 'none'}
                    strokeWidth={isSel ? 2 : 0}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {selected && (
          <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${isDark ? 'bg-[#091224] border-white/10' : 'bg-white border-slate-200'}`}>
            <div>
              <div className="font-semibold text-sm">{selected.label}</div>
              <div className="opacity-60 font-mono-data text-[11px]">
                x={selected.x.toFixed(1)} · y={selected.y.toFixed(1)} · z={selected.z.toFixed(1)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTeleport(selected)}
              className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Shu yerga borish</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
