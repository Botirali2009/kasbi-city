import { useEffect, useRef, type ReactNode } from 'react';
import { BackIcon } from './icons';
import { keepSettings, type StorySettings } from './settings';

/** A list of large words, moved through with the arrow keys as well. */
export function Menu({ children, focusFirst }: { children: ReactNode; focusFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFirst) ref.current?.querySelector('button')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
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
      {children}
    </button>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="st-head block text-[21px]">{label}</span>
      <input className="st-range" type="range" min={0} max={100} value={value} style={{ '--v': `${value}%` } as React.CSSProperties} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

export function SettingsPanel({ value, onChange, onBack }: { value: StorySettings; onChange: (s: StorySettings) => void; onBack: () => void }) {
  const set = (s: StorySettings) => {
    keepSettings(s);
    onChange(s);
  };
  return (
    <div className="st-in flex flex-col gap-4">
      <Slider label="Ovoz" value={value.volume} onChange={(volume) => set({ ...value, volume })} />
      <Slider label="Qarash tezligi" value={value.look} onChange={(look) => set({ ...value, look })} />
      <Menu>
        <Item onClick={onBack}>
          <BackIcon /> Orqaga
        </Item>
      </Menu>
    </div>
  );
}
