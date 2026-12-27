// 台詞の声（小話の tale_ と、掛け合い・博士・おけいこの talk_、ホームの <キャラ>_home_）のテイク（tools/gen-voice.mjs が作った <id>-t<番号>.mp3）を、リポジトリの tools/audio-eval へ渡す一覧にする。
// 使い方: node tools/tale-voice-manifest.mjs <テイクの置き場所>   → 同じ場所に tale-voice.manifest.json を書く
// 読みは voice-lines.mjs の read。alts は、疑っている別の読み（うーぱは、語尾の「うぱ」が「うば」「うわ」「ぱ」に崩れていないか）。
import fs from 'node:fs';
import path from 'node:path';
import { VOICE_LINES } from './voice-lines.mjs';

const dir = path.resolve(process.argv[2] || '.');
const files = fs.readdirSync(dir), items = [];
for (const l of VOICE_LINES.filter((x) => /^(tale|talk)_|_home_/.test(x.id))) {
  const alts = l.who === 'うーぱ' ? ['うば', 'うわ', 'ぱ'].map((s) => l.read.replaceAll('うぱ', s)) : [];
  for (const f of files.filter((x) => new RegExp(`^${l.id}-t\\d+\\.mp3$`).test(x)).sort()) {
    items.push({ id: f.replace(/\.mp3$/, ''), file: f, group: l.id, line: l.line, reading: l.read, alts, lv: l.lv, direction: l.when });
  }
}
fs.writeFileSync(path.join(dir, 'tale-voice.manifest.json'), JSON.stringify({ base_dir: '.', ask: ['台本どおりか（読み・二度言い・言い足し）'], items }, null, 1), 'utf8');
console.log(`${items.length} 本`);
