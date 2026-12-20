import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2, GraduationCap } from 'lucide-react';
import { gameClock } from '../../sim/gameClock';
import type { Spot } from '../../types/scene';
import ArcadeApp from '../apps/ArcadeApp';
import BrowserApp from '../apps/BrowserApp';
import CalcApp from '../apps/CalcApp';
import CityMapApp from '../apps/CityMapApp';
import CodeApp from '../apps/CodeApp';
import FilesApp from '../apps/FilesApp';
import LibraryApp from '../apps/LibraryApp';
import MonitorApp from '../apps/MonitorApp';
import NotesApp from '../apps/NotesApp';
import SchoolApp from '../apps/SchoolApp';
import SettingsApp from '../apps/SettingsApp';
import TerminalApp from '../apps/TerminalApp';
import { EXTERNAL_SHORTCUTS } from '../core/gameBridge';
import { createNotification } from '../core/notifications';
import { getWallpaper, loadInfiosSettings, saveInfiosSettings } from '../core/theme';
import type {
  AppId,
  AppLaunchPayload,
  InfiosNotification,
  InfiosSettings,
  WindowState,
} from '../core/types';
import {
  closeWindow,
  focusWindow,
  getActiveWindowId,
  getSortedWindowsForAltTab,
  minimizeAllWindows,
  minimizeWindow,
  openOrFocusWindow,
  toggleMaximizeWindow,
  updateWindowRect,
} from '../core/windowManager';
import { ensurePcVfsSeeded, getSyncQueue, retrySyncQueue } from '../storage/vfs';
import AltTabSwitcher from './AltTabSwitcher';
import BootScreen from './BootScreen';
import DesktopWindow from './DesktopWindow';
import NotificationCenter from './NotificationCenter';
import PauseMenu from './PauseMenu';
import StartMenu from './StartMenu';
import Taskbar from './Taskbar';

interface InfiosDesktopProps {
  pcId: string;
  pcLabel: string;
  onStandUp: (shutdown?: boolean) => void;
  onTeleport?: (spot: Spot) => void;
}

export default function InfiosDesktop({ pcId, pcLabel, onStandUp, onTeleport }: InfiosDesktopProps) {
  const [booting, setBooting] = useState(true);
  const [bootStartedAt, setBootStartedAt] = useState(() => Date.now());
  const [settings, setSettings] = useState<InfiosSettings>(() => loadInfiosSettings());
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [startOpen, setStartOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [altTabOpen, setAltTabOpen] = useState(false);
  const [altTabIndex, setAltTabIndex] = useState(0);
  const [clockText, setClockText] = useState(() => gameClock.getFormattedTime());
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [notifications, setNotifications] = useState<InfiosNotification[]>(() => [
    createNotification('INFIOS tayyor', `${pcLabel} ishga tushirildi. Barcha dasturlar Boshlash menyusida.`, 'tizim'),
  ]);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const pauseOpenRef = useRef(pauseOpen);
  pauseOpenRef.current = pauseOpen;
  const startOpenRef = useRef(startOpen);
  startOpenRef.current = startOpen;
  const notifOpenRef = useRef(notifOpen);
  notifOpenRef.current = notifOpen;
  const volumeOpenRef = useRef(volumeOpen);
  volumeOpenRef.current = volumeOpen;
  const altTabOpenRef = useRef(altTabOpen);
  altTabOpenRef.current = altTabOpen;
  const altTabIdxRef = useRef(altTabIndex);
  altTabIdxRef.current = altTabIndex;

  // Seed per-PC IndexedDB VFS & shared network on mount
  useEffect(() => {
    void ensurePcVfsSeeded(pcId, pcLabel).then(async () => {
      const q = await getSyncQueue();
      setPendingSyncCount(q.filter((i) => i.status === 'pending').length);
    });
  }, [pcId, pcLabel]);

  // Track viewport size and keep open windows inside viewport bounds
  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });
      setWindows((prev) =>
        prev.map((w) =>
          w.maximized
            ? w
            : {
                ...w,
                ...updateWindowRect([w], w.windowId, w.x, w.y, w.width, w.height, vw, vh)[0],
              },
        ),
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const finishBoot = useCallback(() => setBooting(false), []);

  // Track gameClock & online/offline
  useEffect(() => {
    const id = window.setInterval(() => setClockText(gameClock.getFormattedTime()), 500);
    const onOn = () => setOnline(true);
    const onOff = () => setOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
    };
  }, []);

  const updateSettings = useCallback((next: InfiosSettings) => {
    setSettings(next);
    saveInfiosSettings(next);
  }, []);

  const pushNotification = useCallback(
    (title: string, message: string, category: InfiosNotification['category'] = 'tizim') => {
      setNotifications((prev) => [createNotification(title, message, category), ...prev].slice(0, 40));
    },
    [],
  );

  const openApp = useCallback(
    (appId: AppId, payload?: AppLaunchPayload) => {
      setWindows((prev) => openOrFocusWindow(prev, appId, viewport.w, viewport.h, payload).windows);
      setStartOpen(false);
      setNotifOpen(false);
      setVolumeOpen(false);
      setPauseOpen(false);
    },
    [viewport.w, viewport.h],
  );

  const closeAppById = useCallback((appId: AppId) => {
    setWindows((prev) => prev.filter((w) => w.appId !== appId));
  }, []);

  const minimizeAppById = useCallback((appId: AppId) => {
    setWindows((prev) => prev.map((w) => (w.appId === appId ? { ...w, minimized: true } : w)));
  }, []);

  // Strict keyboard handler:
  // - Esc opens ONLY INFIOS pause menu (never conflicts with game pause menu)
  // - Alt+Tab switches windows
  // - Tab (without Alt) exits INFIOS cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (altTabOpenRef.current) {
          setAltTabOpen(false);
          return;
        }
        if (startOpenRef.current || notifOpenRef.current || volumeOpenRef.current) {
          setStartOpen(false);
          setNotifOpen(false);
          setVolumeOpen(false);
          return;
        }
        setPauseOpen((v) => !v);
        return;
      }

      if (e.code === 'Tab' && e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        const sorted = getSortedWindowsForAltTab(windowsRef.current);
        if (sorted.length === 0) return;
        if (!altTabOpenRef.current) {
          setAltTabOpen(true);
          setAltTabIndex(sorted.length > 1 ? 1 : 0);
        } else {
          setAltTabIndex((idx) => (idx + 1) % sorted.length);
        }
        return;
      }

      if (e.code === 'Tab' && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        onStandUp(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && altTabOpenRef.current) {
        const sorted = getSortedWindowsForAltTab(windowsRef.current);
        const picked = sorted[altTabIdxRef.current];
        if (picked) {
          setWindows((prev) => focusWindow(prev, picked.windowId));
        }
        setAltTabOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [onStandUp]);

  const activeWindowId = useMemo(() => getActiveWindowId(windows), [windows]);
  const sortedAltTabWindows = useMemo(() => getSortedWindowsForAltTab(windows), [windows]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const wp = getWallpaper(settings.wallpaper);
  const isDark = settings.theme === 'dark';

  const closeMenus = () => {
    setStartOpen(false);
    setNotifOpen(false);
    setVolumeOpen(false);
  };

  const renderAppBody = (w: WindowState) => {
    const isActive = w.windowId === activeWindowId && !w.minimized && !pauseOpen;
    switch (w.appId) {
      case 'files':
        return (
          <FilesApp
            pcId={pcId}
            theme={settings.theme}
            launchPayload={w.launchPayload}
            launchSeq={w.launchSeq}
            onOpenApp={openApp}
            onNotify={pushNotification}
          />
        );
      case 'notes':
        return (
          <NotesApp
            pcId={pcId}
            theme={settings.theme}
            launchPayload={w.launchPayload}
            launchSeq={w.launchSeq}
            onNotify={pushNotification}
          />
        );
      case 'code':
        return (
          <CodeApp
            pcId={pcId}
            theme={settings.theme}
            launchPayload={w.launchPayload}
            launchSeq={w.launchSeq}
            onNotify={pushNotification}
          />
        );
      case 'terminal':
        return (
          <TerminalApp
            pcId={pcId}
            pcLabel={pcLabel}
            settings={settings}
            launchPayload={w.launchPayload}
            launchSeq={w.launchSeq}
            bootStartedAt={bootStartedAt}
            onOpenApp={openApp}
            onCloseApp={closeAppById}
            onMinimizeApp={minimizeAppById}
            onUpdateSettings={updateSettings}
            onStandUp={() => onStandUp(false)}
          />
        );
      case 'browser':
        return (
          <BrowserApp
            pcId={pcId}
            theme={settings.theme}
            launchPayload={w.launchPayload}
            launchSeq={w.launchSeq}
            onNotify={pushNotification}
          />
        );
      case 'calc':
        return <CalcApp theme={settings.theme} />;
      case 'school':
        return <SchoolApp theme={settings.theme} />;
      case 'library':
        return <LibraryApp theme={settings.theme} />;
      case 'arcade':
        return <ArcadeApp theme={settings.theme} active={isActive} />;
      case 'monitor':
        return <MonitorApp pcId={pcId} theme={settings.theme} active={isActive} />;
      case 'citymap':
        return (
          <CityMapApp
            theme={settings.theme}
            onTeleport={(spot) => {
              onStandUp(false);
              onTeleport?.(spot);
            }}
          />
        );
      case 'settings':
        return (
          <SettingsApp
            pcId={pcId}
            pcLabel={pcLabel}
            settings={settings}
            onUpdateSettings={updateSettings}
            onNotify={pushNotification}
          />
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] overflow-hidden select-none"
      style={{
        backgroundImage: wp.image ? `url(${wp.image})` : wp.gradient,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      onPointerDown={closeMenus}
    >
      {/* Subtle scrim for crisp icon contrast */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isDark ? 'bg-slate-950/18' : 'bg-white/10'
        }`}
      />

      {/* EXACTLY TWO primary desktop shortcuts: INFINITY GAMES and SIELTA */}
      <div className="absolute top-5 left-5 z-10 flex flex-col gap-3">
        <button
          type="button"
          onClick={() =>
            openApp('browser', {
              browserUrl: EXTERNAL_SHORTCUTS.infinityGames.url,
              browserTitle: EXTERNAL_SHORTCUTS.infinityGames.title,
              browserMode: 'infinity-info',
              startMaximized: true,
            })
          }
          className="group w-28 p-2.5 rounded-2xl flex flex-col items-center gap-2 text-center transition-colors hover:bg-white/14 cursor-pointer"
        >
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-700 text-white shadow-lg flex items-center justify-center ring-1 ring-white/25 transition-transform group-hover:scale-105">
            <Gamepad2 className="w-7 h-7" />
          </div>
          <span
            className={`text-[11px] font-semibold leading-tight tracking-tight drop-shadow ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            INFINITY GAMES
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            openApp('browser', {
              browserUrl: EXTERNAL_SHORTCUTS.sielta.url,
              browserTitle: EXTERNAL_SHORTCUTS.sielta.title,
              browserMode: 'sielta-info',
              startMaximized: true,
            })
          }
          className="group w-28 p-2.5 rounded-2xl flex flex-col items-center gap-2 text-center transition-colors hover:bg-white/14 cursor-pointer"
        >
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-lg flex items-center justify-center ring-1 ring-white/25 transition-transform group-hover:scale-105">
            <GraduationCap className="w-7 h-7" />
          </div>
          <span
            className={`text-[11px] font-semibold leading-tight tracking-tight drop-shadow ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            SIELTA
          </span>
        </button>
      </div>

      {/* Multi-window Layer */}
      {windows.map((w) => (
        <DesktopWindow
          key={w.windowId}
          win={w}
          active={w.windowId === activeWindowId}
          theme={settings.theme}
          onFocus={(id) => setWindows((prev) => focusWindow(prev, id))}
          onMinimize={(id) => setWindows((prev) => minimizeWindow(prev, id))}
          onToggleMaximize={(id) =>
            setWindows((prev) => toggleMaximizeWindow(prev, id, viewport.w, viewport.h))
          }
          onClose={(id) => setWindows((prev) => closeWindow(prev, id))}
          onUpdateRect={(id, x, y, width, height) =>
            setWindows((prev) => updateWindowRect(prev, id, x, y, width, height, viewport.w, viewport.h))
          }
        >
          {renderAppBody(w)}
        </DesktopWindow>
      ))}

      {/* Start Menu */}
      {startOpen && (
        <StartMenu
          theme={settings.theme}
          profile={settings.profile}
          pcLabel={pcLabel}
          onLaunch={(appId) => openApp(appId)}
          onToggleTheme={() =>
            updateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })
          }
          onStandUp={() => onStandUp(false)}
          onShutdown={() => onStandUp(true)}
          onClose={() => setStartOpen(false)}
        />
      )}

      {/* Notification Center */}
      {notifOpen && (
        <NotificationCenter
          theme={settings.theme}
          notifications={notifications}
          pendingSyncCount={pendingSyncCount}
          online={online}
          onMarkAllRead={() =>
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
          }
          onClearAll={() => setNotifications([])}
          onRetrySync={async () => {
            const res = await retrySyncQueue();
            setPendingSyncCount(res.pending);
            pushNotification(
              'Sinxronizatsiya tekshirildi',
              `Mahalliy: ${res.synced} · Navbatda: ${res.pending}`,
              'tarmoq',
            );
          }}
          onClose={() => setNotifOpen(false)}
        />
      )}

      {/* Taskbar */}
      <Taskbar
        theme={settings.theme}
        windows={windows}
        activeWindowId={activeWindowId}
        startOpen={startOpen}
        notifOpen={notifOpen}
        volumeOpen={volumeOpen}
        unreadCount={unreadCount}
        volume={settings.volume}
        muted={settings.muted}
        online={online}
        clockText={clockText}
        onToggleStart={() => {
          setStartOpen((v) => !v);
          setNotifOpen(false);
          setVolumeOpen(false);
        }}
        onOpenSearch={() => {
          setStartOpen(true);
          setNotifOpen(false);
          setVolumeOpen(false);
        }}
        onWindowButtonClick={(w) => {
          if (w.windowId === activeWindowId && !w.minimized) {
            setWindows((prev) => minimizeWindow(prev, w.windowId));
          } else {
            setWindows((prev) => focusWindow(prev, w.windowId));
          }
        }}
        onToggleNotifications={() => {
          setNotifOpen((v) => {
            const next = !v;
            if (next) {
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            }
            return next;
          });
          setStartOpen(false);
          setVolumeOpen(false);
        }}
        onToggleVolume={() => {
          setVolumeOpen((v) => !v);
          setStartOpen(false);
          setNotifOpen(false);
        }}
        onSetVolume={(v) => updateSettings({ ...settings, volume: v, muted: v === 0 })}
        onToggleMute={() => updateSettings({ ...settings, muted: !settings.muted })}
        onToggleTheme={() =>
          updateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })
        }
      />

      {/* Alt+Tab Switcher */}
      {altTabOpen && (
        <AltTabSwitcher
          theme={settings.theme}
          windows={sortedAltTabWindows}
          selectedIndex={altTabIndex}
          onSelect={(id) => {
            setWindows((prev) => focusWindow(prev, id));
            setAltTabOpen(false);
          }}
        />
      )}

      {/* INFIOS Internal Pause Menu (Esc only) */}
      {pauseOpen && (
        <PauseMenu
          theme={settings.theme}
          pcLabel={pcLabel}
          onResume={() => setPauseOpen(false)}
          onShowDesktop={() => {
            setWindows((prev) => minimizeAllWindows(prev));
            setPauseOpen(false);
          }}
          onOpenSettings={() => openApp('settings')}
          onReboot={() => {
            setPauseOpen(false);
            setBootStartedAt(Date.now());
            setBooting(true);
          }}
          onStandUp={() => onStandUp(false)}
          onShutdown={() => onStandUp(true)}
        />
      )}

      {/* Boot Splash */}
      {booting && <BootScreen pcLabel={pcLabel} onComplete={finishBoot} />}
    </div>
  );
}
