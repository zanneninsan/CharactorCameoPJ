// 自機のボイス。キャラの voice（characters.js）に書いた場面だけ、声を鳴らす（書いていないキャラ・場面は、何も鳴らない）。
// 音声は assets/audio/voice/ にあり、assets/audio/manifest.json の voice に載っている名前だけが鳴る。
// 台詞と演出は tools/voice-lines.mjs（ゲームの中だけの仮。公式の配役ではない）。
import { audio } from './audio.js';
import { HOME_VOICE } from './home-lines.js';

// 声の入り切りは、声の音量（設定の「音量」の ボイス。audio の 'voice'）で決める：0 なら鳴らさない。
// 前の版の「ボイス：なし」（zanact.voice = '0'）は、はじめて読んだときに音量 0 へ移して、目印を消す。
const KEY = 'zanact.voice';
try {
  if (typeof localStorage !== 'undefined' && localStorage.getItem(KEY) != null) {
    if (localStorage.getItem(KEY) === '0') audio.setVolume('voice', 0);
    localStorage.removeItem(KEY);
  }
} catch { /* 読めなくても動かす */ }
export const voiceOpt = {
  get on() { return audio.getVolume('voice') > 0; },
};

// 場面ごとの鳴らし方。
//   pri：強さ。鳴っている声より弱い声は、鳴らさない（同じか強ければ、前の声を止めて鳴らす）。
//   polite：何か鳴っていれば、鳴らさない。
//   gap：同じ場面の声を、この秒数は続けて鳴らさない。
//   delay：この秒数だけ遅らせて鳴らす（効果音と重ならないように）。
const KIND = {
  atk: { pri: 1, polite: true, gap: 1.6, vol: 0.85 }, // 打撃の掛け声は、ときどきだけ
  heavy: { pri: 2, gap: 0.4 },
  beam: { pri: 4 }, pillar: { pri: 4 }, tea: { pri: 4 }, ultimate: { pri: 5 },
  combo: { pri: 3 },
  hurt: { pri: 3, gap: 0.5 },
  pinch: { pri: 3 },
  down: { pri: 6 }, over: { pri: 6, delay: 0.15 }, retry: { pri: 3, delay: 0.45 },
  start: { pri: 3, delay: 0.6 },
  boss: { pri: 4, delay: 0.9 }, bossKill: { pri: 5, delay: 0.2 },
  clear: { pri: 6, delay: 0.35 }, result: { pri: 6, delay: 0.4 },
  ramen: { pri: 2, gap: 3 }, icetea: { pri: 2, gap: 3 }, tarako: { pri: 2, gap: 3 },
  levelup: { pri: 3, delay: 0.25 },
  select: { pri: 3 }, buy: { pri: 3, gap: 1 },
  // ボスとして出るキャラの声（2026-12-25 追加。boss-upa.js）。声は自機と合わせて1つずつ。
  // foe_win は、自機が「やられたとき」の声を言わない、最後の1機でやられたときに鳴る（ほかでは、やられ声と再開の声で空きが無い）。
  // 被弾と連撃は、何か鳴っていれば鳴らさない。技の合図になる声は、自機の打撃の掛け声だけを止める。段階・再生・大技・決着は、ほとんどの声に割りこむ。
  foe_intro: { pri: 4, polite: true }, // 自機の「ボスが出たとき」の声が済んで、空いた所で言う（boss-upa.js が、言えるまで待つ）
  foe_atk: { pri: 1, polite: true, gap: 6, vol: 0.85 }, foe_heavy: { pri: 2, polite: true, gap: 3 }, foe_hurt: { pri: 1, polite: true, gap: 7 },
  foe_sweep: { pri: 2, gap: 4 }, foe_bubble: { pri: 2, gap: 6 }, foe_water: { pri: 2, gap: 6 },
  foe_dive: { pri: 2, gap: 6 }, foe_kids: { pri: 2 }, foe_slick: { pri: 2 }, foe_tide: { pri: 3 },
  foe_call: { pri: 4 }, foe_regen: { pri: 4 }, foe_shift2: { pri: 5 }, foe_shift3: { pri: 5 }, foe_ult: { pri: 5 },
  foe_stop: { pri: 5 }, foe_dizzy: { pri: 3, polite: true }, foe_win: { pri: 5, delay: 0.7 }, foe_down: { pri: 5, delay: 0.2 },
};
// そのキャラ専用の声（<キャラのID>_…）を読みはじめる。はじめには読まないので、選んでいるキャラは音の登録のとき（main.js）、
// ほかは、キャラクターの画面で そのキャラの絵を読むとき（menus.js）と、遊びはじめるとき（play.js）に呼ぶ。2度めからは何もしない。
// ホームのひとことの声は、ここでは読まない（ホームで、つぎに言う1本だけを読む。home.js）
export const warmVoice = (c) => { if (c) audio.loadVoices?.(`${c.id}_`, HOME_VOICE); };
const lastPick = new Map(); // 場面 -> 前に選んだ声（同じ声が続かないように）

// c：キャラ（characters.js の1件）。key：場面（'atk'、'hurt'、'combo20' など）。鳴らしたら true。
export function say(c, key, extra) {
  if (!voiceOpt.on) return false;
  const v = c && c.voice && c.voice[key];
  if (!v) return false;
  let name = v;
  if (Array.isArray(v)) {
    if (!v.length) return false;
    const pool = v.length > 1 ? v.filter((n) => n !== lastPick.get(key)) : v;
    name = pool[Math.floor(Math.random() * pool.length)];
  }
  const kind = KIND[key] || (key.startsWith('combo') ? KIND.combo : { pri: 2 });
  const ok = audio.voice(name, { ...kind, group: key, ...extra });
  if (ok) lastPick.set(key, name);
  return ok;
}
