export type AppId =
  | 'files'
  | 'notes'
  | 'code'
  | 'terminal'
  | 'browser'
  | 'calc'
  | 'settings'
  | 'school'
  | 'library'
  | 'arcade'
  | 'monitor'
  | 'citymap';

export type ThemeMode = 'dark' | 'light';

export type WallpaperId = 'navy-silk' | 'midnight-aurora' | 'ice-glass' | 'deep-cobalt' | 'slate-mist';

export type InputMode =
  | 'desktop'
  | 'startMenu'
  | 'pauseMenu'
  | 'altTab'
  | 'notifications'
  | 'volume'
  | 'appInput';

export type AppLaunchPayload = {
  openPath?: string;
  browserUrl?: string;
  browserTitle?: string;
  browserMode?: 'web' | 'infinity-info' | 'sielta-info';
  startMaximized?: boolean;
  runScript?: string;
  notePath?: string;
};

export interface AppDefinition {
  id: AppId;
  title: string;
  subtitle: string;
  category: 'tizim' | 'ish' | 'maktab' | 'media';
  icon: AppId;
  accent: string;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  singleInstance: boolean;
  keywords: string[];
}

export interface WindowState {
  windowId: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  restoreRect?: { x: number; y: number; width: number; height: number };
  launchPayload?: AppLaunchPayload;
  launchSeq: number;
}

export interface InfiosNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  category: 'tizim' | 'maktab' | 'tarmoq' | 'fayl';
  read: boolean;
}

export interface InfiosProfile {
  displayName: string;
  role: string;
}

export interface InfiosSettings {
  theme: ThemeMode;
  wallpaper: WallpaperId;
  volume: number; // 0..100
  muted: boolean;
  profile: InfiosProfile;
  animations: boolean;
}

export interface VfsNode {
  id: string; // `${scope}:${path}`
  scope: string; // `pc:${pcId}` | 'net'
  path: string; // normalized absolute path starting with /
  name: string;
  parentPath: string;
  type: 'folder' | 'file';
  content?: string;
  size: number;
  mime: string;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export interface SyncQueueItem {
  id: string;
  scope: string;
  path: string;
  operation: 'upsert' | 'delete';
  version: number;
  updatedAt: number;
  status: 'pending' | 'conflict' | 'synced';
  note?: string;
}

export interface BrowserBookmark {
  id: string;
  title: string;
  url: string;
  description?: string;
}

export interface BrowserHistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface BrowserDownloadEntry {
  id: string;
  name: string;
  url: string;
  savedPath: string;
  size: number;
  downloadedAt: number;
}
