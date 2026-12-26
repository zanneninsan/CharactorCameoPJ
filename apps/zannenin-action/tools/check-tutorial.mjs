// チュートリアル（操作のおけいこ）の「済み」の目印（src/tutorial-flag.js）の点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-tutorial.mjs
// 見るもの：
//   目印の読み書き …… まっさらは「まだ」、立てると「済み」、読み直しても「済み」、こわれた値は「まだ」
//   済ませ方 …… とばした（skip）あとで最後までやる（clear）と clear になり、clear は skip で戻らない
//   保存が使えない環境 …… localStorage が例外を投げても落ちず、その回のうちは「済み」を覚えている
//   記録とは別の置き場 …… 記録（save.js）を消しても・引っこしで入れかえても、目印は動かない
//   出し方（tutorialDue）…… 題名・ホームとキー・パッドの割り当て・更新履歴・アカウントは通す、ほかは回す、チュートリアルそのものは回さない、済みなら回さない
// 目印の決まりや、出す場面を変えたあとに走らせる。画面での通し（tools/tutorial-run.js）の代わりにはならない。

const store = new Map();
let broken = false; // true の間、localStorage は例外を投げる
const memoryStorage = {
  getItem: (k) => { if (broken) throw new Error('no storage'); return store.has(k) ? store.get(k) : null; },
  setItem: (k, v) => { if (broken) throw new Error('no storage'); store.set(k, String(v)); },
  removeItem: (k) => { if (broken) throw new Error('no storage'); store.delete(k); },
};
globalThis.localStorage = memoryStorage;
const { tutorialFlag: flag, tutorialDue: due } = await import('../src/tutorial-flag.js');
const { save } = await import('../src/save.js');

const KEY = 'zanact.tutorial.v1';
const bad = [];
let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };
const fresh = () => { broken = false; store.delete(KEY); flag._forget(); };
const stored = () => { try { return JSON.parse(store.get(KEY) || 'null'); } catch { return 'こわれている'; } };

// ── 目印の読み書き ──
fresh();
ok('まっさらは「まだ」', flag.done === false && flag.how === '');
ok('「まだ」のうちは、置き場に何も書かない', !store.has(KEY));
flag.mark('clear');
ok('立てると「済み」（clear）', flag.done === true && flag.how === 'clear');
ok('置き場に done:true と how が入る', stored() && stored().done === true && stored().how === 'clear');
flag._forget();
ok('読み直しても「済み」', flag.done === true && flag.how === 'clear');

for (const [name, raw] of [['JSON でない文字', '{oops'], ['null', 'null'], ['数字', '1'], ['文字', '"done"'], ['done が true でない', '{"done":1,"how":"clear"}'], ['done が無い', '{"how":"clear"}'], ['配列', '[true]'], ['空の文字', '']]) {
  fresh(); store.set(KEY, raw);
  ok(`こわれた値（${name}）は「まだ」`, flag.done === false && flag.how === '');
  ok(`こわれた値（${name}）のあとでも、立てられる`, (flag.mark('skip'), flag.done === true && stored().done === true));
}
fresh(); store.set(KEY, '{"done":true,"how":"へんな値"}');
ok('how がおかしくても done:true なら「済み」（clear として扱う）', flag.done === true && flag.how === 'clear');
fresh(); store.set(KEY, '{"done":true}');
ok('how が無くても done:true なら「済み」', flag.done === true && flag.how === 'clear');

// 「まだ」のうちは毎回読み直す（別のタブで済ませたとき、こちらも済みになる）
fresh();
ok('別のタブ：はじめは「まだ」', flag.done === false);
store.set(KEY, '{"done":true,"how":"skip"}');
ok('別のタブで立つと、こちらも「済み」', flag.done === true && flag.how === 'skip');

// ── 済ませ方 ──
fresh(); flag.mark('skip');
ok('とばすと skip', flag.how === 'skip' && stored().how === 'skip');
flag.mark('skip');
ok('もう一度とばしても skip のまま', flag.how === 'skip');
flag.mark('clear');
ok('とばしたあとで最後までやると clear', flag.how === 'clear' && stored().how === 'clear');
flag.mark('skip');
ok('clear は、あとから skip では戻らない', flag.how === 'clear' && stored().how === 'clear');
flag._forget(); flag.mark('skip');
ok('読み直したあとも、clear は skip で戻らない', flag.how === 'clear' && stored().how === 'clear');
fresh(); flag.mark();
ok('how を省くと clear', flag.how === 'clear');
fresh(); flag.mark('へんな値');
ok('知らない how は clear として立つ', flag.how === 'clear' && stored().how === 'clear');

// ── 保存が使えない環境 ──
fresh(); broken = true;
let threw = false;
try {
  ok('保存できない：読んでも落ちず「まだ」', flag.done === false);
  flag.mark('skip');
  ok('保存できない：立てたら、その回のうちは「済み」', flag.done === true && flag.how === 'skip');
  ok('保存できない：済みなら、回さない', due('select', null) === false);
} catch { threw = true; }
ok('保存できない：例外を外へ出さない', !threw);
broken = false;
ok('保存できなかった回の目印は、置き場には無い', !store.has(KEY));

// ── 記録とは別の置き場 ──
fresh(); flag.mark('clear');
save.load(); save.data.lv = 9; save.store();
save.reset();
flag._forget();
ok('記録を消しても、目印は動かない', flag.done === true && flag.how === 'clear');
const text = save.exportText ? save.exportText() : null;
if (text && save.importText) {
  save.importText(text); flag._forget();
  ok('記録の引っこし（読み込み）でも、目印は動かない', flag.done === true && flag.how === 'clear');
  ok('書き出した記録の文字に、目印は入っていない', !Buffer.from(text.replace(/^ZANACT1:/, ''), 'base64').toString('utf8').includes('tutorial'));
}
fresh(); save.load(); save.data.lv = 30; save.data.cleared = { s1: true, s2: true }; save.store();
ok('遊びこんだ記録があっても、目印が無ければ「まだ」', flag.done === false && due('select', null) === true);

// ── 出し方 ──
fresh();
ok('まだ：題名は通す', due('title', null) === false);
ok('まだ：ホームは通す（設定も、ホームの中）', due('home', null) === false);
ok('まだ：キーの割り当ては通す', due('keys', null) === false);
ok('まだ：パッドの割り当ては通す', due('pad', null) === false);
ok('まだ：更新履歴は通す', due('history', null) === false);
ok('まだ：アカウントは通す', due('account', null) === false);
for (const s of ['select', 'prologue', 'chars', 'shop', 'editor', 'records', 'survival', 'daily', 'play']) ok(`まだ：${s} は回す`, due(s, null) === true);
ok('まだ：ステージ（共有されたステージなど）は回す', due('play', { from: 'shared' }) === true && due('play', { from: 'story', stageId: 's1' }) === true);
ok('まだ：チュートリアルそのものは回さない', due('play', { from: 'tutorial' }) === false);
flag.mark('skip');
for (const s of ['title', 'home', 'select', 'chars', 'play']) ok(`済み：${s} は回さない`, due(s, s === 'play' ? { from: 'story' } : null) === false);

if (bad.length) {
  console.error(`チュートリアルの目印：${count} 項目のうち ${bad.length} 項目が合わない`);
  for (const b of bad) console.error(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`チュートリアルの目印：${count} 項目、すべて合う`);
