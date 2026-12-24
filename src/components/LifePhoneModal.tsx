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
  MapPin,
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

type PhoneTab = 'wallet' | 'jobs' | 'shop' | 'grades' | 'map';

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
        <div className="grid grid-cols-5 border-b border-white/10 bg-[#0f1723]">
          {(
            [
              { id: 'wallet', label: 'Hamyon', icon: Wallet },
              { id: 'jobs', label: 'Ishlar', icon: Briefcase },
              { id: 'shop', label: 'Maqsad', icon: ShoppingBag },
              { id: 'grades', label: 'Baholar', icon: GraduationCap },
              { id: 'map', label: 'Xarita', icon: MapPin },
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

          {tab === 'map' && (() => {
            // World-to-SVG projection: x in [-118..118], z in [-42..126] -> viewBox 0..240 x 0..176
            const toX = (wx: number) => ((wx + 118) / 236) * 240;
            const toY = (wz: number) => ((wz + 42) / 168) * 176;
            const px = Math.max(6, Math.min(234, toX(life.playerPos.x)));
            const py = Math.max(6, Math.min(170, toY(life.playerPos.z)));
            // Heading arrow matches Three.js camera yaw convention (-sin, -cos)
            const headingDeg = (-life.playerPos.yaw * 180) / Math.PI;
            const tx = life.targetPos ? Math.max(6, Math.min(234, toX(life.targetPos.x))) : null;
            const ty = life.targetPos ? Math.max(6, Math.min(170, toY(life.targetPos.z))) : null;

            return (
              <div className="space-y-2.5">
                <div className="rounded-xl overflow-hidden border border-white/12 bg-[#14201b] relative">
                  <svg
                    viewBox="0 0 240 176"
                    className="w-full h-auto block"
                    role="img"
                    aria-label="Kasbi tumani xaritasi"
                  >
                    {/* Ground */}
                    <rect x="0" y="0" width="240" height="176" fill="#1b2a22" />

                    {/* Roads: main road (z=57), cross-streets (x=±72), south boulevard (z=104) */}
                    <rect x="0" y={toY(52.9)} width="240" height={toY(61.1) - toY(52.9)} fill="#3b424c" />
                    <rect x="0" y={toY(100.1)} width="240" height={toY(107.9) - toY(100.1)} fill="#3b424c" />
                    <rect x={toX(-75.8)} y={toY(61.1)} width={toX(-68.2) - toX(-75.8)} height={toY(107.9) - toY(61.1)} fill="#3b424c" />
                    <rect x={toX(68.2)} y={toY(61.1)} width={toX(75.8) - toX(68.2)} height={toY(107.9) - toY(61.1)} fill="#3b424c" />
                    {/* Subtle road center dashes */}
                    <line x1="0" y1={toY(57)} x2="240" y2={toY(57)} stroke="#cbd5e1" strokeWidth="0.6" strokeDasharray="3 3" opacity="0.55" />
                    <line x1="0" y1={toY(104)} x2="240" y2={toY(104)} stroke="#cbd5e1" strokeWidth="0.6" strokeDasharray="3 3" opacity="0.5" />

                    {/* School Complex (Main + Side Wings) */}
                    <rect x={toX(-39)} y={toY(-12)} width={toX(39) - toX(-39)} height={toY(8.5) - toY(-12)} rx="2" fill="#2c4e7e" stroke="#60a5fa" strokeWidth="0.7" />
                    <rect x={toX(-66)} y={toY(-34)} width={toX(-40) - toX(-66)} height={toY(8.5) - toY(-34)} rx="2" fill="#29456f" stroke="#60a5fa" strokeWidth="0.6" />
                    <rect x={toX(40)} y={toY(-32)} width={toX(66) - toX(40)} height={toY(8.5) - toY(-32)} rx="2" fill="#29456f" stroke="#60a5fa" strokeWidth="0.6" />
                    <text x={toX(0)} y={toY(-1)} textAnchor="middle" fill="#e0f2fe" fontSize="6.5" fontWeight="700">
                      KASBI MAKTABI
                    </text>

                    {/* Kasbi Bog'i Mini-Park + Fountain */}
                    <rect x={toX(-28)} y={toY(65.2)} width={toX(28) - toX(-28)} height={toY(97.2) - toY(65.2)} rx="3" fill="#2f663d" stroke="#4ade80" strokeWidth="0.6" opacity="0.92" />
                    <circle cx={toX(0)} cy={toY(81.5)} r="4.5" fill="#38bdf8" opacity="0.85" />
                    <text x={toX(0)} y={toY(93.8)} textAnchor="middle" fill="#dcfce7" fontSize="5.2" fontWeight="700">
                      Kasbi bog‘i
                    </text>

                    {/* Brand-Free Shops */}
                    <rect x={toX(-57)} y={toY(67)} width={toX(-33.5) - toX(-57)} height={toY(76) - toY(67)} rx="1.5" fill="#b45309" opacity="0.9" />
                    <rect x={toX(33.5)} y={toY(67)} width={toX(57) - toX(33.5)} height={toY(76) - toY(67)} rx="1.5" fill="#0e7490" opacity="0.9" />
                    <text x={toX(-45.2)} y={toY(72.5)} textAnchor="middle" fill="#fff" fontSize="4.6" fontWeight="700">
                      Non / Oziq
                    </text>
                    <text x={toX(45.2)} y={toY(72.5)} textAnchor="middle" fill="#fff" fontSize="4.6" fontWeight="700">
                      Dori / Kitob
                    </text>

                    {/* Residential Mahalla Blocks */}
                    <rect x={toX(-56)} y={toY(83.2)} width={toX(-35) - toX(-56)} height={toY(93.8) - toY(83.2)} rx="1.5" fill="#52525b" />
                    <rect x={toX(35)} y={toY(83.2)} width={toX(56) - toX(35)} height={toY(93.8) - toY(83.2)} rx="1.5" fill="#52525b" />
                    <rect x={toX(-102)} y={toY(70)} width={toX(-82) - toX(-102)} height={toY(96) - toY(70)} rx="1.5" fill="#52525b" />
                    <rect x={toX(82)} y={toY(70)} width={toX(102) - toX(82)} height={toY(96) - toY(70)} rx="1.5" fill="#52525b" />

                    {/* Active Job / Task Target Waypoint */}
                    {tx !== null && ty !== null && (
                      <g transform={`translate(${tx}, ${ty})`}>
                        <circle r="5.5" fill="#f59e0b" opacity="0.28" />
                        <circle r="2.8" fill="#fbbf24" stroke="#fff" strokeWidth="0.9" />
                      </g>
                    )}

                    {/* Live Player Arrow */}
                    <g transform={`translate(${px}, ${py}) rotate(${headingDeg})`}>
                      <polygon points="0,-5 3.6,4 0,1.8 -3.6,4" fill="#38bdf8" stroke="#082f49" strokeWidth="0.8" />
                    </g>
                  </svg>
                </div>

                {/* Compact Legend & Position */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-300">
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2c4e7e] border border-sky-400 shrink-0" />
                    <span>Maktab</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2f663d] border border-emerald-400 shrink-0" />
                    <span>Kasbi bog‘i</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-700 shrink-0" />
                    <span>Do‘konlar</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shrink-0" />
                    <span>Sizning o‘rningiz</span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-white/5 border border-white/8 px-2.5 py-1.5 text-[10px] text-slate-300 font-mono-data">
                  <span>
                    X: {Math.round(life.playerPos.x)}m · Z: {Math.round(life.playerPos.z)}m
                  </span>
                  {life.distanceToTarget !== null ? (
                    <span className="text-amber-300 font-semibold">
                      Nishon: {life.distanceToTarget}m
                    </span>
                  ) : (
                    <span className="text-slate-400">Nishon yo‘q</span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
