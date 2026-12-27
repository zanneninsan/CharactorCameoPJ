// 話の概要と、話えらび・話のくわしい画面が見る「この話は、いまどうなっているか」。描く所は src/scenes/select.js と src/scenes/storyinfo.js。
import { ENT_DEFS } from './level.js';
import { save, whole } from './save.js';
import { CHARACTERS, charById } from './characters.js';
import { rankValue } from './records.js';

// 話の概要。文は、ゲームの中だけの仮（キャラの設定や、満足教の教義にしない）。
//   話のID: [1行め, 2行め]。1行は全角22字まで、2行まで。書いていない話は、概要の欄を出さない。
//   だれで遊んでいても読める文にする（「わたくし」など、だれかの言葉にしない）。先の話・ボスの名前・あとで明かす相手のことは書かない（どの話も、はじめから開ける）。
//   話を足したら、ここへ1行足す（点検：node --test tools/storyinfo.test.mjs）。字を足したら python tools/build-fonts.py
export const STORY_NOTES = {
  s1: ['ぬるぬるが出て、ラーメン屋がお休みに。', '夕暮れの下北沢を、片づけながら進む。'],
  s2: ['ネオサイタマの屋上を、跳んで渡る。', '足もとの穴と、飛んでくる墨に気をつけて。'],
  s3: ['黒と金の大聖堂にも、ぬるぬるが。', 'いちばん奥で、親玉が待っている。'],
  s4: ['商店街が、ぬるぬるでお祭りさわぎ。', 'ひときわ大きいのも、まざっている。'],
  s5: ['夜の屋上を、飛び石のように渡っていく。', '大きなタコと、大きな貝が道をふさぐ。'],
  s6: ['大聖堂には、まだ奥があった。', '手下を連れた大物が、待ちかまえている。'],
  s7: ['ラーメン屋の裏口をめざして、路地裏へ。', 'ばねと動く床と、崩れる床だらけの道。'],
  s8: ['高架の床まで、ぬるぬるすべる。', '墨の噴き出す道を、あわてずに抜けよう。'],
  s9: ['地下水路の道を、鉄の門がふさぐ。', 'スイッチをたたいて、開け閉めして進む。'],
  s10: ['買い出しのメモを手に、朝の港へ。', 'とげウニと、眠るヒトデに気をつけて。'],
  s11: ['朝市の桟橋は、あちこち崩れかけ。', '動く床に乗って、海の上を渡っていく。'],
  s12: ['波止場の主が、道をふさいでいる。', '船着き場を抜けて、会いにいく。'],
  s13: ['閉館後の水族館へ、そっと入る。', '水槽を抜け出した連中が、うろついている。'],
  s14: ['大水槽にそって、長い回廊を行く。', '水槽の中より、外のほうがさわがしい。'],
  s15: ['暗がりの奥に、ちょうちんの灯りが一つ。', '近づく前に、心の準備を。'],
  s16: ['帰り道の高架に、港と水族館の連中が。', 'ここから先の敵は、ひときわ手ごわい。'],
  s17: ['もう一度、門とスイッチの水路へ。', 'しかけも敵も、前より手ごわい。'],
  s18: ['はじめの町に、これまでの連中が勢ぞろい。', '最後に、大物が三体待っている。'],
  s19: ['水の音をたどって、ぬるぬるの元へ。', 'いちばん奥に、だれかがいる。'],
};

// その話の概要。話の並びに note: ['1行目', '2行目'] があれば、それ（第二章は chapter2.js に書く）。無ければ、上の表
export const noteOf = (s) => s.note || STORY_NOTES[s.id] || [];

// その話を終えた人：'mine'＝選んでいるキャラが終えた、'other'＝ほかのキャラだけが終えた、''＝だれも終えていない
export const storyState = (id, d = save.data) => (d.cleared[id] ? 'mine' : (whole(d).cleared[id] ? 'other' : ''));
export const STATE_NOTE = { other: '他キャラでクリア済', '': '未クリア' };
export const STATE_SHORT = { other: '他キャラ済', '': '未クリア' }; // せまい画面用（src/ui.js の subShort）
// その話を終えた、選んでいるキャラのほかのキャラ（一覧の並びのまま）
export const othersDone = (id) => CHARACTERS.filter((c) => c !== charById(save.data.char) && // char は、残念院さんのとき ''（characters.js の setChar）。じかに比べない
  save.runOf(c.id).cleared[id]);
// その話の、全員（選んでいるキャラも）の中でいちばんの記録と、その人：{ time: { c, v } | null, rank: { c, v } | null }。
// 同じ値の人が何人もいたら、キャラクターの一覧で先の人（あとの人は、上回ったときだけ替わる）
export function topOf(id) {
  const top = { time: null, rank: null };
  for (const c of CHARACTERS) {
    const r = save.runOf(c.id), b = r.cleared[id] && r.best[id];
    if (!b) continue; // 済の印だけの人（実績から起こした物。save.js の raiseCleared）は、数えない
    if (b.time && (!top.time || b.time < top.time.v)) top.time = { c, v: b.time };
    if (b.rank && (!top.rank || rankValue(b.rank) > rankValue(top.rank.v))) top.rank = { c, v: b.rank };
  }
  return top;
}

// その話のボス（ステージの中身から引く。手で表を作らない）
export const bossesOf = (level) => level.ents.filter((e) => /^boss\d*$/.test(e.t)).map((e) => e.t);
// ボスの名前。まだ知らない人には ''（画面では「？？？」）。図鑑は全員で1つなので、だれで会っていても出る。
//   会った印（met）が残るのは、図鑑の相手役だけ。大ぬるぬるなど、いきもののボスは、倒した数（dex）で見る。
//   一覧に載せない相手（ENT_DEFS の hidden。第十九話の相手）は、会っただけでは出さず、その話を終えるまで伏せる。
export function bossName(t, id, d = save.data) {
  const def = ENT_DEFS[t], done = !!whole(d).cleared[id];
  return done || (!def.hidden && (d.dex[t] > 0 || d.met[t] === true)) ? def.name.replace(/^ボス：/, '') : '';
}
