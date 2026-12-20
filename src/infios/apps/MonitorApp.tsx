import { useEffect, useState } from 'react';
import { Cpu, Gauge, HardDrive, MemoryStick } from 'lucide-react';
import type { ThemeMode } from '../core/types';
import { formatBytes, getScopeStorageBytes, pcScope } from '../storage/vfs';

interface MonitorAppProps {
  pcId: string;
  theme: ThemeMode;
  active: boolean;
}

export default function MonitorApp({ pcId, theme, active }: MonitorAppProps) {
  const [cpuSeries, setCpuSeries] = useState<number[]>(() => [22, 26, 24, 29, 25, 28, 30, 26, 24, 27, 29, 25]);
  const [ramPct, setRamPct] = useState(34);
  const [fps, setFps] = useState(60);
  const [vfsBytes, setVfsBytes] = useState(0);
  const isDark = theme === 'dark';

  useEffect(() => {
    void getScopeStorageBytes(pcScope(pcId)).then((r) => setVfsBytes(r.bytes));
  }, [pcId]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      setCpuSeries((prev) => {
        const last = prev[prev.length - 1] ?? 25;
        const next = Math.max(8, Math.min(82, Math.round(last + (Math.random() - 0.48) * 14)));
        return [...prev.slice(1), next];
      });
      setRamPct((p) => Math.max(24, Math.min(68, p + Math.round((Math.random() - 0.5) * 3))));
      setFps(56 + Math.round(Math.random() * 4));
    }, 1100);
    return () => window.clearInterval(id);
  }, [active]);

  const cpuNow = cpuSeries[cpuSeries.length - 1] ?? 25;
  const maxW = 360;
  const maxH = 88;
  const points = cpuSeries
    .map((val, idx) => {
      const x = (idx / Math.max(1, cpuSeries.length - 1)) * maxW;
      const y = maxH - (val / 100) * maxH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5 text-xs">
      <div className={`px-3.5 py-2.5 rounded-xl border text-[11px] ${isDark ? 'bg-blue-500/10 border-blue-400/25 text-sky-200' : 'bg-blue-50 border-blue-200 text-blue-900'}`}>
        Simulyatsiya qilingan ko‘rsatkichlar: CPU, RAM va FPS qiymatlari o‘quv/namoyish maqsadida hosil qilinadi.
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'CPU yuki', val: `${cpuNow}%`, icon: Cpu },
          { label: 'RAM (16 GB)', val: `${ramPct}%`, icon: MemoryStick },
          { label: 'FPS (virtual)', val: `${fps}`, icon: Gauge },
          { label: 'VFS xotira', val: formatBytes(vfsBytes), icon: HardDrive },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`p-3.5 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}
            >
              <div className="flex items-center justify-between opacity-70 mb-2">
                <span>{card.label}</span>
                <Icon className="w-4 h-4 text-blue-400" />
              </div>
              <div className="text-xl font-bold font-mono-data">{card.val}</div>
            </div>
          );
        })}
      </div>

      {/* CPU Chart */}
      <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div className="flex items-center justify-between mb-3">
          <span className="font-semibold">CPU dinamikasi (simulyatsiya)</span>
          <span className="font-mono-data text-blue-400 font-semibold">{cpuNow}%</span>
        </div>
        <svg viewBox={`0 0 ${maxW} ${maxH}`} className="w-full h-32 overflow-visible">
          <polyline
            fill="none"
            stroke="#3b82f6"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points}
          />
          <polygon
            fill="rgba(59,130,246,0.16)"
            points={`0,${maxH} ${points} ${maxW},${maxH}`}
          />
        </svg>
      </div>
    </div>
  );
}
