import { useEffect, useState } from 'react';
import { loadStory } from '../maktab/save';
import tallA from './bg/koridor-tall-a.webp';
import tallB from './bg/koridor-tall-b.webp';
import wideA from './bg/koridor-wide-a.webp';
import wideB from './bg/koridor-wide-b.webp';
import { LeaveIcon, Led, LockIcon } from './icons';
import { Item, Menu, SettingsPanel } from './Menu';
import type { StorySettings } from './settings';

const CHAPTERS = ['Kechki navbatchi', 'Halqa', 'Yo\u2018qolgan sinfdosh'];

function useTall() {
  const q = '(orientation: portrait)';
  const [tall, set] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => set(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return tall;
}

/** The corridor behind the menus. Now and then a lamp goes out, and somebody stands at the far end. */
export function Backdrop({ still }: { still?: boolean }) {
  const tall = useTall();
  return (
    <>
      <div className="st-bg" style={{ backgroundImage: `url(${tall ? tallA : wideA})` }} />
      {!still && <div className="st-bg st-bg-b" style={{ backgroundImage: `url(${tall ? tallB : wideB})` }} />}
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
  return (
    <div className="st">
      <Backdrop />
      <main className="st-home">
        <div>
          <h1 className="st-head st-title">
            Oxirgi
            <br />
            qo‘ng‘iroq
          </h1>
          {view === 'menu' && (
            <Menu key="menu">
              {save ? (
                <>
                  <Item main onClick={() => onStart(false)}>
                    Davom etish <Led n={save.checkpoint} size={30} />
                  </Item>
                  <Item onClick={() => setView('sure')}>Yangidan boshlash</Item>
                </>
              ) : (
                <Item main onClick={() => onStart(true)}>
                  Boshlash
                </Item>
              )}
              <Item onClick={() => setView('settings')}>Sozlamalar</Item>
            </Menu>
          )}
          {view === 'sure' && (
            <div className="st-in">
              <p className="mb-2 text-[16px]" style={{ color: 'var(--dim)' }}>
                Saqlangan joy o‘chadi.
              </p>
              <Menu key="sure" focusFirst>
                <Item main onClick={() => setView('menu')}>
                  Bekor qilish
                </Item>
                <Item onClick={() => onStart(true)}>Yangidan boshlash</Item>
              </Menu>
            </div>
          )}
          {view === 'settings' && <SettingsPanel value={settings} onChange={onSettings} onBack={() => setView('menu')} />}
        </div>
        <div className="st-plates st-head">
          {CHAPTERS.map((name, i) => (
            <div key={name} className={`st-plate ${i ? 'is-shut' : ''}`}>
              <b>{i + 1}</b>
              <span>{name}</span>
              {i > 0 && <LockIcon />}
            </div>
          ))}
        </div>
      </main>
      <button type="button" aria-label="Chiqish" onClick={onLeave} className="st-round absolute right-4 top-4">
        <LeaveIcon />
      </button>
    </div>
  );
}
