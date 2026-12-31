import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronRight, Clock, Eye, FastForward, Lock, LogOut, MessageCircle, Pause, Play, Repeat, RotateCcw, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { IS_TOUCH, NavbatchiGame, type FinishStats, type GamePhase, type PromptKind } from './navbatchi/NavbatchiGame';
import { renderPortrait } from './navbatchi/people';
import type { Line, PhoneState } from './navbatchi/story';
import PhoneOverlay from './PhoneOverlay';
import Subtitle from './Subtitle';
import MaktabStory from './maktab/MaktabStory';

type Screen = 'hub' | 'game';

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function IconButton({ onClick, children, primary }: { onClick: () => void; children: React.ReactNode; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex h-14 w-14 items-center justify-center rounded-full border transition ${
        primary
          ? 'border-white/80 bg-white text-black hover:bg-white/85'
          : 'border-white/25 bg-white/5 text-white hover:bg-white/15'
      }`}
    >
      {children}
    </button>
  );
}

/** The classroom key you carry: a drawn brass key with its numbered tag. */
function KeyBadge() {
  return (
    <div className="pointer-events-none absolute left-4 top-4 z-20 animate-[kn-drop_0.5s_ease-out] rounded-2xl border border-white/15 bg-black/40 p-2 backdrop-blur-md">
      <svg viewBox="0 0 64 40" width="64" height="40" aria-hidden>
        <defs>
          <linearGradient id="kb-brass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6d98a" />
            <stop offset="1" stopColor="#b8892e" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="20" r="9" fill="none" stroke="#c9ced6" strokeWidth="2.2" />
        <circle cx="24" cy="20" r="6.5" fill="url(#kb-brass)" />
        <circle cx="24" cy="20" r="2.4" fill="#1a1712" />
        <path d="M30 18.2 H52 V21.8 H49 V26 H46 V21.8 H43 V24.5 H40 V21.8 H30 Z" fill="url(#kb-brass)" />
        <g transform="rotate(-18 8 31)">
          <rect x="1" y="27" width="17" height="9" rx="2" fill="#e8e2d2" />
          <text x="9.5" y="34" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#2b2b2b" fontFamily="system-ui">202</text>
        </g>
      </svg>
    </div>
  );
}

/** Her phone from the guard's box, in a blue case with a "D.K." sticker: tap to look at it. */
function HerPhoneBadge({ onOpen, top }: { onOpen: () => void; top: number }) {
  return (
    <button
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onOpen}
      className="absolute left-4 z-20 animate-[kn-drop_0.5s_ease-out] rounded-2xl border border-white/20 bg-black/40 p-1.5 backdrop-blur-md active:bg-white/20"
      style={{ top }}
    >
      <svg viewBox="0 0 40 56" width="30" height="42" aria-hidden>
        <defs>
          <linearGradient id="hp-case" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8db6f0" />
            <stop offset="1" stopColor="#3f72c4" />
          </linearGradient>
        </defs>
        <rect x="3" y="2" width="34" height="52" rx="7" fill="url(#hp-case)" />
        <rect x="6" y="5" width="12" height="12" rx="3.5" fill="#2b4f8f" />
        <circle cx="10" cy="9" r="2" fill="#0d1220" />
        <circle cx="10" cy="14" r="2" fill="#0d1220" />
        <circle cx="15" cy="11.5" r="2" fill="#0d1220" />
        <rect x="11" y="33" width="18" height="10" rx="2" fill="#f6f1e2" />
        <text x="20" y="40.6" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#1f3c6e" fontFamily="system-ui">D.K.</text>
      </svg>
    </button>
  );
}

/** What you can say: a short list of lines to pick from (tap, or keys 1..n). */
function Choices({ opts, onPick }: { opts: string[]; onPick: (i: number) => void }) {
  return (
    <div className="absolute inset-x-0 bottom-[14%] z-40 flex justify-center px-4 md:bottom-16">
      <div className="flex w-full max-w-md flex-col gap-2">
        {opts.map((o, i) => (
          <button
            key={o}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onPick(i)}
            className="flex animate-[kn-fade_0.3s_ease-out_both] items-center gap-3 rounded-2xl border border-white/20 bg-black/60 px-4 py-3 text-left text-[16px] leading-snug text-white backdrop-blur-md active:bg-white/20 md:hover:bg-white/10"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {!IS_TOUCH && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15 text-[13px] font-semibold">{i + 1}</span>}
            <span className="flex-1">{o}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Pictures of her traces you've found: five slots, filled in the order found. */
function ClueGallery({ found, thumbs, top, slots = 5 }: { found: string[]; thumbs: Record<string, string>; top: boolean; slots?: number }) {
  return (
    <div className={`pointer-events-none absolute left-4 z-20 flex gap-1.5 ${top ? 'top-[76px]' : 'top-4'}`}>
      {Array.from({ length: Math.max(slots, found.length) }, (_, i) => {
        const id = found[i];
        return (
          <div
            key={i}
            className={`h-10 w-10 overflow-hidden rounded-lg border ${id ? 'animate-[kn-drop_0.5s_ease-out] border-white/40' : 'border-white/15 bg-black/30'}`}
          >
            {id && <img src={thumbs[id]} alt="" className="h-full w-full object-cover" />}
          </div>
        );
      })}
    </div>
  );
}

function NavbatchiScreen({ onExit }: { onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<NavbatchiGame | null>(null);
  const [phase, setPhase] = useState<GamePhase>('loading');
  const [fade, setFade] = useState<{ o: number; c: 'black' | 'white' }>({ o: 0, c: 'black' });
  const [stats, setStats] = useState<FinishStats | null>(null);
  const [muted, setMuted] = useState(false);
  const [fx, setFx] = useState(!IS_TOUCH);
  const [joy, setJoy] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [started, setStarted] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const [phone, setPhone] = useState<PhoneState>(null);
  const [lastPhone, setLastPhone] = useState<PhoneState>(null);
  const [epi, setEpi] = useState(0);
  const [portrait, setPortrait] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [next, setNext] = useState(false);
  const [hClock, setHClock] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<PromptKind | null>(null);
  const [choices, setChoices] = useState<string[] | null>(null);
  const [herPhone, setHerPhone] = useState(false);
  const [title2, setTitle2] = useState(false);
  const [hand, setHand] = useState(false);
  const [phoneRect, setPhoneRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [clues, setClues] = useState<{ found: string[]; thumbs: Record<string, string> }>({ found: [], thumbs: {} });

  useEffect(() => {
    let alive = true;
    void renderPortrait().then((u) => alive && setPortrait(u));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!host.current) return;
    const g = new NavbatchiGame(host.current, {
      onPhase: setPhase,
      onFinish: setStats,
      onFade: (o, c) => setFade({ o, c }),
      onJoystick: setJoy,
      onLine: setLine,
      onPhone: (p) => {
        setPhone(p);
        if (p) setLastPhone(p);
      },
      onEpilogue: setEpi,
      onKey: setHasKey,
      onClues: (found, thumbs) => setClues({ found, thumbs }),
      onClock: setHClock,
      onPhoneRect: setPhoneRect,
      onHand: () => setHand(true),
      onPrompt: setPrompt,
      onChoices: setChoices,
      onItem: setHerPhone,
    });
    game.current = g;
    if (window.location.hash.includes('debug')) (window as unknown as { __kn: NavbatchiGame }).__kn = g;
    return () => g.dispose();
  }, []);

  const start = () => {
    setStarted(true);
    game.current?.start();
  };

  return (
    <div className="fixed inset-0 bg-black text-white">
      <div ref={host} className="absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: fade.c === 'white' ? '#f4f1e8' : '#000', opacity: fade.o }}
      />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60" />
      )}

      {phase === 'playing' && IS_TOUCH && (
        <button
          onClick={() => game.current?.pause()}
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white/80"
        >
          <Pause className="h-5 w-5" />
        </button>
      )}

      {phase === 'playing' && joy && (
        <div className="pointer-events-none absolute" style={{ left: joy.ox - 60, top: joy.oy - 60 }}>
          <div className="relative h-[120px] w-[120px] rounded-full border-2 border-white/25 bg-black/25">
            <div
              className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/70"
              style={{ transform: `translate(calc(-50% + ${joy.dx}px), calc(-50% + ${joy.dy}px))` }}
            />
          </div>
        </div>
      )}

      {(phase === 'playing' || phase === 'finale') && (
        <>
          <PhoneOverlay
            state={hand && !phoneRect ? null : phone}
            portrait={portrait}
            onAnswer={() => game.current?.answerPhone()}
            centered={!!hClock}
            date={hClock ? '25-may' : undefined}
            screenRect={hand ? phoneRect : null}
            onReply={(i) => game.current?.smsReply(i)}
            onDigit={(d) => game.current?.phoneDigit(d)}
            onBack={() => game.current?.phoneBack()}
            onClose={hClock ? () => game.current?.phoneClose() : undefined}
            keysHint={!IS_TOUCH}
          />
          <Subtitle line={line} onSkip={() => game.current?.skipLine()} />
          {choices && phase === 'playing' && <Choices opts={choices} onPick={(i) => game.current?.choose(i)} />}
          {herPhone && hClock && <HerPhoneBadge onOpen={() => game.current?.openHerPhone()} top={clues.found.length ? 64 : 16} />}
          {hasKey && <KeyBadge />}
          {clues.found.length > 0 && <ClueGallery found={clues.found} thumbs={clues.thumbs} top={hasKey} slots={hClock ? 0 : 5} />}
          {hClock && (
            <div className={`pointer-events-none absolute top-4 z-20 flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1.5 text-white/90 backdrop-blur ${IS_TOUCH ? 'right-[68px]' : 'right-4'}`}>
              <Clock className="h-4 w-4" />
              <span className="font-mono text-[15px] tabular-nums tracking-wide">{hClock}</span>
            </div>
          )}
          {hClock && phase === 'playing' && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                game.current?.setFast(true);
              }}
              onPointerUp={() => game.current?.setFast(false)}
              onPointerLeave={() => game.current?.setFast(false)}
              onPointerCancel={() => game.current?.setFast(false)}
              className={`absolute z-20 flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white/85 active:bg-white/25 ${IS_TOUCH ? 'right-4 top-[72px]' : 'right-4 top-16'}`}
            >
              <FastForward className="h-5 w-5" />
            </button>
          )}
          {prompt && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => game.current?.interact()}
              className="absolute left-1/2 top-[58%] z-30 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full border border-white/40 bg-black/45 text-white backdrop-blur animate-[kn-fade_0.25s_ease-out]"
            >
              {prompt === 'talk' ? <MessageCircle className="h-7 w-7" /> : prompt === 'look' ? <Eye className="h-7 w-7" /> : <BookOpen className="h-7 w-7" />}
            </button>
          )}
        </>
      )}

      {title2 && (
        <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center bg-black text-center animate-[kn-fade_0.4s_ease-out]">
          <div className="text-xs uppercase tracking-[0.4em] text-white/45">Oxirgi qo'ng'iroq · 2</div>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">Halqa</h2>
          <div className="mt-3 text-sm tracking-[0.3em] text-white/50">25-MAY</div>
        </div>
      )}

      {(phase === 'loading' || phase === 'ready') && !started && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 px-6 text-center">
          <div className="text-xs uppercase tracking-[0.4em] text-white/50">Oxirgi qo'ng'iroq · 1</div>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">Kechki navbatchi</h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/70">
            24-may, kech. Ertaga oxirgi qo'ng'iroq. Zalni bezab bo'lgach, maktabda faqat siz va qorovul qoldingiz.
          </p>
          <div className="mt-8">
            {phase === 'loading' ? (
              <div className="h-14 w-14 animate-spin rounded-full border-2 border-white/20 border-t-white" />
            ) : (
              <IconButton onClick={start} primary>
                <Play className="h-6 w-6 translate-x-0.5" />
              </IconButton>
            )}
          </div>
          <button onClick={onExit} className="absolute left-5 top-5 text-white/50 hover:text-white">
            <X className="h-6 w-6" />
          </button>
        </div>
      )}

      {phase === 'paused' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="flex gap-4">
            <IconButton onClick={() => game.current?.resume()} primary>
              <Play className="h-6 w-6 translate-x-0.5" />
            </IconButton>
            <IconButton onClick={() => game.current?.restart()}>
              <RotateCcw className="h-6 w-6" />
            </IconButton>
            <IconButton
              onClick={() => {
                const m = !muted;
                setMuted(m);
                game.current?.setMuted(m);
              }}
            >
              {muted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
            </IconButton>
            <IconButton
              onClick={() => {
                const f = !fx;
                setFx(f);
                game.current?.setPostFx(f);
              }}
            >
              <Sparkles className={`h-6 w-6 ${fx ? '' : 'opacity-40'}`} />
            </IconButton>
            <IconButton onClick={onExit}>
              <LogOut className="h-6 w-6" />
            </IconButton>
          </div>
        </div>
      )}

      {phase === 'finished' && epi >= 2 && epi < 6 && (
        <div className="absolute inset-0 bg-black/25">
          <PhoneOverlay state={hand && !phoneRect ? null : (phone ?? lastPhone)} portrait={portrait} centered date="25-may" screenRect={hand ? phoneRect : null} />
          <Subtitle line={line} light />
        </div>
      )}

      {phase === 'finished' && stats && epi >= 6 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080a] px-6 text-center text-white">
          {!next ? (
            <>
              <div className="text-xs uppercase tracking-[0.4em] text-white/40">Oxirgi qo'ng'iroq · 1</div>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">Kechki navbatchi</h2>
              <div className="mt-3 flex items-center gap-2 text-white/60">
                <Check className="h-4 w-4" />
                <span className="text-sm uppercase tracking-[0.3em]">1-bob tugadi</span>
              </div>
              <div className="mt-6 flex gap-6 text-sm text-white/45">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4" /> {fmt(stats.seconds)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Repeat className="h-4 w-4" /> {stats.loops}
                </span>
                <span className="flex items-center gap-1.5">
                  <X className="h-4 w-4" /> {stats.mistakes}
                </span>
              </div>
              <button
                onClick={() => {
                  setNext(false);
                  setStats(null);
                  setEpi(0);
                  setLastPhone(null);
                  setTitle2(true);
                  window.setTimeout(() => {
                    setTitle2(false);
                    game.current?.startHalqa();
                  }, 2600);
                }}
                className="mt-10 flex h-16 w-16 items-center justify-center rounded-full bg-white text-black transition hover:bg-white/85"
              >
                <ChevronRight className="h-7 w-7" />
              </button>
              <div className="mt-8 flex gap-4">
                <button
                  onClick={() => {
                    setStats(null);
                    setNext(false);
                    setEpi(0);
                    setLastPhone(null);
                    game.current?.restart();
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white/80"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
                <button onClick={onExit} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white/80">
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-xs uppercase tracking-[0.4em] text-white/40">Oxirgi qo'ng'iroq · 2</div>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">Halqa</h2>
              <div className="mt-4 flex items-center gap-2 text-white/50">
                <Lock className="h-4 w-4" />
                <span className="text-sm uppercase tracking-[0.3em]">Tez orada</span>
              </div>
              <button onClick={onExit} className="mt-10 flex h-14 w-14 items-center justify-center rounded-full border border-white/25 text-white/80">
                <LogOut className="h-6 w-6" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function StoryMode() {
  const [screen, setScreen] = useState<Screen>('hub');

  const leave = () => {
    window.location.hash = '';
    window.location.reload();
  };

  if (window.location.hash.startsWith('#/ichki-maktab')) return <MaktabStory onLeave={leave} />;
  if (screen === 'game') return <NavbatchiScreen onExit={() => setScreen('hub')} />;

  return (
    <div className="fixed inset-0 overflow-auto bg-[#07080a] text-white">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-6 py-16">
        <div className="text-xs uppercase tracking-[0.4em] text-white/40">Kasbi · 25-may</div>
        <h1 className="mt-3 text-5xl font-semibold tracking-tight md:text-6xl">Oxirgi qo'ng'iroq</h1>
        <div className="mt-12 grid gap-4">
          <button
            onClick={() => setScreen('game')}
            className="group flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-5 text-left transition hover:border-white/40 hover:bg-white/[0.08]"
          >
            <div>
              <div className="text-sm text-white/40">1</div>
              <div className="text-2xl font-medium">Kechki navbatchi</div>
            </div>
            <Play className="h-7 w-7 text-white/70 group-hover:text-white" />
          </button>
          {['Halqa', "Yo'qolgan sinfdosh"].map((t, i) => (
            <div
              key={t}
              className="flex items-center justify-between rounded-2xl border border-white/5 px-6 py-5 text-white/25"
            >
              <div>
                <div className="text-sm">{i + 2}</div>
                <div className="text-2xl font-medium">{t}</div>
              </div>
              <Lock className="h-6 w-6" />
            </div>
          ))}
        </div>
        <button onClick={leave} className="mt-12 self-start text-white/40 hover:text-white">
          <LogOut className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
