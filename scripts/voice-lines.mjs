// Lists every voiced line of the story with its id, speaker and VoiceLab voice:
//   node scripts/voice-lines.mjs > public/audio/voice/lines.json
// The ids match src/story/navbatchi/voice.ts. Thoughts and the player's own lines are left out.
import fs from 'node:fs';

const VOICES = {
  guard: 'voice_2QZX3LFMkNO0lNyrOZ-WwJxK',
  friend: 'voice_M-p5iz9z_kPWNm_C0cFqbC6X',
  teacher: 'voice_2785aabd-21b5-4cc7-9845-2230186ef7d9',
  mom: 'voice_gKYNSZvQDIrNsUYaaAgseK8A',
  unknown: 'voice_3602ec76-5393-43b6-9e0d-784328cb77ba',
  dilnoza: 'voice_3602ec76-5393-43b6-9e0d-784328cb77ba',
};
const id = (who, text) => {
  let h = 0x811c9dc5;
  const s = `${who}|${text}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};
const unq = (q) => JSON.parse(q[0] === '"' ? q : '"' + q.slice(1, -1).replace(/"/g, '\\"').replace(/\\'/g, "'") + '"');
const out = [];
const seen = new Set();
for (const f of ['src/story/navbatchi/story.ts', 'src/story/navbatchi/halqaStory.ts']) {
  const s = fs.readFileSync(f, 'utf8');
  const re = /\{\s*who:\s*'(\w+)',\s*via:\s*'(\w+)',(?:[^{}]*?)text:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
  for (const m of s.matchAll(re)) {
    const [, who, via, q] = m;
    if (via === 'thought' || !VOICES[who]) continue;
    const text = unq(q);
    const k = id(who, text);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ id: k, who, via, voice: VOICES[who], text });
  }
}
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
