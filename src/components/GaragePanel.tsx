import { useState } from 'react';
import {
  Bookmark,
  Camera,
  CloudRain,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CAR_CATALOG,
  type CarCustomConfig,
  type CarModelId,
  type GarageAtmosphere,
  type GarageCameraPreset,
  type GarageFloor,
  type GarageLighting,
  type HeadlightPreset,
  type RimFinish,
  type SpoilerStyle,
  type TintLevel,
} from '../world/carCatalog';
import {
  SHOWROOM_CARS,
  SHOWROOM_PAINTS,
  type GarageEnvironmentState,
} from '../world/showroomStage';

export interface SavedGarageBuild {
  id: string;
  name: string;
  modelId: CarModelId;
  colorHex: number;
  config: CarCustomConfig;
  favorite: boolean;
  createdAt: number;
}

const STORAGE_KEY = 'kasbi_city_saved_garage_v1';

export function loadSavedBuilds(): SavedGarageBuild[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function persistSavedBuilds(builds: SavedGarageBuild[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(builds));
  } catch {
    // Ignore storage quota errors
  }
}

type GarageTab = 'tune' | 'camera' | 'env' | 'saved';

const TINT_OPTIONS: Array<{ value: TintLevel; label: string }> = [
  { value: 0, label: '0%' },
  { value: 35, label: '35%' },
  { value: 70, label: '70%' },
  { value: 95, label: '95%' },
];

const RIM_OPTIONS: Array<{ id: RimFinish; label: string; css: string }> = [
  { id: 'silver', label: 'Kumush', css: '#9ba5b2' },
  { id: 'black', label: 'Qora', css: '#1e242c' },
  { id: 'bronze', label: 'Bronza', css: '#8a6642' },
  { id: 'gold', label: 'Oltin', css: '#c8a244' },
];

const HEADLIGHT_OPTIONS: Array<{ id: HeadlightPreset; label: string; css: string }> = [
  { id: 'white', label: 'Oq', css: '#e2ecf8' },
  { id: 'warm', label: 'Sariq', css: '#f59e0b' },
  { id: 'ice', label: 'Muz', css: '#38bdf8' },
  { id: 'green', label: 'Yashil', css: '#22c55e' },
];

const SPOILER_OPTIONS: Array<{ id: SpoilerStyle; label: string }> = [
  { id: 'none', label: 'Yo‘q' },
  { id: 'lip', label: 'Sport' },
  { id: 'gt', label: 'GT' },
];

const CAMERA_OPTIONS: Array<{ id: GarageCameraPreset; label: string }> = [
  { id: 'orbit', label: '360°' },
  { id: 'front', label: 'Old' },
  { id: 'rear', label: 'Orqa' },
  { id: 'left', label: 'Chap' },
  { id: 'right', label: 'O‘ng' },
  { id: 'top', label: 'Yuqori' },
  { id: 'interior', label: 'Salon' },
];

const ATMOSPHERE_OPTIONS: Array<{ id: GarageAtmosphere; label: string }> = [
  { id: 'day', label: 'Kunduz' },
  { id: 'night', label: 'Tun' },
  { id: 'rain', label: 'Yomg‘ir' },
];

const FLOOR_OPTIONS: Array<{ id: GarageFloor; label: string }> = [
  { id: 'concrete', label: 'Beton' },
  { id: 'marble', label: 'Marmar' },
  { id: 'mirror', label: 'Oyna' },
];

const LIGHTING_OPTIONS: Array<{ id: GarageLighting; label: string }> = [
  { id: 'standard', label: 'Standart' },
  { id: 'warm', label: 'Issiq' },
  { id: 'cool', label: 'Sovuq' },
];

interface GarageSpecsProps {
  modelId: CarModelId;
}

export function GarageSpecsStrip({ modelId }: GarageSpecsProps) {
  const specs = CAR_CATALOG[modelId].specs;
  const rows: Array<{ label: string; value: number }> = [
    { label: 'Tezlik', value: specs.speedRating },
    { label: 'Tezlanish', value: specs.accelRating },
    { label: 'Boshqaruv', value: specs.handlingRating },
    { label: 'Tormoz', value: specs.brakingRating },
  ];

  return (
    <div
      data-garage-ui="true"
      className="hidden md:block mt-2 w-[236px] rounded-xl bg-[#0d1520]/80 px-3.5 py-3 border border-white/10 backdrop-blur-md"
    >
      <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums mb-2.5">
        <span>{specs.topSpeedKmh} km/s</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>0–100: {specs.zeroToHundred.toFixed(1)} s</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>{specs.powerHp} ot k.</span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300">{r.label}</span>
              <span className="font-mono-data text-slate-100 tabular-nums">{r.value}</span>
            </div>
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-200"
                style={{ width: `${r.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface GaragePanelProps {
  open: boolean;
  onClose: () => void;
  selectedCar: CarModelId;
  selectedPaint: number;
  config: CarCustomConfig;
  cameraPreset: GarageCameraPreset;
  cameraHeight: number;
  env: GarageEnvironmentState;
  savedBuilds: SavedGarageBuild[];
  onChangeConfig: (next: CarCustomConfig) => void;
  onChangeCamera: (preset: GarageCameraPreset) => void;
  onChangeHeight: (norm: number) => void;
  onChangeEnv: (next: GarageEnvironmentState) => void;
  onSaveBuild: (name: string) => void;
  onLoadBuild: (build: SavedGarageBuild) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteBuild: (id: string) => void;
}

export function GaragePanel({
  open,
  onClose,
  selectedCar,
  config,
  cameraPreset,
  cameraHeight,
  env,
  savedBuilds,
  onChangeConfig,
  onChangeCamera,
  onChangeHeight,
  onChangeEnv,
  onSaveBuild,
  onLoadBuild,
  onToggleFavorite,
  onDeleteBuild,
}: GaragePanelProps) {
  const [tab, setTab] = useState<GarageTab>('tune');
  const [buildName, setBuildName] = useState('');

  if (!open) return null;

  const sortedBuilds = [...savedBuilds].sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  const tabs: Array<{ id: GarageTab; label: string; Icon: typeof Wrench }> = [
    { id: 'tune', label: 'Sozlash', Icon: Wrench },
    { id: 'camera', label: 'Kamera', Icon: Camera },
    { id: 'env', label: 'Muhit', Icon: CloudRain },
    { id: 'saved', label: 'Garaj', Icon: Bookmark },
  ];

  const handleSave = () => {
    const fallback = SHOWROOM_CARS.find((c) => c.id === selectedCar)?.label ?? 'Mening mashinam';
    const finalName = buildName.trim() || `${fallback} ${savedBuilds.length + 1}`;
    onSaveBuild(finalName);
    setBuildName('');
  };

  return (
    <aside
      data-garage-ui="true"
      className="pointer-events-auto w-[280px] sm:w-[300px] max-h-[60vh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0d1520]/88 p-3.5 shadow-2xl backdrop-blur-md text-slate-100"
    >
      {/* Header row */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-white tracking-wide">
          Garaj paneli
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Panelni yopish"
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-300 inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 4 Single-line segmented tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/6 mb-4">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1f53bd] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Batafsil sozlash */}
      {tab === 'tune' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Tanirovka</span>
              <span className="font-mono-data text-slate-100 tabular-nums">{config.tintLevel}%</span>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-white/5">
              {TINT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, tintLevel: opt.value })}
                  className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    config.tintLevel === opt.value
                      ? 'bg-sky-500/30 text-white border border-sky-400/60'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-300 block">Diska rangi</span>
            <div className="grid grid-cols-4 gap-1.5">
              {RIM_OPTIONS.map((opt) => {
                const active = config.rimFinish === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, rimFinish: opt.id })}
                    className={`py-2 px-1 rounded-lg text-[11px] font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'bg-sky-500/22 text-white border border-sky-400/60' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-white/25"
                      style={{ backgroundColor: opt.css }}
                    />
                    <span className="whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-300 block">Fara rangi</span>
            <div className="grid grid-cols-4 gap-1.5">
              {HEADLIGHT_OPTIONS.map((opt) => {
                const active = config.headlightPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, headlightPreset: opt.id })}
                    className={`py-2 px-1 rounded-lg text-[11px] font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'bg-sky-500/22 text-white border border-sky-400/60' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-white/25"
                      style={{ backgroundColor: opt.css }}
                    />
                    <span className="whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-300 block">Spoiler</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
              {SPOILER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, spoilerStyle: opt.id })}
                  className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    config.spoilerStyle === opt.id
                      ? 'bg-sky-500/30 text-white border border-sky-400/60'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Kamera rejimlari + Salonni ko'rish */}
      {tab === 'camera' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {CAMERA_OPTIONS.map((opt) => {
              const active = cameraPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeCamera(opt.id)}
                  className={`h-9 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    opt.id === 'interior' ? 'col-span-3' : ''
                  } ${
                    active
                      ? 'bg-[#1f53bd] text-white'
                      : 'bg-white/6 text-slate-200 hover:bg-white/12'
                  }`}
                >
                  {opt.id === 'interior' ? 'Salonni ko‘rish' : opt.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Kamera balandligi</span>
              <span className="font-mono-data text-slate-100 tabular-nums">
                {Math.round(cameraHeight * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={100}
              value={Math.round(cameraHeight * 100)}
              onChange={(e) => onChangeHeight(Number(e.target.value) / 100)}
              aria-label="Kamera balandligi"
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
            {cameraPreset === 'interior'
              ? 'Salon ichida chapga-o‘ngga surib rul va panelni ko‘ring. Eshik ochish animatsiyasi alohida eshikli modellar qo‘shilganda ishlaydi.'
              : 'Mashinani aylantirish uchun gorizontal, balandlikni sozlash uchun vertikal suring.'}
          </p>
        </div>
      )}

      {/* TAB 3: Garaj muhitini sozlash */}
      {tab === 'env' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="text-xs text-slate-300 block">Ob-havo va vaqt</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
              {ATMOSPHERE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEnv({ ...env, atmosphere: opt.id })}
                  className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    env.atmosphere === opt.id
                      ? 'bg-[#1f53bd] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-300 block">Pol materiali</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
              {FLOOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEnv({ ...env, floor: opt.id })}
                  className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    env.floor === opt.id
                      ? 'bg-[#1f53bd] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/8">
            <span className="text-xs text-slate-300 block">Studiya yoritilishi</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
              {LIGHTING_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEnv({ ...env, lighting: opt.id })}
                  className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    env.lighting === opt.id
                      ? 'bg-[#1f53bd] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Mening garajim (saved builds in localStorage) */}
      {tab === 'saved' && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={buildName}
              maxLength={28}
              onChange={(e) => setBuildName(e.target.value)}
              placeholder="Nomi (masalan: Qora Lochin)"
              className="flex-1 min-w-0 h-9 rounded-lg bg-white/8 border border-white/12 px-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleSave}
              className="h-9 px-3 rounded-lg bg-[#1f53bd] hover:bg-[#2563eb] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Saqlash
            </button>
          </div>

          {sortedBuilds.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center leading-relaxed">
              Hozircha saqlangan mashina yo‘q. Rang va sozlamalarni tanlab, nom berib saqlang.
            </p>
          ) : (
            <div className="divide-y divide-white/8">
              {sortedBuilds.map((b) => {
                const carLabel = SHOWROOM_CARS.find((c) => c.id === b.modelId)?.label ?? b.modelId;
                const paintCss =
                  SHOWROOM_PAINTS.find((p) => p.hex === b.colorHex)?.css ?? '#64748b';
                return (
                  <div
                    key={b.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadBuild(b)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer group"
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: paintCss }}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-white truncate group-hover:text-sky-300 transition-colors">
                          {b.name}
                        </span>
                        <span className="block text-[11px] text-slate-400 truncate">
                          {carLabel} · {b.config.tintLevel}% oyna
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(b.id)}
                        aria-label={b.favorite ? 'Sevimlilardan olish' : 'Sevimlilarga qo‘shish'}
                        className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                          b.favorite ? 'text-amber-400 hover:bg-white/10' : 'text-slate-400 hover:bg-white/10 hover:text-amber-300'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" fill={b.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBuild(b.id)}
                        aria-label="O‘chirish"
                        className="w-7 h-7 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
