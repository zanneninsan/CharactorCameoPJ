// 記録（src/save.js）の点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-save.mjs
// 見るもの：
//   記録の引っこし …… 書き出した文字を読み込むと同じ記録に戻るか、形のおかしい文字を「何も変えずに」断るか、
//                      読み込む前の記録の控えと入れかえて戻せるか
//   記録の確かめ（clean）…… おかしな値の入った記録を読んでも落ちず、数字・入れ物の形に直るか
//   保存が使えない環境 …… localStorage が例外を投げても落ちないか
// 記録の欄を足したり、確かめ方を変えたりしたあとに走らせる。画面（設定 →「記録の引っこし」）の確認の代わりにはならない。

// localStorage の代わり（メモリ上）。save.js を読み込む前に置く。
const store = new Map();
const memoryStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
globalThis.localStorage = memoryStorage;
const { save } = await import('../src/save.js');

const KEY = 'zanact.save.v1', BACKUP = 'zanact.save.backup', HEAD = 'ZANACT1:';
const bad = [];
let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };
const now = () => JSON.stringify(save.data);
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

// ── 記録の引っこし ──
save.load();
// 記録A：育てた記録。いちど保存して読み直し、起動のときと同じ形にしてから比べる
Object.assign(save.data, { lv: 12, exp: 40, coins: 345, char: 'erise', diff: 'hard' });
save.data.cleared = { s1: true, s2: true };
save.data.best = { s1: { time: 61.5, maxCombo: 12, rank: 'A' }, daily: { time: 80, maxCombo: 3, score: 1200 } };
save.data.skills = { rising: 1 };
save.data.medals = { first: true };
save.data.seals = { s1: 5 };
save.data.dex = { slime: 9 };
save.store(); save.load();
const A = now();
ok('育てた記録が、保存と読み直しで変わらない', JSON.parse(A).lv === 12 && JSON.parse(A).best.s1.rank === 'A' && JSON.parse(A).seals.s1 === 5);

// 難しさ「ルナティック」と、ルナティックで終えた旗（2026-12-22 追加）が、保存と読み直しで残る
{
  const keep = now();
  save.data.diff = 'lunatic'; save.data.best.s1.luna = true; save.data.best.s1.hard = true; save.data.best.s2 = { time: 50, maxCombo: 4, rank: 'B', luna: 'yes' };
  save.store(); save.load();
  ok('難しさ「ルナティック」が残る', save.data.diff === 'lunatic' && save.diff().luna === true && save.diff().lives === 1);
  ok('ルナティックで終えた旗が残る', save.data.best.s1.luna === true && save.data.best.s1.hard === true);
  ok('旗は true だけを受ける（ほかの値は捨てる）', !('luna' in save.data.best.s2));
  save.data.diff = 'nightmare'; save.store(); save.load();
  ok('知らない難しさは「ふつう」として扱う', save.diff().id === 'normal');
  save.data = JSON.parse(keep); save.store(); save.load();
  ok('もとの記録へ戻る', now() === keep);
}

const text = save.exportText();
ok('書き出した文字は目印で始まる', text.startsWith(HEAD));
ok('書き出した文字は1行で、目印のあとは base64 だけ', /^[A-Za-z0-9+/]+={0,2}$/.test(text.slice(HEAD.length)));
ok('書き出しても記録は変わらない', now() === A);

Object.assign(save.data, { lv: 3, coins: 7, char: '', diff: 'normal' }); save.data.cleared = {}; save.store();
const B = now();
ok('読み込みが通る', save.importText(text) === true);
ok('読み込むと、書き出したときと同じ記録になる', now() === A);
ok('読み込んだ記録が保存にも入る', store.get(KEY) === A);
ok('読み込む前の記録が控えに入る', save.hasBackup() === true && store.get(BACKUP) === B);
ok('戻すと、読み込む前の記録になる', save.restoreBackup() === true && now() === B && store.get(KEY) === B);
ok('もう一度戻すと、読み込んだ記録になる', save.restoreBackup() === true && now() === A);

save.data.lv = 3; save.store();
ok('前後の空白・途中の改行があっても読める', save.importText(`  \n${text.slice(0, 40)}\n${text.slice(40)}\n `) === true && now() === A);

// だめな文字は、記録も控えも変えない
const before = now(), beforeBak = store.get(BACKUP);
const rejects = {
  '空': '',
  '空白だけ': '   \n',
  '目印なし': text.slice(HEAD.length),
  '目印だけ': HEAD,
  'base64 でない': `${HEAD}これは記録ではない`,
  'JSON でない': HEAD + b64('{lv:1'),
  '配列': HEAD + b64('[1,2,3]'),
  'null': HEAD + b64('null'),
  '数字': HEAD + b64('5'),
  'lv なし': HEAD + b64('{"coins":999999}'),
  'lv が 0': HEAD + b64('{"lv":0}'),
  'lv が文字': HEAD + b64('{"lv":"abc"}'),
  // 中身は正しい記録だが、長さの上限（40万文字）を超える物
  '長すぎる': HEAD + b64(JSON.stringify({ lv: 2, pad: 'x'.repeat(320000) })),
};
for (const [name, t] of Object.entries(rejects)) {
  ok(`断る：${name}`, save.importText(t) === false && now() === before && store.get(BACKUP) === beforeBak);
}
for (const t of [null, undefined, 123, {}, []]) {
  ok(`断る：文字でない物（${JSON.stringify(t)}）`, save.importText(t) === false && now() === before && store.get(BACKUP) === beforeBak);
}

// ── 記録の確かめ（clean）──
const weird = { lv: 5.9, exp: -10, coins: 'x', skills: [1, 2], cleared: 'yes', best: { s1: { time: 'fast' }, s2: { time: 30, rank: 'Z', maxCombo: -4, score: 12.7 } }, char: 12345, diff: 'zzz', medals: { first: true, second: 'yes' }, total: 7, seals: { s1: 15, s2: 'x' }, dex: null, extra: { a: 1 } };
ok('おかしな値の入った記録も読める', save.importText(HEAD + b64(JSON.stringify(weird))) === true);
{
  const d = save.data;
  ok('レベル・経験値・金貨が、0以上の整数になる', d.lv === 5 && d.exp === 0 && d.coins === 0);
  ok('入れ物の形が保たれる', [d.skills, d.cleared, d.best, d.medals, d.total, d.seals, d.dex].every((v) => v && typeof v === 'object' && !Array.isArray(v)));
  ok('時間が数字でない記録は捨てる', !('s1' in d.best));
  ok('知らないランクは捨て、連撃・得点は0以上の整数になる', d.best.s2 && d.best.s2.time === 30 && !('rank' in d.best.s2) && d.best.s2.maxCombo === 0 && d.best.s2.score === 12);
  ok('使うキャラ・難しさが、知らない値なら初めの値になる', d.char === '' && d.diff === 'normal');
  ok('称号は true の物だけ残る', d.medals.first === true && !('second' in d.medals));
  ok('合計の数が 0 から始まる', d.total.kills === 0 && d.total.coins === 0 && d.total.clears === 0 && d.total.daily === 0);
  ok('金の印は 0〜7 に収まり、0 は残さない', d.seals.s1 === 7 && !('s2' in d.seals));
  ok('知らない欄は捨てる', !('extra' in d));
}
ok('レベルの上限は 999', save.importText(HEAD + b64('{"lv":1e9}')) === true && save.data.lv === 999);

// キャラ別の実績と、選んでいる色ちがい（src/feats.js、src/characters.js）
{
  const src = {
    lv: 2,
    feats: {
      erise: { st: { s1: true, s2: 'yes', s3: 1 }, kills: 120.7, combo: -3, boss: 'x', s: true, nd: 'yes', hard: true, sp: 0, extra: 9 },
      zannenin: 'こわれた', nobody: null,
    },
    colors: { erise: '2p', zannenin: 7, mahou: '' },
  };
  ok('キャラ別の実績の入った記録を読める', save.importText(HEAD + b64(JSON.stringify(src))) === true);
  const f = save.data.feats, e = f.erise;
  ok('終えた話は true の物だけ残る', e && e.st.s1 === true && !('s2' in e.st) && !('s3' in e.st));
  ok('実績の数は、0以上の整数になる', e.kills === 120 && e.combo === 0 && e.boss === 0);
  ok('実績の旗は true の物だけ残り、知らない欄は捨てる', e.s === true && e.hard === true && !('nd' in e) && !('sp' in e) && !('extra' in e));
  ok('壊れたキャラの実績は、空の形になる', f.zannenin && f.zannenin.kills === 0 && Object.keys(f.zannenin.st).length === 0 && f.nobody && f.nobody.boss === 0);
  ok('色ちがいは、文字の物だけ残る', save.data.colors.erise === '2p' && !('zannenin' in save.data.colors) && !('mahou' in save.data.colors));
  const again = save.exportText();
  ok('実績と色ちがいは、書き出して読み直しても同じ', save.importText(again) === true && JSON.stringify(save.data.feats) === JSON.stringify(f) && save.data.colors.erise === '2p');
  ok('実績の欄が無い古い記録は、空で始まる', save.importText(HEAD + b64('{"lv":3}')) === true && Object.keys(save.data.feats).length === 0 && Object.keys(save.data.colors).length === 0);
}

// 起動のとき：保存の中身が壊れていても、はじめの記録で始まる
store.set(KEY, '{こわれた');
save.load();
ok('保存が壊れていても起動できる（はじめの記録）', save.data.lv === 1 && save.data.coins === 0);
store.set(BACKUP, '{こわれた');
{
  const cur = now();
  ok('控えが壊れているときは、戻さずに断る', save.restoreBackup() === false && now() === cur);
}

// ── 保存が使えない環境 ──
const boom = () => { throw new Error('storage is not available'); };
globalThis.localStorage = { getItem: boom, setItem: boom, removeItem: boom };
ok('保存が使えなくても読み込める（メモリ上だけ）', save.importText(text) === true && now() === A);
ok('保存が使えないとき、控えは無い扱い', save.hasBackup() === false && save.restoreBackup() === false && now() === A);
ok('保存が使えなくても store・load で落ちない', (() => { try { save.store(); save.load(); return true; } catch { return false; } })());
globalThis.localStorage = memoryStorage;

if (bad.length) {
  console.log(`記録の点検：${count} 項目のうち ${bad.length} 項目がだめ。`);
  for (const b of bad) console.log(`  - ${b}`);
  process.exit(1);
}
console.log(`記録の点検：${count} 項目を見た。だめな所は無い。`);
