import { useRef } from 'react';
import { BatteryMedium, ChevronLeft, Delete, Lock, MessageCircle, Mic, Pause, Phone, PhoneOff, Play, Send, Signal, User, Volume2, Wifi, X } from 'lucide-react';
import { NAMES, type PhoneState, type Speaker } from './navbatchi/story';

function Avatar({ who, portrait, size }: { who: Speaker; portrait: string | null; size: number }) {
  if (who === 'friend' && portrait)
    return (
      <img
        src={portrait}
        alt=""
        className="rounded-full object-cover ring-2 ring-white/25"
        style={{ width: size, height: size, background: 'radial-gradient(circle at 50% 35%, #5b6b8c, #1c2233)' }}
      />
    );
  return (
    <div
      className="flex items-center justify-center rounded-full ring-2 ring-white/15"
      style={{ width: size, height: size, background: 'linear-gradient(160deg,#4a4f5c,#22252d)' }}
    >
      <User className="text-white/70" style={{ width: size * 0.5, height: size * 0.5 }} />
    </div>
  );
}

/** A voice message: play button, the shape of the sound, its length; the played part lights up. */
function VoiceNote({ sec, played }: { sec: number; played: number }) {
  const bars = [3, 5, 8, 6, 10, 7, 4, 9, 12, 8, 5, 7, 11, 6, 4, 8, 5, 3, 6, 4];
  const playing = played > 0 && played < 1;
  const left = Math.max(0, Math.ceil(sec * (1 - played)));
  return (
    <div className="flex w-[150px] items-center gap-2 py-[1px]">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#1b1e26]">
        {playing ? <Pause className="h-3 w-3" fill="currentColor" /> : <Play className="ml-[1px] h-3 w-3" fill="currentColor" />}
      </span>
      <span className="flex h-4 flex-1 items-center gap-[2px]">
        {bars.map((h, i) => (
          <span key={i} className={`w-[2px] rounded-full ${i / bars.length < played ? 'bg-white' : 'bg-white/35'}`} style={{ height: h + 2 }} />
        ))}
      </span>
      <span className="w-6 shrink-0 text-right text-[10px] tabular-nums text-white/65">0:{String(playing ? left : sec).padStart(2, '0')}</span>
    </div>
  );
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** The player's own phone, drawn on screen for calls and messages. */
export default function PhoneOverlay({
  state,
  portrait,
  onAnswer,
  onHangUp,
  centered,
  date = '24-may',
  screenRect,
  onReply,
  onDigit,
  onBack,
  onClose,
  keysHint,
  poster,
}: {
  state: PhoneState;
  /** A chip under a text was tapped. */
  onReply?: (i: number) => void;
  /** Her lock screen: a digit, delete, put the phone away. */
  onDigit?: (d: string) => void;
  onBack?: () => void;
  onClose?: () => void;
  /** Show the number keys (1, 2) on reply chips: for a keyboard. */
  keysHint?: boolean;
  portrait: string | null;
  /** The friend's picture, filling the screen while he calls. */
  poster?: string;
  onAnswer?: () => void;
  /** The red button during a call. */
  onHangUp?: () => void;
  centered?: boolean;
  date?: string;
  /** Where the 3D phone in the player's hand shows its screen (px): the content is drawn there, without a frame. */
  screenRect?: { x: number; y: number; w: number; h: number } | null;
}) {
  const show = state !== null;
  // when the phone in the hand goes down, the screen fades out where it was, not in the middle of the view
  const lastRect = useRef(screenRect ?? null);
  const lastState = useRef(state);
  if (screenRect) lastRect.current = screenRect;
  if (state) lastState.current = state;
  if (!screenRect && !show && lastRect.current) screenRect = lastRect.current;
  if (show && !screenRect) lastRect.current = null;
  const s = state ?? (screenRect ? lastState.current : null);
  const inHand = !!screenRect;
  const calling = !!s && (s.mode === 'ringing' || s.mode === 'call' || s.mode === 'ended');
  const full = calling && s.who === 'friend' ? poster : undefined;
  return (
    <div
      className={`st-phone pointer-events-none absolute z-30 ${inHand ? 'transition-opacity duration-300' : 'transition-all duration-500 ease-out'} ${
        inHand ? '' : centered ? 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2' : 'right-3 top-20 origin-top-right scale-[0.72] md:right-8 md:top-auto md:bottom-24 md:scale-100'
      } ${show ? 'opacity-100' : centered || inHand ? 'opacity-0' : 'translate-y-8 opacity-0'}`}
      style={
        screenRect
          ? {
              left: screenRect.x,
              top: screenRect.y,
              width: 218,
              height: 456,
              transform: `scale(${screenRect.w / 218}, ${screenRect.h / 456})`,
              transformOrigin: 'top left',
            }
          : undefined
      }
    >
      <div
        className={
          inHand
            ? 'relative h-[456px] w-[218px]'
            : 'relative h-[470px] w-[232px] rounded-[40px] border-[7px] border-[#16181d] bg-[#16181d] shadow-[0_30px_80px_rgba(0,0,0,0.65)]'
        }
      >
        {/* side buttons */}
        {!inHand && (
          <>
            <div className="absolute -left-[10px] top-24 h-10 w-[3px] rounded bg-[#2a2d34]" />
            <div className="absolute -left-[10px] top-36 h-14 w-[3px] rounded bg-[#2a2d34]" />
            <div className="absolute -right-[10px] top-32 h-16 w-[3px] rounded bg-[#2a2d34]" />
          </>
        )}
        <div
          className={`relative h-full w-full overflow-hidden text-white ${inHand ? 'rounded-[18px]' : 'rounded-[33px]'}`}
          style={{
            background:
              s?.mode === 'sms'
                ? 'radial-gradient(120% 70% at 20% 0%, #3b4a7a 0%, #161b33 45%, #07080f 100%)'
                : s?.mode === 'lock'
                  ? 'radial-gradient(110% 60% at 70% 10%, #6aa0e8 0%, #2f5ea8 38%, #13254a 75%, #0a1226 100%)'
                  : s?.mode === 'thread'
                    ? '#0b0d12'
                    : 'linear-gradient(180deg,#1d2433 0%,#0c0f17 60%,#07080c 100%)',
          }}
        >
          {/* stars on the night wallpaper */}
          {s?.mode === 'sms' && (
            <div
              className="absolute inset-0 opacity-60"
              style={{
                backgroundImage:
                  'radial-gradient(1px 1px at 20% 30%, #fff8 50%, transparent 51%), radial-gradient(1px 1px at 70% 18%, #fff6 50%, transparent 51%), radial-gradient(1.5px 1.5px at 45% 55%, #fff5 50%, transparent 51%), radial-gradient(1px 1px at 85% 62%, #fff7 50%, transparent 51%), radial-gradient(1px 1px at 12% 75%, #fff5 50%, transparent 51%)',
              }}
            />
          )}
          {full && (
            <>
              <img src={full} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(4,10,16,0.55),transparent_16%,transparent_38%,rgba(4,12,18,0.72)_62%,rgba(3,8,12,0.94))]" />
            </>
          )}
          {/* island */}
          <div className="absolute left-1/2 top-2 h-[22px] w-[74px] -translate-x-1/2 rounded-full bg-black" />
          {/* status bar */}
          <div className="relative flex items-center justify-between px-6 pt-[10px] text-[12px] font-semibold">
            <span>{s?.time ?? ''}</span>
            <span className="flex items-center gap-1 opacity-90">
              <Signal className="h-3 w-3" />
              <Wifi className="h-3 w-3" />
              <BatteryMedium className="h-4 w-4" />
            </span>
          </div>

          {s && (s.mode === 'ringing' || s.mode === 'call' || s.mode === 'ended') && (
            <div className={`relative flex h-full flex-col items-center ${full ? (s.mode === 'ringing' ? 'pt-[222px]' : 'pt-[216px]') : 'pt-14'}`}>
              <div className={full ? 'hidden' : 'relative'}>
                {s.mode === 'ringing' && (
                  <>
                    <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/25" />
                    <span className="absolute -inset-3 animate-pulse rounded-full border border-emerald-300/20" />
                  </>
                )}
                <Avatar who={s.who} portrait={portrait} size={s.mode === 'ringing' ? 104 : 84} />
              </div>
              <div className="mt-5 text-[26px] font-semibold tracking-tight">{NAMES[s.who]}</div>
              <div className="mt-1 h-5 text-[14px] text-white/60">
                {s.mode === 'ringing' ? (
                  <Phone className="mx-auto h-4 w-4 animate-pulse" />
                ) : (
                  <span className={s.mode === 'ended' ? 'text-rose-300/80' : ''}>{mmss(s.seconds)}</span>
                )}
              </div>
              {s.mode === 'call' && (
                <div className={`mt-4 flex h-8 items-end gap-[5px] ${s.glitch ? 'opacity-40' : ''}`}>
                  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                    <span
                      key={i}
                      className="w-[5px] rounded-full bg-emerald-300/80"
                      style={{ animation: `kn-wave ${0.5 + (i % 3) * 0.17}s ease-in-out ${i * 0.07}s infinite alternate`, height: 8 }}
                    />
                  ))}
                </div>
              )}
              {s.mode === 'ringing' ? (
                <div className="absolute bottom-16 flex w-full justify-around px-8">
                  <div className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-rose-500">
                    <PhoneOff className="h-6 w-6" />
                  </div>
                  <button
                    onClick={onAnswer}
                    className="pointer-events-auto flex h-[58px] w-[58px] animate-bounce items-center justify-center rounded-full bg-emerald-500"
                  >
                    <Phone className="h-6 w-6" />
                  </button>
                </div>
              ) : (
                <div className="absolute bottom-10 flex w-full flex-col items-center gap-5">
                  <div className={full ? 'hidden' : 'flex gap-6 text-white/80'}>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
                      <Mic className="h-5 w-5" />
                    </div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
                      <Volume2 className="h-5 w-5" />
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Tugatish"
                    disabled={s.mode !== 'call' || !onHangUp}
                    onClick={onHangUp}
                    className={`flex h-[58px] w-[58px] items-center justify-center rounded-full ${s.mode === 'ended' ? 'bg-white/15' : 'bg-rose-500'} ${s.mode === 'call' && onHangUp ? 'pointer-events-auto' : ''}`}
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                </div>
              )}
            </div>
          )}

          {s && s.mode === 'sms' && (
            <div className="relative flex h-full flex-col items-center pt-10">
              <div className="text-[13px] font-medium text-white/70">{date}</div>
              <div className="text-[64px] font-semibold leading-none tracking-tight">{s.time}</div>
              <div className="mt-10 w-[92%] animate-[kn-drop_0.45s_ease-out] rounded-2xl bg-white/15 p-3 backdrop-blur-xl">
                <div className="flex items-center gap-2 text-[11px] text-white/60">
                  <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-500">
                    <MessageCircle className="h-3 w-3 text-white" />
                  </span>
                  <span className="flex-1" />
                  <span>{s.time}</span>
                </div>
                <div className="mt-2 flex gap-2.5">
                  <Avatar who={s.who} portrait={portrait} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold">{NAMES[s.who]}</div>
                    <div className="mt-0.5 text-[13px] leading-snug text-white/90">{s.text}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
          {s && s.mode === 'list' && (
            <div className="relative flex h-full flex-col px-4 pt-6">
              <div className="flex flex-col items-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-600 text-xl font-semibold">
                  {s.title}
                </div>
                <div className="mt-2 text-[15px] font-semibold">{s.title}</div>
                <div className="text-[11px] text-white/50">{s.members.length}</div>
              </div>
              <div className="mt-4 flex-1 overflow-hidden rounded-2xl bg-white/[0.06]">
                {s.members.map((m, i) => (
                  <div
                    key={m}
                    className="flex animate-[kn-fade_0.4s_ease-out_both] items-center gap-2.5 border-b border-white/5 px-3 py-[5px] text-[12.5px]"
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold"
                      style={{ background: `hsl(${(i * 47) % 360} 45% 42%)` }}
                    >
                      {m[0]}
                    </span>
                    {m}
                  </div>
                ))}
              </div>
            </div>
          )}

          {s && s.mode === 'thread' && (
            <div key={s.who} className={`relative flex h-full flex-col ${s.glitch ? 'st-glitch' : 'animate-[kn-fade_0.5s_ease-out_both]'}`}>
              <div className="mt-2 flex items-center gap-2 border-b border-white/10 px-3 pb-2">
                {onClose ? (
                  <button onClick={onClose} className="pointer-events-auto -ml-1 flex h-7 w-7 items-center justify-center rounded-full text-sky-400">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                ) : (
                  <ChevronLeft className="h-5 w-5 text-sky-400/60" />
                )}
                <Avatar who={s.who} portrait={portrait} size={30} />
                <div className="min-w-0 flex-1 truncate text-[14px] font-semibold">{NAMES[s.who]}</div>
              </div>
              <div className="flex flex-1 flex-col justify-end gap-1.5 overflow-hidden px-3 pb-3">
                {s.msgs.map((m, i) => (
                  <div key={i} className={`flex flex-col ${m.me ? 'items-end' : 'items-start'} animate-[kn-fade_0.35s_ease-out_both]`}>
                    {m.time && <div className="mb-1 w-full text-center text-[10px] text-white/40">{m.time}</div>}
                    <div
                      className={`max-w-[82%] rounded-[16px] px-3 py-[7px] text-[13px] leading-snug ${
                        m.me ? 'rounded-br-[5px] bg-[#2f7cf6] text-white' : 'rounded-bl-[5px] bg-white/[0.13] text-white/95'
                      }`}
                    >
                      {m.voice ? <VoiceNote sec={m.voice} played={s.play ?? 0} /> : m.text}
                    </div>
                  </div>
                ))}
              </div>
              {s.replies && s.replies.length > 0 ? (
                <div className="flex flex-col gap-1.5 px-3 pb-8">
                  {s.replies.map((r, i) => (
                    <button
                      key={r}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onReply?.(i)}
                      className="pointer-events-auto flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-[7px] text-left text-[12.5px] text-sky-100 active:bg-sky-500/40"
                    >
                      {keysHint && <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-white/15 text-[10px] font-semibold">{i + 1}</span>}
                      <span className="flex-1">{r}</span>
                      <Send className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    </button>
                  ))}
                  {onClose && (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={onClose}
                      className="pointer-events-auto mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/60"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="mx-3 mb-8 flex items-center gap-2 rounded-full border border-white/10 px-3 py-[7px] text-white/25">
                  <span className="flex-1" />
                  <Send className="h-3.5 w-3.5" />
                </div>
              )}
            </div>
          )}

          {s && s.mode === 'lock' && (
            <div className="relative flex h-full flex-col items-center pt-7">
              <Lock className="h-4 w-4 text-white/80" />
              <div className="mt-1 text-[44px] font-semibold leading-none tracking-tight">{s.time}</div>
              <div key={s.wrong} className={`mt-5 flex gap-3.5 ${s.wrong > 0 && !s.entered ? 'animate-[kn-shake_0.4s_ease-in-out]' : ''}`}>
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={`h-3 w-3 rounded-full border border-white/80 ${i < s.entered.length ? 'bg-white' : ''}`} />
                ))}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-x-4 gap-y-3">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map((k, i) =>
                  k === '' ? (
                    <span key={i} />
                  ) : (
                    <button
                      key={i}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => (k === '<' ? onBack?.() : onDigit?.(k))}
                      className={`pointer-events-auto flex h-[50px] w-[50px] items-center justify-center rounded-full text-[22px] font-light ${
                        k === '<' ? 'text-white/80' : 'bg-white/[0.16] backdrop-blur active:bg-white/40'
                      }`}
                    >
                      {k === '<' ? <Delete className="h-5 w-5" /> : k}
                    </button>
                  ),
                )}
              </div>
              {onClose && (
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onClose}
                  className="pointer-events-auto absolute bottom-7 flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white/75"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
          {s && s.mode === 'photo' && (
            <div className="relative flex h-full flex-col items-center justify-center bg-black px-2">
              <img src={s.image} alt="" className="w-full animate-[kn-fade_0.6s_ease-out] rounded-lg" />
            </div>
          )}
          {/* home indicator */}
          <div className="absolute bottom-2 left-1/2 h-[4px] w-[90px] -translate-x-1/2 rounded-full bg-white/70" />
        </div>
      </div>
    </div>
  );
}
