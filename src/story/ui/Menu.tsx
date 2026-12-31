import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { keepSettings, type StorySettings } from './settings';

/** A small recorded click under every menu choice. */
let tick: HTMLAudioElement | null = null;
export function click(volume: number) {
  try {
    tick ??= new Audio(`${import.meta.env.BASE_URL || '/'}audio/story/switch_off.mp3`);
    tick.volume = Math.min(1, (volume / 100) * 0.35);
    tick.currentTime = 0;
    void tick.play().catch(() => undefined);
  } catch {
    /* no sound here */
  }
}

/** A list of choices, moved through with the arrow keys as well. */
export function Menu({ children, focusFirst }: { children: ReactNode; focusFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFirst) ref.current?.querySelector('button')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
      if ((document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return;
      const all = Array.from(ref.current?.querySelectorAll('button') ?? []);
      if (!all.length) return;
      e.preventDefault();
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.code === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + all.length) % all.length].focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [focusFirst]);
  return <div ref={ref} className="st-menu">{children}</div>;
}

export function Item({ onClick, main, children }: { onClick: () => void; main?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`st-item ${main ? 'is-main' : ''}`} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}

/** The guard's duty book, open on the desk: pause, settings and the end of a chapter are written in it. */
export function Journal({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="st-desk st-fade">
      <div className="st-book">
        <div className="st-leaf">{left}</div>
        <div className="st-leaf">{right}</div>
      </div>
    </div>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="st-slider">
      <span>{label}</span>
      <input className="st-range" type="range" min={0} max={100} value={value} style={{ '--v': `${value}%` } as CSSProperties} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

export function Settings({ value, onChange }: { value: StorySettings; onChange: (s: StorySettings) => void }) {
  const set = (s: StorySettings) => {
    keepSettings(s);
    onChange(s);
  };
  return (
    <div className="st-sliders">
      <Slider label="Ovoz" value={value.volume} onChange={(volume) => set({ ...value, volume })} />
      <Slider label="Qarash tezligi" value={value.look} onChange={(look) => set({ ...value, look })} />
    </div>
  );
}
