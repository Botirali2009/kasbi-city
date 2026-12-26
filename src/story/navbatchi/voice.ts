/**
 * Spoken lines: every voiced line of the story has a recording named by a short hash of who says it and
 * what is said, in public/audio/voice/<id>.mp3 (made with VoiceLab, see scripts/voice-lines.mjs).
 * Lines without a recording simply stay subtitles.
 */
import type { Line, Speaker } from './story';

/** VoiceLab voices picked for each character (the player's own lines and thoughts stay silent). */
export const VOICES: Partial<Record<Speaker, { name: string; id: string }>> = {
  guard: { name: 'Xurshid', id: 'voice_2QZX3LFMkNO0lNyrOZ-WwJxK' },
  friend: { name: "Abdulhay Otaxo'jayev", id: 'voice_M-p5iz9z_kPWNm_C0cFqbC6X' },
  teacher: { name: 'Safiya', id: 'voice_2785aabd-21b5-4cc7-9845-2230186ef7d9' },
  mom: { name: 'Gulbahor', id: 'voice_gKYNSZvQDIrNsUYaaAgseK8A' },
  unknown: { name: 'Nozima', id: 'voice_3602ec76-5393-43b6-9e0d-784328cb77ba' },
  dilnoza: { name: 'Nozima', id: 'voice_3602ec76-5393-43b6-9e0d-784328cb77ba' },
};

/** Is this line spoken out loud by someone with a voice? */
export function isVoiced(l: Line): boolean {
  return l.via !== 'thought' && !!VOICES[l.who];
}

/** Stable id of a line: FNV-1a of "who|text", 8 hex digits. The intercom uses the speaker's own voice. */
export function voiceId(l: Pick<Line, 'who' | 'text'>): string {
  let h = 0x811c9dc5;
  const s = `${l.who}|${l.text}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
