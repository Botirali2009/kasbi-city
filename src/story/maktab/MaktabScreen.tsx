import { useEffect, useRef } from 'react';
import { MaktabGame } from './MaktabGame';

export default function MaktabScreen() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const n = () => undefined;
    const g = new MaktabGame(host.current!, { onPhase: n, onProgress: n, onLine: n, onPhone: n, onPhoneRect: n, onHand: n, onKey: n, onTorch: n, onJoystick: n, onGuide: n, onSaved: n, onFade: n });
    (window as unknown as { __km: MaktabGame }).__km = g;
    return () => g.dispose();
  }, []);
  return <div ref={host} className="fixed inset-0 bg-black" />;
}
