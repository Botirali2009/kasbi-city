import type { QualityPreset } from '../types/scene';

/**
 * Picks the starting graphics level for this device, and steps down after a crash.
 *
 * A tab that dies (out of memory, GPU reset) never gets to say goodbye, so a flag is raised while the
 * game is on screen and lowered on every normal way out. Finding it raised at start means a crash.
 */
const TIERS: QualityPreset[] = ['low', 'medium', 'high'];
const RUNNING_KEY = 'kasbi3d_running';
const CRASH_CAP_KEY = 'kasbi3d_crash_cap';
/** Level the frame-rate guard settled on; kept between visits so a slow device does not stutter every time. */
const SLOW_CAP_KEY = 'kasbi3d_slow_cap';

const isTier = (v: unknown): v is QualityPreset => TIERS.includes(v as QualityPreset);
export const lowerTier = (q: QualityPreset): QualityPreset => TIERS[Math.max(0, TIERS.indexOf(q) - 1)];
const minTier = (a: QualityPreset, b: QualityPreset): QualityPreset => (TIERS.indexOf(a) < TIERS.indexOf(b) ? a : b);

function read(store: 'sessionStorage' | 'localStorage', key: string): string | null {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}

function write(store: 'sessionStorage' | 'localStorage', key: string, value: string | null): void {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    // Private mode or full storage: the game just starts at the measured level.
  }
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}

/** Name of the graphics chip, or '' when the browser hides it. */
export function readGpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'Software';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return 'Software';
  }
}

/** Milliseconds for a fixed amount of matrix-like arithmetic: ~4 on a fast laptop, 20+ on a budget phone. */
function cpuTestMs(): number {
  const m = new Float32Array(4096).map((_, i) => (i % 17) * 0.13);
  let best = Infinity;
  for (let run = 0; run < 3; run++) {
    const t0 = performance.now();
    let acc = 0;
    for (let k = 0; k < 700; k++) {
      for (let i = 0; i < 4096; i += 4) acc += m[i] * m[i + 1] - m[i + 2] * m[i + 3];
      m[k] = acc * 1e-9;
    }
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

/** 0 = weak, 1 = middling, 2 = strong, null = unknown chip. */
export function gpuClass(name: string): 0 | 1 | 2 | null {
  const n = name.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(n)) return 0;
  const adreno = /adreno\D*(\d{3})/.exec(n);
  if (adreno) return Number(adreno[1]) >= 640 ? 1 : 0;
  const mali = /mali-?\s?([gt])(\d+)/.exec(n);
  if (mali) {
    const num = Number(mali[2]);
    // G71..G78 and the three-digit G610+ are upper-range parts; G31/G5x/G6x and all T models are budget ones.
    return mali[1] === 'g' && ((num >= 76 && num < 100) || num >= 610) ? 1 : 0;
  }
  if (/powervr|videocore|tegra/.test(n)) return 0;
  if (/xclipse|immortalis/.test(n)) return 1;
  if (/apple m\d/.test(n)) return 2;
  if (/apple/.test(n)) return 1;
  if (/nvidia|geforce|quadro/.test(n)) return /\b(gt|mx) ?\d|[^r]\b[2-9]\d0m\b/.test(n) && !/gtx|rtx/.test(n) ? 1 : 2;
  if (/\barc\b/.test(n)) return 2;
  if (/radeon/.test(n)) return /\brx\b|radeon pro/.test(n) ? 2 : 1;
  if (/iris|uhd|vega/.test(n)) return 1;
  if (/intel/.test(n)) return 0;
  return null;
}

export interface DeviceFacts {
  gpu: string;
  cpuMs: number;
  memoryGb: number | undefined;
  cores: number;
  touch: boolean;
}

export function rateDevice(d: DeviceFacts): QualityPreset {
  const gpu = gpuClass(d.gpu);
  if (gpu === 0) return 'low';
  // Browsers report at most 8 GB and Safari reports nothing, so only small values say something.
  if ((d.memoryGb ?? 8) <= 3 || d.cores <= 2 || d.cpuMs > 16) return 'low';
  if (d.touch) return gpu === 1 || gpu === 2 ? 'medium' : 'low';
  if (gpu === 2 && d.cores >= 6 && d.cpuMs < 9 && (d.memoryGb ?? 8) >= 8) return 'high';
  return 'medium';
}

export function detectTier(): QualityPreset {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const tier = rateDevice({
    gpu: readGpuName(),
    cpuMs: cpuTestMs(),
    memoryGb: nav.deviceMemory,
    cores: nav.hardwareConcurrency || 4,
    touch: isTouchDevice(),
  });
  const slow = read('localStorage', SLOW_CAP_KEY);
  return isTier(slow) ? minTier(tier, slow) : tier;
}

export function rememberSlowDevice(settledOn: QualityPreset): void {
  write('localStorage', SLOW_CAP_KEY, settledOn);
}

/** The level to start with after taking a crash in this tab into account. Call once, before the scene is built. */
export function capAfterCrash(wanted: QualityPreset): QualityPreset {
  const crashedAt = read('sessionStorage', RUNNING_KEY);
  if (isTier(crashedAt)) {
    write('sessionStorage', CRASH_CAP_KEY, lowerTier(crashedAt));
    write('sessionStorage', RUNNING_KEY, null);
  }
  const cap = read('sessionStorage', CRASH_CAP_KEY);
  return isTier(cap) ? minTier(wanted, cap) : wanted;
}

/** A level picked by hand in the settings overrules an earlier crash. */
export function clearCrashCap(): void {
  write('sessionStorage', CRASH_CAP_KEY, null);
}

/** Raises the crash flag while the page is visible. Returns the function that ends the watch. */
export function watchForCrash(currentTier: () => QualityPreset): () => void {
  const raise = () => write('sessionStorage', RUNNING_KEY, currentTier());
  const lower = () => write('sessionStorage', RUNNING_KEY, null);
  // Phones quietly kill tabs in the background; that is not our crash.
  const onVisibility = () => (document.hidden ? lower() : raise());
  if (!document.hidden) raise();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', lower);
  window.addEventListener('pageshow', onVisibility);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', lower);
    window.removeEventListener('pageshow', onVisibility);
    lower();
  };
}
