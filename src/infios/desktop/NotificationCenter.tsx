import { BellOff, CheckCheck, RefreshCw, Trash2, X } from 'lucide-react';
import type { InfiosNotification, ThemeMode } from '../core/types';

interface NotificationCenterProps {
  theme: ThemeMode;
  notifications: InfiosNotification[];
  pendingSyncCount: number;
  online: boolean;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onRetrySync: () => void;
  onClose: () => void;
}

export default function NotificationCenter({
  theme,
  notifications,
  pendingSyncCount,
  online,
  onMarkAllRead,
  onClearAll,
  onRetrySync,
  onClose,
}: NotificationCenterProps) {
  const isDark = theme === 'dark';

  return (
    <div
      className={`fixed right-3 bottom-16 z-[90] w-[min(360px,calc(100vw-24px))] max-h-[min(520px,70vh)] rounded-2xl border backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden ${
        isDark
          ? 'bg-[#091224]/94 border-white/15 text-slate-100'
          : 'bg-white/95 border-slate-300 text-slate-900'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className={`px-4 py-3 border-b flex items-center justify-between ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
        <h3 className="text-sm font-semibold">Bildirishnomalar</h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMarkAllRead}
            title="Hammasini o‘qilgan qilish"
            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
            }`}
          >
            <CheckCheck className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClearAll}
            title="Tozalash"
            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Yopish"
            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {notifications.length === 0 ? (
          <div className={`py-12 text-center text-xs flex flex-col items-center gap-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <BellOff className="w-6 h-6 opacity-60" />
            <span>Hozircha bildirishnomalar yo‘q</span>
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl p-3 border text-xs ${
                isDark
                  ? n.read
                    ? 'bg-white/[0.03] border-white/8 text-slate-300'
                    : 'bg-blue-500/10 border-blue-400/25 text-slate-100'
                  : n.read
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-blue-50 border-blue-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-semibold truncate">{n.title}</span>
                <span className={`font-mono-data text-[11px] shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {n.time}
                </span>
              </div>
              <p className={`leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {n.message}
              </p>
            </div>
          ))
        )}
      </div>

      <div className={`px-4 py-2.5 border-t flex items-center justify-between gap-2 text-xs ${isDark ? 'border-white/10 bg-[#060c19]/80' : 'border-slate-200 bg-slate-50'}`}>
        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
          {!online
            ? 'Oflayn holatda'
            : pendingSyncCount > 0
              ? `Navbatda: ${pendingSyncCount} (mahalliy)`
              : 'Mahalliy xotira sinxron'}
        </span>
        <button
          type="button"
          onClick={onRetrySync}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg font-medium cursor-pointer ${
            isDark ? 'bg-white/8 hover:bg-white/15' : 'bg-slate-200 hover:bg-slate-300'
          }`}
        >
          <RefreshCw className="w-3 h-3" />
          <span>Tekshirish</span>
        </button>
      </div>
    </div>
  );
}
