// ボイスのテイク（tools/gen-voice.mjs が作った <id>-t<番号>.mp3）を測って、採用する物を assets/audio/voice/ へ写す。
// 使い方:
//   node tools/voice-takes.mjs report [--asr] [--dir <テイクの置き場所>]
//       テイクごとに、長さ・頭の無音・途中の無音・最大音量・平均音量を出す。--asr を付けると、ElevenLabs の書き起こしで言葉も確かめる（費用がかかる）。
//       結果は <置き場所>/report.json にも書く（--asr なしで測り直しても、前の書き起こしは残す）。
//   node tools/voice-takes.mjs adopt [--dir <置き場所>] [id=番号 ...]
//       書いた台詞はその番号、書かない台詞は 1 番のテイクを、assets/audio/voice/<id>.mp3 へ写す。
//   node tools/voice-takes.mjs adopt --only [--dir <置き場所>] id=番号 ...
//       書いた台詞だけを写す（ほかの台詞の採用テイクには触らない）。キャラを足したとき・一部だけ録り直したときは、こちらを使う。
//       そのあと node tools/build-audio-manifest.mjs で、切り詰めた版と一覧を作る。
// 数字と書き起こしは、聞いて選ぶ代わりにはならない（読みの間違い・長すぎる間・音割れを見つけるための物）。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VOICE_LINES } from './voice-lines.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const repo = path.resolve(root, '..', '..');
const args = process.argv.slice(2);
const mode = args.shift();
let dir = path.join(repo, 'outputs', 'zannenin-action-voice', 'takes');
let asr = false;
let only = false;
const picks = new Map();
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--dir') dir = path.resolve(args[i += 1] || '');
  else if (args[i] === '--asr') asr = true;
  else if (args[i] === '--only') only = true;
  else if (/^[a-z0-9_]+=\d+$/.test(args[i])) { const [id, n] = args[i].split('='); picks.set(id, Number(n)); }
  else { console.error(`分からない引数: ${args[i]}`); process.exit(1); }
}
const takesOf = (id) => fs.readdirSync(dir).filter((f) => new RegExp(`^${id}-t\\d+\\.mp3$`).test(f)).sort();

function measure(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-40dB:d=0.12,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const e = r.stderr || '';
  const num = (re) => { const m = re.exec(e); return m ? Number(m[1]) : null; };
  const dm = /Duration: (\d+):(\d+):([\d.]+)/.exec(e);
  const dur = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : null;
  const starts = [...e.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...e.matchAll(/silence_end: (-?[\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  // 実際に音として読めた長さ。mp3 は、ファイルに書かれた長さ（Duration）が、読める音より 0.05 秒ほど長いことがある。
  // 終わりの無音かどうかは、こちらで見る（Duration で見ると、終わりの無音が「途中の無音」に数えられてしまう）。
  const tm = [...e.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop();
  const end = tm ? Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3]) : dur;
  // 頭の無音（0秒から始まる無音）、終わりの無音（終わりまで続く無音）、その間でいちばん長い無音
  let head = 0, tail = 0, mid = 0;
  starts.forEach((s, i) => {
    const en = ends[i];
    if (s <= 0.02 && en) head = en[1];
    else if (!en || (end != null && en[0] >= end - 0.03)) tail = end != null ? Math.max(0, end - s) : 0;
    else mid = Math.max(mid, en[1]);
  });
  const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
  return { dur: r2(dur), head: r2(head), tail: r2(tail), mid: r2(mid), voiced: r2(end != null ? end - head - tail : null), max: num(/max_volume: (-?[\d.]+) dB/), mean: num(/mean_volume: (-?[\d.]+) dB/) };
}

async function transcribe(files) {
  try { process.loadEnvFile(path.join(repo, '.env.local')); } catch { /* 無ければ、環境変数だけを見る */ }
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('ElevenLabs の鍵が無い（環境変数 ELEVENLABS_API_KEY）');
  const out = {};
  for (const f of files) {
    try {
      const form = new FormData();
      form.append('model_id', 'scribe_v2');
      form.append('language_code', 'ja');
      form.append('tag_audio_events', 'false');
      form.append('file', new Blob([fs.readFileSync(path.join(dir, f))], { type: 'audio/mpeg' }), f);
      const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: form });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      out[f] = String((await res.json()).text || '').trim();
    } catch (e) { out[f] = `（書き起こし失敗: ${String(e && e.message || e).slice(0, 80)}）`; }
  }
  return out;
}

if (mode === 'report') {
  const reportFile = path.join(dir, 'report.json');
  const old = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : {};
  const files = VOICE_LINES.flatMap((l) => takesOf(l.id));
  const todo = asr ? files.filter((f) => !(old[f] && typeof old[f].asr === 'string' && !old[f].asr.startsWith('（書き起こし失敗'))) : [];
  const texts = todo.length ? await transcribe(todo) : {};
  const report = {};
  for (const l of VOICE_LINES) {
    console.log(`\n${l.id}　「${l.line}」`);
    for (const f of takesOf(l.id)) {
      const m = measure(path.join(dir, f));
      const t = texts[f] ?? (old[f] && old[f].asr);
      report[f] = { ...m, ...(t != null ? { asr: t } : {}) };
      console.log(`  ${f.padEnd(18)} 長さ ${m.dur} 声 ${m.voiced} 頭 ${m.head} 途中 ${m.mid} 最大 ${m.max}dB 平均 ${m.mean}dB${t != null ? `　→ ${t}` : ''}`);
    }
  }
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 1), 'utf8');
} else if (mode === 'adopt') {
  const unknown = [...picks.keys()].filter((id) => !VOICE_LINES.some((l) => l.id === id));
  if (unknown.length) { console.error(`知らない id: ${unknown.join(', ')}`); process.exit(1); }
  if (only && !picks.size) { console.error('--only には、写す台詞を id=番号 で書く'); process.exit(1); }
  const dst = path.join(root, 'assets', 'audio', 'voice');
  fs.mkdirSync(dst, { recursive: true });
  let n = 0;
  const missing = [];
  for (const l of VOICE_LINES) {
    if (only && !picks.has(l.id)) continue;
    const t = picks.get(l.id) || 1;
    const src = path.join(dir, `${l.id}-t${t}.mp3`);
    if (!fs.existsSync(src)) { missing.push(`${l.id}-t${t}`); continue; }
    fs.copyFileSync(src, path.join(dst, `${l.id}.mp3`));
    n += 1;
  }
  console.log(`${n} 本を ${dst} へ写した。`);
  if (missing.length) { console.error(`テイクが無い: ${missing.join(', ')}`); process.exit(1); }
} else {
  console.error('使い方: node tools/voice-takes.mjs report [--asr] | adopt [--only] [id=番号 ...]');
  process.exit(1);
}
