import { useEffect, useRef, type PointerEvent } from 'react';
import { Bell, ChevronsDown, ChevronsUp, CircleParking } from 'lucide-react';

interface Props {
  /** Bicycles have no handbrake button. */
  car: boolean;
  onDrive: (throttle: number, steer: number, handbrake: boolean, burnout: boolean) => void;
  onBell: () => void;
}

/** Turn of the on-screen wheel that gives full steering, in radians. */
const LOCK = 1.75;

/** Touch controls for driving: a steering wheel on the left, pedals and handbrake on the right. */
export function DrivePads({ car, onDrive, onBell }: Props) {
  const held = useRef({ gas: false, brake: false, hand: false, steer: 0 });
  const wheel = useRef<HTMLDivElement | null>(null);
  const rim = useRef<SVGSVGElement | null>(null);
  const grip = useRef<{ angle: number; turn: number } | null>(null);
  const send = () => {
    const h = held.current;
    // Both pedals together spin the wheels on the spot.
    const both = car && h.gas && h.brake;
    onDrive(both ? 1 : (h.gas ? 1 : 0) - (h.brake ? 1 : 0), h.steer, h.hand, both);
  };
  const latest = useRef(onDrive);
  useEffect(() => {
    latest.current = onDrive;
  });
  useEffect(() => () => latest.current(0, 0, false, false), []);

  const fingerAngle = (e: PointerEvent) => {
    const r = wheel.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  const turnTo = (turn: number, moving: boolean) => {
    const n = turn / LOCK;
    // Fine near the middle, full lock at the end.
    held.current.steer = -Math.sign(n) * Math.abs(n) ** 1.2;
    if (rim.current) {
      rim.current.style.transition = moving ? 'none' : 'transform 160ms ease-out';
      rim.current.style.transform = `rotate(${turn}rad)`;
    }
    send();
  };
  const letGo = () => {
    grip.current = null;
    turnTo(0, false);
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
        ref={wheel}
        role="slider"
        aria-label="Rul"
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          grip.current = { angle: fingerAngle(e), turn: 0 };
        }}
        onPointerMove={(e) => {
          if (!grip.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const now = fingerAngle(e);
          const step = Math.atan2(Math.sin(now - grip.current.angle), Math.cos(now - grip.current.angle));
          grip.current.angle = now;
          grip.current.turn = Math.max(-LOCK, Math.min(LOCK, grip.current.turn + step));
          turnTo(grip.current.turn, true);
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed bottom-5 left-4 z-30 w-40 h-40 max-[380px]:w-36 max-[380px]:h-36 rounded-full touch-none select-none"
      >
        <svg ref={rim} viewBox="0 0 160 160" className="w-full h-full drop-shadow-lg pointer-events-none" aria-hidden="true">
          <circle cx="80" cy="80" r="68" fill="rgba(16,24,34,0.35)" stroke="#12161c" strokeWidth="19" />
          <circle cx="80" cy="80" r="68" fill="none" stroke="#39424e" strokeWidth="14" />
          <circle cx="80" cy="80" r="73.5" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          <path d="M20 72 Q48 64 62 62 H98 Q112 64 140 72 V88 Q112 90 104 98 L92 143 H68 L56 98 Q48 90 20 88 Z" fill="#242b34" stroke="#4a5563" strokeWidth="1.5" />
          <path d="M74 106 H86 L84 134 H76 Z" fill="#12161c" />
          <circle cx="80" cy="81" r="21" fill="#171c23" stroke="#566271" strokeWidth="2" />
          <path d="M71 81 H89 M80 72 V90" stroke="#7b8896" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M75 8.5 H85 V19 H75 Z" fill="#38bdf8" />
        </svg>
      </div>
      <div className="fixed bottom-6 right-5 z-30 flex items-end gap-3">
        <div className="flex flex-col gap-3">
          {car && pedal('hand', 'Qo‘l tormozi', CircleParking, 'w-16 h-14 bg-amber-900/70 border-amber-300/50')}
          {!car && (
            <button
              type="button"
              aria-label="Qo‘ng‘iroq"
              onPointerDown={(e) => {
                e.preventDefault();
                onBell();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="w-16 h-14 bg-sky-900/70 border-sky-300/50 flex items-center justify-center rounded-2xl border-2 text-white active:brightness-150 touch-none select-none"
            >
              <Bell className="w-7 h-7" aria-hidden="true" />
            </button>
          )}
          {pedal('brake', 'Tormoz', ChevronsDown, 'w-16 h-16 bg-rose-900/70 border-rose-300/50')}
        </div>
        {pedal('gas', 'Gaz', ChevronsUp, 'w-[72px] h-28 bg-emerald-900/70 border-emerald-300/50')}
      </div>
    </>
  );
}
