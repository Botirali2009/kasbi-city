import { useEffect, useRef, useState } from 'react';
import { renderPortrait } from '../navbatchi/people';
import type { Line, PhoneState } from '../navbatchi/story';
import PhoneOverlay from '../PhoneOverlay';
import Caption from '../ui/Caption';
import { Backdrop } from '../ui/Home';
import { ClockIcon, DragIcon, HeadphonesIcon, KeyIcon, Led, MarkIcon, PauseIcon, StairsIcon, StickIcon, TorchIcon } from '../ui/icons';
import { Item, Menu, SettingsPanel } from '../ui/Menu';
import type { StorySettings } from '../ui/settings';
import { IS_TOUCH, MaktabGame, type Joystick, type Phase } from './MaktabGame';

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const Key = ({ children, wide }: { children: string; wide?: boolean }) => (
  <kbd className={`st-head flex h-8 items-center justify-center rounded-[4px] bg-[#eceae4] text-[17px] text-[#14181f] ${wide ? 'px-3' : 'w-8'}`}>{children}</kbd>
);

/** How to move, once, at the start of a new run. */
function Controls() {
  if (IS_TOUCH)
    return (
      <div className="st-fade pointer-events-none absolute inset-0 z-10 flex items-center justify-between px-[13%]">
        <StickIcon />
        <DragIcon />
      </div>
    );
  return (
    <div className="st-in pointer-events-none absolute left-7 top-1/2 flex -translate-y-1/2 flex-col gap-4">
      <div className="grid w-[104px] grid-cols-3 gap-1">
        <span />
        <Key>W</Key>
        <span />
        <Key>A</Key>
        <Key>S</Key>
        <Key>D</Key>
      </div>
      <div className="flex items-center gap-3 text-[15px]">
        <Key wide>Shift</Key> yugurish
      </div>
      <div className="flex items-center gap-3 text-[15px]">
        <Key>F</Key> fonar
      </div>
    </div>
  );
}

export default function MaktabScreen({
  fresh,
  settings,
  onSettings,
  onExit,
}: {
  fresh: boolean;
  settings: StorySettings;
  onSettings: (s: StorySettings) => void;
  onExit: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<MaktabGame | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [ratio, setRatio] = useState(0);
  const [line, setLine] = useState<Line | null>(null);
  const [phone, setPhone] = useState<PhoneState>(null);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [hand, setHand] = useState(false);
  const [portrait, setPortrait] = useState<string | null>(null);
  const [key, setKey] = useState(false);
  const [torch, setTorch] = useState(true);
  const [joy, setJoy] = useState<Joystick | null>(null);
  const [guide, setGuide] = useState(false);
  const [saved, setSaved] = useState(0);
  const [controls, setControls] = useState(false);
  const [inSettings, setInSettings] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    const debug = window.location.hash.includes('debug');
    let g: MaktabGame;
    try {
      g = new MaktabGame(host.current, {
        onPhase: setPhase,
        onProgress: setRatio,
        onLine: setLine,
        onPhone: setPhone,
        onPhoneRect: setRect,
        onHand: () => setHand(true),
        onKey: setKey,
        onTorch: setTorch,
        onJoystick: setJoy,
        onGuide: setGuide,
        onSaved: () => setSaved((n) => n + 1),
      });
    } catch {
      setFailed(true);
      return;
    }
    game.current = g;
    if (debug) (window as unknown as { __km: MaktabGame }).__km = g;
    let alive = true;
    void renderPortrait().then((u) => alive && setPortrait(u));
    return () => {
      alive = false;
      game.current = null;
      g.dispose();
    };
  }, []);

  useEffect(() => game.current?.applySettings(settings), [settings]);

  useEffect(() => {
    if (phase !== 'ready' || window.location.hash.includes('debug')) return;
    game.current?.start(fresh);
    if (fresh) setControls(true);
  }, [phase, fresh]);

  useEffect(() => {
    if (!controls || phase !== 'playing') return;
    const t = window.setTimeout(() => setControls(false), 9000);
    return () => window.clearTimeout(t);
  }, [controls, phase]);

  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(0), 3600);
    return () => window.clearTimeout(t);
  }, [saved]);

  const loading = phase === 'loading' || phase === 'ready';
  const stats = phase === 'finished' ? game.current?.stats : null;

  return (
    <div className="st">
      <div ref={host} className="absolute inset-0" />

      {phase === 'playing' && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/55" />
          {joy && (
            <div className="pointer-events-none absolute h-[124px] w-[124px] rounded-full border border-white/30" style={{ left: joy.ox - 62, top: joy.oy - 62 }}>
              <div className="absolute left-1/2 top-1/2 h-11 w-11 rounded-full bg-white/60" style={{ transform: `translate(calc(-50% + ${joy.dx}px), calc(-50% + ${joy.dy}px))` }} />
            </div>
          )}
          {controls && <Controls />}
          {guide && (
            <div className="st-in pointer-events-none absolute left-1/2 top-[14%] z-20 flex -translate-x-1/2 gap-9 whitespace-nowrap rounded-[4px] bg-[#06080b]/70 px-6 py-3">
              <div className="st-head flex items-center gap-3 text-[20px]">
                <StairsIcon /> Hammasi joyida
              </div>
              <div className="st-head flex items-center gap-3 text-[20px]">
                <StairsIcon up /> Nimadir o‘zgargan
              </div>
            </div>
          )}
          {saved > 0 && (
            <div key={saved} className="st-in st-head pointer-events-none absolute left-1/2 top-[14%] z-20 flex -translate-x-1/2 items-center gap-2 text-[22px]">
              <MarkIcon /> Saqlandi
            </div>
          )}
          <PhoneOverlay state={hand && !rect ? null : phone} portrait={portrait} onAnswer={() => game.current?.answerPhone()} screenRect={hand ? rect : null} keysHint={!IS_TOUCH} />
          <Caption line={line} onSkip={() => game.current?.skipLine()} />
          {key && <KeyIcon className="st-in pointer-events-none absolute left-5 top-6" />}
          {IS_TOUCH && (
            <div className="absolute right-4 top-4 z-30 flex gap-3">
              <button type="button" aria-label="Fonar" className={`st-round ${torch ? '' : 'is-off'}`} onClick={() => game.current?.toggleTorch()}>
                <TorchIcon on={torch} />
              </button>
              <button type="button" aria-label="Pauza" className="st-round" onClick={() => game.current?.pause()}>
                <PauseIcon />
              </button>
            </div>
          )}
        </>
      )}

      {phase === 'paused' && (
        <div className="st-panel st-fade z-40">
          {inSettings ? (
            <SettingsPanel value={settings} onChange={onSettings} onBack={() => setInSettings(false)} />
          ) : (
            <Menu focusFirst>
              <Item main onClick={() => game.current?.resume()}>
                Davom etish
              </Item>
              <Item onClick={() => setInSettings(true)}>Sozlamalar</Item>
              <Item onClick={onExit}>Bosh sahifa</Item>
            </Menu>
          )}
        </div>
      )}

      {loading && !failed && (
        <div className="absolute inset-0 z-50 bg-[#06080b]">
          <Backdrop still />
          <div className="absolute inset-0 bg-[#06080b]/45" />
          <div className="absolute bottom-[9%] left-[max(28px,6vw)] flex items-end gap-6">
            <Led n={Math.min(99, ratio * 100)} size={64} />
            <div>
              <div className="st-head text-[34px] leading-none">Kechki navbatchi</div>
              <div className="mt-2 flex items-center gap-2 text-[15px]" style={{ color: 'var(--dim)' }}>
                <HeadphonesIcon /> Quloqchin bilan yaxshiroq
              </div>
            </div>
          </div>
        </div>
      )}

      {failed && (
        <div className="st-panel z-50">
          <p className="mb-4 max-w-sm text-[17px]">Bu qurilmada 3D ochilmadi. Brauzerni yangilab ko‘ring.</p>
          <Menu focusFirst>
            <Item main onClick={onExit}>Bosh sahifa</Item>
          </Menu>
        </div>
      )}

      {stats && (
        <div className="st-fade absolute inset-0 z-50 bg-[#06080b]">
          <Backdrop still />
          <div className="st-panel">
            <h2 className="st-head text-[clamp(40px,9vh,76px)] leading-none">Kechki navbatchi</h2>
            <div className="st-head mb-7 mt-4 flex items-center gap-4 text-[24px]" style={{ color: 'var(--dim)' }}>
              <Led n={20} size={34} />
              <ClockIcon /> {mmss(stats.seconds)}
            </div>
            <Menu focusFirst>
              <Item main onClick={onExit}>
                Bosh sahifa
              </Item>
            </Menu>
          </div>
        </div>
      )}
    </div>
  );
}
