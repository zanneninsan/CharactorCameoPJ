// 第一章のラスボス「うーぱ」の掛け合い（src/upa-talk.js）と、かくしキャラとしての登録の点検（ブラウザなしで動く）。
// 使い方：node tools/check-upa-talk.mjs
// 見る所：前5行・あと5行、1行の字数、うーぱの語尾（ユーザー指定の「うぱ」）、自機の全員ぶんがあるか、読む時間、絵のファイルがあるか、
//         飛ばし方（連打では飛ばず、手を止めてからの一押しで飛ぶ）、うーぱが自機として選べないこと。
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { EXCHANGES, talkLines, createUpaTalk, TALK_LEN } = await import('../src/upa-talk.js');
const { CHARACTERS, charById, hiddenChar, HIDDEN_CHARS } = await import('../src/characters.js');

const MAX = 25; // 1行の字数（全角）。37px の字で、顔の右から画面の端まで（1009px）に入る長さより、すこし短く
const PER = 0.11; // 1字を読む秒数のめやす
const root = fileURLToPath(new URL('..', import.meta.url));
const bad = []; let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };

for (const c of CHARACTERS) ok(`${c.id}：掛け合いの文がある`, Object.prototype.hasOwnProperty.call(EXCHANGES, c.id));
for (const id of Object.keys(EXCHANGES)) {
  ok(`${id}：キャラクターのIDにある`, id === 'common' || CHARACTERS.some((c) => c.id === id));
  for (const scene of ['before', 'after']) {
    const rows = EXCHANGES[id][scene];
    ok(`${id} ${scene}：5行`, rows.length === 5);
    rows.forEach((s, i) => {
      const at = `${id} ${scene} ${i + 1}行め「${s}」`;
      ok(`${at}：${MAX}字まで（いま ${s.length}）`, s.length > 0 && s.length <= MAX);
      if (i % 2 === 0) ok(`${at}：うーぱの語尾が「うぱ」`, /うぱ[。？！]$/.test(s));
      else ok(`${at}：相手の台詞に「うぱ」が混じっていない`, !s.includes('うぱ'));
    });
    const l = talkLines(id, scene);
    l.forEach(([t0, , s], i) => { const len = (i + 1 < l.length ? l[i + 1][0] : TALK_LEN) - t0; ok(`${id} ${scene} ${i + 1}行め：読む間がある（${len.toFixed(1)}秒）`, len >= s.length * PER); });
  }
}
ok('文の無いキャラは、既定の文で出る', talkLines('だれでもない', 'before')[0][2] === EXCHANGES.common.before[0] && talkLines('constructor', 'after')[0][2] === EXCHANGES.common.after[0]);

// かくしキャラ：選べない・一覧に出ない・記録に名前があっても選ばれない。絵は、書いてある物がそろっている
const C = hiddenChar('upa');
ok('うーぱは、かくしキャラとして引ける', !!C && HIDDEN_CHARS.includes(C));
ok('うーぱは、自機の一覧に無い', !CHARACTERS.some((c) => c.id === 'upa'));
ok('記録に「upa」が入っていても、うーぱにはならない', charById('upa').id !== 'upa');
for (const n of ['p-run', 'p-move', 'p-attack', 'p-attack2', 'p-attack3', 'p-special', ...C.sheets, ...C.optSheets]) for (const ext of ['png', 'json']) ok(`絵 sprites/upa/${n}.${ext} がある`, existsSync(`${root}/assets/sprites/upa/${n}.${ext}`));
for (const n of ['hud-face', 'cutin-special', 'cutin-pillar', 'cutin-tea', 'cutin-ultimate', 'result-clear', ...C.stills]) {
  const there = existsSync(`${root}/assets/ui/upa/${n}.jpg`), lack = (C.lacks || []).includes(n);
  ok(`絵 ui/upa/${n}.jpg が、あるか、lacks に書いてある（両方ではない）`, there !== lack);
}

// 飛ばし方
{
  const talk = createUpaTalk({ bgm() {}, hasBgm: () => true }, () => null, CHARACTERS[0]);
  talk.begin('before');
  let busy = true;
  for (let i = 0; i < 120 && busy; i += 1) busy = talk.update(1 / 60, i % 9 === 0);
  ok('連打の間は、飛ばない', busy && talk.busy);
  for (let i = 0; i < 40; i += 1) talk.update(1 / 60, false);
  ok('手を止めてからの一押しで飛ぶ', talk.update(1 / 60, true) === false && !talk.busy);
  talk.begin('before');
  ok('同じ場面は、二度始まらない', !talk.busy);
  talk.begin('after');
  let n = 0;
  while (talk.update(1 / 60, false) && n < 60 * 40) n += 1;
  ok('放っておいても終わる', !talk.busy && Math.abs(n / 60 - TALK_LEN) < 0.2);
}

if (bad.length) {
  console.error(`うーぱの掛け合い：${count} 項目のうち ${bad.length} 項目が合わない`);
  for (const b of bad) console.error(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`うーぱの掛け合い：${count} 項目、すべて合う`);
