import { APP_MAP } from './appRegistry';
import type { AppId, AppLaunchPayload, WindowState } from './types';

export const TASKBAR_HEIGHT = 56;
export const WINDOW_TOP_MARGIN = 10;

let windowSeq = 1;

export function clampWindowRect(
  x: number,
  y: number,
  width: number,
  height: number,
  minWidth: number,
  minHeight: number,
  vw: number,
  vh: number,
): { x: number; y: number; width: number; height: number } {
  const maxW = Math.max(300, vw - 16);
  const maxH = Math.max(240, vh - TASKBAR_HEIGHT - 16);
  const w = Math.max(Math.min(minWidth, maxW), Math.min(width, maxW));
  const h = Math.max(Math.min(minHeight, maxH), Math.min(height, maxH));
  const maxX = Math.max(0, vw - w);
  const maxY = Math.max(WINDOW_TOP_MARGIN, vh - TASKBAR_HEIGHT - h);
  return {
    x: Math.max(0, Math.min(x, maxX)),
    y: Math.max(WINDOW_TOP_MARGIN, Math.min(y, maxY)),
    width: w,
    height: h,
  };
}

export function getTopZ(windows: WindowState[]): number {
  let max = 10;
  for (let i = 0; i < windows.length; i++) {
    if (windows[i].zIndex > max) max = windows[i].zIndex;
  }
  return max;
}

export function getActiveWindowId(windows: WindowState[]): string | null {
  let best: WindowState | null = null;
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (w.minimized) continue;
    if (!best || w.zIndex > best.zIndex) best = w;
  }
  return best ? best.windowId : null;
}

export function openOrFocusWindow(
  windows: WindowState[],
  appId: AppId,
  vw: number,
  vh: number,
  payload?: AppLaunchPayload,
): { windows: WindowState[]; activeId: string } {
  const def = APP_MAP[appId];
  const nextZ = getTopZ(windows) + 1;

  if (def.singleInstance) {
    const existing = windows.find((w) => w.appId === appId);
    if (existing) {
      const updated = windows.map((w) =>
        w.windowId === existing.windowId
          ? {
              ...w,
              minimized: false,
              maximized: payload?.startMaximized ? true : w.maximized,
              zIndex: nextZ,
              launchPayload: payload ?? w.launchPayload,
              launchSeq: payload ? w.launchSeq + 1 : w.launchSeq,
            }
          : w,
      );
      return { windows: updated, activeId: existing.windowId };
    }
  }

  const offset = (windows.length % 6) * 28;
  const rawW = Math.min(def.defaultWidth, Math.max(360, vw - 48));
  const rawH = Math.min(def.defaultHeight, Math.max(320, vh - TASKBAR_HEIGHT - 44));
  const rawX = Math.round((vw - rawW) * 0.5 + offset - 40);
  const rawY = Math.round((vh - TASKBAR_HEIGHT - rawH) * 0.45 + offset - 20);
  const rect = clampWindowRect(rawX, rawY, rawW, rawH, def.minWidth, def.minHeight, vw, vh);

  const windowId = `${appId}-${windowSeq++}`;
  const created: WindowState = {
    windowId,
    appId,
    title: def.title,
    ...rect,
    zIndex: nextZ,
    minimized: false,
    maximized: Boolean(payload?.startMaximized) || vw < 760,
    launchPayload: payload,
    launchSeq: payload ? 1 : 0,
  };

  return { windows: [...windows, created], activeId: windowId };
}

export function focusWindow(windows: WindowState[], windowId: string): WindowState[] {
  const nextZ = getTopZ(windows) + 1;
  return windows.map((w) =>
    w.windowId === windowId ? { ...w, minimized: false, zIndex: nextZ } : w,
  );
}

export function minimizeWindow(windows: WindowState[], windowId: string): WindowState[] {
  return windows.map((w) => (w.windowId === windowId ? { ...w, minimized: true } : w));
}

export function closeWindow(windows: WindowState[], windowId: string): WindowState[] {
  return windows.filter((w) => w.windowId !== windowId);
}

export function toggleMaximizeWindow(
  windows: WindowState[],
  windowId: string,
  vw: number,
  vh: number,
): WindowState[] {
  const nextZ = getTopZ(windows) + 1;
  return windows.map((w) => {
    if (w.windowId !== windowId) return w;
    if (w.maximized) {
      const def = APP_MAP[w.appId];
      const restore = w.restoreRect ?? {
        x: Math.round((vw - def.defaultWidth) * 0.5),
        y: Math.round((vh - TASKBAR_HEIGHT - def.defaultHeight) * 0.45),
        width: def.defaultWidth,
        height: def.defaultHeight,
      };
      const rect = clampWindowRect(
        restore.x,
        restore.y,
        restore.width,
        restore.height,
        def.minWidth,
        def.minHeight,
        vw,
        vh,
      );
      return { ...w, ...rect, maximized: false, zIndex: nextZ, restoreRect: undefined };
    }
    return {
      ...w,
      maximized: true,
      zIndex: nextZ,
      restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
    };
  });
}

export function updateWindowRect(
  windows: WindowState[],
  windowId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number,
): WindowState[] {
  return windows.map((w) => {
    if (w.windowId !== windowId || w.maximized) return w;
    const def = APP_MAP[w.appId];
    const rect = clampWindowRect(x, y, width, height, def.minWidth, def.minHeight, vw, vh);
    return { ...w, ...rect };
  });
}

export function minimizeAllWindows(windows: WindowState[]): WindowState[] {
  return windows.map((w) => ({ ...w, minimized: true }));
}

export function getSortedWindowsForAltTab(windows: WindowState[]): WindowState[] {
  return [...windows].sort((a, b) => b.zIndex - a.zIndex);
}
