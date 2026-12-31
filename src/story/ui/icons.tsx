import type { SVGProps } from 'react';

/** Icons drawn for the story game: one stroke weight, square ends, like the pictograms in the school's corridors. */
const base = (p: SVGProps<SVGSVGElement>, size = 24): SVGProps<SVGSVGElement> => ({
  viewBox: '0 0 24 24',
  width: size,
  height: size,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': true,
  ...p,
});

export const PauseIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8.5 6v12M15.5 6v12" strokeWidth="2.6" /></svg>
);
export const LeaveIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M13 4H5v16h8M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></svg>
);
export const LockIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p, 20)}><path d="M5.5 10.5h13V20h-13zM8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v2.5" /></svg>
);
export const TorchIcon = ({ on, ...p }: SVGProps<SVGSVGElement> & { on: boolean }) => (
  <svg {...base(p)}>
    <g transform="rotate(45 12 12)">
      <path d="M8 7.5h8V11l-1.8 2.4V22H9.8v-8.6L8 11zM12 15.6v1.6" />
      {on ? <path d="M12 4.2V1M7.6 4.4 6 2M16.4 4.4 18 2" /> : null}
    </g>
    {!on && <path d="M4 4l16 16" />}
  </svg>
);
/** Classroom key with its tag. */
export const KeyIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 62 24" width="62" height="24" aria-hidden {...p}>
    <g fill="none" stroke="#d9b25a" strokeWidth="2.2"><circle cx="34" cy="12" r="5.2" /><path d="M39.5 12H57v5M51.5 12v4" /></g>
    <path d="M29 12h-5" stroke="#aeb4bd" strokeWidth="1.6" />
    <rect x="1" y="4.5" width="23" height="15" rx="2" fill="#eceae4" />
    <text x="12.5" y="16" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#15307f" fontFamily="Barlow Condensed, system-ui">202</text>
  </svg>
);
export const StairsIcon = ({ up, ...p }: SVGProps<SVGSVGElement> & { up?: boolean }) => (
  <svg {...base(p, 34)} strokeWidth={1.6}>
    <path d="M3 20h4.5v-4H12v-4h4.5V8H21" />
    <path d={up ? 'M4.5 11.5 11 5M6.8 4.7H11.3V9.2' : 'M10.8 4.8 4.4 11.2M4.1 7v4.5h4.5'} />
  </svg>
);
export const HeadphonesIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 14v-2a8 8 0 0 1 16 0v2M3.5 14H7v6H3.5zM17 14h3.5v6H17z" /></svg>
);
export const ClockIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8.2" /><path d="M12 7.2V12l3.2 2.2" /></svg>
);
export const BackIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M20 12H4.5M10 6l-6 6 6 6" /></svg>
);
/** Chalk mark: a save point. */
export const MarkIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p, 34)} strokeLinecap="round" strokeWidth={2}><path d="M4 13.5c1.8 1.4 3.4 3.2 4.6 5.4C11 13 15 8 20.4 5" /><path d="M5 13.9c1.6 1.2 2.8 2.7 3.8 4.4 2.3-5.3 6-9.7 10.8-12.6" opacity=".45" /></svg>
);
export const DragIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p, 40)} strokeWidth={1.3}><path d="M9.5 20v-9.3a1.4 1.4 0 0 1 2.8 0V14l4.3.9c1 .2 1.6 1.1 1.5 2.1L17.6 20M7 5H2.5M4.3 3 2.3 5l2 2M15 5h4.7M17.8 3l2 2-2 2" /></svg>
);
export const StickIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p, 40)} strokeWidth={1.3}><circle cx="12" cy="12" r="9" /><circle cx="14" cy="10" r="3.6" fill="currentColor" stroke="none" /></svg>
);

const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcfgd' };
const SHAPE: Record<string, string> = {
  a: 'M3 2h14l-3 3H6z',
  b: 'M18 3v13l-2 1.5-1-1V6z',
  c: 'M18 32V19l-2-1.5-1 1V29z',
  d: 'M3 33h14l-3-3H6z',
  e: 'M2 32V19l2-1.5 1 1V29z',
  f: 'M2 3v13l2 1.5 1-1V6z',
  g: 'M4.6 17.5 6.4 16h7.2l1.8 1.5-1.8 1.5H6.4z',
};
/** The red number board of the school's east stairs. */
export function Led({ n, size = 34 }: { n: number; size?: number }) {
  const s = String(Math.max(0, Math.min(99, Math.round(n)))).padStart(2, '0');
  return (
    <svg viewBox="-4 -4 52 43" height={size} width={(size * 52) / 43} role="img" aria-label={s} style={{ background: '#0b0605', borderRadius: 3, flex: 'none' }}>
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${i * 24} 0)`}>
          {Object.entries(SHAPE).map(([k, d]) => (
            <path key={k} d={d} fill={SEG[s[i]].includes(k) ? '#ff4a32' : '#2b0f0b'} />
          ))}
        </g>
      ))}
    </svg>
  );
}
