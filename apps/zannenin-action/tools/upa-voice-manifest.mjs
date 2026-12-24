// うーぱの声のテイク（tools/gen-voice.mjs が作った upa_*-t<番号>.mp3）を、リポジトリの tools/audio-eval へ渡す一覧にする。
// 使い方: node tools/upa-voice-manifest.mjs <テイクの置き場所>   → 同じ場所に upa-voice.manifest.json を書く
// 読みは発音どおりのかな。alts は、疑っている別の読み（語尾の「うぱ」が「うば」「うわ」「ぱ」に崩れていないかを、どの台詞でも見る）。
import fs from 'node:fs';
import path from 'node:path';
import { VOICE_LINES } from './voice-lines.mjs';

const dir = path.resolve(process.argv[2] || '.');
const READ = {
  atk1: 'ていっ', atk2: 'えいっ', atk3: 'じゃまうぱ', heavy: 'どいてうぱ', beam: 'ちょっとほんきうぱ', pillar: 'うちのこたち でばんうぱ', tea: 'さいせいうぱ',
  ultimate: 'もうしらないうぱ おおぬるなみ', combo5: 'そのちょうしうぱ', combo10: 'いいちょうしうぱ', combo20: 'すごいうぱ', combo30: 'やばいうぱ', combo50: 'かみうぱ わたしが',
  hurt1: 'うぱっ', hurt2: 'いたいうぱ', hurt3: 'やめるうぱ', pinch: 'まだへいきうぱ', down: 'おぼえてろうぱ', over: 'もういっかいうぱ', retry: 'やりなおしうぱ',
  start1: 'さっさといくうぱ', start2: 'めんどうだけどいくうぱ', boss: 'よわそうなあいてうぱ', bosskill: 'はい おしまいうぱ', clear: 'まあまあたのしかったうぱ', result: 'おわりうぱ',
  ramen: 'らーめんわわたしのうぱ', icetea: 'ひえてるうぱ', tarako: 'つぶがおおいうぱ', levelup: 'またつよくなったうぱ', select: 'しかたないうぱ いってやるうぱ', buy: 'もらっておくうぱ',
  b_intro: 'うちのこのてきわわたしのてきうぱ', b_sweep: 'あしもとうぱ', b_bubble: 'あわうぱ', b_water: 'みずかけるうぱ', b_dive: 'もぐるうぱ', b_kids: 'おいでうぱ', b_slick: 'すべるといいうぱ',
  b_tide: 'おおなみうぱ', b_angry: 'もうおこったうぱ', b_stop: 'ずるいうぱ', b_dizzy: 'めがまわるうぱ', b_win: 'もうおしまいうぱ', b_down: 'うぱあ',
};
const MORE = { tarako: ['りゅうがおおいうぱ'], beam: ['ちょっともときうぱ'], select: ['しかたないうぱ おこなってやるうぱ'], b_kids: ['おいてうぱ'], b_down: ['うぱ', 'うわあ'] };
const items = [];
for (const l of VOICE_LINES.filter((x) => x.id.startsWith('upa_'))) {
  const k = l.id.slice(4), reading = READ[k];
  if (!reading) throw new Error(`読みが無い: ${l.id}`);
  const alts = [...(reading.includes('うぱ') ? [reading.replaceAll('うぱ', 'うば'), reading.replaceAll('うぱ', 'うわ'), reading.replaceAll('うぱ', 'ぱ')] : []), ...(MORE[k] || [])];
  for (const f of fs.readdirSync(dir).filter((x) => new RegExp(`^${l.id}-t\\d+\\.mp3$`).test(x)).sort()) {
    items.push({ id: f.replace(/\.mp3$/, ''), file: f, group: l.id, line: l.line, reading, alts, lv: l.lv, direction: l.when });
  }
}
fs.writeFileSync(path.join(dir, 'upa-voice.manifest.json'), JSON.stringify({ base_dir: '.', ask: ['台本どおりか（読み・二度言い・言い足し）', '語尾が「うぱ」と読めているか', 'テンションが lv に沿っているか'], items }, null, 1), 'utf8');
console.log(`${items.length} 本`);
