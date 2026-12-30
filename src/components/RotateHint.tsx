import { useEffect, useState } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

type LockableOrientation = ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> };

/** Full screen and sideways on phones that allow it. Must run inside a tap. iPhones refuse; they get the hint below. */
export async function goLandscape(): Promise<void> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
  } catch {
    // The browser does not allow it: the game still works upright.
  }
}

/** Asks for the phone to be turned, for a few seconds after the game starts upright. */
export function RotateHint() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const upright = window.matchMedia('(orientation: portrait)');
    // The browser needs a moment to turn the screen by itself.
    const open = window.setTimeout(() => setShown(upright.matches), 1200);
    const close = window.setTimeout(() => setShown(false), 8000);
    const turned = () => !upright.matches && setShown(false);
    upright.addEventListener('change', turned);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(close);
      upright.removeEventListener('change', turned);
    };
  }, []);
  if (!shown) return null;
  return (
    <button
      type="button"
      onClick={() => {
        setShown(false);
        void goLandscape();
      }}
      className="fixed left-1/2 top-[42%] -translate-x-1/2 z-40 flex items-center gap-3 whitespace-nowrap rounded-2xl border border-sky-400/40 bg-[#0d141f]/90 px-5 py-3 text-sm font-semibold text-white shadow-2xl"
    >
      <span className="relative flex h-8 w-8 items-center justify-center text-sky-300">
        <Smartphone className="h-7 w-7 rotate-90" aria-hidden="true" />
        <RotateCw className="absolute -right-1 -top-1 h-3.5 w-3.5" aria-hidden="true" />
      </span>
      Telefonni yotqizing
    </button>
  );
}
