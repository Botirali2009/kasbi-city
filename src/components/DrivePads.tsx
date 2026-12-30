import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, ChevronsDown, ChevronsUp, CircleParking } from 'lucide-react';

interface Props {
  /** Bicycles have no handbrake button. */
  car: boolean;
  onDrive: (throttle: number, steer: number, handbrake: boolean) => void;
}

/** Thumb travel for full steering, in px. */
const TRAVEL = 58;

/** Touch controls for driving: a sliding steering pad on the left, pedals and handbrake on the right. */
export function DrivePads({ car, onDrive }: Props) {
  const held = useRef({ gas: false, brake: false, hand: false, steer: 0 });
  const knob = useRef<HTMLDivElement | null>(null);
  const start = useRef(0);
  const send = () => {
    const h = held.current;
    onDrive((h.gas ? 1 : 0) - (h.brake ? 1 : 0), h.steer, h.hand);
  };
  const latest = useRef(onDrive);
  useEffect(() => {
    latest.current = onDrive;
  });
  useEffect(() => () => latest.current(0, 0, false), []);

  const steerTo = (dx: number, moving: boolean) => {
    const x = Math.max(-TRAVEL, Math.min(TRAVEL, dx));
    const n = x / TRAVEL;
    // Fine near the middle, full lock at the end.
    held.current.steer = -Math.sign(n) * Math.abs(n) ** 1.35;
    if (knob.current) {
      knob.current.style.transition = moving ? 'none' : 'transform 120ms ease-out';
      knob.current.style.transform = `translate(calc(-50% + ${x}px), -50%)`;
    }
    send();
  };

  const pedal = (k: 'gas' | 'brake' | 'hand', label: string, Icon: typeof ChevronsUp, cls: string) => {
    const set = (on: boolean) => {
      held.current[k] = on;
      send();
    };
    return (
      <button
        type="button"
        aria-label={label}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(true);
        }}
        onPointerUp={() => set(false)}
        onPointerCancel={() => set(false)}
        onContextMenu={(e) => e.preventDefault()}
        className={`${cls} flex items-center justify-center rounded-2xl border-2 text-white active:brightness-150 touch-none select-none`}
      >
        <Icon className="w-8 h-8" aria-hidden="true" />
      </button>
    );
  };

  return (
    <>
      <div
        role="slider"
        aria-label="Rul"
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          // A touch near the edge steers at once; from the middle the thumb slides.
          start.current = r.left + r.width / 2;
          steerTo(e.clientX - start.current, true);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) steerTo(e.clientX - start.current, true);
        }}
        onPointerUp={() => steerTo(0, false)}
        onPointerCancel={() => steerTo(0, false)}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed bottom-6 left-5 z-30 w-[184px] h-20 rounded-full bg-[#101822]/60 border-2 border-white/30 text-white/70 touch-none select-none"
      >
        <ChevronLeft className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7" aria-hidden="true" />
        <ChevronRight className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7" aria-hidden="true" />
        <div
          ref={knob}
          className="absolute left-1/2 top-1/2 w-14 h-14 rounded-full bg-white/85 shadow-lg pointer-events-none"
          style={{ transform: 'translate(-50%, -50%)' }}
        />
      </div>
      <div className="fixed bottom-6 right-5 z-30 flex items-end gap-3">
        <div className="flex flex-col gap-3">
          {car && pedal('hand', 'Qo‘l tormozi', CircleParking, 'w-16 h-14 bg-amber-900/70 border-amber-300/50')}
          {pedal('brake', 'Tormoz', ChevronsDown, 'w-16 h-16 bg-rose-900/70 border-rose-300/50')}
        </div>
        {pedal('gas', 'Gaz', ChevronsUp, 'w-[72px] h-28 bg-emerald-900/70 border-emerald-300/50')}
      </div>
    </>
  );
}
