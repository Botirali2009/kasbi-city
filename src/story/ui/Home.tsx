import { useEffect, useRef, useState } from 'react';
import { loadStory, TARGET } from '../maktab/save';
import bell from './art/bell.webp';
import chapter1 from './art/chapter1.webp';
import chapter2 from './art/chapter2.webp';
import chapter3 from './art/chapter3.webp';
import logo from './art/logo.webp';
import tallA from './art/tall-a.webp';
import tallB from './art/tall-b.webp';
import wideA from './art/wide-a.webp';
import wideB from './art/wide-b.webp';
import { Icon } from './icons';
import { click, HowTo, Item, Journal, Menu, Settings, useHoverTick } from './Menu';
import type { StorySettings } from './settings';

const CHAPTERS = [
  { name: 'Kechki navbatchi', art: chapter1 },
  { name: 'Halqa', art: chapter2 },
  { name: 'Yo\u2018qolgan sinfdosh', art: chapter3 },
];

/** Dust turning in the lamp light. */
function Dust() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const size = () => {
      c.width = c.clientWidth;
      c.height = c.clientHeight;
    };
    size();
    window.addEventListener('resize', size);
    const dots = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.5, s: 0.3 + Math.random(), p: Math.random() * 6.3 }));
    let raf = 0;
    const draw = (ms: number) => {
      const t = ms / 1000;
      g.clearRect(0, 0, c.width, c.height);
      for (const d of dots) {
        const x = (d.x + Math.sin(t * 0.11 * d.s + d.p) * 0.03 + t * 0.002 * d.s) % 1;
        const y = (d.y + t * 0.006 * d.s) % 1;
        g.globalAlpha = (0.14 + 0.3 * Math.max(0, Math.sin(t * 0.5 * d.s + d.p))) * (0.25 + 0.75 * x);
        g.fillStyle = '#ffe0ac';
        g.beginPath();
        g.arc(x * c.width, y * c.height, d.r, 0, 6.3);
        g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
    };
  }, []);
  return <canvas ref={ref} className="st-dust" />;
}

/** The painted corridor behind the menus. Now and then the lamp goes out, and whoever stood at the far end is gone. */
export function Backdrop({ still }: { still?: boolean }) {
  return (
    <>
      <picture className="st-bg">
        <source media="(orientation: portrait)" srcSet={tallA} />
        <img src={wideA} alt="" draggable={false} />
      </picture>
      {!still && (
        <picture className="st-bg st-bg-b">
          <source media="(orientation: portrait)" srcSet={tallB} />
          <img src={wideB} alt="" draggable={false} />
        </picture>
      )}
      <div className="st-shade" />
    </>
  );
}

export default function Home({
  settings,
  onSettings,
  onStart,
  onLeave,
}: {
  settings: StorySettings;
  onSettings: (s: StorySettings) => void;
  onStart: (fresh: boolean) => void;
  onLeave: () => void;
}) {
  const [save] = useState(loadStory);
  const [view, setView] = useState<'menu' | 'settings' | 'sure'>('menu');
  const root = useRef<HTMLDivElement>(null);
  const go = (f: () => void) => () => {
    click(settings.volume);
    f();
  };
  const back = go(() => setView('menu'));
  const hover = useHoverTick(settings.volume);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'Escape' && setView('menu');
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div
      ref={root}
      className="st"
      onPointerOver={hover}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        root.current?.style.setProperty('--mx', String(e.clientX / window.innerWidth - 0.5));
        root.current?.style.setProperty('--my', String(e.clientY / window.innerHeight - 0.5));
      }}
    >
      <Backdrop />
      <Dust />
      <img src={bell} alt="" draggable={false} className="st-bell" />
      <main className="st-home" inert={view !== 'menu'}>
        <h1 className="st-logo">
          <img src={logo} alt="Oxirgi qo‘ng‘iroq" draggable={false} />
        </h1>
        <Menu>
          {save ? (
            <>
              <Item main icon="key" onClick={go(() => onStart(false))}>Davom etish</Item>
              <Item icon="bell" onClick={go(() => setView('sure'))}>Yangidan boshlash</Item>
            </>
          ) : (
            <Item main icon="key" onClick={go(() => onStart(true))}>Boshlash</Item>
          )}
          <Item icon="gear" onClick={go(() => setView('settings'))}>Sozlamalar</Item>
        </Menu>
        <ol className="st-cards">
          {CHAPTERS.map(({ name, art }, i) => (
            <li key={name}>
              <button
                type="button"
                tabIndex={-1}
                className={`st-card ${i ? 'is-shut' : ''}`}
                onClick={(e) => {
                  click(settings.volume);
                  if (!i) return onStart(!save);
                  const lock = e.currentTarget.querySelector('.st-card-lock');
                  lock?.animate([0, -14, 11, -7, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 360);
                }}
              >
                <img src={art} alt="" draggable={false} />
                {i > 0 && <Icon name="lock" size={30} className="st-card-lock" />}
                <span>{name}</span>
                {!i && save && <i className="st-way" style={{ width: `${(save.loop / TARGET) * 100}%` }} />}
              </button>
            </li>
          ))}
        </ol>
      </main>
      <button type="button" aria-label="Chiqish" onClick={onLeave} className="st-round absolute right-4 top-4">
        <Icon name="leave" />
      </button>
      {view === 'settings' && (
        <>
          <Journal left={<Settings value={settings} onChange={onSettings} />} right={<HowTo />} />
          <button type="button" aria-label="Orqaga" onClick={back} className="st-round absolute left-5 top-5">
            <Icon name="back" />
          </button>
        </>
      )}
      {view === 'sure' && (
        <Journal
          left={<p>Saqlangan joy o‘chadi.</p>}
          right={
            <Menu focusFirst>
              <Item onClick={back}>Bekor qilish</Item>
              <Item onClick={go(() => onStart(true))}>Yangidan boshlash</Item>
            </Menu>
          }
        />
      )}
    </div>
  );
}
