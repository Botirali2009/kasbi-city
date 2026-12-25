import { Phone, Radio } from 'lucide-react';
import { NAMES, type Line } from './navbatchi/story';

const COLORS = { guard: '#f2c36b', friend: '#7fd3a7', me: '#c9d4e6', unknown: '#e07a7a' } as const;

/** Dialogue line at the bottom of the screen. Tap to skip. */
export default function Subtitle({ line, onSkip, light }: { line: Line | null; onSkip?: () => void; light?: boolean }) {
  if (!line) return null;
  const thought = line.via === 'thought';
  return (
    <div className="absolute inset-x-0 bottom-8 z-20 flex justify-center px-4 md:bottom-12">
      <button
        onClick={onSkip}
        className={`pointer-events-auto max-w-2xl animate-[kn-fade_0.25s_ease-out] rounded-2xl px-5 py-3 text-left backdrop-blur-md ${
          light ? 'bg-neutral-900/80 text-white' : 'bg-black/60 text-white'
        }`}
      >
        {!thought && (
          <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: COLORS[line.who] }}>
            {line.via === 'intercom' && <Radio className="h-3.5 w-3.5" />}
            {line.via === 'phone' && <Phone className="h-3.5 w-3.5" />}
            {NAMES[line.who]}
          </div>
        )}
        <div className={`text-[17px] leading-snug md:text-[19px] ${thought ? 'italic text-white/85' : ''} ${line.via === 'intercom' ? 'text-white/90' : ''}`}>
          {line.text}
        </div>
      </button>
    </div>
  );
}
