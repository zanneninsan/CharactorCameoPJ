// 残念院さんのボイスのテイクを ElevenLabs で作る（台詞は tools/voice-lines.mjs）。
// 使い方: node tools/gen-voice.mjs --voice <ElevenLabs の voice ID> [--takes 2] [--out <テイクの置き場所>] [id ...]
//   声は引数で渡す（voice ID をここへ書かない）。2026-12-22 の版は「ざんねん落ち着き」（パイロット版の仮音声と同じ声）。
//   鍵は環境変数 ELEVENLABS_API_KEY（リポジトリの .env.local にあれば、それを読む）。鍵は表示しない。
//   テイクは <置き場所>/<id>-t<番号>.mp3。同じ名前があれば作らない（作り直しは、ファイルを消すか --takes を増やす）。
//   失敗しても、同じ台詞をくり返さない（二重に費用がかからないよう、1テイク1回だけ送る）。
// このあと：tools/voice-takes.mjs で採用テイクを assets/audio/voice/ へ写し、tools/build-audio-manifest.mjs で一覧を作る。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VOICE_LINES, VOICE_MODEL } from './voice-lines.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = { voice: '', takes: 2, out: path.join(repo, 'outputs', 'zannenin-action-voice', 'takes') };
const ids = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--voice') opt.voice = args[i += 1] || '';
  else if (args[i] === '--takes') opt.takes = Number(args[i += 1]);
  else if (args[i] === '--out') opt.out = path.resolve(args[i += 1] || '');
  else ids.push(args[i]);
}
if (!/^[A-Za-z0-9]{8,40}$/.test(opt.voice)) { console.error('--voice <ElevenLabs の voice ID> が要る（英数字）'); process.exit(1); }
if (!(Number.isInteger(opt.takes) && opt.takes >= 1 && opt.takes <= 6)) { console.error('--takes は 1〜6'); process.exit(1); }
const unknown = ids.filter((id) => !VOICE_LINES.some((l) => l.id === id));
if (unknown.length) { console.error(`知らない id: ${unknown.join(', ')}`); process.exit(1); }

try { process.loadEnvFile(path.join(repo, '.env.local')); } catch { /* 無ければ、環境変数だけを見る */ }
const key = process.env.ELEVENLABS_API_KEY;
if (!key) { console.error('ElevenLabs の鍵が無い（環境変数 ELEVENLABS_API_KEY）'); process.exit(1); }

// 1テイクを作る。やり直しはしない（失敗したら、理由を返すだけ）。
async function speak(text) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${opt.voice}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: VOICE_MODEL }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 256) throw new Error('音声が空');
  return buf;
}

fs.mkdirSync(opt.out, { recursive: true });
let made = 0, skipped = 0, failed = 0;
for (const l of VOICE_LINES) {
  if (l.supplied) continue; // 提供された音声は生成しない。
  if (ids.length && !ids.includes(l.id)) continue;
  for (let t = 1; t <= opt.takes; t += 1) {
    const out = path.join(opt.out, `${l.id}-t${t}.mp3`);
    if (fs.existsSync(out)) { skipped += 1; continue; }
    const text = Array.isArray(l.tts) ? l.tts[(t - 1) % l.tts.length] : l.tts;
    try {
      fs.writeFileSync(out, await speak(text), { flag: 'wx' }); // 上書きしない
      made += 1; console.log(`${l.id}-t${t}: ${text}`);
    } catch (e) {
      failed += 1; console.log(`${l.id}-t${t}: 失敗 ${String(e && e.message || e).slice(0, 200)}`);
    }
  }
}
console.log(`作った ${made}、もうあった ${skipped}、失敗 ${failed}。置き場所: ${opt.out}`);
process.exitCode = failed ? 1 : 0; // fetch の直後に process.exit すると Windows で落ちるので、終わるのを待つ
