import { useKeptTextures } from '../../engine/pbrTextures';
import { loadTextures, textureKey } from '../../engine/textureCache';
import { useEffect, useRef, useState } from 'react';
import type { Line, PhoneState } from '../navbatchi/story';
import PhoneOverlay from '../PhoneOverlay';
import Caption from '../ui/Caption';
import { Backdrop } from '../ui/Home';
import sardor from '../ui/art/sardor.webp';
import sardorFace from '../ui/art/sardor-s.webp';
import chapterArt from '../ui/art/chapter1.webp';
import { DragIcon, Icon, StickIcon } from '../ui/icons';
import { click, Item, Journal, Menu, Settings, useHoverTick } from '../ui/Menu';
import { Album, Print } from '../ui/Photos';
import type { StorySettings } from '../ui/settings';
import { IS_TOUCH, MaktabGame, type Joystick, type Phase } from './MaktabGame';
import { TRACES } from './traces';

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const Key = ({ children }: { children: string }) => <kbd className="st-cap">{children}</kbd>;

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
      <div className="grid w-[120px] grid-cols-3 gap-[6px]">
        <span />
        <Key>W</Key>
        <span />
        <Key>A</Key>
        <Key>S</Key>
        <Key>D</Key>
      </div>
      <div className="flex items-center gap-3 text-[21px]">
        <Key>Shift</Key> yugurish
      </div>
      <div className="flex items-center gap-3 text-[21px]">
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
  const [key, setKey] = useState(false);
  const [torch, setTorch] = useState(true);
  const [joy, setJoy] = useState<Joystick | null>(null);
  const [guide, setGuide] = useState(false);
  const [saved, setSaved] = useState(0);
  const [controls, setControls] = useState(false);
  const [failed, setFailed] = useState(false);
  const [camera, setCamera] = useState(false);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [shot, setShot] = useState<string | null>(null);
  const [album, setAlbum] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    const debug = window.location.hash.includes('debug');
    let g: MaktabGame | null = null;
    let gone = false;
    const begin = () => {
      if (gone || !host.current) return;
      try {
        g = makeGame(host.current);
      } catch {
        setFailed(true);
        return;
      }
      game.current = g;
      if (debug) (window as unknown as { __km: MaktabGame }).__km = g;
    };
    // the pictures of the walls and floors kept from the last visit, if there are any
    const wait = new Promise<null>((ok) => setTimeout(() => ok(null), /ichki-maktab-debug/.test(location.hash) ? 60000 : 5000));
    void Promise.race([loadTextures(textureKey()).catch((e) => {
        console.warn('kept textures', e);
        return null;
      }), wait]).then((kept) => {
      if (gone) return;
      useKeptTextures(kept);
      begin();
    });
    return () => {
      gone = true;
      game.current = null;
      g?.dispose();
    };
  }, []);

  const makeGame = (el: HTMLDivElement) =>
    new MaktabGame(el, {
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
        onCamera: setCamera,
        onPhotos: (all, fresh) => {
          setPhotos(all);
          setShot(fresh);
        },
      });

  useEffect(() => game.current?.applySettings(settings), [settings]);
  useEffect(() => {
    if (phase !== 'paused') setLeaving(false);
  }, [phase]);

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

  useEffect(() => {
    if (!shot) return;
    const t = window.setTimeout(() => setShot(null), 3800);
    return () => window.clearTimeout(t);
  }, [shot]);

  const loading = phase === 'loading' || phase === 'ready';
  const go = (f: () => void) => () => {
    click(settings.volume);
    f();
  };
  const stats = phase === 'finished' ? game.current?.stats : null;
  const hover = useHoverTick(settings.volume);

  return (
    <div className="st" onPointerOver={hover}>
      <div ref={host} className="absolute inset-0" />

      {phase === 'playing' && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/55" />
          {joy && (
            <>
              <div className="st-stick" style={{ left: joy.ox, top: joy.oy }} />
              <div className="st-knob" style={{ left: joy.ox + joy.dx, top: joy.oy + joy.dy }} />
            </>
          )}
          {controls && <Controls />}
          {guide && (
            <div className="st-in pointer-events-none absolute left-1/2 top-[12%] z-20 -translate-x-1/2">
              <div className="st-note">
                <div>
                  <Icon name="down" size={38} /> Hammasi joyida
                </div>
                <div>
                  <Icon name="up" size={38} /> Nimadir o‘zgargan
                </div>
              </div>
            </div>
          )}
          {saved > 0 && (
            <div key={saved} className="st-in pointer-events-none absolute left-1/2 top-[12%] z-20 -translate-x-1/2">
              <div className="st-note">
                <div className="st-head text-[25px]">
                  <Icon name="bell" size={38} className="st-ring" /> Saqlandi
                </div>
              </div>
            </div>
          )}
          {camera && (
            <button type="button" aria-label="Suratga olish" className="st-shoot st-in" onClick={() => game.current?.act()}>
              <span className="st-round">
                <Icon name="camera" size={34} />
              </span>
              {!IS_TOUCH && <Key>E</Key>}
            </button>
          )}
          {shot && (
            <div key={shot} className="pointer-events-none absolute inset-0 z-[25]">
              <div className="st-flash" />
              <div className="st-drop">
                <Print src={photos[shot]} />
              </div>
            </div>
          )}
          <PhoneOverlay state={hand && !rect ? null : phone} portrait={sardorFace} poster={sardor} onAnswer={() => game.current?.answerPhone()} onHangUp={() => game.current?.hangUp()} screenRect={hand ? rect : null} keysHint={!IS_TOUCH} />
          <Caption line={line} onSkip={() => game.current?.skipLine()} />
          {key && <Icon name="key" size={52} className="st-in pointer-events-none absolute left-6 top-5" />}
          {IS_TOUCH && (
            <div className="absolute right-4 top-4 z-30 flex gap-3">
              <button type="button" aria-label="Fonar" className={`st-round ${torch ? '' : 'is-off'}`} onClick={() => game.current?.toggleTorch()}>
                <Icon name="torch" />
              </button>
              <button type="button" aria-label="Pauza" className="st-round" onClick={() => game.current?.pause()}>
                <Icon name="pause" size={22} />
              </button>
            </div>
          )}
        </>
      )}

      {phase === 'paused' && album && <Album photos={photos} total={TRACES} onBack={() => setAlbum(false)} />}
      {phase === 'paused' && leaving && (
        <Journal
          left={<p>Bosh sahifaga chiqasanmi? O‘yin saqlanadi.</p>}
          right={
            <Menu focusFirst>
              <Item plate main onClick={go(() => setLeaving(false))}>Qolish</Item>
              <Item
                plate
                onClick={go(() => {
                  game.current?.save();
                  onExit();
                })}
              >
                Chiqish
              </Item>
            </Menu>
          }
        />
      )}
      {phase === 'paused' && !album && !leaving && (
        <Journal
          left={
            <>
              <Menu focusFirst>
                <Item onClick={go(() => game.current?.resume())}>Davom etish</Item>
                {Object.keys(photos).length > 0 && <Item onClick={go(() => setAlbum(true))}>Suratlar</Item>}
                <Item onClick={go(() => setLeaving(true))}>Bosh sahifa</Item>
              </Menu>
              {/* the latest photographs lie on the page */}
              <div className="st-few">
                {Object.keys(photos).slice(-3).map((id) => (
                  <button key={id} type="button" tabIndex={-1} aria-label="Suratlar" onClick={go(() => setAlbum(true))}>
                    <Print src={photos[id]} />
                  </button>
                ))}
              </div>
            </>
          }
          right={<Settings value={settings} onChange={onSettings} />}
        />
      )}

      {loading && !failed && (
        <div className="absolute inset-0 z-50 bg-[#05080c]">
          <Backdrop still />
          <div className="absolute inset-0 bg-[#05080c]/55" />
          <div className="st-load">
            <div className="st-card">
              <img src={chapterArt} alt="" draggable={false} />
            </div>
            <div>
              <h2 className="st-head st-brass">Kechki navbatchi</h2>
              <div className="st-rail" role="progressbar" aria-valuenow={Math.round(ratio * 100)}>
                <i style={{ transform: `scaleX(${ratio})` }} />
                <Icon name="bell" size={36} style={{ left: `${ratio * 100}%` }} />
              </div>
              <div className="st-hint">
                <Icon name="phones" size={26} /> Quloqchin bilan yaxshiroq
              </div>
            </div>
          </div>
        </div>
      )}

      {failed && (
        <Journal
          left={<p>Bu qurilmada 3D ochilmadi. Brauzerni yangilab ko‘ring.</p>}
          right={
            <Menu focusFirst>
              <Item onClick={onExit}>Bosh sahifa</Item>
            </Menu>
          }
        />
      )}

      {stats && (
        <div className="st-fade absolute inset-0 z-50 bg-[#05080c]">
          <Backdrop still />
          <Journal
            left={
              <>
                <p>Kechki navbatchi</p>
                <p className="mt-[0.6em] flex items-center gap-3">
                  <Icon name="clock" size={34} style={{ filter: 'brightness(0.45)' }} /> {mmss(stats.seconds)}
                </p>
                <p className="mt-[0.3em] flex items-center gap-3">
                  <Icon name="camera" size={34} style={{ filter: 'brightness(0.45)' }} /> {stats.traces} / {TRACES}
                </p>
              </>
            }
            right={
              <Menu focusFirst>
                <Item onClick={onExit}>Bosh sahifa</Item>
              </Menu>
            }
          />
        </div>
      )}
    </div>
  );
}
