import { Briefcase, GraduationCap, Moon, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
import { formatSom } from '../sim/economy';
import type { LifeHudSnapshot } from '../types/scene';

interface DaySummaryModalProps {
  dayIndex: number;
  life: LifeHudSnapshot;
  onConfirmSleep: () => void;
  onCancel: () => void;
}

export function DaySummaryModal({
  dayIndex,
  life,
  onConfirmSleep,
  onCancel,
}: DaySummaryModalProps) {
  const nextIncome = life.morningAllowance + life.morningStipend;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-label="Kun yakuni"
        className="w-full max-w-sm rounded-2xl bg-[#101822]/96 border border-white/15 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-indigo-300" aria-hidden="true" />
            <span className="text-sm font-semibold text-white">
              {dayIndex}-kun yakuni · {life.weekday}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Bekor qilish"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-emerald-300 font-semibold">
                <TrendingUp className="w-3 h-3" aria-hidden="true" />
                Topilgan pul
              </div>
              <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                +{formatSom(life.earnedToday)}
              </div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-amber-300 font-semibold">
                <TrendingDown className="w-3 h-3" aria-hidden="true" />
                Sarflangan
              </div>
              <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                -{formatSom(life.spentToday)}
              </div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-sky-300 font-semibold">
                <Briefcase className="w-3 h-3" aria-hidden="true" />
                Bajarilgan ishlar
              </div>
              <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                {life.jobsDoneToday} ta
              </div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-indigo-300 font-semibold">
                <GraduationCap className="w-3 h-3" aria-hidden="true" />
                O‘rtacha baho
              </div>
              <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                {life.gpa.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-emerald-100">
              <Wallet className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Ertaga 07:00 da qo‘shiladi</span>
            </div>
            <span className="font-mono-data text-sm font-bold text-emerald-300">
              +{formatSom(nextIncome)}
            </span>
          </div>

          <button
            type="button"
            onClick={onConfirmSleep}
            className="w-full rounded-xl bg-[#1f53bd] hover:bg-[#2963d8] py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Uxlash va yangi kunni boshlash (07:00)
          </button>
        </div>
      </div>
    </div>
  );
}
