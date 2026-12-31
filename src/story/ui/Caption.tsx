import type { Line } from '../navbatchi/story';
import { NAMES } from '../navbatchi/story';
import { Icon } from './icons';

const COLORS: Partial<Record<Line['who'], string>> = { guard: '#f0c674', friend: '#8ad4ad', unknown: '#ff8a78' };

/** Spoken lines and thoughts: film subtitles, without a box. Only the small arrow skips them. */
export default function Caption({ line, onSkip }: { line: Line | null; onSkip: () => void }) {
  if (!line) return null;
  const thought = line.via === 'thought';
  return (
    <div className="st-caption">
      <p key={line.text} className={`st-fade ${thought ? 'italic' : ''}`}>
        {!thought && (
          <span className="st-head mr-2" style={{ color: COLORS[line.who] ?? '#c9d4e6' }}>
            {NAMES[line.who]}
          </span>
        )}
        {line.text}
      </p>
      <button type="button" aria-label="Keyingisi" onClick={onSkip}>
        <Icon name="back" size={22} style={{ rotate: '180deg', opacity: 0.8 }} />
      </button>
    </div>
  );
}
