import type { CSSProperties, SVGProps } from 'react';
import back from './art/i-back.webp';
import bell from './art/i-bell2.webp';
import camera from './art/i-camera.webp';
import clock from './art/i-clock.webp';
import gear from './art/i-gear.webp';
import down from './art/i-down.webp';
import key from './art/i-key.webp';
import leave from './art/i-leave.webp';
import lock from './art/i-lock.webp';
import pause from './art/i-pause.webp';
import phones from './art/i-phones.webp';
import torch from './art/i-torch.webp';
import up from './art/i-up.webp';

/** Painted brass icons of the story game. */
const ART = { back, bell, camera, clock, down, gear, key, leave, lock, pause, phones, torch, up };

export function Icon({ name, size = 26, className = '', style }: { name: keyof typeof ART; size?: number; className?: string; style?: CSSProperties }) {
  return <img src={ART[name]} alt="" draggable={false} width={size} height={size} className={`st-icon ${className}`} style={style} />;
}

/** How to move by touch: thumb on the stick, finger dragged to look round. */
const line = (p: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({ viewBox: '0 0 24 24', width: 84, height: 84, fill: 'none', stroke: '#e7c988', strokeWidth: 0.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, ...p });
export const DragIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...line(p)}><path d="M9.5 20v-9.3a1.4 1.4 0 0 1 2.8 0V14l4.3.9c1 .2 1.6 1.1 1.5 2.1L17.6 20M7 5H2.5M4.3 3 2.3 5l2 2M15 5h4.7M17.8 3l2 2-2 2" /></svg>
);
export const StickIcon = ({ far, ...p }: SVGProps<SVGSVGElement> & { far?: boolean }) => (
  <svg {...line(p)}><circle cx="12" cy="12" r="9" /><circle cx={far ? 19 : 14} cy={far ? 5.5 : 10} r="3.6" fill={p.stroke ?? '#e7c988'} stroke="none" /></svg>
);
