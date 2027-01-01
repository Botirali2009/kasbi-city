import { useEffect, useRef, type ComponentProps, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { DragIcon, Icon, StickIcon } from './icons';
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

/** A lighter, shorter tick of the same recording when the mouse comes onto a choice. */
const ticks: HTMLAudioElement[] = [];
let nextTick = 0;
function tickOver(volume: number) {
  try {
    if (!ticks.length)
      for (let i = 0; i < 3; i++) {
        const a = new Audio(`${import.meta.env.BASE_URL || '/'}audio/story/switch_off.mp3`);
        a.preservesPitch = false;
        a.playbackRate = 1.7;
        ticks.push(a);
      }
    const a = ticks[nextTick++ % ticks.length];
    a.volume = Math.min(1, (volume / 100) * 0.16);
    a.currentTime = 0;
    void a.play().catch(() => undefined);
  } catch {
    /* no sound here */
  }
}

/**
 * Put on the root of a screen: a tick each time the mouse comes onto a button, a chapter or a slider.
 * Touch and pen are left out, as they have no "over".
 */
export function useHoverTick(volume: number) {
  const over = useRef<Element | null>(null);
  return (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as Element).closest('button:not(:disabled), input[type=range]');
    if (el === over.current) return;
    over.current = el;
    if (el) tickOver(volume);
  };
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

export function Item({ onClick, main, plate, icon, children }: { onClick: () => void; main?: boolean; plate?: boolean; icon?: ComponentProps<typeof Icon>['name']; children: ReactNode }) {
  return (
    <button type="button" className={`st-item ${main ? 'is-main' : ''} ${plate ? 'is-plate' : ''}`} onClick={onClick}>
      {icon && <Icon name={icon} size={main ? 40 : 30} />}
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
      <Slider label="Yorug'lik" value={value.light} onChange={(light) => set({ ...value, light })} />
    </div>
  );
}

const KEYS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'yurish'],
  [['Shift'], 'yugurish'],
  [['F'], 'fonar'],
  [['E'], 'suratga olish'],
  [['Esc'], 'pauza'],
];

/** How to play, noted down on the other page. */
export function HowTo() {
  if (window.matchMedia('(pointer: coarse)').matches)
    return (
      <ul className="st-keys">
        <li>
          <StickIcon stroke="#2b2420" /> chap barmoq yurgizadi
        </li>
        <li>
          <StickIcon stroke="#2b2420" far /> chetigacha sursang, yugurasan
        </li>
        <li>
          <DragIcon stroke="#2b2420" /> {"o'ng barmoq qaratadi"}
        </li>
      </ul>
    );
  return (
    <ul className="st-keys">
      {KEYS.map(([keys, what]) => (
        <li key={what}>
          <span>
            {keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}
          </span>
          {what}
        </li>
      ))}
    </ul>
  );
}
