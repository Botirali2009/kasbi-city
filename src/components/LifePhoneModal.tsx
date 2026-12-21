import { useState } from 'react';
import {
  Award,
  Backpack,
  Bike,
  BookOpen,
  Briefcase,
  Check,
  Footprints,
  GraduationCap,
  Home,
  Lock,
  Monitor,
  Package,
  ShoppingBag,
  Smartphone,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { formatSom, SHOP_ITEMS, type ShopItemId } from '../sim/economy';
import { computeJobReward, JOB_DEFS, type JobId } from '../sim/jobs';
import type { LifeHudSnapshot } from '../types/scene';

type PhoneTab = 'wallet' | 'jobs' | 'shop' | 'grades';

interface LifePhoneModalProps {
  life: LifeHudSnapshot;
  clockFormatted: string;
  dayIndex: number;
  energy: number;
  onClose: () => void;
  onStartJob: (id: JobId) => void;
  onCancelJob: () => void;
  onBuyItem: (id: ShopItemId) => void;
  onOpenQuiz: () => void;
}

function renderShopIcon(icon: (typeof SHOP_ITEMS)[number]['icon']) {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'backpack':
      return <Backpack className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'footprints':
      return <Footprints className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'smartphone':
      return <Smartphone className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'bike':
      return <Bike className={`${cls} text-cyan-300`} aria-hidden="true" />;
    default:
      return <Home className={`${cls} text-indigo-300`} aria-hidden="true" />;
  }
}

function renderJobIcon(icon: (typeof JOB_DEFS)[number]['icon']) {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'package':
      return <Package className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'trash':
      return <Trash2 className={`${cls} text-emerald-300`} aria-hidden="true" />;
    default:
      return <Monitor className={`${cls} text-violet-300`} aria-hidden="true" />;
  }
}

export function LifePhoneModal({
  life,
  clockFormatted,
  dayIndex,
  energy,
  onClose,
  onStartJob,
  onCancelJob,
  onBuyItem,
  onOpenQuiz,
}: LifePhoneModalProps) {
  const [tab, setTab] = useState<PhoneTab>('wallet');
  const ownedSet = new Set<ShopItemId>(life.ownedItems);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-end p-4 sm:p-6 pointer-events-none">
      <div
        role="dialog"
        aria-label="Telefon va maqsadlar"
        className="pointer-events-auto w-full max-w-[330px] rounded-2xl bg-[#0d141f]/95 border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        {/* Top Phone Status Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-[#111b2a]">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-mono-data font-semibold text-white">{clockFormatted}</span>
            <span className="text-slate-500">·</span>
            <span>{life.weekday}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Balance Header */}
        <div className="px-4 py-3 bg-gradient-to-br from-[#162742] to-[#0f1826] border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                Hamyon · {dayIndex}-kun
              </div>
              <div className="text-xl font-bold font-mono-data text-white tracking-tight mt-0.5">
                {formatSom(life.balance)} <span className="text-xs font-medium text-slate-300">so‘m</span>
              </div>
            </div>
            <div className="text-right space-y-0.5">
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{life.gpa.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-end gap-1 text-[11px] text-amber-300">
                <Award className="w-3 h-3" aria-hidden="true" />
                <span>Obro‘ {life.reputation}</span>
              </div>
            </div>
          </div>

          {life.activeJob && (
            <div className="mt-2.5 rounded-xl bg-sky-500/12 border border-sky-400/30 px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-sky-200 truncate">
                  {life.activeJob.title} ({life.activeJob.stepIndex + 1}/{life.activeJob.totalSteps})
                </div>
                <div className="text-[11px] text-slate-300 truncate">{life.activeJob.stepText}</div>
              </div>
              <button
                type="button"
                onClick={onCancelJob}
                className="shrink-0 rounded-lg bg-white/10 hover:bg-rose-500/25 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:text-rose-200 transition-colors cursor-pointer"
              >
                Bekor
              </button>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 bg-[#0f1723]">
          {(
            [
              { id: 'wallet', label: 'Hamyon', icon: Wallet },
              { id: 'jobs', label: 'Ishlar', icon: Briefcase },
              { id: 'shop', label: 'Maqsad', icon: ShoppingBag },
              { id: 'grades', label: 'Baholar', icon: GraduationCap },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-sky-300 border-b-2 border-sky-400 bg-sky-500/10'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {tab === 'wallet' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white/5 border border-white/8 p-2.5">
                  <div className="flex items-center gap-1 text-[10px] text-emerald-300 font-semibold">
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                    Bugun topildi
                  </div>
                  <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                    +{formatSom(life.earnedToday)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/8 p-2.5">
                  <div className="flex items-center gap-1 text-[10px] text-amber-300 font-semibold">
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                    Bugun sarflandi
                  </div>
                  <div className="font-mono-data text-sm font-bold text-white mt-0.5">
                    -{formatSom(life.spentToday)}
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">
                  Oxirgi amallar
                </div>
                {life.transactions.length === 0 ? (
                  <div className="rounded-xl bg-white/5 border border-white/8 px-3 py-4 text-center text-xs text-slate-400">
                    Hali kirim yoki xarajat yo‘q
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {life.transactions.slice(0, 12).map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-100 truncate">{tx.reason}</div>
                          <div className="text-[10px] text-slate-400 font-mono-data">
                            {tx.day}-kun · {tx.time}
                          </div>
                        </div>
                        <span
                          className={`font-mono-data font-semibold shrink-0 ${
                            tx.amount >= 0 ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {tx.amount >= 0 ? '+' : ''}
                          {formatSom(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'jobs' && (
            <>
              {energy < 20 && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-400/30 px-3 py-2 text-[11px] text-amber-200">
                  Charchoq baland — yengil ishlarni bajarish yoki kutubxonada dam olish tavsiya etiladi.
                </div>
              )}
              {JOB_DEFS.map((job) => {
                const lvl = life.jobLevels[job.id] ?? 1;
                const pay = computeJobReward(job, lvl, life.gpa);
                const locked = life.gpa < job.minGpa;
                const isActive = life.activeJob?.id === job.id;
                return (
                  <div
                    key={job.id}
                    className={`rounded-xl border p-2.5 space-y-2 ${
                      isActive
                        ? 'bg-sky-500/12 border-sky-400/45'
                        : locked
                          ? 'bg-white/[0.03] border-white/8 opacity-65'
                          : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <div className="mt-0.5">{renderJobIcon(job.icon)}</div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{job.title}</div>
                          <div className="text-[11px] text-slate-400 leading-snug">{job.desc}</div>
                        </div>
                      </div>
                      <span className="font-mono-data text-xs font-bold text-emerald-300 shrink-0">
                        +{formatSom(pay)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400">
                        {locked
                          ? `GPA ${job.minGpa.toFixed(1)}+ kerak`
                          : `Daraja ${lvl}/5`}
                      </span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          Yopiq
                        </span>
                      ) : isActive ? (
                        <button
                          type="button"
                          onClick={onCancelJob}
                          className="rounded-lg bg-rose-500/20 hover:bg-rose-500/30 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer"
                        >
                          To‘xtatish
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onStartJob(job.id)}
                          className="rounded-lg bg-[#1f53bd] hover:bg-[#2963d8] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Boshlash
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'shop' && (
            <>
              {SHOP_ITEMS.map((item) => {
                const owned = ownedSet.has(item.id);
                const canAfford = life.balance >= item.price;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2.5 ${
                      owned
                        ? 'bg-emerald-500/10 border-emerald-400/35'
                        : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white/8 inline-flex items-center justify-center shrink-0">
                        {renderShopIcon(item.icon)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-400 leading-snug">{item.desc}</div>
                      </div>
                    </div>
                    {owned ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-200 shrink-0">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Bor
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyItem(item.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-mono-data font-semibold shrink-0 transition-colors ${
                          canAfford
                            ? 'bg-sky-500/85 hover:bg-sky-400 text-[#071320] cursor-pointer'
                            : 'bg-white/8 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {formatSom(item.price)}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {tab === 'grades' && (
            <>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Ertalabki yordam
                  </div>
                  <div className="text-xs text-slate-200 mt-0.5">
                    Cho‘ntak puli: <span className="font-mono-data font-semibold">{formatSom(life.morningAllowance)}</span>
                  </div>
                  <div className="text-xs text-emerald-300">
                    Stipendiya: <span className="font-mono-data font-semibold">+{formatSom(life.morningStipend)}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400">O‘rtacha</div>
                  <div className="text-xl font-bold font-mono-data text-white">{life.gpa.toFixed(2)}</div>
                </div>
              </div>

              {life.activeLessonName && (
                <button
                  type="button"
                  disabled={!life.canTakeQuiz}
                  onClick={onOpenQuiz}
                  className={`w-full rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors ${
                    life.canTakeQuiz
                      ? 'bg-[#1f53bd] hover:bg-[#2963d8] text-white cursor-pointer'
                      : 'bg-white/8 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span className="truncate">{life.activeLessonName}</span>
                  <span className="shrink-0 ml-2">
                    {life.canTakeQuiz ? 'Test (baho)' : 'Topshirilgan'}
                  </span>
                </button>
              )}

              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  So‘nggi baholar
                </div>
                {life.grades.slice(0, 10).map((g, idx) => (
                  <div
                    key={`${g.day}-${g.subject}-${idx}`}
                    className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-100 truncate">{g.subject}</div>
                      <div className="text-[10px] text-slate-400">{g.day}-kun</div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-md font-mono-data font-bold inline-flex items-center justify-center shrink-0 ${
                        g.score === 5
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : g.score === 4
                            ? 'bg-sky-500/25 text-sky-200'
                            : g.score === 3
                              ? 'bg-amber-500/25 text-amber-200'
                              : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      {g.score}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
