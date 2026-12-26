// 記録（src/save.js）の点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-save.mjs
// 見るもの：
//   記録の引っこし …… 書き出した文字を読み込むと同じ記録に戻るか、形のおかしい文字を「何も変えずに」断るか、
//                      読み込む前の記録の控えと入れかえて戻せるか
//   記録の確かめ（clean）…… おかしな値の入った記録を読んでも落ちず、数字・入れ物の形に直るか
//   キャラごとの成長 …… 分ける前の記録の成長が全キャラへ写るか、そのあとはキャラごとに別々に育つか、二段跳びだけは共通か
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
const { save, setGrowChars, growAll, skillIn, SKILLS } = await import('../src/save.js');

const KEY = 'zanact.save.v1', BACKUP = 'zanact.save.backup', HEAD = 'ZANACT1:';
const bad = [];
let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };
const now = () => JSON.stringify(save.data);
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

// ── 記録の引っこし ──
save.load();
// 記録A：育てた記録。いちど保存して読み直し、起動のときと同じ形にしてから比べる
// 使うキャラを先に決める（lv・exp・skills は、いま選んでいるキャラの成長を指す）
save.data.char = 'erise';
Object.assign(save.data, { lv: 12, exp: 40, coins: 345, diff: 'hard' });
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

save.data.char = '';
Object.assign(save.data, { lv: 3, coins: 7, diff: 'normal' }); save.data.cleared = {}; save.store();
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

// ── キャラごとの成長（2026-12-24 追加）──
{
  const IDS = ['zannenin', 'mahou', 'erise', 'hanabi', 'nike', 'niku', 'oto', 'vanilla', 'non'];
  // キャラの一覧を知る前に読んだ、分ける前の記録：成長は「引きつぐ元」に残り、どのキャラを見ても同じ値
  ok('分ける前の記録を読める', save.importText(HEAD + b64(JSON.stringify({ lv: 7, exp: 33, coins: 50, skills: { doubleJump: 1, hpUp: 2 }, char: 'erise' }))) === true);
  ok('一覧を知る前でも、いまのキャラの成長が読める', save.data.lv === 7 && save.data.exp === 33 && save.skill('hpUp') === 2 && save.growOf('hanabi').lv === 7);
  // 一覧を知らせると、全キャラへ写る
  setGrowChars(IDS);
  ok('分ける前の成長が、全キャラへ写る', IDS.every((id) => save.data.grow[id] && save.data.grow[id].lv === 7 && save.data.grow[id].exp === 33 && save.data.grow[id].skills.hpUp === 2) && !('carry' in save.data));
  ok('写しは別々の入れ物（1人を変えても、ほかは変わらない）', new Set(IDS.map((id) => save.data.grow[id])).size === IDS.length && new Set(IDS.map((id) => save.data.grow[id].skills)).size === IDS.length);
  // そのあとは、キャラごとに育つ
  save.data.char = 'hanabi';
  save.data.exp = 0; const ups = save.addExp(save.expNext());
  save.learn('atkUp', 3);
  ok('経験値は、いま選んでいるキャラだけに入る', ups === 1 && save.data.lv === 8 && save.data.grow.hanabi.lv === 8 && save.data.grow.erise.lv === 7 && save.data.grow.zannenin.lv === 7);
  ok('授かった強化は、いま選んでいるキャラだけのもの', save.skill('atkUp') === 3 && !save.data.grow.erise.skills.atkUp);
  const atkH = save.atk(), hpH = save.maxHp();
  save.data.char = 'erise';
  ok('キャラを替えると、そのキャラの成長になる', save.data.lv === 7 && save.skill('atkUp') === 0 && save.atk() < atkH && save.maxHp() < hpH);
  save.data.char = '';
  ok("使うキャラ '' は、残念院さんの成長", save.data.lv === 7 && save.data.skills === save.data.grow.zannenin.skills);
  save.data.char = 'だれか';
  ok('知らないキャラは、残念院さんの成長（入れ物を増やさない）', save.data.skills === save.data.grow.zannenin.skills && Object.keys(save.data.grow).length === IDS.length);
  // 保存と読み直し・書き出しと読み込み
  save.data.char = 'hanabi'; save.store(); save.load();
  ok('キャラごとの成長が、保存と読み直しで残る', save.data.lv === 8 && save.data.grow.hanabi.skills.atkUp === 3 && save.data.grow.erise.lv === 7);
  const raw = JSON.parse(store.get(KEY));
  ok('保存した文字の頭に、いまのキャラの成長も入る（古い版のゲーム向け）', raw.lv === 8 && raw.skills.atkUp === 3 && raw.grow.hanabi.lv === 8);
  const moved = save.exportText(), keep = now();
  save.reset();
  ok('記録を消すと、全キャラの成長が消える', save.data.lv === 1 && IDS.every((id) => save.growOf(id).lv === 1) && save.data.char === 'hanabi');
  ok('書き出して読み込むと、キャラごとの成長が戻る', save.importText(moved) === true && now() === keep);
  // grow のある記録は、頭の lv・exp・skills（窓の写し）を読まない
  ok('grow のある記録は、キャラごとの値を使う', save.importText(HEAD + b64(JSON.stringify({ lv: 40, exp: 9, skills: { atkUp: 5 }, char: 'erise', grow: { erise: { lv: 4, exp: 1, skills: {} } } }))) === true && save.data.lv === 4 && save.skill('atkUp') === 0);
  ok('成長をまだ持たないキャラは、レベル1から', save.growOf('hanabi').lv === 1 && save.growOf('zannenin').lv === 1);
  // 二段跳びは、だれか1人が覚えれば全キャラが使える
  save.data.char = 'erise';
  ok('覚える前は、二段跳びを持たない', save.skill('doubleJump') === 0);
  save.learn('doubleJump', 1);
  save.data.char = 'hanabi';
  ok('二段跳びは、だれか1人が覚えれば全キャラが使える', save.skill('doubleJump') === 1 && !save.data.skills.doubleJump);
  ok('ほかの技は共通にならない', (() => { save.data.char = 'erise'; save.learn('dive', 1); save.data.char = 'hanabi'; return save.skill('dive') === 0; })());
  // 称号「免許皆伝」「修行の成果」のもと：だれか1人が満たせばよい
  save.data.char = 'hanabi';
  for (const sk of SKILLS) if (sk.id !== 'doubleJump') save.learn(sk.id, sk.max);
  ok('全部の技：二段跳びは共通ぶんで数える', growAll(save.data).some((g) => SKILLS.every((sk) => skillIn(save.data, g, sk.id) >= sk.max)) && !SKILLS.every((sk) => skillIn(save.data, save.data.grow.erise, sk.id) >= sk.max));
  // おかしな値
  const odd = { lv: 2, grow: { erise: { lv: 'x', exp: -4, skills: [1] }, hanabi: 'こわれた', zannenin: { lv: 1e9, exp: 2.9, skills: { hpUp: '3', atkUp: -1 } } }, carry: 5 };
  ok('おかしな成長の入った記録も読める', save.importText(HEAD + b64(JSON.stringify(odd))) === true);
  const g = save.data.grow;
  ok('成長の数字は、0以上の整数になる（レベルは 1〜999）', g.erise.lv === 1 && g.erise.exp === 0 && Object.keys(g.erise.skills).length === 0 && g.hanabi.lv === 1 && g.zannenin.lv === 999 && g.zannenin.exp === 2 && g.zannenin.skills.hpUp === 3 && g.zannenin.skills.atkUp === 0 && !('carry' in save.data));
  // ただの入れ物を置いても、成長の窓が付く（撮影の道具が、控えた記録を戻すときの形）
  {
    const plain = JSON.parse(JSON.stringify(save.data));
    save.data = plain; save.data.char = 'erise'; save.data.lv = 21;
    ok('ただの入れ物を置いても、成長はキャラごとに書かれる', save.data !== plain && save.data.grow.erise.lv === 21 && save.data.grow.zannenin.lv === 999);
  }
  // 古い版のゲームが書いた記録（grow が落ちている）を、もう一度読む：そのときの成長を全キャラへ写す
  ok('grow の落ちた記録は、分ける前の記録として読む', save.importText(HEAD + b64(JSON.stringify({ lv: 5, exp: 0, skills: { dive: 1 }, char: 'mahou' }))) === true && IDS.every((id) => save.data.grow[id].lv === 5 && save.data.grow[id].skills.dive === 1));
}

// ── ガチャ（チケット・持っている景品・出し方） ──
{
  const blank = '{"tickets":0,"got":{},"mode":"show","fast":false,"seed":0}';
  ok('ガチャの欄が無い古い記録は、0枚・なし・その場で引く', save.importText(HEAD + b64('{"lv":3,"coins":5}')) === true && JSON.stringify(save.data.gacha) === blank);
  for (const v of [null, 5, 'x', [], { tickets: 'x', got: [1], mode: 'なにか', fast: 1 }, { tickets: -3, got: 7 }]) ok(`おかしなガチャの欄でも読める：${JSON.stringify(v)}`, save.importText(HEAD + b64(JSON.stringify({ lv: 3, gacha: v }))) === true && JSON.stringify(save.data.gacha) === blank);
  const ga = { tickets: 7.9, got: { 'zannenin-title-kv': 2, 'someday-new': 1, zero: 0, bad: 'x', big: 1e12, ['長'.repeat(50)]: 1 }, mode: 'stock', fast: true, extra: 1 };
  ok('ガチャの欄を読む', save.importText(HEAD + b64(JSON.stringify({ lv: 3, gacha: ga }))) === true);
  const g = save.data.gacha;
  ok('枚数・回数は整数。0回・おかしな値は捨てる。知らない景品は残す', g.tickets === 7 && g.got['zannenin-title-kv'] === 2 && g.got['someday-new'] === 1 && !('zero' in g.got) && !('bad' in g.got) && g.got.big === 9999999 && Object.keys(g.got).every((k) => k.length <= 32) && !('extra' in g));
  const kept = JSON.stringify(g);
  ok('ガチャの欄は、書き出して読み直しても同じ', save.importText(save.exportText()) === true && JSON.stringify(save.data.gacha) === kept);
  save.reset();
  ok('記録を消すと、チケットと景品は消え、出し方は残る', JSON.stringify(save.data.gacha) === '{"tickets":0,"got":{},"mode":"stock","fast":true,"seed":0}');
}

// ── 物語の導入を見たキャラ（いまは使っていない欄。古い記録で落ちないことを見る） ──
{
  ok('導入の欄が無い古い記録も読める（だれも見ていない扱い）', save.importText(HEAD + b64(JSON.stringify({ lv: 9, exp: 3, cleared: { s1: true } }))) === true
    && Object.keys(save.data.prologue).length === 0 && save.data.cleared.s1 === true);
  save.data.prologue.erise = true;
  const t2 = save.exportText();
  ok('見たキャラは、書き出して読み直しても残る（ほかのキャラは、見ていないまま）', save.importText(t2) === true && save.data.prologue.erise === true && save.data.prologue.zannenin === undefined);
  ok('導入のおかしな値は捨てる', save.importText(HEAD + b64(JSON.stringify({ lv: 1, prologue: { zannenin: 1, mahou: 'true', erise: false, hanabi: true } }))) === true
    && JSON.stringify(save.data.prologue) === '{"hanabi":true}');
  for (const v of ['x', 5, null, [true]]) ok(`導入の欄が ${JSON.stringify(v)} でも読める`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, prologue: v }))) === true && typeof save.data.prologue === 'object' && save.data.prologue.zannenin === undefined);
  save.data.prologue.mahou = true; save.reset();
  ok('記録を消すと、導入も見ていない扱いに戻る', Object.keys(save.data.prologue).length === 0);
}

// ── 登場のムービーを見たキャラ（src/entry.js） ──
{
  ok('登場のムービーの欄が無い古い記録も読める（だれも見ていない扱い）', save.importText(HEAD + b64(JSON.stringify({ lv: 9, char: 'mahou' }))) === true && JSON.stringify(save.data.entry) === '{}');
  save.data.entry.mahou = true;
  ok('ムービーを見た印は、書き出して読み直しても残る', save.importText(save.exportText()) === true && JSON.stringify(save.data.entry) === '{"mahou":true}');
  ok('ムービーの欄のおかしな値は捨てる', save.importText(HEAD + b64(JSON.stringify({ lv: 1, entry: { zannenin: 1, mahou: 'true', hanabi: true } }))) === true && JSON.stringify(save.data.entry) === '{"hanabi":true}');
  for (const v of ['x', 5, null, [true]]) ok(`ムービーの欄が ${JSON.stringify(v)} でも読める`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, entry: v }))) === true && typeof save.data.entry === 'object' && save.data.entry.mahou === undefined);
  save.data.entry.mahou = true; save.reset();
  ok('記録を消すと、ムービーも見ていない扱いに戻る', Object.keys(save.data.entry).length === 0);
}

// ── 話を足したとき（第十九話。2026-12-25）：第十八話が最後だったころの記録が、損をしないか ──
{
  const { STAGES } = await import('../src/levels.js');
  const { FEATS } = await import('../src/feats.js');
  const R = await import('../src/records.js');
  const ids18 = Array.from({ length: 18 }, (_, i) => `s${i + 1}`);
  const flags = Object.fromEntries(ids18.map((s) => [s, true]));
  const best = Object.fromEntries(ids18.map((s) => [s, { time: 60, maxCombo: 5, rank: 'S', hard: true }]));
  const clearAll = FEATS.find((x) => x.id === 'clearAll');
  const oldSave = { lv: 36, cleared: flags, best, medals: { all: true, allS: true }, feats: { erise: { st: flags, kills: 1, combo: 1, boss: 4 }, hanabi: { st: { s1: true, s18: true }, kills: 1, combo: 1, boss: 0 } } };
  ok('第十八話まで終えた古い記録が読める', save.importText(HEAD + b64(JSON.stringify(oldSave))) === true);
  ok('終えた話・最高記録・称号は、そのまま', ids18.every((s) => save.data.cleared[s] && save.data.best[s].rank === 'S') && save.data.medals.all === true && save.data.medals.allS === true);
  ok('第十九話は、まだ終えていない（つぎの目標に出る）', !save.data.cleared.s19 && R.nextGoal().includes('第十九話'));
  ok('エンディングの行が残る', save.data.ending === true);
  ok('実績「全話めぐり」は、取れたまま（それで開いた色ちがいも）', clearAll.test(save.data.feats.erise) === true);
  ok('全話を終えていないキャラには付かない', clearAll.test(save.data.feats.hanabi) === false);
  const again = save.exportText();
  ok('書き出して読み直しても残る', save.importText(again) === true && save.data.ending === true && clearAll.test(save.data.feats.erise) === true);
  ok('第十八話を終えていない古い記録には、エンディングの行は出ない', save.importText(HEAD + b64(JSON.stringify({ lv: 9, cleared: { s1: true } }))) === true && save.data.ending === false);
  ok('新しい記録では、第十八話を終えただけなら「見た」にならない', save.importText(HEAD + b64(JSON.stringify({ lv: 9, ending: false, cleared: flags, feats: { erise: { st: flags } } }))) === true && save.data.ending === false && clearAll.test(save.data.feats.erise) === false);
  // 第十九話を終える：称号・実績が付く
  const stats = { time: 150, kills: 5, coins: 10, maxCombo: 20, deaths: 0, dmg: 50, par: 220, bosses: ['boss7'], diff: 'normal', foes: 4, foeKills: 4, char: 'erise' };
  const out = R.recordClear('s19', stats);
  ok('第十九話を終えると、称号「具にはしない」が取れる', save.data.cleared.s19 === true && out.medals.some((m) => m.id === 'boss7'));
  ok('全話を終えると、実績「全話めぐり」が取れて、印が残る', STAGES.length === 19 && clearAll.test(save.data.feats.erise) === true && save.data.feats.erise.all === true);
  for (const v of ['x', 1, null, []]) ok(`エンディングの欄が ${JSON.stringify(v)} でも読める`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, ending: v, cleared: { s18: true } }))) === true && save.data.ending === false);
  save.data.char = 'upa'; save.store(); save.load();
  const { currentChar } = await import('../src/characters.js');
  ok('記録の自機がかくしキャラ（うーぱ）でも、選ばれない', currentChar(null).id === 'zannenin');
  save.data.ending = true; save.reset();
  ok('記録を消すと、エンディングも見ていない扱いに戻る', save.data.ending === false);
}

// ── ザンネーン博士を見たか（src/dopa-doctor.js） ──
{
  save.reset();
  ok('博士の欄の無い古い記録は、見ていない扱い', save.importText(HEAD + b64(JSON.stringify({ lv: 1, cleared: { s3: true } }))) === true && save.data.doctor === false && save.data.cleared.s3 === true);
  save.data.doctor = true;
  const t3 = save.exportText(); save.reset();
  ok('記録を消すと、博士も見ていない扱いに戻る', save.data.doctor === false);
  ok('博士を見た印は、書き出して読み直しても残る', save.importText(t3) === true && save.data.doctor === true);
  for (const v of ['true', 1, null, {}, [true]]) ok(`博士の欄が ${JSON.stringify(v)} なら、見ていない扱い`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, doctor: v }))) === true && save.data.doctor === false);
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
