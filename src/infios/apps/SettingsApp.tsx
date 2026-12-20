import { useEffect, useState } from 'react';
import { HardDrive, Info, Moon, Palette, RefreshCw, Sun, User, Volume2 } from 'lucide-react';
import { WALLPAPERS } from '../core/theme';
import type { InfiosSettings, SyncQueueItem, WallpaperId } from '../core/types';
import {
  clearSyncedQueue,
  formatBytes,
  getScopeStorageBytes,
  getSyncQueue,
  pcScope,
  retrySyncQueue,
} from '../storage/vfs';

interface SettingsAppProps {
  pcId: string;
  pcLabel: string;
  settings: InfiosSettings;
  onUpdateSettings: (next: InfiosSettings) => void;
  onNotify: (title: string, msg: string, category?: 'tizim') => void;
}

type SettingsTab = 'appearance' | 'sound' | 'profile' | 'storage' | 'about';

export default function SettingsApp({
  pcId,
  pcLabel,
  settings,
  onUpdateSettings,
  onNotify,
}: SettingsAppProps) {
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [nameInput, setNameInput] = useState(settings.profile.displayName);
  const [roleInput, setRoleInput] = useState(settings.profile.role);
  const [pcStats, setPcStats] = useState({ files: 0, folders: 0, bytes: 0 });
  const [netStats, setNetStats] = useState({ files: 0, folders: 0, bytes: 0 });
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);

  const isDark = settings.theme === 'dark';

  const loadStorage = async () => {
    const [p, n, q] = await Promise.all([
      getScopeStorageBytes(pcScope(pcId)),
      getScopeStorageBytes('net'),
      getSyncQueue(),
    ]);
    setPcStats(p);
    setNetStats(n);
    setQueue(q);
  };

  useEffect(() => {
    if (tab === 'storage') {
      void loadStorage();
    }
  }, [tab, pcId]);

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Palette }> = [
    { id: 'appearance', label: 'Ko‘rinish', icon: Palette },
    { id: 'sound', label: 'Ovoz', icon: Volume2 },
    { id: 'profile', label: 'Profil', icon: User },
    { id: 'storage', label: 'Xotira', icon: HardDrive },
    { id: 'about', label: 'Tizim haqida', icon: Info },
  ];

  const handleSaveProfile = () => {
    onUpdateSettings({
      ...settings,
      profile: {
        displayName: nameInput.trim() || 'O‘quvchi',
        role: roleInput.trim() || 'Kasbi maktabi foydalanuvchisi',
      },
    });
    onNotify('Profil saqlandi', 'Foydalanuvchi ma’lumotlari yangilandi', 'tizim');
  };

  return (
    <div className="flex h-full text-xs">
      <aside className={`w-48 shrink-0 border-r p-2.5 space-y-1 ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-blue-600/20 text-blue-400 font-semibold'
                  : isDark
                    ? 'hover:bg-white/8 text-slate-300'
                    : 'hover:bg-slate-200/70 text-slate-700'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </aside>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {tab === 'appearance' && (
          <>
            <section>
              <h3 className="text-sm font-semibold mb-3">Mavzu rejimi</h3>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                  className={`p-3 rounded-xl border flex items-center gap-2.5 cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'border-blue-500 bg-blue-600/15 text-blue-400'
                      : isDark
                        ? 'border-white/10 hover:bg-white/5'
                        : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span className="font-semibold">Qorong‘i</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                  className={`p-3 rounded-xl border flex items-center gap-2.5 cursor-pointer ${
                    settings.theme === 'light'
                      ? 'border-blue-500 bg-blue-600/15 text-blue-500'
                      : isDark
                        ? 'border-white/10 hover:bg-white/5'
                        : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span className="font-semibold">Yorug‘</span>
                </button>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-semibold mb-3">Ish stoli fon rasmlari</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {WALLPAPERS.map((wp) => {
                  const active = settings.wallpaper === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, wallpaper: wp.id as WallpaperId })
                      }
                      className={`rounded-xl overflow-hidden border text-left cursor-pointer transition-all ${
                        active
                          ? 'border-blue-500 ring-2 ring-blue-500/35'
                          : isDark
                            ? 'border-white/10 hover:border-white/25'
                            : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div
                        className="h-20 w-full bg-cover bg-center"
                        style={{
                          backgroundImage: wp.image ? `url(${wp.image})` : wp.gradient,
                        }}
                      />
                      <div className={`px-2.5 py-1.5 font-medium ${isDark ? 'bg-[#091224]' : 'bg-white'}`}>
                        {wp.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === 'sound' && (
          <section className="space-y-4 max-w-md">
            <h3 className="text-sm font-semibold">Ovoz sozlamalari</h3>
            <div className={`p-4 rounded-xl border space-y-3 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'}`}>
              <div className="flex items-center justify-between">
                <span>Tizim ovozi</span>
                <span className="font-mono-data font-semibold text-blue-400">
                  {settings.muted ? 'O‘chirilgan' : `${settings.volume}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.volume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, volume: Number(e.target.value), muted: false })
                }
                className="w-full accent-blue-500 cursor-pointer"
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.muted}
                  onChange={(e) => onUpdateSettings({ ...settings, muted: e.target.checked })}
                  className="accent-blue-500"
                />
                <span>Ovozni vaqtincha o‘chirish</span>
              </label>
            </div>
          </section>
        )}

        {tab === 'profile' && (
          <section className="space-y-4 max-w-md">
            <h3 className="text-sm font-semibold">Foydalanuvchi profili</h3>
            <div className="space-y-3">
              <div>
                <label className="block mb-1 opacity-75">Ism</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border select-text focus:outline-none ${
                    isDark ? 'bg-[#050b18] border-white/15 focus:border-blue-400' : 'bg-white border-slate-300 focus:border-blue-500'
                  }`}
                />
              </div>
              <div>
                <label className="block mb-1 opacity-75">Lavozim / Holat</label>
                <input
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border select-text focus:outline-none ${
                    isDark ? 'bg-[#050b18] border-white/15 focus:border-blue-400' : 'bg-white border-slate-300 focus:border-blue-500'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={handleSaveProfile}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
              >
                Saqlash
              </button>
            </div>
          </section>
        )}

        {tab === 'storage' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Virtual xotira (IndexedDB)</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await retrySyncQueue();
                    await loadStorage();
                    onNotify(
                      'Navbat tekshirildi',
                      `Sinxron: ${res.synced} · Kutmoqda: ${res.pending}`,
                      'tizim',
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 text-blue-400 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tekshirish</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await clearSyncedQueue();
                    await loadStorage();
                  }}
                  className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${
                    isDark ? 'bg-white/8 hover:bg-white/14' : 'bg-slate-200 hover:bg-slate-300'
                  }`}
                >
                  Tozalash
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`p-3.5 rounded-xl border ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'}`}>
                <div className="opacity-65 mb-1">Shu kompyuter ({pcId})</div>
                <div className="text-base font-mono-data font-bold">{formatBytes(pcStats.bytes)}</div>
                <div className="opacity-65 mt-1 font-mono-data">
                  {pcStats.files} fayl · {pcStats.folders} papka
                </div>
              </div>
              <div className={`p-3.5 rounded-xl border ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'}`}>
                <div className="opacity-65 mb-1">Umumiy virtual tarmoq (net)</div>
                <div className="text-base font-mono-data font-bold">{formatBytes(netStats.bytes)}</div>
                <div className="opacity-65 mt-1 font-mono-data">
                  {netStats.files} fayl · {netStats.folders} papka
                </div>
              </div>
            </div>

            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Sinxronizatsiya navbati hozircha mahalliy IndexedDB da ishlaydi (tashqi backend server ulanmagan).
            </p>

            <div className={`rounded-xl border divide-y ${isDark ? 'border-white/10 divide-white/8' : 'border-slate-200 divide-slate-200'}`}>
              {queue.length === 0 ? (
                <div className="p-4 text-center opacity-60">Navbat yozuvlari yo‘q</div>
              ) : (
                queue.slice(0, 12).map((q) => (
                  <div key={q.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-data truncate">{q.path}</div>
                      <div className="opacity-60 text-[11px]">
                        {q.scope} · v{q.version} · {q.operation}
                      </div>
                    </div>
                    <span className="font-medium shrink-0 text-[11px] opacity-80">
                      {q.status === 'pending' ? 'Navbatda' : q.status === 'conflict' ? 'Ziddiyat' : 'Mahalliy'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {tab === 'about' && (
          <section className="space-y-3 max-w-lg">
            <h3 className="text-sm font-semibold">Tizim ma’lumotlari</h3>
            <div className={`rounded-xl border divide-y text-xs ${isDark ? 'border-white/10 divide-white/8 bg-white/[0.02]' : 'border-slate-200 divide-slate-200 bg-slate-50'}`}>
              {[
                ['Operatsion muhit', 'INFIOS Desktop (simulyatsiya)'],
                ['Kompyuter nomi', pcLabel],
                ['Qurilma identifikatori', pcId],
                ['Saqlash tizimi', 'IndexedDB (VFS) + localStorage (sozlamalar)'],
                ['Kod ijrosi', 'Ajratilgan Web Worker sandbox'],
                ['Oflayn kesh', 'Service Worker (ishlab chiqarish rejimida)'],
              ].map(([k, v]) => (
                <div key={k} className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <span className="opacity-65">{k}</span>
                  <span className="font-medium text-right font-mono-data">{v}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
