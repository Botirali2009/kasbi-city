import { useEffect, useRef, useState } from 'react';
import { SPOTS } from '../engine/constants';
import { SchoolEngine } from '../engine/schoolEngine';
import type {
  HudSnapshot,
  JoystickState,
  LoadingProgress,
  PcSession,
  QualityPreset,
  Spot,
  UserSettings,
} from '../types/scene';
import SchoolPcModal from './SchoolPcModal';

const INITIAL_HUD: HudSnapshot = {
  location: 'Old hovli',
  dev: {
    code: 'H',
    coords: 'x 0.0 · z 24.5 · y 0.0',
    heading: '0° Sh',
    raw: 'H | x 0.0 z 24.5 y 0.0 | 0° Sh',
  },
  fly: false,
  run: false,
  devMode: false,
  quality: 'low',
  rendererLabel: 'WebGL2 PBR',
  inElevator: false,
  currentFloor: 1,
  interaction: null,
  toast: null,
  busy: false,
  basketball: {
    nearCourt: false,
    canPickup: false,
    holding: false,
    charge: 0,
    score: 0,
    lastPoints: 0,
  },
  perfOverlay: false,
  perfStats: null,
};

const INITIAL_SETTINGS: UserSettings = {
  quality: 'low',
  sensitivity: 1.0,
  invertY: false,
  headBob: true,
  sound: true,
};

const INITIAL_LOADING: LoadingProgress = {
  active: true,
  ready: false,
  percent: 0,
  stage: '3D sahna tayyorlanmoqda...',
  detail: '',
};

const GROUP_LABELS: Record<Spot['group'], string> = {
  tashqi: 'Tashqi hudud',
  asosiy: 'Asosiy bino',
  bloklar: 'Yon bloklar',
};

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: 'low', label: 'Past' },
  { id: 'medium', label: "O'rta" },
  { id: 'high', label: 'Yuqori' },
];

export default function SchoolWalkthrough() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SchoolEngine | null>(null);

  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<UserSettings>(INITIAL_SETTINGS);
  const [joy, setJoy] = useState<JoystickState>({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
  const [pointerLocked, setPointerLocked] = useState(false);
  const [openPanel, setOpenPanel] = useState<'none' | 'spots' | 'settings'>('none');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [copiedDev, setCopiedDev] = useState(false);
  const [pcSession, setPcSession] = useState<PcSession | null>(null);
  const [loading, setLoading] = useState<LoadingProgress>(INITIAL_LOADING);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SchoolEngine(el, {
      onHudUpdate: (snap) => setHud(snap),
      onJoystickUpdate: (j) => setJoy(j),
      onPointerLockChange: (locked) => {
        setPointerLocked(locked);
        if (locked) setOpenPanel('none');
      },
      onSettingsChange: (next) => setSettings(next),
      onPcSessionChange: (session) => {
        if (session) setOpenPanel('none');
        setPcSession(session);
      },
      onLoadingChange: (next) => {
        setLoading(next);
        if (next.active) setOpenPanel('none');
      },
      onError: (msg) => setErrorMsg(msg),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyH' && !e.repeat) {
        setHudCollapsed((v) => !v);
        setOpenPanel('none');
      } else if (e.code === 'Escape') {
        setOpenPanel('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleStart = () => {
    if (loading.active || !loading.ready) return;
    setStarted(true);
    engineRef.current?.startWalkthrough();
    // On desktop, engage pointer lock cleanly on start
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (!isTouch) {
      engineRef.current?.requestPointerLock();
    }
  };

  const handleSelectSpot = (spot: Spot) => {
    setStarted(true);
    engineRef.current?.teleportToSpot(spot);
    setOpenPanel('none');
  };

  const handleUpdateSetting = (partial: Partial<UserSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handleCopyDev = async () => {
    try {
      await navigator.clipboard.writeText(hud.dev.raw);
      setCopiedDev(true);
      window.setTimeout(() => setCopiedDev(false), 1400);
    } catch {
      // Clipboard API may be restricted
    }
  };

  const groupedSpots: Record<Spot['group'], Spot[]> = {
    tashqi: SPOTS.filter((s) => s.group === 'tashqi'),
    asosiy: SPOTS.filter((s) => s.group === 'asosiy'),
    bloklar: SPOTS.filter((s) => s.group === 'bloklar'),
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#101822] text-white select-none">
      {/* Isolated WebGL canvas container */}
      <div
        ref={mountRef}
        className={`fixed inset-0 w-full h-full ${pointerLocked ? 'cursor-none' : 'cursor-crosshair'}`}
      />

      {/* WebGL Error Fallback */}
      {errorMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1722] p-6">
          <div className="max-w-md w-full rounded-xl border border-white/15 bg-[#16202e] p-6 text-center">
            <h2 className="text-lg font-semibold tracking-tight text-white">3D tasvirni ochib bo'lmadi</h2>
            <p className="mt-2 text-sm text-slate-300">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Location & DEV Readout */}
      {started && !errorMsg && (
        <div className="fixed top-4 left-4 z-20 flex flex-col gap-1.5 pointer-events-none">
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#101822]/85 border border-white/12 px-3 py-1.5 text-sm font-medium tracking-tight text-white">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sky-400 shrink-0" aria-hidden="true">
              <path d="M12 22s7-5.6 7-12a7 7 0 1 0-14 0c0 6.4 7 12 7 12Z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <span>{hud.location}</span>
          </div>

          {hud.devMode && (
            <button
              type="button"
              onClick={handleCopyDev}
              title="DEV koordinatalarni nusxalash"
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-[#101822]/90 border border-amber-400/40 px-3 py-1.5 text-xs font-mono-data text-amber-200 hover:bg-[#1a2636] transition-colors text-left"
            >
              <span className="font-semibold text-amber-400">{hud.dev.code}</span>
              <span className="text-slate-300">{hud.dev.coords}</span>
              <span className="text-slate-400">{hud.dev.heading}</span>
              {copiedDev ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-emerald-400 shrink-0" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400 shrink-0" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          )}

          {/* Hidden F3 Performance Profiler Overlay (only visible when toggled via F3 key) */}
          {hud.perfOverlay && hud.perfStats && (
            <div className="pointer-events-none mt-1 rounded-lg bg-[#0a1019]/92 border border-emerald-400/35 px-3 py-2 text-[11px] font-mono-data text-slate-200 shadow-2xl space-y-0.5 min-w-[215px]">
              <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-1">
                <span className="font-bold text-emerald-400">F3 · PROFILER</span>
                <span className="text-sky-300 uppercase">{hud.quality}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">FPS</span>
                <span className={hud.perfStats.fps >= 45 ? 'text-emerald-400 font-bold' : hud.perfStats.fps >= 28 ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                  {hud.perfStats.fps} ({hud.perfStats.frameMs} ms)
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Draw calls</span>
                <span>{hud.perfStats.drawCalls}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Triangles</span>
                <span>{hud.perfStats.triangles.toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Textures / Geo</span>
                <span>
                  {hud.perfStats.textures} / {hud.perfStats.geometries}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">GPU VRAM ~</span>
                <span>{hud.perfStats.gpuMemMb} MB</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Render scale</span>
                <span>{hud.perfStats.renderScalePct}%</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Zona / Culling</span>
                <span className="text-sky-200">
                  {hud.perfStats.activeZone} (-{hud.perfStats.culledGroups})
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contextual Elevator Floor Selector (appears only when standing inside the Lift) */}
      {started && hud.inElevator && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-[#101822]/92 p-2 shadow-2xl">
          {[3, 2, 1].map((fl) => (
            <button
              key={fl}
              type="button"
              onClick={() => engineRef.current?.goToElevatorFloor(fl)}
              title={`${fl}-qavat`}
              aria-label={`${fl}-qavat`}
              className={`w-11 h-11 rounded-lg font-mono-data text-sm font-bold transition-colors ${
                hud.currentFloor === fl ? 'bg-[#1f53bd] text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {fl}
            </button>
          ))}
        </div>
      )}

      {/* Stage 5 Basketball Score Badge (Icon-only + numeric score, top-right when near court or scored) */}
      {started && !errorMsg && !pcSession && (hud.basketball.nearCourt || hud.basketball.score > 0) && (
        <div className="fixed top-4 right-4 z-20 pointer-events-none flex items-center gap-2 rounded-xl bg-[#101822]/88 border border-orange-400/35 px-3 py-1.5 shadow-xl">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-orange-400 shrink-0" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          <span className="font-mono-data text-base font-bold text-white tabular-nums">
            {hud.basketball.score}
          </span>
          {hud.basketball.lastPoints > 0 && (
            <span className="font-mono-data text-xs font-bold text-emerald-400">
              +{hud.basketball.lastPoints}
            </span>
          )}
        </div>
      )}

      {/* Stage 5 Icon-Only Basketball Controls (Touch & Non-Pointer-Lock friendly: Pickup / Hold-Shoot / Dribble / Drop) */}
      {started && !errorMsg && !pcSession && !hud.busy && !hud.inElevator && (hud.basketball.holding || hud.basketball.canPickup) && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2">
          {hud.basketball.holding ? (
            <>
              {/* Hold & Release Shoot Button */}
              <button
                type="button"
                aria-label="Otish"
                title="Otish (bosib turing va qo'yib yuboring)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.startBasketballCharge();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.releaseBasketballShot();
                }}
                onPointerCancel={() => engineRef.current?.releaseBasketballShot()}
                onPointerLeave={() => {
                  if (hud.basketball.charge > 0) engineRef.current?.releaseBasketballShot();
                }}
                className="w-13 h-13 flex items-center justify-center rounded-full bg-orange-600/95 hover:bg-orange-500 active:scale-95 border-2 border-orange-300/70 text-white shadow-2xl transition-transform cursor-pointer touch-none"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5" />
                  <path d="m6 11 6-6 6 6" />
                  <circle cx="12" cy="18" r="2.2" />
                </svg>
              </button>

              {/* Dribble Button (Q) */}
              <button
                type="button"
                aria-label="Dribling"
                title="Dribling (Q)"
                onClick={() => engineRef.current?.dribbleBasketball()}
                className="w-11 h-11 flex items-center justify-center rounded-full bg-[#101822]/90 hover:bg-white/15 border border-white/20 text-orange-300 shadow-xl transition-colors cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="9" r="5" />
                  <path d="M8 19c2-2 6-2 8 0" />
                  <path d="M12 14v4" />
                </svg>
              </button>

              {/* Drop Ball Button (E) */}
              <button
                type="button"
                aria-label="Tashlash"
                title="Tashlash (E)"
                onClick={() => engineRef.current?.toggleBasketballPickup()}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-[#101822]/85 hover:bg-white/15 border border-white/15 text-slate-300 shadow-lg transition-colors cursor-pointer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14" />
                  <path d="m18 13-6 6-6-6" />
                </svg>
              </button>
            </>
          ) : (
            /* Pickup Basketball Icon Button (Touch/Click) */
            <button
              type="button"
              aria-label="To'pni olish"
              title="To'pni olish (E)"
              onClick={() => engineRef.current?.toggleBasketballPickup()}
              className="w-12 h-12 flex items-center justify-center rounded-full bg-orange-600/90 hover:bg-orange-500 border border-orange-300/60 text-white shadow-2xl transition-colors cursor-pointer"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Pointer-lock subtle center reticle + Stage 5 Circular Shot-Power Gauge (icon-only, zero text!) */}
      {started && !pcSession && !hud.busy && (pointerLocked || hud.basketball.charge > 0) && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none flex items-center justify-center">
          {hud.basketball.charge > 0 && (
            <svg width="52" height="52" viewBox="0 0 52 52" className="absolute -rotate-90" aria-hidden="true">
              <circle cx="26" cy="26" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
              <circle
                cx="26"
                cy="26"
                r="20"
                fill="none"
                stroke={hud.basketball.charge > 0.8 ? '#f97316' : hud.basketball.charge > 0.45 ? '#facc15' : '#4ade80'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 20}
                strokeDashoffset={2 * Math.PI * 20 * (1 - hud.basketball.charge)}
              />
            </svg>
          )}
          {pointerLocked && <div className="w-1.5 h-1.5 rounded-full bg-white/80 ring-1 ring-black/50" />}
        </div>
      )}

      {/* Subtle Action Feedback Toast */}
      {started && hud.toast && !pcSession && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="rounded-lg bg-[#101822]/90 border border-sky-400/35 px-3.5 py-1.5 text-xs font-medium text-sky-100 shadow-lg">
            {hud.toast}
          </div>
        </div>
      )}

      {/* Contextual Interactive Action Prompt ([E] Doors / Water Cooler / School PC) */}
      {started && hud.interaction && !pcSession && !hud.busy && openPanel === 'none' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerInteraction()}
            className="flex items-center gap-2.5 rounded-xl bg-[#101822]/92 border border-white/18 hover:border-sky-400/60 px-3.5 py-2 text-xs font-medium text-white shadow-2xl transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#1f53bd] font-mono-data text-xs font-bold text-white shrink-0">
              E
            </span>
            <span className="whitespace-nowrap">{hud.interaction.action}</span>
          </button>
        </div>
      )}

      {/* Diegetic School PC OS rendered directly inside the physical 3D monitor */}
      {pcSession && (
        <SchoolPcModal
          session={pcSession}
          onStandUp={(shutdown = false) => {
            engineRef.current?.exitPc(shutdown);
          }}
        />
      )}

      {/* Touch Virtual Joystick (Left half) */}
      {started && joy.active && (
        <div
          className="fixed z-20 pointer-events-none"
          style={{ left: joy.ox - 52, top: joy.oy - 52 }}
        >
          <div className="w-[104px] h-[104px] rounded-full border-2 border-white/35 bg-[#101822]/45 relative">
            <div
              className="w-11 h-11 rounded-full bg-white/85 absolute left-1/2 top-1/2"
              style={{
                transform: `translate(calc(-50% + ${joy.dx}px), calc(-50% + ${joy.dy}px))`,
              }}
            />
          </div>
        </div>
      )}

      {/* Spots Popover */}
      {started && !hudCollapsed && openPanel === 'spots' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,440px)] max-h-[62vh] overflow-y-auto rounded-xl border border-white/15 bg-[#101822]/95 p-3 shadow-2xl">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Manzillar</span>
            <button
              type="button"
              onClick={() => setOpenPanel('none')}
              aria-label="Yopish"
              className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-3">
            {(['tashqi', 'asosiy', 'bloklar'] as const).map((groupKey) => (
              <div key={groupKey}>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                  {GROUP_LABELS[groupKey]}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {groupedSpots[groupKey].map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => handleSelectSpot(spot)}
                      className="text-left px-2.5 py-2 rounded-lg bg-white/5 hover:bg-[#1f53bd] text-xs font-medium text-slate-100 transition-colors"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Settings Popover (Quality, Mouse Sensitivity, Invert Y, Head Bob, Sound) */}
      {started && !hudCollapsed && openPanel === 'settings' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,310px)] rounded-xl border border-white/15 bg-[#101822]/95 p-3.5 shadow-2xl space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Sozlamalar</span>
            <button
              type="button"
              onClick={() => setOpenPanel('none')}
              aria-label="Yopish"
              className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Quality selector */}
          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1.5">Tasvir sifati</div>
            <div className="grid grid-cols-3 gap-1">
              {QUALITY_OPTIONS.map((opt) => {
                const active = settings.quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleUpdateSetting({ quality: opt.id })}
                    className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active ? 'bg-[#1f53bd] text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mouse sensitivity slider */}
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <span>Sichqoncha sezgirligi</span>
              <span className="font-mono-data text-slate-200">{settings.sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.2"
              step="0.1"
              value={settings.sensitivity}
              onChange={(e) => handleUpdateSetting({ sensitivity: Number(e.target.value) })}
              className="w-full accent-[#1f53bd] cursor-pointer"
            />
          </div>

          {/* Toggles: Invert Y, Head Bob, Footstep Audio */}
          <div className="space-y-2 pt-0.5">
            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Y o'qini teskari qilish</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => handleUpdateSetting({ invertY: e.target.checked })}
                className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Qadam tebranishi</span>
              <input
                type="checkbox"
                checked={settings.headBob}
                onChange={(e) => handleUpdateSetting({ headBob: e.target.checked })}
                className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Qadam ovozlari</span>
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => handleUpdateSetting({ sound: e.target.checked })}
                className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* Bottom-Center Icon-Only Collapsible HUD Dock */}
      {started && !errorMsg && !pcSession && !hud.busy && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#101822]/90 p-1.5 shadow-2xl">
          {!hudCollapsed ? (
            <>
              {/* Spots Menu */}
              <button
                type="button"
                title="Manzillar"
                aria-label="Manzillar"
                onClick={() => setOpenPanel((p) => (p === 'spots' ? 'none' : 'spots'))}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors ${
                  openPanel === 'spots' ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                  <line x1="9" y1="3" x2="9" y2="18" />
                  <line x1="15" y1="6" x2="15" y2="21" />
                </svg>
              </button>

              {/* Jump */}
              <button
                type="button"
                title="Sakrash (Space)"
                aria-label="Sakrash"
                onClick={() => engineRef.current?.triggerJump()}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 active:bg-[#1f53bd] transition-colors"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5" />
                  <path d="m6 11 6-6 6 6" />
                  <path d="M5 20h14" />
                </svg>
              </button>

              {/* Run Toggle */}
              <button
                type="button"
                title="Yugurish (Shift / R)"
                aria-label="Yugurish"
                onClick={() => engineRef.current?.toggleRun()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors ${
                  hud.run ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M13 4v4l4 2" />
                  <path d="m7 21 3-6 4 2 2 4" />
                  <path d="m9 11 4-3 2 3-4 4" />
                  <circle cx="15" cy="4" r="1.5" />
                </svg>
              </button>

              {/* Fly Toggle */}
              <button
                type="button"
                title="Uchish (F)"
                aria-label="Uchish"
                onClick={() => engineRef.current?.toggleFly()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors ${
                  hud.fly ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4Z" />
                </svg>
              </button>

              {/* Settings (Quality, Sensitivity, Head Bob, Sound) */}
              <button
                type="button"
                title="Sozlamalar"
                aria-label="Sozlamalar"
                onClick={() => setOpenPanel((p) => (p === 'settings' ? 'none' : 'settings'))}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors ${
                  openPanel === 'settings' ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="2" y1="14" x2="6" y2="14" />
                  <line x1="10" y1="8" x2="14" y2="8" />
                  <line x1="18" y1="16" x2="22" y2="16" />
                </svg>
              </button>

              {/* DEV Zones Toggle */}
              <button
                type="button"
                title="DEV zonalar (B)"
                aria-label="DEV zonalar"
                onClick={() => engineRef.current?.toggleDevMode()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors ${
                  hud.devMode ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </button>

              <div className="w-px h-6 bg-white/15 mx-0.5" />

              {/* Collapse HUD */}
              <button
                type="button"
                title="Panelni yashirish (H)"
                aria-label="Panelni yashirish"
                onClick={() => {
                  setHudCollapsed(true);
                  setOpenPanel('none');
                }}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </>
          ) : (
            <button
              type="button"
              title="Panelni ochish (H)"
              aria-label="Panelni ochish"
              onClick={() => setHudCollapsed(false)}
              className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m18 15-6-6-6 6" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Quality-Switch Asset Preload Overlay (when user changes quality after entering) */}
      {started && loading.active && !errorMsg && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-[#0b121c]/82">
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#101822]/96 px-6 py-5 shadow-2xl">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">{loading.stage}</span>
              <span className="font-mono-data tabular-nums font-semibold text-sky-400">
                {loading.percent}%
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-200 ease-out"
                style={{ width: `${Math.max(4, Math.min(100, loading.percent))}%` }}
              />
            </div>
            {loading.detail && (
              <div className="mt-2 text-right font-mono-data text-[11px] text-slate-400 tabular-nums">
                {loading.detail}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Korzinka-Style Start & Asset Preload Screen over live 3D exterior preview */}
      {!started && !errorMsg && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-5 bg-gradient-to-t from-[#0b121c]/90 via-[#0d1520]/45 to-[#0b121c]/25">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#101822]/94 p-6 text-center shadow-2xl">
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-400">
              Qashqadaryo · Kasbi tumani · 3D Virtual Sayr
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
              Kasbi tuman ixtisoslashtirilgan maktabi
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Maktab hovlisi, binosi va zamonaviy sinfxonalari bo'ylab 3D sayr
            </p>

            {/* Quality Selector before entering */}
            <div className="mt-5 text-left">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>Tasvir sifati</span>
                <span className="text-slate-300">
                  {settings.quality === 'low'
                    ? 'Tezkor · Kuchsiz noutbuk'
                    : settings.quality === 'medium'
                      ? '1K tekstura · Muvozanatli'
                      : '2K tekstura · Kuchli GPU'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = settings.quality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUpdateSetting({ quality: opt.id })}
                      className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1f53bd] text-white'
                          : 'bg-white/6 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real horizontal loading bar (0% -> 100%) */}
            <div className="mt-5 text-left">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-200 font-medium truncate pr-2">
                  {loading.active ? loading.stage : 'Sahna tayyor'}
                  {loading.active && loading.detail ? ` · ${loading.detail}` : ''}
                </span>
                <span className="font-mono-data tabular-nums text-sky-400 font-semibold shrink-0">
                  {loading.percent}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                    loading.ready && !loading.active ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.max(3, Math.min(100, loading.percent))}%` }}
                />
              </div>
            </div>

            {/* Compact controls hint */}
            <div className="mt-4 flex items-center justify-center gap-4 text-[11px] text-slate-400">
              <span>WASD · Yurish</span>
              <span className="text-white/20">|</span>
              <span>Sichqoncha · Qarash</span>
              <span className="text-white/20">|</span>
              <span>E · F · Space</span>
            </div>

            <button
              type="button"
              disabled={loading.active || !loading.ready}
              onClick={handleStart}
              className={`mt-5 w-full h-12 rounded-xl font-semibold text-sm tracking-wide transition-colors ${
                loading.active || !loading.ready
                  ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                  : 'bg-[#1f53bd] hover:bg-[#2563eb] active:bg-[#1a449b] text-white cursor-pointer'
              }`}
            >
              {loading.active || !loading.ready ? 'Yuklanmoqda...' : 'Sayrni boshlash'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
