import { useEffect, useState } from 'react';
import { CLUE_THOUGHTS } from '../navbatchi/story';
import { Icon } from './icons';

/** One printed photograph. */
export function Print({ src, tilt = 0, className = '' }: { src?: string; tilt?: number; className?: string }) {
  return (
    <span className={`st-print ${src ? '' : 'is-empty'} ${className}`} style={{ rotate: `${tilt}deg` }}>
      {src && <img src={src} alt="" draggable={false} />}
    </span>
  );
}

const TILT = [-3, 2, -1.5, 3, -2, 2.5, -3, 1, -2.5, 2];

/** Pictures of Dilnoza's traces, glued into the duty book: ten places, filled in the order they were taken. */
export function Album({ photos, total, onBack }: { photos: Record<string, string>; total: number; onBack: () => void }) {
  const ids = Object.keys(photos);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (open) setOpen(null);
      else onBack();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onBack]);
  return (
    <div className="st-desk st-fade">
      <div className="st-book">
        <ul className="st-album">
          {Array.from({ length: total }, (_, i) => (
            <li key={i}>
              {ids[i] ? (
                <button type="button" aria-label={`Surat ${i + 1}`} onClick={() => setOpen(ids[i])}>
                  <Print src={photos[ids[i]]} tilt={TILT[i % 10]} />
                </button>
              ) : (
                <Print />
              )}
            </li>
          ))}
        </ul>
      </div>
      <button type="button" aria-label="Orqaga" className="st-round absolute left-5 top-5" onClick={onBack}>
        <Icon name="back" size={24} />
      </button>
      {open && (
        <button type="button" className="st-big st-fade" aria-label="Yopish" onClick={() => setOpen(null)}>
          <Print src={photos[open]} tilt={-1.5} />
          <span className="st-big-text">{CLUE_THOUGHTS[open]?.text}</span>
        </button>
      )}
    </div>
  );
}
