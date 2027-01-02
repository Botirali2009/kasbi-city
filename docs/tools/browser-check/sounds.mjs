// Look for recorded chalk-on-board sounds on Wikimedia Commons that are CC0 or public domain: node sounds.mjs <out>
import fs from 'node:fs';
const OUT = process.argv[2] ?? 'out';
fs.mkdirSync(`${OUT}/snd`, { recursive: true });
const api = 'https://commons.wikimedia.org/w/api.php';
const UA = { 'User-Agent': 'kasbi-city-sound-check/1.0 (https://github.com/Botirali2009/kasbi-city)' };
const seen = new Map();
for (const q of ['chalk blackboard ogg', 'chalk blackboard wav', 'chalkboard writing sound', 'chalk on blackboard', 'chalk blackboard', 'chalk writing', 'chalkboard', 'writing on blackboard', 'chalk board sound', 'marker whiteboard writing', 'chalk']) {
  const u = `${api}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=LicenseShortName|Artist|ImageDescription`;
  const r = await fetch(u, { headers: UA }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  const pages = Object.values(r?.query?.pages ?? {});
  console.log(q, r.error ? JSON.stringify(r.error).slice(0, 200) : `${pages.length} files, audio ${pages.filter((p) => p.imageinfo?.[0]?.mime?.startsWith('audio')).length}`);
  for (const p of Object.values(r?.query?.pages ?? {})) {
    const ii = p.imageinfo?.[0];
    if (!ii || !ii.mime?.startsWith('audio') || seen.has(p.title)) continue;
    seen.set(p.title, { title: p.title, url: ii.url, size: ii.size, mime: ii.mime, lic: ii.extmetadata?.LicenseShortName?.value ?? '?', desc: (ii.extmetadata?.ImageDescription?.value ?? '').replace(/<[^>]+>/g, '').slice(0, 120) });
  }
}
const list = [...seen.values()];
fs.writeFileSync(`${OUT}/sounds.txt`, list.map((s) => `${s.lic}\t${s.size}\t${s.title}\t${s.url}\t${s.desc}`).join('\n') + '\n');
let n = 0;
for (const s of list) {
  if (!/cc0|public domain|pd/i.test(s.lic) || s.size > 6e6 || n >= 10) continue;
  const name = s.title.replace(/^File:/, '').replace(/[^\w.-]+/g, '_');
  const buf = Buffer.from(await (await fetch(s.url, { headers: UA })).arrayBuffer());
  fs.writeFileSync(`${OUT}/snd/${name}`, buf);
  n++;
}
console.log(`${list.length} found, ${n} downloaded`);
