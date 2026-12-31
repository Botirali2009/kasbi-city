import type { Line } from '../navbatchi/story';
import { NAMES } from '../navbatchi/story';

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
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="m6 6 6 6-6 6M13 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
