import { useEffect, useRef, useState } from 'react';
import { InfiosLogoMark } from '../components/AppIcon';

interface BootScreenProps {
  pcLabel: string;
  onComplete: () => void;
}

export default function BootScreen({ pcLabel, onComplete }: BootScreenProps) {
  const [progress, setProgress] = useState(8);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;

  useEffect(() => {
    const start = performance.now();
    const duration = 1050;
    let raf = 0;
    let timeoutId = 0;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const p = Math.min(1, (now - start) / duration);
      setProgress(Math.round(8 + p * 92));
      if (p < 1) {
        raf = window.requestAnimationFrame(tick);
      } else {
        timeoutId = window.setTimeout(() => {
          if (!cancelled) doneRef.current();
        }, 120);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#050b18] text-slate-100 select-none"
      onClick={onComplete}
    >
      <div className="flex flex-col items-center gap-6 px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#0d1c3d] border border-blue-400/30 flex items-center justify-center shadow-[0_0_50px_rgba(37,99,235,0.35)]">
          <InfiosLogoMark className="w-11 h-11" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">INFIOS</h1>
          <p className="text-sm text-slate-400 mt-1.5">{pcLabel} tayyorlanmoqda</p>
        </div>
        <div className="w-64 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-[width] duration-75 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >
          O‘tkazib yuborish
        </button>
      </div>
    </div>
  );
}
