import navySilkImg from '../../assets/images/infios_wallpaper_navy_1797701374120.jpg';
import auroraImg from '../../assets/images/infios_wallpaper_aurora_1797701374581.jpg';
import iceGlassImg from '../../assets/images/infios_wallpaper_light_1797701376621.jpg';
import type { InfiosSettings, ThemeMode, WallpaperId } from './types';

export interface WallpaperOption {
  id: WallpaperId;
  label: string;
  themeHint: ThemeMode;
  image?: string;
  gradient: string;
}

export const WALLPAPERS: WallpaperOption[] = [
  {
    id: 'navy-silk',
    label: 'Moviy ipak',
    themeHint: 'dark',
    image: navySilkImg,
    gradient: 'linear-gradient(135deg, #050b1a 0%, #0b1e42 52%, #071329 100%)',
  },
  {
    id: 'midnight-aurora',
    label: 'Tungi ufq',
    themeHint: 'dark',
    image: auroraImg,
    gradient: 'linear-gradient(180deg, #060d1f 0%, #0a1b38 72%, #0f2c5c 100%)',
  },
  {
    id: 'ice-glass',
    label: 'Muz shisha',
    themeHint: 'light',
    image: iceGlassImg,
    gradient: 'linear-gradient(135deg, #eaf2fc 0%, #d4e4f7 50%, #e8f1fb 100%)',
  },
  {
    id: 'deep-cobalt',
    label: 'Kobalt sokin',
    themeHint: 'dark',
    gradient:
      'radial-gradient(ellipse at 20% 20%, rgba(37,99,235,0.42), transparent 55%), radial-gradient(ellipse at 85% 80%, rgba(14,165,233,0.28), transparent 50%), linear-gradient(135deg, #050a18 0%, #0b1730 100%)',
  },
  {
    id: 'slate-mist',
    label: 'Kumush tuman',
    themeHint: 'light',
    gradient:
      'radial-gradient(ellipse at 15% 20%, rgba(59,130,246,0.18), transparent 50%), radial-gradient(ellipse at 80% 75%, rgba(14,165,233,0.14), transparent 50%), linear-gradient(135deg, #f3f7fc 0%, #e2ebf6 100%)',
  },
];

export const DEFAULT_SETTINGS: InfiosSettings = {
  theme: 'dark',
  wallpaper: 'navy-silk',
  volume: 70,
  muted: false,
  profile: {
    displayName: 'O‘quvchi',
    role: 'Kasbi maktabi foydalanuvchisi',
  },
  animations: true,
};

const SETTINGS_KEY = 'infios_settings_v1';

export function loadInfiosSettings(): InfiosSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<InfiosSettings>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      wallpaper: WALLPAPERS.some((w) => w.id === parsed.wallpaper)
        ? (parsed.wallpaper as WallpaperId)
        : DEFAULT_SETTINGS.wallpaper,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(100, Math.round(parsed.volume)))
          : DEFAULT_SETTINGS.volume,
      muted: Boolean(parsed.muted),
      profile: {
        displayName:
          typeof parsed.profile?.displayName === 'string' && parsed.profile.displayName.trim()
            ? parsed.profile.displayName.trim().slice(0, 32)
            : DEFAULT_SETTINGS.profile.displayName,
        role:
          typeof parsed.profile?.role === 'string' && parsed.profile.role.trim()
            ? parsed.profile.role.trim().slice(0, 48)
            : DEFAULT_SETTINGS.profile.role,
      },
      animations: typeof parsed.animations === 'boolean' ? parsed.animations : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveInfiosSettings(settings: InfiosSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function getWallpaper(id: WallpaperId): WallpaperOption {
  return WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
}
