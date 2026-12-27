// 記録（src/save.js）の点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-save.mjs
// 見るもの：
//   記録の引っこし …… 書き出した文字を読み込むと同じ記録に戻るか、形のおかしい文字を「何も変えずに」断るか、
//                      読み込む前の記録の控えと入れかえて戻せるか
//   記録の確かめ（clean）…… おかしな値の入った記録を読んでも落ちず、数字・入れ物の形に直るか
//   キャラごとの成長 …… 分ける前の記録の成長が全キャラへ写るか、そのあとはキャラごとに別々に育つか、二段跳びだけは共通か
//   キャラごとの成績と金の印・共通の金貨 …… 分ける前の記録（tools/save-samples.mjs）が、選んでいるキャラだけに渡り、何も減らないか、何度読んでも同じか、
//                      古い版に by を捨てられても写しから戻るか、全キャラを合わせた数え方（whole）が合うか
//   0.23.2〜0.23.5 の形（金貨がキャラごと・金の印が共通）から …… 金貨の合計と、金の印の全体の数が変わらないか、古い版が書き戻しても、金貨が増えず、印が消えないか
//   引きつぎ先を選びなおす（swapHeir）…… 合計が変わらないか、2回で元に戻るか、開いたままの古い版が書き戻しても、入れかえが戻らず、二重にもならないか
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
const { save, setGrowChars, growAll, skillIn, SKILLS, whole } = await import('../src/save.js');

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
  const seen = () => Object.keys(save.data.prologue).filter((k) => !k.startsWith('by:') && !k.startsWith('heir:') && !k.startsWith('coins:') && !['raised:st', 'time:1'].includes(k)); // by:… は金貨と成績の持ち主の印、raised:st は済の印を起こし終えた印（どちらも save.js の signOwner）
  ok('導入の欄が無い古い記録も読める（だれも見ていない扱い）', save.importText(HEAD + b64(JSON.stringify({ lv: 9, exp: 3, cleared: { s1: true } }))) === true
    && seen().length === 0 && save.data.cleared.s1 === true);
  save.data.prologue.erise = true;
  const t2 = save.exportText();
  ok('見たキャラは、書き出して読み直しても残る（ほかのキャラは、見ていないまま）', save.importText(t2) === true && save.data.prologue.erise === true && save.data.prologue.zannenin === undefined);
  ok('導入のおかしな値は捨てる', save.importText(HEAD + b64(JSON.stringify({ lv: 1, prologue: { zannenin: 1, mahou: 'true', erise: false, hanabi: true } }))) === true
    && seen().join() === 'hanabi');
  for (const v of ['x', 5, null, [true]]) ok(`導入の欄が ${JSON.stringify(v)} でも読める`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, prologue: v }))) === true && typeof save.data.prologue === 'object' && save.data.prologue.zannenin === undefined);
  save.data.prologue.mahou = true; save.reset();
  ok('記録を消すと、導入も見ていない扱いに戻る', seen().length === 0);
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

// ── キャラごとの成績と金の印、共通の金貨（2026-12-27 追加）──
{
  const { SAMPLES, STORY_IDS, split, raised: after, swapped, dealt, kept: made, carried } = await import('./save-samples.mjs');
  const { CHARACTERS } = await import('../src/characters.js');
  const { recordClear, dexCount, sealCount, SEAL_TOTAL, checkMedals, nextGoal, completion, charCompletion, storiesOf, storiesWhole, bestNote } = await import('../src/records.js');
  const { openPrizes } = await import('../src/gacha.js');
  const IDS = CHARACTERS.map((c) => c.id), BY = 'zanact.save.by', BEFORE = 'zanact.save.before-by', HEIR = 'zanact.save.heir', SEALS = 'zanact.save.seals';
  const J = (v) => JSON.stringify(v), same = (a, b) => J(a) === J(b), n = (o) => Object.keys(o).length;
  const wipe = () => { for (const k of [KEY, BACKUP, BY, BEFORE, HEIR, SEALS]) store.delete(k); };
  const boot = (rec) => { wipe(); store.set(KEY, J(rec)); save.load(); };
  const reload = () => { save.store(); save.load(); };
  setGrowChars(IDS);

  // 実績（feats[キャラ].st）から起きるはずの、済の印。全体でだれも終えていない話は起きない
  const stOf = (src, id, all = src.cleared) => Object.keys((src.feats && src.feats[id] && src.feats[id].st) || {}).filter((s) => all && all[s]).sort();
  const clOf = (id) => Object.keys(save.runOf(id).cleared).sort();
  // 引き継ぎ：見本の1つずつ。owner：受けとるキャラ
  const owners = { blank: 'zannenin', upTo3: 'zannenin', all: 'erise', team: 'hanabi', growOnly: 'hanabi', oldest: 'erise', broken: 'zannenin' };
  for (const [name, make] of Object.entries(SAMPLES)) {
    const src = make(), id = owners[name], empty = name === 'blank' || name === 'broken', others = IDS.filter((x) => x !== id);
    boot(make());
    const r = save.runOf(id), cl = empty ? {} : src.cleared, bs = empty ? {} : src.best;
    ok(`引き継ぎ（${name}）：選んでいたキャラが、終えた話・成績・金の印を1つも減らさず受けとり、金貨は共通の財布へ`, save.data.coins === (empty ? 0 : src.coins) && same(r.seals, src.seals || {}) && Object.keys(cl).every((k) => r.cleared[k] === true) && n(r.cleared) === n(cl)
      && Object.keys(bs).every((k) => Object.entries(bs[k]).every(([f, v]) => r.best[k][f] === v)) && n(r.best) === n(bs));
    ok(`引き継ぎ（${name}）：窓（data.seals など）も、同じ物を指す`, save.data.seals === r.seals && save.data.cleared === save.data.by[id].cleared && save.data.best === save.data.by[id].best);
    ok(`引き継ぎ（${name}）：ほかのキャラは、済の印は実績のとおり、金の印とランクは0から`, others.every((x) => { const o = save.runOf(x); return !n(o.seals) && same(clOf(x), stOf(src, x)) && !n(o.best) && !o.ending; }));
    ok(`引き継ぎ（${name}）：知らせる相手は、渡す物があったときだけ`, save.data.told === (empty ? '' : id));
    ok(`引き継ぎ（${name}）：分ける前の控えが、もとのまま残る`, store.get(BEFORE) === J(src));
    const one = now(); reload(); const two = now(); save.load(); save.load();
    ok(`引き継ぎ（${name}）：保存して何度読んでも、同じ記録`, one === two && now() === one);
    ok(`引き継ぎ（${name}）：控えは、あとから書きかわらない`, store.get(BEFORE) === J(src));
    // 保存の前に閉じても（もとの文字が残ったまま、もう1度読む）、同じ結果になる
    store.set(KEY, J(src)); store.delete(BY); save.load();
    ok(`引き継ぎ（${name}）：保存の前に止まっても、つぎに同じ結果`, now() === one);
  }
  // どのキャラを選んでいても、そのキャラだけが受けとる（あとから参戦したノンも）
  for (const id of IDS) {
    boot({ ...SAMPLES.upTo3(), char: id });
    const mine = save.runOf(id), rest = IDS.filter((x) => x !== id).map((x) => save.runOf(x));
    ok(`引き継ぎ（${id} を選んでいる）：そのキャラが全部受けとり、ほかは実績の済だけ`, save.data.coins === 85 && mine.seals.s1 === 3 && storiesOf(id) === 3 && mine.best.s1.rank === 'A' && save.data.told === id && save.data.char === id && rest.every((r) => !n(r.seals) && !n(r.best)) && IDS.every((x) => x === id || same(clOf(x), stOf(SAMPLES.upTo3(), x))));
    const one = now(); reload(); ok(`引き継ぎ（${id} を選んでいる）：何度読んでも同じ`, now() === one);
  }
  // 共通の物は、引き継ぎで変わらない
  boot(SAMPLES.all());
  { const s = SAMPLES.all(), d = save.data; ok('引き継ぎ：共通の物（称号・金貨・図鑑・ガチャ・合計・色・博士）と、金の印の全体の数は変わらない', same(d.medals, s.medals) && d.coins === s.coins && same(whole(d).seals, s.seals) && same(d.dex, s.dex) && same({ ...d.gacha, seed: 0 }, { ...s.gacha, seed: 0 }) && d.gacha.seed > 0 && same(d.total, s.total) && same(d.colors, s.colors) && d.doctor && d.diff === 'hard'); }
  ok('エンディングを見た印は、受けとったキャラだけ', save.runOf('erise').ending === true && save.runOf('zannenin').ending === false);
  boot(SAMPLES.oldest());
  ok('もっと古い記録（第十八話が最後）：エンディングは、受けとったキャラが見た扱い', save.data.ending === true && save.data.char === 'erise' && save.runOf('hanabi').ending === false);

  // 選んでいなかったキャラの済の印を、実績から起こす（2026-12-27 ユーザー指定「起こす」）
  {
    const all6 = ['rush', 's1', 's2', 's3', 's4', 's5', 's6'], raised = () => same([clOf('zannenin'), clOf('erise'), clOf('mahou')], [['s1', 's2', 's3', 's4', 's5'], ['s2'], []]);
    boot(SAMPLES.team());
    ok('済を起こす（分ける前の記録）：遊んだ全員に、自分で終えた話の済が付く', raised());
    ok('済を起こす：選んでいたキャラの記録は、1つも変わらない', same(clOf('hanabi'), all6) && save.data.coins === 210 && same(save.data.best, SAMPLES.team().best));
    ok('済を起こす：実績に済が無いキャラには、入れ物も作らない', !('mahou' in save.data.by) && !('niku' in save.data.by));
    ok('済を起こす：ランク・時間・金の印・エンディングは起こさない', ['zannenin', 'erise'].every((x) => { const r = save.runOf(x); return !n(r.seals) && !n(r.best) && r.ending === false; }));
    ok('済を起こす：だれも終えていない話は起こさない（全体の話の数は変わらない）', storiesWhole() === 6 && !save.runOf('erise').cleared.s7);
    { const s = SAMPLES.team(), d = save.data; ok('済を起こす：共通の物は変わらない', same(d.medals, s.medals) && same(whole(d).seals, s.seals) && same(d.dex, s.dex) && same(d.total, s.total) && same(d.feats, clean2(s).feats)); }
    ok('済を起こす：キャラクターの札の「話」と、実績の板の「終えた話」の数がそろう', ['zannenin'].every((x) => storiesOf(x) === n(save.data.feats[x].st)));
    // もう 0.23.2 で分けた記録
    const sp = () => save.runOf('zannenin'); boot(split());
    ok('済を起こす（0.23.2 で分けた記録）：いま選んでいるキャラにも、ほかのキャラにも付く', same(clOf('zannenin'), ['s1', 's2', 's3', 's4', 's5']) && same(clOf('erise'), ['s2', 's7']) && save.data.coins === 242 && !n(sp().best) && save.data.told === '');
    ok('済を起こす（0.23.2 で分けた記録）：引きついだキャラは変わらない', (() => { const a = save.runOf('hanabi'), b = split().by.hanabi; return ['cleared', 'best', 'ending'].every((k) => same(a[k], b[k])); })());
    { const t = HEAD + b64(J(split())), a = J(save.data.by); wipe(); save.reset(); ok('済を起こす：引っこしの文字から読んでも同じ', save.importText(t) === true && J(save.data.by) === a); }
    // 1度だけ：消したあとは、読み直しても、引っこしても戻らない
    for (const [name, make] of [['分ける前の記録', SAMPLES.team], ['0.23.2 で分けた記録', split]]) {
      boot(make()); save.store(); delete save.data.by.zannenin; delete save.runOf('erise').cleared.s2; reload(); reload();
      ok(`済を起こすのは1度だけ（${name}）：消した印は、読み直しても戻らない`, !clOf('zannenin').length && !clOf('erise').includes('s2') && n(save.data.feats.zannenin.st) === 5);
      save.importText(save.exportText()); ok(`済を起こすのは1度だけ（${name}）：引っこしても戻らない`, !clOf('zannenin').length);
    }
    save.reset(); save.data.char = 'erise'; recordClear('s1', { time: 60, maxCombo: 5, kills: 3, coins: 2, hurt: 0, lives: 0, foes: 5, par: 80, diff: 'normal' }); save.store();
    delete save.data.by.erise; save.data.by.hanabi = { cleared: { s1: true }, best: {}, ending: false, seals: {} }; reload();
    ok('まっさらから始めた記録でも、消した印は戻らない', !clOf('erise').length && save.data.feats.erise.st.s1 === true);
    // 0.23.3 で起こし終えた記録（ガチャの種は、まだ無い）
    boot(after()); { const s = save.data.gacha.seed, z = ['s1', 's2', 's4', 's5']; ok('0.23.3 の記録：消した済は戻らず、チケットは残り、種が決まる', same(clOf('zannenin'), z) && save.data.gacha.tickets === 3 && save.data.gacha.mode === 'stock' && s > 0);
      reload(); save.importText(save.exportText()); ok('0.23.3 の記録：書き直しても、引っこしても、種と済が変わらない', save.data.gacha.seed === s && same(clOf('zannenin'), z)); }
    // 開いたままの古い版との行き来
    const keep = J(split()); boot(split()); save.store();
    store.set(KEY, keep); save.load(); ok('起こす前から開いたままの 0.23.2 が書き戻しても、つぎに読むと同じ', same(clOf('zannenin'), ['s1', 's2', 's3', 's4', 's5']) && same(clOf('erise'), ['s2', 's7']));
    boot(SAMPLES.team()); save.store(); const by0 = J(save.data.by);
    store.set(KEY, J(SAMPLES.team())); save.load(); ok('分ける前から開いたままの古い版が書き戻しても、済の印は消えず、二重にもならない', J(save.data.by) === by0);
    save.store(); { const { by, told, ...o } = JSON.parse(store.get(KEY)); void [by, told]; o.char = 'erise'; o.cleared.s8 = true; o.feats.erise.st.s8 = true; store.set(KEY, J(o)); save.load(); }
    ok('古い版で、別のキャラが終えた話は、そのキャラの済にもなる', save.runOf('erise').cleared.s8 === true && save.runOf('hanabi').cleared.s8 === true && raised2() && whole(save.data).coins === 210);
    function raised2() { return same(clOf('zannenin'), ['s1', 's2', 's3', 's4', 's5']); }
    function clean2(s) { return JSON.parse(J(s)); }
    boot({ ...SAMPLES.team(), feats: { zannenin: { st: { s1: 'x', s2: 1, rush: true, constructor: true } }, erise: { st: [true] }, hanabi: null } });
    ok('済を起こす：おかしな実績・話でない物は起こさない', !clOf('zannenin').length && !clOf('erise').length && same(clOf('hanabi'), all6));
    boot(SAMPLES.all()); ok('済を起こす：エンディングを見た印は、最後の話の済があっても起こさない', (() => { const s = SAMPLES.all(); s.feats.hanabi.st.s19 = true; boot(s); return save.runOf('hanabi').cleared.s19 === true && save.runOf('hanabi').ending === false; })());
  }

  // ガチャ：だれかが終えた話の景品は、どのキャラでも出る
  boot(SAMPLES.all());
  { const k = openPrizes().length; save.data.char = 'hanabi'; ok('全部終えたあとキャラを替えても、ガチャの中身は減らない', openPrizes().length === k); save.reset(); ok('（見本の確かめ）まっさらなら、出る景品は少ない', openPrizes().length < k); }

  // キャラを替えると、窓の先が替わる。片方で増やしても、もう片方は動かない
  boot(SAMPLES.upTo3());
  const pct = completion().pct, prizes = openPrizes().length;
  save.data.char = 'hanabi';
  ok('キャラを替えると、終えた話と金の印がそのキャラの物になり、金貨は同じ財布のまま', save.data.coins === 85 && !n(save.data.seals) && !save.data.cleared.s1 && !save.data.best.s1);
  ok('キャラを替えても、全体の達成率・ガチャの中身は変わらない', completion().pct === pct && openPrizes().length === prizes && storiesWhole() === 3);
  save.data.coins += 5; save.data.seals.s1 = 4; save.data.seals.s2 = 1; save.data.cleared.s1 = true; save.data.best.s1 = { time: 40, maxCombo: 3, rank: 'S', hard: true };
  ok('遊んだ分は、選んでいるキャラだけに入る', same(save.runOf('zannenin').seals, { s1: 3 }) && same(save.runOf('hanabi').seals, { s1: 4, s2: 1 }) && save.runOf('zannenin').best.s1.rank === 'A');
  ok('金の印の数：キャラごとと全体。称号・達成率・つぎの目標は、全体で数える', sealCount() === 2 && sealCount(save.runOf('zannenin')) === 2 && sealCount(whole(save.data)) === 4 && completion().pct >= pct && (() => {
    const a = completion().got; save.data.char = 'erise'; const b = completion().got; save.data.char = 'hanabi'; save.data.seals.s3 = 7; const c = completion().got; save.runOf('zannenin').seals.s3 = 7; const d = completion().got; delete save.data.seals.s3; delete save.runOf('zannenin').seals.s3; return a === b && c === a + 3 && d === c; })());
  { const w = whole(save.data);
    ok('全体：終えた話はだれか1人でも、金貨は共通の財布、金の印は合わせ、成績は話ごとに良いほう', n(w.cleared) === 3 && same(w.seals, { s1: 7, s2: 1 }) && w.coins === 90 && w.best.s1.time === 40 && w.best.s1.maxCombo === 10 && w.best.s1.rank === 'S' && w.best.s1.hard === true && w.best.s2.rank === 'A');
    ok('全体を見ても、記録は変わらない', save.runOf('zannenin').best.s1.time === 60 && !save.runOf('zannenin').best.s1.hard); }
  ok('話の数・達成率：キャラごとと全体', storiesOf('zannenin') === 3 && storiesOf('hanabi') === 1 && storiesOf('erise') === 0 && storiesWhole() === 3 && charCompletion('erise').pct === 0 && charCompletion('zannenin').got > charCompletion('erise').got);
  ok('キャラごとの達成率には、そのキャラの金の印だけが入る', (() => {
    const z = charCompletion('zannenin'), h = charCompletion('hanabi'), s = save.runOf('zannenin').seals; s.s3 = 7;
    const z2 = charCompletion('zannenin'), h2 = charCompletion('hanabi'); delete s.s3;
    return z2.got === z.got + 3 && h2.got === h.got && z.all === STORY_IDS.length + SEAL_TOTAL + 12;
  })());
  save.data.best.rush = { time: 90, maxCombo: 1, rank: 'B' }; save.data.char = 'erise';
  ok('成績の添え書き：自分の物が無ければ、ほかのキャラの物と分かる', bestNote('rush', (b) => b.rank) === 'ほかのキャラで　B' && bestNote('t1', (b) => b.rank) === '');
  save.data.char = 'hanabi'; ok('成績の添え書き：自分の物があれば、それ', bestNote('rush', (b) => b.rank) === 'B');
  const keep = J(save.data.by); reload();
  ok('キャラごとの成績と金の印が、保存と読み直しで残る', J(save.data.by) === keep);
  { const t = save.exportText(), cur = now(); save.reset(); ok('記録を消すと、全キャラの成績と金の印と、金貨が消える', !save.data.coins && !Object.values(save.data.by).some((r) => n(r.seals) || n(r.cleared) || n(r.best)) && save.data.told === '');
    save.load(); ok('消した記録は、読み直しても戻らない', storiesWhole() === 0); ok('書き出して読み込むと、キャラごとの成績が戻る', save.importText(t) === true && now() === cur); }
  ok('知らないキャラは、残念院さんの成績（入れ物を増やさない）', (() => { save.data.char = 'だれか'; const c = save.data.seals; return same(c, { s1: 3 }) && !('だれか' in save.data.by); })());

  // 開いたままの古い版（0.22.9 まで）が書き戻すと、by と told が消える → 写しから戻す
  const oldWrites = (fn) => { const { by, told, ...o } = JSON.parse(store.get(KEY)); void [by, told]; fn(o); store.set(KEY, J(o)); save.load(); };
  boot(SAMPLES.upTo3()); save.data.told = ''; save.data.char = 'hanabi'; save.data.coins = 30; save.data.cleared.s1 = true; save.data.seals.s2 = 6; save.data.char = ''; save.store();
  oldWrites((o) => { o.coins = 99; o.seals.s4 = 2; o.cleared.s4 = true; o.best.s4 = { time: 70, maxCombo: 5, rank: 'B' }; o.best.s1.time = 30; });
  ok('古い版に消されても、ほかのキャラの成績と金の印が戻る', same(save.runOf('hanabi').seals, { s2: 6 }) && save.runOf('hanabi').cleared.s1 === true);
  ok('古い版で進んだ分は、選んでいたキャラに足される', save.data.coins === 99 && same(save.runOf('zannenin').seals, { s4: 2, s1: 3 }) && save.runOf('zannenin').cleared.s4 === true && save.runOf('zannenin').best.s4.rank === 'B' && save.runOf('zannenin').best.s1.time === 30 && storiesOf('zannenin') === 4);
  ok('写しから戻したときは、知らせをもう一度出さない', save.data.told === '');
  save.store(); oldWrites((o) => { o.char = 'erise'; });
  ok('古い版でキャラを替えても、もとのキャラの物のまま', save.data.coins === 99 && storiesOf('zannenin') === 4 && storiesOf('erise') === 0 && !n(save.runOf('erise').seals) && save.data.char === 'erise');

  // 分ける前から開いたままの古い版（持ち主の印が無い）：新しい版でキャラを替えたあとに書き戻しても、引きついだキャラの物のまま。二重にならない
  boot(SAMPLES.upTo3()); save.store(); save.data.char = 'erise'; save.store();
  { const o = SAMPLES.upTo3(); o.coins += 1; store.set(KEY, J(o)); save.load(); }
  ok('開いたままの古い版が書き戻しても、別のキャラに、終えた話と金貨が足されない', save.data.coins === 86 && storiesOf('zannenin') === 3 && storiesOf('erise') === 0 && !n(save.runOf('erise').seals) && same(save.runOf('zannenin').seals, { s1: 3 }));
  { const o = SAMPLES.upTo3(); o.coins += 5; o.char = 'hanabi'; save.store(); store.set(KEY, J(o)); save.load(); }
  ok('その古い版で、キャラを替えていても同じ', save.data.coins === 90 && storiesOf('zannenin') === 3 && storiesOf('hanabi') === 0 && save.data.char === 'hanabi');
  // 引きつぐ物が無かった（まっさらな）とき、古い版で始めた分は、そこで選んでいたキャラの物
  boot(SAMPLES.blank()); save.data.char = 'erise'; save.data.coins = 9; save.store();
  store.set(KEY, J({ ...SAMPLES.blank(), char: 'hanabi', coins: 4, cleared: { s1: true } })); save.load();
  ok('まっさらから古い版で始めた分は、そこで選んでいたキャラの物', save.data.coins === 9 && save.runOf('hanabi').cleared.s1 === true && storiesOf('erise') === 0 && storiesOf('zannenin') === 0);

  // 分ける前へ戻す（デバッグ）
  boot(SAMPLES.upTo3()); save.store(); save.data.char = 'erise'; save.data.coins = 500; save.data.told = ''; save.store();
  ok('分ける前の記録へ戻すと、引き継ぎをやり直した形になる', save.hasBefore() && save.restoreBefore() === true && save.data.coins === 85 && save.data.told === 'zannenin' && !('erise' in save.data.by));
  wipe(); { const cur = now(); ok('控えが無ければ、戻さずに断る', save.hasBefore() === false && save.restoreBefore() === false && now() === cur); }

  // 引きつぎ先を選びなおす（2026-12-27 ユーザー指定）：いまの引きつぎ先と、選んだキャラの、成績と金の印を入れかえる。金貨は共通なので動かない
  {
    const T = 'niku', sorted = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
    const runs = () => J(IDS.map((x) => sorted(save.runOf(x)))), sum = () => { const { coins, cleared, best, ending, seals } = whole(save.data); return J(sorted({ coins, cleared, best, ending, seals })); };
    const rest = () => { const { by, cleared, best, ending, seals, told, moved, prologue, heirs, ...o } = JSON.parse(now()); void [by, cleared, best, ending, seals, told, moved, prologue, heirs]; return J(o); };
    // 3人で遊んだ記録に、うでだめし・エンディング・自分の成績のあるキャラ（エリセの第二話）を足した物
    const rich = () => { const s = split(); s.by.hanabi.ending = true; s.by.erise = { coins: 40, cleared: { s2: true, t1: true }, best: { s2: { time: 33, maxCombo: 9, rank: 'S' }, t1: { time: 20, maxCombo: 2, rank: 'A' } }, ending: false }; return s; };
    const at22 = (rec) => { const s = rec(); boot(s); store.set(BEFORE, J(SAMPLES.team())); save.load(); };

    // いまの形で、3人が、ちがう金の印を持っている（同じ印も重なる）
    const three = () => { const s = made(); s.by.zannenin.seals = { s1: 1, s3: 4 }; delete s.prologue['raised:st']; return s; }; // 済は、読んだときに起こさせる
    // どの見本でも、だれを選んでも
    for (const [name, make] of [['第三話まで', SAMPLES.upTo3], ['全部', SAMPLES.all], ['3人', SAMPLES.team], ['いちばん古い', SAMPLES.oldest], ['分けたあと', () => ({ ...split(), told: 'hanabi' })], ['分けたあと・自分の成績あり', () => ({ ...rich(), told: 'hanabi' })], ['いまの形・金の印を3人が持つ', three]]) {
      const gaps = [];
      for (const id of IDS) {
        boot(make()); const O = save.heir(), a = runs(), w = sum(), r = rest(), char = save.data.char, best = J(sorted(save.runOf(O).best)), seals = J(save.runOf(O).seals), mine = J(sorted(save.runOf(id).best)), had = J(save.runOf(id).seals);
        if (!O) { gaps.push('引きつぎ先が無い'); break; }
        if (id === O) { if (save.swapHeir(id) !== false || runs() !== a) gaps.push(`${id}：自分とは入れかえない`); continue; }
        if (save.swapHeir(id) !== true || save.heir() !== id) gaps.push(`${id}：印が移らない`);
        if (J(sorted(save.runOf(id).best)) !== best || J(save.runOf(id).seals) !== seals || J(sorted(save.runOf(O).best)) !== mine || J(save.runOf(O).seals) !== had) gaps.push(`${id}：成績と金の印が、入れかわっていない`);
        if (sum() !== w) gaps.push(`${id}：合計が変わった`);
        if (rest() !== r || save.data.char !== char) gaps.push(`${id}：ほかの欄が変わった`);
        if (save.data.told !== '' || save.data.moved !== '') gaps.push(`${id}：知らせが残った`);
        const b = runs(); save.load(); if (runs() !== b || save.heir() !== id) gaps.push(`${id}：読み直すと変わる`);
        save.swapHeir(O); if (runs() !== a || save.heir() !== O) gaps.push(`${id}：2回入れかえても、元に戻らない`);
      }
      ok(`引きつぎ先を選びなおす（${name}）：だれを選んでも、合計とほかの欄は変わらず、読み直しても同じで、2回で元に戻る${gaps.length ? `　${gaps.slice(0, 4).join('／')}` : ''}`, !gaps.length);
    }
    { // 3回つづけて入れかえる全部の道（だれからだれへでも）。財布・印の合わせは変わらず、だれかの印が消えも増えもせず、同じ道を戻ると元どおり
      const gaps = [], bag = () => J(IDS.map((x) => J(sorted(save.runOf(x).seals))).sort()); let seen = 0;
      for (const p of IDS) for (const q of IDS) for (const r of IDS) {
        boot(three()); const a = runs(), w = sum(), g = bag(), from = ['hanabi', p, q, r]; seen += 1;
        for (const id of from.slice(1)) { save.swapHeir(id); if (sum() !== w || bag() !== g || save.data.coins !== 282) gaps.push(from.join('→')); }
        for (const id of from.slice(0, 3).reverse()) save.swapHeir(id);
        if (runs() !== a) gaps.push(`${from.join('→')} の戻り`);
      }
      ok(`引きつぎ先：3回つづけて入れかえる全部の道（${seen}通り）で、財布と印の合わせは変わらず、同じ道を戻ると元どおり${gaps.length ? `　${gaps.slice(0, 4).join('／')}` : ''}`, seen === IDS.length ** 3 && !gaps.length); }
    boot(SAMPLES.team()); const w3 = sum(); for (const id of ['erise', T, 'zannenin', 'hanabi']) save.swapHeir(id);
    ok('引きつぎ先：3人以上をまわしても、合計は変わらず、印は最後に選んだキャラ', sum() === w3 && save.heir() === 'hanabi');
    boot(SAMPLES.team()); save.swapHeir('zannenin');
    ok('引きつぎ先：入れかえたあとも、自分で終えた話の済は、本人に残る', ['s1', 's6'].every((s) => save.runOf('hanabi').cleared[s]) && n(save.runOf('hanabi').cleared) === 2 && clOf('erise').join() === 's2' && n(save.runOf('zannenin').cleared) === 7);
    { const { outline } = await import('../src/cloud.js'); boot(rich2()); const a = J(outline(save.data)); save.swapHeir('erise'); const b = outline(save.data); ok('引きつぎ先：クラウド保存のあらまし（話・レベル・金貨・金の印）は変わらない', J(b) === a && b.coins > 0 && b.seals > 0); function rich2() { return { ...rich(), told: 'hanabi' }; } }
    boot(SAMPLES.team()); save.swapHeir('zannenin');
    ok('引きつぎ先：いないキャラ・うーぱ・空は断る', (() => { const a = now(); return ['upa', 'だれか', '', undefined].every((x) => save.swapHeir(x) === false) && now() === a; })());
    save.hold = true; ok('引きつぎ先：記録しない回の間は断る', save.swapHeir('erise') === false && save.heir() === 'zannenin'); save.hold = false;
    ok('引きつぎ先の印は、古い版が残す長さと数に収まる', IDS.every((a) => `heir:${a}#99999`.length <= 32));
    boot({ ...SAMPLES.team(), prologue: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`見た${i}`, true])) }); save.swapHeir(T); save.load();
    ok('引きつぎ先の印は、昔の印が16個あっても残る', save.heir() === T);

    { boot(swapped()); const a = runs(); ok('入れかえたあとの記録（0.23.4）が、そのまま読める', save.heir() === 'zannenin' && save.data.told === '' && save.data.coins === 242 && a === J(IDS.map((x) => { const { cleared, best, ending } = swapped().by[x] || { cleared: {}, best: {}, ending: false }; return sorted({ cleared, best, ending, seals: x === 'zannenin' ? swapped().seals : {} }); })));
      at22(split); save.swapHeir('zannenin'); ok('入れかえたあとの記録の見本が、本当に入れかえた物と同じ', runs() === a); }

    // 知らせの札：0.23.4 で1度だけ出し直す。引きついだ人だけ
    at22(split); ok('札の出し直し：0.23.2 で引きつぎ、札を閉じた人に、もう1度だけ出る', save.data.told === 'hanabi' && save.heir() === 'hanabi');
    save.data.told = ''; reload(); reload(); ok('札の出し直し：閉じたら、もう出ない', save.data.told === '' && save.heir() === 'hanabi');
    boot(split()); ok('札の出し直し：控えの無い記録（引っこしてきた物など）には出ない', save.data.told === '' && save.heir() === '' && save.swapHeir(T) === false);
    boot(SAMPLES.blank()); reload(); ok('札の出し直し：まっさらの人には出ない', save.data.told === '' && save.heir() === '');
    wipe(); save.load(); save.reset(); save.data.char = 'erise'; save.data.coins = 5; save.data.cleared.s1 = true; reload(); ok('札の出し直し：新しく始めた人には出ない', save.data.told === '' && save.heir() === '');
    { const s = split(); s.by = { zannenin: { coins: 3, cleared: { s1: true }, best: {}, ending: false } }; at22(() => s); ok('札の出し直し：0.23.2 で記録を消して始め直した人には出ない', save.data.told === '' && save.heir() === ''); }
    at22(split); save.reset(); save.load(); ok('記録を消すと、引きつぎ先も無くなり、札も出ない', save.data.told === '' && save.heir() === '' && store.get(HEIR) === '');
    boot(SAMPLES.team()); save.swapHeir(T); { const t = save.exportText(), a = runs(); save.reset(); save.importText(t); save.load(); ok('入れかえた記録は、引っこしても、消してから戻しても同じ', runs() === a && save.heir() === T && save.data.told === ''); save.restoreBackup(); save.load(); ok('読み込む前へ戻しても、入れかえ直さない', save.heir() === '' && storiesWhole() === 0); }

    // 開いたままの古い版が、入れかえる前の形を書き戻す。writes：その版が、いまの記録を読んで持っていた物に、少し進めて書く
    const goOn = (o) => { o.total = { ...o.total, kills: 999 }; return o; };
    const noMark = (o) => { o.prologue = Object.fromEntries(Object.entries(o.prologue).filter(([k]) => !k.startsWith('heir:'))); return o; };
    // 0.23.2・0.23.3 のタブ（0.23.4 より前に開いた。引きつぎ先の印を知らない）
    at22(rich); save.data.told = ''; save.store(); const stale = J(goOn(noMark(JSON.parse(store.get(KEY)))));
    save.swapHeir('erise'); { const a = runs(), w = sum(); store.set(KEY, stale); store.set(BY, J({ by: JSON.parse(stale).by })); save.load();
      ok('入れかえる前から開いていた 0.23.3 が書き戻しても、入れかえは戻らず、二重にもならない', runs() === a && sum() === w && save.heir() === 'erise' && save.data.told === '' && save.data.total.kills === 999);
      reload(); ok('そのあと読み直しても同じ', runs() === a && save.heir() === 'erise'); }
    // 0.23.3 が、0.23.4 の書いた記録（入れかえる前）を読んで開いていた（印は残して書く）
    at22(rich); save.data.told = ''; save.store(); const stale2 = J(goOn(JSON.parse(store.get(KEY)))); save.swapHeir('erise');
    { const a = runs(); store.set(KEY, stale2); save.load(); ok('0.23.4 の記録を読んで開いていた 0.23.3 が書き戻しても同じ', runs() === a && save.heir() === 'erise'); }
    // 入れかえたあとに開いた古い版が書く：そのまま
    { save.store(); const a = runs(); store.set(KEY, J(goOn(JSON.parse(store.get(KEY))))); save.load(); ok('入れかえたあとに開いた 0.23.3 が書いても、入れかえ直さない', runs() === a && save.heir() === 'erise'); }
    // 0.22.9 のタブ（by を知らない）。分ける前から開いていた／分けたあとに開いた（引きついだキャラを選んで／入れかえの相手を選んで／関わらないキャラを選んで）
    boot(SAMPLES.team()); save.store(); save.swapHeir('zannenin'); { const a = runs(); const o = goOn(SAMPLES.team()); o.coins += 3; store.set(KEY, J(o)); save.load();
      ok('分ける前から開いていた 0.22.9 が書き戻しても、入れかえは戻らず、進んだ分は、いまの引きつぎ先に入る', save.heir() === 'zannenin' && save.data.coins === 213 && J(sorted(save.runOf('zannenin'))) === J(JSON.parse(a)[IDS.indexOf('zannenin')]) && J(save.runOf('hanabi').cleared) === J(JSON.parse(a)[IDS.indexOf('hanabi')].cleared)); }
    for (const who of ['hanabi', 'erise', 'zannenin']) {
      at22(rich); save.data.told = ''; save.data.char = who; save.store(); const { by, told, ...o } = JSON.parse(store.get(KEY)); void [by, told]; noMark(o);
      save.swapHeir('erise'); const a = runs(), had = save.data.coins; o.coins += 7; store.set(KEY, J(o)); save.load();
      ok(`分けたあとに開いた 0.22.9（${who} を選んでいた）が書き戻しても、入れかえは戻らず、金貨は進んだ分だけ増える`, save.heir() === 'erise' && save.data.coins === had + 7 && runs() === a);
      const b = runs(); reload(); ok(`そのあと読み直しても同じ（${who}）`, runs() === b && save.heir() === 'erise');
    }
    // 3人以上にわたって替えたあと：どの時点で開いた、だれを選んでいる古い版が書き戻しても、合計も、だれの物かも変わらない
    {
      const gaps = [], road = ['erise', 'zannenin', T, 'erise', 'hanabi'], start = (who) => { at22(rich); save.data.told = ''; save.runOf('zannenin').best.s9 = { time: 9, maxCombo: 1, rank: 'B' }; save.data.char = who; save.store(); };
      for (const by of [true, false]) for (const who of IDS) for (let i = 0; i <= road.length; i += 1) for (const bare of i ? [false] : [false, true]) {
        start(who); let old = ''; const hold = () => { const o = JSON.parse(store.get(KEY)); if (bare) noMark(o); if (!by) { delete o.by; delete o.told; } old = J(o); };
        if (!i) hold(); road.forEach((id, k) => { save.swapHeir(id); if (k + 1 === i) hold(); });
        const a = runs(), w = sum(); store.set(KEY, old); save.load(); const b = runs() === a && sum() === w && save.heir() === 'hanabi'; reload(); if (!b || runs() !== a) gaps.push(`${by ? '0.23.3' : '0.22.9'}・${who}・${i}回めのあと${bare ? '・印なし' : ''}`);
      }
      ok(`引きつぎ先を5回替えたあと、どの時点の古い版が書き戻しても、合計も、だれの物かも同じ${gaps.length ? `　${gaps.length}通り ${gaps.slice(0, 5).join('／')}` : ''}`, !gaps.length);
      at22(rich); save.data.coins = 123; save.data.char = 'erise'; save.store(); const { by, told, ...o } = JSON.parse(store.get(KEY)); void [by, told];
      save.swapHeir('erise'); save.swapHeir('zannenin'); store.set(KEY, J(noMark(o))); save.load(); ok('3人にわたって替えたあと、途中のキャラを選んでいた 0.22.9 が書き戻しても、金貨が増えない', save.data.coins === 123);
      save.store(); store.set(HEIR, '{"n":"x","path":[5]}'); save.load(); ok('移りかわりの写しがこわれていても読める', save.data.coins === 123);
      save.store(); store.set(SEALS, '{"trail":[1],"by":{"erise":5,"__proto__":{"s1":7},"niku":{"s1":"x","s2":99}}}'); save.load(); save.store(); store.set(SEALS, 'こわれた'); save.load(); ok('金の印の写しがこわれていても読める', save.data.coins === 123);
    }
    boot(SAMPLES.upTo3()); save.swapHeir(T); save.restoreBefore();
    ok('分ける前の記録へ戻すと、引きつぎ先も、はじめのキャラに戻る', save.heir() === 'zannenin' && save.data.told === 'zannenin' && storiesOf(T) === 0 && !n(save.runOf(T).seals));
  }

  // 0.23.2〜0.23.5 の形（金貨がキャラごと・金の印が共通）から、いまの形へ（2026-12-27 ユーザー指定）
  {
    const T = 'niku', deal = dealt; // 金貨は 230・12・40＝282
    const kept = () => J(IDS.map((x) => { const o = save.runOf(x).seals; return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])); })), all = () => { const o = whole(save.data).seals; return J(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))); };
    const only = (id, seals) => IDS.every((x) => same(save.runOf(x).seals, x === id ? seals : {}));
    const S7 = { s1: 7, s2: 1, s5: 6 };
    // 移し方：引きつぎ先が分かる人は、そのキャラへ。分からない人は、いま選んでいるキャラへ
    boot(deal()); ok('金貨を1つに：全員の分を合わせた数になり、増えも減りもしない', save.data.coins === 282 && IDS.every((x) => { save.data.char = x; return save.data.coins === 282; }));
    boot(deal()); ok('金の印をキャラごとに：引きつぎ先が無い人は、いま選んでいるキャラが持つ', only('zannenin', S7) && save.data.moved === 'zannenin' && save.data.told === '');
    for (const id of IDS) { boot({ ...deal(), char: id }); ok(`金の印をキャラごとに（${id} を選んでいる）：選んでいるキャラだけが持ち、全体の数は同じ`, only(id, S7) && all() === J(S7) && save.data.coins === 282); const a = now(); reload(); reload(); ok(`いまの形にしたあと、何度読んでも同じ（${id}）`, now() === a); }
    boot({ ...deal(), told: 'hanabi' }); ok('金の印をキャラごとに：札を閉じていない人は、引きつぎ先が持つ', only('hanabi', S7) && save.data.told === 'hanabi' && save.data.moved === 'hanabi');
    { const s = deal(); boot(s); wipe(); store.set(KEY, J(s)); store.set(BEFORE, J(SAMPLES.team())); save.load(); ok('金の印をキャラごとに：控えから引きつぎ先が分かる人（0.23.2・0.23.3 で札を閉じた）も、引きつぎ先が持つ', only('hanabi', S7) && save.heir() === 'hanabi' && save.data.moved === 'hanabi' && save.data.coins === 282); }
    { const s = { ...deal(), prologue: { 'by:zannenin': true, 'raised:st': true, 'heir:erise#3': true } }; boot(s); store.set(HEIR, J({ n: 3, path: ['hanabi', T, 'zannenin', 'erise'] })); store.set(KEY, J(s)); store.delete(SEALS); save.load(); ok('金の印をキャラごとに：0.23.4 で選びなおした人は、選んだ引きつぎ先が持つ', only('erise', S7) && save.heir() === 'erise' && save.data.told === '' && save.data.moved === 'erise');
      const w = all(); save.swapHeir('hanabi'); ok('引きつぎ先を替えると、金の印も一緒に動き、金貨は動かない', only('hanabi', S7) && all() === w && save.data.coins === 282 && save.data.moved === ''); }
    // 称号と達成率
    { const s = { ...deal(), seals: Object.fromEntries(STORY_IDS.map((x) => [x, 7])), medals: {} }; boot(s); save.data.char = T; checkMedals(); ok('金の印の称号は、全員の合わせで取れる（持っていないキャラを選んでいても）', save.data.medals.seal9 === true && save.data.medals.sealAll === true && sealCount() === 0 && sealCount(whole(save.data)) === SEAL_TOTAL);
      save.data.cleared = Object.fromEntries(STORY_IDS.map((x) => [x, true])); ok('つぎの目標は、だれかが持っている印を、もう一度集めさせない', !nextGoal().includes('金の印')); }
    // 知らせ：この形を読んだ人に1度だけ。まっさらの人・分ける前の人には出さない
    boot(deal()); save.data.moved = ''; reload(); reload(); ok('知らせ（金貨が1つに）：閉じたら、もう出ない', save.data.moved === '');
    boot({ ...split(), seals: {}, by: { zannenin: { coins: 0, cleared: {}, best: {}, ending: false } }, feats: {} }); ok('知らせ（金貨が1つに）：まっさらの人には出ない', save.data.moved === '' && save.data.told === '');
    boot(SAMPLES.upTo3()); ok('知らせ（金貨が1つに）：分ける前の人には、引きつぎの札だけ', save.data.moved === '' && save.data.told === 'zannenin');
    { boot(deal()); const t = HEAD + b64(J(deal())), a = kept(); save.reset(); ok('0.23.2〜0.23.5 の引っこしの文字も、同じ形になる', save.importText(t) === true && kept() === a && save.data.coins === 282 && save.data.moved === 'zannenin'); }

    // いまの形の記録は、そのまま読む
    // 0.24.0 の形：替えた順とガチャの種が、読み直し・引っこし・端末の写しが無いときも、そのまま残る
    { boot(carried()); const m = carried(), full = () => same(save.data.heirs, m.heirs) && store.get(HEIR) === J(m.heirs) && save.data.gacha.seed === 1234567 && save.data.coins === 282 && same(save.data.time, m.time) && save.heir() === 'erise' && all() === J(S7);
      reload(); ok('0.24.0 の形の記録：替えた順（端末の写しにも入る）・ガチャの種・金貨・金の印・プレイ時間が、そのまま読める', full()); const t = save.exportText();
      wipe(); save.reset(); ok('0.24.0 の形の記録：まっさらな端末へ引っこしても、同じ', save.importText(t) === true && full()); reload(); ok('0.24.0 の形の記録：引っこして読み直しても、同じ', full());
      boot({ ...carried(), heirs: { n: 5, path: ['niku'] } }); reload(); ok('0.24.0 の形の記録：印と合わない順は、使わない', same(save.data.heirs, { n: 2, path: ['erise'] })); }
    boot(made()); { const m = made(); ok('いまの形（0.23.6）の記録：金貨も、キャラごとの金の印も、そのまま読める', save.data.coins === 282 && IDS.every((x) => same(save.runOf(x).seals, m.by[x] ? m.by[x].seals : {})) && all() === J(S7) && save.heir() === 'hanabi' && save.data.moved === ''); const a = now(); reload(); reload(); ok('いまの形の記録：何度読んでも同じ', now() === a);
      ok('いまの形の記録：頭の金の印と、by の金貨は、読まない（二重に数えない）', (() => { const o = made(); o.seals = { s1: 7, s9: 7 }; o.by.hanabi.coins = 999; boot(o); return save.data.coins === 282 && all() === J(S7); })()); }

    // 古い版が読んで困らない形で書く
    boot({ ...deal(), told: 'hanabi' }); save.data.char = 'erise'; save.data.seals.s9 = 4; save.store();
    { const o = JSON.parse(store.get(KEY)); ok('書き出す文字：頭の金貨は財布の全部、頭の金の印は全員の合わせ、by の金貨の合計も財布と同じ', o.coins === 282 && same(o.seals, { ...o.seals, ...S7, s9: 4 }) && n(o.seals) === 4 && Object.values(o.by).reduce((a, r) => a + r.coins, 0) === 282 && o.by.erise.coins === 282); }

    // 開いたままの古い版のまね。read：その版が、いまの文字を読んで持つ形／write：書く形
    const RUN = ['cleared', 'best', 'ending'], pick3 = (r) => Object.fromEntries(RUN.map((k) => [k, r[k]])), cut = (p, f) => Object.fromEntries(Object.entries(p).filter(([k]) => f(k)));
    const V = {
      '0.23.3': { read: () => { const o = JSON.parse(store.get(KEY)); delete o.moved; o.by = Object.fromEntries(Object.entries(o.by).map(([k, r]) => [k, { coins: r.coins, ...pick3(r) }])); return o; },
        coin: (o, c) => { (o.by[o.char || 'zannenin'] ||= { coins: 0, cleared: {}, best: {}, ending: false }).coins += c; }, sum: (o) => Object.values(o.by).reduce((a, r) => a + r.coins, 0),
        write: (o) => { const me = o.char || 'zannenin', r = o.by[me] ||= { coins: 0, cleared: {}, best: {}, ending: false }; store.set(KEY, J({ ...o, coins: r.coins, ...pick3(r), prologue: { [`by:${me}`]: true, ...cut(o.prologue, (k) => !k.startsWith('by:')) } })); store.set(BY, J({ by: o.by })); } },
      '0.22.9': { read: () => { const o = JSON.parse(store.get(KEY)); delete o.moved; delete o.told; delete o.by; return o; }, coin: (o, c) => { o.coins += c; }, sum: (o) => o.coins, write: (o) => store.set(KEY, J(o)) },
    };
    V['0.23.5'] = { ...V['0.23.3'], read: () => ({ ...V['0.23.3'].read(), trail: store.get(HEIR) }), write: ({ trail, ...o }) => { V['0.23.3'].write(o); store.set(HEIR, trail ?? ''); } };
    const road = ['erise', 'zannenin', T, 'erise', 'hanabi'], gaps = []; let seen = 0;
    for (const v of Object.keys(V)) for (const who of IDS) for (let at = -1; at <= road.length; at += 1) {
      // at -1：いまの版が、はじめて読む前から開いていた。0：読んで保存したあと。1〜：入れかえを at 回したあと
      const s = { ...deal(), char: who, prologue: { [`by:${who}`]: true, 'raised:st': true, 'heir:hanabi#0': true } }, open = V[v]; let tab = null;
      wipe(); store.set(KEY, J({ ...s, coins: (s.by[who] || { coins: 0 }).coins, ...pick3(s.by[who] || { cleared: {}, best: {}, ending: false }) })); store.set(BY, J({ by: s.by })); store.set(HEIR, J({ n: 0, path: ['hanabi'] }));
      if (at < 0) tab = open.read();
      const own = tab ? open.sum(tab) : 0; // 0.22.9 は、読んだ1人分しか知らない
      save.load(); save.data.moved = ''; save.store(); if (!at) tab = open.read();
      save.data.char = T; save.data.seals.s11 = 2; save.data.char = who; save.store(); // 古い版のタブが知らない印
      road.forEach((id, k) => { save.swapHeir(id); if (k + 1 === at) tab = open.read(); });
      save.data.char = 'mahou'; save.data.seals.s12 = 1; save.store();
      const mine = kept(), hr = save.heir(), runs = J(IDS.map((x) => { const r = save.runOf(x); return [clOf(x), Object.keys(r.best).sort(), r.ending]; }));
      const where = `${v}・${who}・${at}`, look = (what, coins, seals) => { seen += 1; if (save.data.coins !== coins) gaps.push(`${where}：${what} 金貨 ${save.data.coins}（はずは ${coins}）`); if (kept() !== seals) gaps.push(`${where}：${what} 金の印 ${kept()}（はずは ${seals}）`); if (save.heir() !== hr) gaps.push(`${where}：${what} 引きつぎ先 ${save.heir()}`); if (save.data.moved || save.data.told) gaps.push(`${where}：${what} 知らせが、また出る`);
        const b = J(IDS.map((x) => { const r = save.runOf(x); return [clOf(x), Object.keys(r.best).sort(), r.ending]; })); if (b !== runs) gaps.push(`${where}：${what} 成績 ${b}（はずは ${runs}）`); };
      open.write(tab); save.load(); look('そのまま書き戻す', 282, mine); reload(); look('読み直す', 282, mine);
      // 古い版で、金貨を7枚と、新しい印を1つ取った
      open.coin(tab, 7); tab.seals = { ...tab.seals, s9: 2 }; open.write(tab); save.load();
      const c = v === '0.22.9' && at < 0 ? Math.max(282, own + 7) : 289, one = kept(); if (save.data.coins !== c) gaps.push(`${where}：進めて書き戻す 金貨 ${save.data.coins}（はずは ${c}）`);
      if (whole(save.data).seals.s9 !== 2 || IDS.filter((x) => save.runOf(x).seals.s9).length !== 1) gaps.push(`${where}：新しい印が、1人の物になっていない`);
      const at9 = IDS.find((x) => save.runOf(x).seals.s9), rest = save.runOf(at9).seals; delete rest.s9; if (kept() !== mine) gaps.push(`${where}：進めて書き戻すと、ほかの印が変わる`); rest.s9 = 2;
      reload(); if (save.data.coins !== c || kept() !== one) gaps.push(`${where}：進めたあと、読み直すと変わる`);
      open.write(tab); save.load(); if (save.data.coins !== c || kept() !== one) gaps.push(`${where}：同じ物を2回書き戻すと変わる（${save.data.coins}）`);
      // 古い版で使った分は、戻ってこない（買った技と、2重に得をしない）
      if (c === 289) { save.store(); const use = Math.min(100, tab.by ? tab.by[who].coins : tab.coins); open.coin(tab, -use); open.write(tab); save.load(); if (save.data.coins !== 289 - use) gaps.push(`${where}：古い版で使った金貨が戻る（${save.data.coins}）`); }
    }
    ok(`開いたままの古い版（0.22.9・0.23.3・0.23.5 × 選んでいるキャラ × 開いた時）が書き戻しても、金貨は増えず、印は消えず、引きつぎ先も戻らない（${seen}通り）${gaps.length ? `　${gaps.length}件 ${gaps.slice(0, 4).join('／')}` : ''}`, !gaps.length);
    // 書いた文字を、いまの版が自分で読む：頭の写し（全員の印の合わせ・財布）を、選んでいるキャラの物として、もう一度数えない
    { const gaps = [], look = () => J([save.data.coins, kept()]); let seen = 0;
      for (const [name, make] of [...Object.entries(SAMPLES), ['split', split], ['swapped', swapped], ['dealt', deal], ['kept', made]]) for (const who of IDS) {
        boot(make()); save.data.char = who; save.runOf('erise').seals.s4 = 2; if (who !== 'erise') { save.data.cleared.s1 = true; save.data.seals.s4 = 4; } save.data.coins += 3; save.store(); seen += 1;
        const a = look(), t = save.exportText();
        for (let i = 0; i < 3; i += 1) { save.load(); save.store(); } if (look() !== a) gaps.push(`${name}・${who}：保存と読み直し ${look()}（はずは ${a}）`);
        wipe(); save.reset(); for (let i = 0; i < 3; i += 1) save.importText(i ? save.exportText() : t); if (look() !== a) gaps.push(`${name}・${who}：書き出しと読みこみ ${look()}（はずは ${a}）`);
        boot(made()); save.importText(t); save.load(); if (look() !== a) gaps.push(`${name}・${who}：別の記録がある端末で読みこむ ${look()}（はずは ${a}）`);
      }
      ok(`書き出し→読みこみ・保存→読み直しで、財布もキャラごとの金の印も、1つも変わらない（${seen}通り）${gaps.length ? `　${gaps.length}件 ${gaps.slice(0, 3).join('／')}` : ''}`, !gaps.length); }
    // 別の端末の古い版をはさむ：いまの版 → 古い版で読む → 古い版が書き出す → いまの版で読む。文字のほかの写し（BY・HEIR・SEALS）は無い
    { const gaps = []; let seen = 0;
      const alone = (s) => { wipe(); store.set(KEY, s); }, twoRuns = () => { boot(made()); save.data.moved = ''; };
      for (const v of Object.keys(V)) for (const who of IDS) for (const add of [0, 7]) for (const room of ['まっさら', '別の記録がある']) {
        twoRuns(); save.data.char = who; save.store(); const w = all(), where = `${v}・${who}・${add}・${room}`; seen += 1;
        alone(store.get(KEY)); const tab = V[v].read(); if (V[v].sum(tab) !== 282) gaps.push(`${where}：古い版で開いた金貨 ${V[v].sum(tab)}`);
        V[v].coin(tab, add); V[v].write(tab); const t = HEAD + b64(store.get(KEY));
        wipe(); save.reset(); if (room !== 'まっさら') { boot(deal()); save.data.seals.s14 = 7; save.store(); }
        const good = save.importText(t); for (let i = 0; i < 3; i += 1) { if (!good || save.data.coins !== 282 + add || all() !== w) gaps.push(`${where}：${i}回め 金貨 ${save.data.coins}（はずは ${282 + add}）・印 ${all()}`); reload(); }
        if (save.heir() !== (v === '0.22.9' ? who : 'hanabi') || !only(save.heir(), S7)) gaps.push(`${where}：引きつぎ先が印を持っていない`); // 0.22.9 の文字は、分ける前の記録と同じ：選んでいたキャラが引きつぐ
      }
      ok(`別の端末の古い版（0.22.9・0.23.3・0.23.5）を通っても、財布は増えず、金の印の合わせは減らない（${seen}通り）${gaps.length ? `　${gaps.length}件 ${gaps.slice(0, 3).join('／')}` : ''}`, !gaps.length); }
    // 全体の達成率と称号は、この形を読んだだけでは動かない。前の数え方（終えた話はだれか1人でも・金の印は頭の seals・図鑑・称号）と同じ
    { const gaps = [], bits = (o) => Object.values(o || {}).reduce((x, v) => x + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0);
      for (const [name, make] of [['split', split], ['swapped', swapped], ['dealt', deal], ['印が全部', () => ({ ...deal(), seals: Object.fromEntries(STORY_IDS.map((x) => [x, 7])), medals: { first: true, seal9: true, sealAll: true } })]]) for (const who of IDS) {
        const s = { ...make(), char: who }, had = Object.keys(s.medals).sort().join(); boot(s);
        const want = STORY_IDS.filter((x) => Object.values(s.by).some((r) => r.cleared[x])).length + bits(s.seals) + dexCount(save.data) + Object.keys(s.medals).length;
        if (completion().got !== want || Object.keys(save.data.medals).sort().join() !== had) gaps.push(`${name}・${who}：${completion().got}（はずは ${want}）`);
        checkMedals(); if ((bits(s.seals) >= 9) !== !!save.data.medals.seal9 || (bits(s.seals) >= SEAL_TOTAL) !== !!save.data.medals.sealAll) gaps.push(`${name}・${who}：金の印の称号`);
      }
      ok(`0.23.6 を読んだだけでは、全体の達成率も称号も動かない${gaps.length ? `　${gaps.slice(0, 4).join('／')}` : ''}`, !gaps.length); }
    // 古い版で「記録を消す」をしたとき
    boot({ ...deal(), told: 'hanabi' }); save.store(); { const o = { ...SAMPLES.blank(), seals: {}, total: { kills: 0, coins: 0, clears: 0, daily: 0 }, told: '', prologue: { 'by:zannenin': true, 'raised:st': true }, by: { zannenin: { coins: 0, cleared: {}, best: {}, ending: false } } }; store.set(KEY, J(o)); store.set(BY, J({ by: o.by })); save.load(); }
    ok('0.23.2〜0.23.5 で記録を消したあとに読んでも、消した印は戻らない', !n(whole(save.data).seals) && save.data.coins === 0 && save.heir() === '' && save.data.moved === ''); reload(); ok('そのあと読み直しても同じ', !n(whole(save.data).seals) && store.get(HEIR) === '');
    // 古い版のタブで「記録を消す」をして、少し遊んでから、いまの版で読む。タブが、いまの版より前から開いていても（early）、あとに開いても、消した印は戻らない。
    // 消していないタブなら、そのあいだに、いまの版で取った印は残る
    { const gaps = []; let seen = 0;
      for (const v of ['0.23.3', '0.23.5']) for (const [name, make] of [['3人', deal], ['成績なし', () => { const s = deal(); for (const r of Object.values(s.by)) { r.best = {}; r.cleared = {}; } s.total = { kills: 812, coins: 90, clears: 0, daily: 0 }; s.dex = { slime: 40 }; return s; }], ['延びる時間', () => { const s = deal(); s.dex = { slime: 40 }; s.by.hanabi.best.survival = { time: 50, maxCombo: 1, rank: 'C', wave: 2 }; s.by.hanabi.best.daily = { time: 60, maxCombo: 1, rank: 'C', seed: 1 }; return s; }], ['まっさら', () => ({ ...SAMPLES.blank(), total: {}, seals: {}, prologue: {}, by: {} })]]) for (const early of [true, false]) for (const wipedOut of [true, false]) for (const far of wipedOut ? (name === '延びる時間' ? [0, 1, 2, 4, 5, 6] : name === '成績なし' ? [0, 1, 2, 4, 7] : [0, 1, 2]) : [0, 1, 2, 3]) {
        const s = make(), where = [v, name, early ? '前から' : 'あとから', wipedOut ? '消す' : '消さない', far].join('・'); seen += 1; wipe(); store.set(KEY, J(s)); let tab = early ? V[v].read() : null;
        save.load(); save.data.moved = ''; save.store(); if (!early) tab = V[v].read();
        save.data.seals.s9 = 7; save.data.total.kills += 10; for (const r of Object.values(save.data.by)) for (const id of Object.keys(r.best)) r.best[id].time -= 0.5; save.store(); reload(); save.store(); const mine = all(); // いまの版で、時間もぜんぶ縮めた
        if (wipedOut) tab = { ...SAMPLES.blank(), char: tab.char, seals: {}, total: { kills: 0, coins: 0, clears: 0, daily: 0 }, told: '', prologue: {}, by: {}, ...(v === '0.23.5' ? { trail: '' } : {}) };
        const me = tab.char || 'zannenin', r = tab.by[me] ||= { coins: 0, cleared: {}, best: {}, ending: false }; tab.total = { ...tab.total };
        if (far) { r.coins += 5; tab.total.kills += 3; } if (far === 2) { r.cleared = { ...r.cleared, s1: true }; r.best = { ...r.best, s1: { time: 41.234, maxCombo: 7, rank: 'B' } }; tab.seals = { ...tab.seals, s1: (tab.seals.s1 || 0) | 2 }; }
        if (far === 3) for (const x of Object.values(tab.by)) x.best = Object.fromEntries(Object.entries(x.best).map(([k, b]) => [k, { ...b, time: b.time + (b.wave || b.seed ? 30 : -0.25) }])); // 消さずに、時間をぜんぶ縮めた（日替わりの道と生き残り戦だけは、延びる事がある）
        if (far === 7) tab.dex = { slime: 99999 }; // 消したあとに、敵ごとの数だけ、前の記録を追いこした
        // 合計だけ（4）、敵ごとの数も（5）、終えた話も（6。時間は遅い）、前の記録を追いこした
        if (far > 3 && far < 7) { tab.total = { kills: 99999, coins: 99999, clears: 9999, daily: 999 }; if (far > 4) tab.dex = { slime: 99999 }; if (far > 5) for (const [k, x] of Object.entries(s.by)) { const y = tab.by[k] ||= { coins: 0, cleared: {}, best: {}, ending: false }; y.best = Object.fromEntries(Object.entries(x.best).map(([id, b]) => [id, { ...b, time: b.time + 0.125 }])); } }
        const coins = V[v].sum(tab), mineToo = J(Object.fromEntries(Object.entries({ ...JSON.parse(mine), ...(far === 2 ? { s1: (JSON.parse(mine).s1 || 0) | 2 } : {}) }).sort())), want = wipedOut || (name === 'まっさら' && early) ? J(far === 2 ? { s1: 2 } : {}) : mineToo; // まっさらのまま開いていたタブは、消したあとと見分けられない（話も金貨も、そのタブの物になる）
        V[v].write(tab); save.load();
        for (let i = 0; i < 2; i += 1) { if (all() !== want || save.data.coins !== coins) gaps.push(`${where}：印 ${all()}（はずは ${want}）・金貨 ${save.data.coins}（はずは ${coins}）`); if (wipedOut && (save.heir() || save.data.told || save.data.moved)) gaps.push(`${where}：引きつぎ先か知らせが出る`); reload(); }
      }
      ok(`古い版のタブで記録を消してから遊んでも、消した金の印は戻らず、消していなければ残る（${seen}通り）${gaps.length ? `　${gaps.length}件 ${gaps.slice(0, 3).join('／')}` : ''}`, !gaps.length); }
    // 古い版のタブを2つ開いていて、進んでいないほうが書き戻した：数は減っているが、同じ時間を持っているので、同じ遊びの続き
    { const s = { ...deal(), total: { kills: 812, coins: 90, clears: 9, daily: 0 } }; wipe(); store.set(KEY, J(s)); const tab = V['0.23.5'].read(); s.total = { ...s.total, kills: 900 }; store.set(KEY, J(s)); save.load(); save.data.seals.s9 = 7; save.store(); const mine = all(); V['0.23.5'].write(tab); save.load();
      ok('古い版のタブを2つ開いていて、進んでいないほうが書き戻しても、いまの版で取った印が残る', all() === mine); }
    // 0.23.5 のタブで引きつぎ先を入れかえた：金の印も一緒に動く
    boot({ ...deal(), told: 'hanabi' }); save.data.told = ''; save.store(); { const o = V['0.23.3'].read(); [o.by.hanabi, o.by.erise] = [o.by.erise, o.by.hanabi]; o.prologue = { ...cut(o.prologue, (k) => !k.startsWith('heir:')), 'heir:erise#1': true }; V['0.23.3'].write(o); store.set(HEIR, J({ n: 1, path: ['hanabi', 'erise'] })); save.load(); }
    ok('0.23.5 で引きつぎ先を入れかえても、金の印が、引きつぎ先と一緒に動く', save.heir() === 'erise' && only('erise', S7) && save.data.coins === 282);
    // 0.23.x が書いた写しの上に、0.22.9 が書いた（いまの版は、まだ1度も読んでいない）
    { const s = deal(); wipe(); store.set(BY, J({ by: s.by })); store.set(BEFORE, J(SAMPLES.team())); const { by, told, ...o } = s; void [by, told]; store.set(KEY, J({ ...o, coins: 12 + 3, cleared: {}, best: {}, ending: false })); save.load(); }
    ok('0.23.x の写しから戻しても、金貨は全員の合計に、進んだ分だけ足される', save.data.coins === 285 && all() === J(S7) && storiesOf('hanabi') === 7);
    // 0.23.3 で、キャラを替えて遊んだあとに 0.22.9 が書いた：頭の金貨は1人分なので、減らさない
    boot({ ...deal(), told: 'hanabi' }); save.data.told = ''; save.store(); { const o = V['0.23.3'].read(); o.char = 'hanabi'; V['0.23.3'].coin(o, 10); V['0.23.3'].write(o); const p = V['0.22.9'].read(); V['0.22.9'].coin(p, 5); V['0.22.9'].write(p); save.load(); ok('古い版2つを渡っても、金貨は減らず、二重にもならない', save.data.coins === 297); V['0.23.3'].write(o); save.load(); save.store(); V['0.22.9'].write(p); save.load(); ok('いまの版をはさんで、同じ古い版が書いても同じ', save.data.coins === 292); }
  }

  // 日替わりの道：日数は、同じ日に何人で終えても1日。成績はキャラごと
  save.reset(); save.data.char = 'erise';
  const st = (seed) => ({ time: 60, maxCombo: 5, kills: 3, coins: 2, hurt: 0, lives: 0, foes: 5, par: 80, diff: 'normal', seed });
  recordClear('daily', st(20261227)); save.data.char = 'hanabi'; recordClear('daily', st(20261227)); recordClear('daily', st(20261227));
  ok('日替わりの日数：同じ日に2人で終えても、1日', save.data.total.daily === 1 && save.runOf('erise').best.daily.seed === 20261227 && save.runOf('hanabi').best.daily.seed === 20261227);
  recordClear('daily', st(20261228)); save.data.char = 'erise'; recordClear('daily', st(20261228));
  ok('日替わりの日数：日が変われば、1日ふえる', save.data.total.daily === 2);
  // 称号・実績は、全キャラを合わせた記録で判定する
  save.reset();
  STORY_IDS.forEach((id, i) => { save.data.char = i % 2 ? 'erise' : 'hanabi'; save.data.cleared[id] = true; });
  recordClear('s1', st());
  ok('称号「全話」：手分けして全部終えても取れる', save.data.medals.all === true);

  // おかしな値
  ok('こわれた by も読める', save.importText(HEAD + b64('{"lv":1,"char":"erise","coins":77,"by":{"erise":{"coins":"x","cleared":[1],"best":{"s1":5,"s2":{"time":3,"rank":"Z"}},"ending":"yes"},"hanabi":null,"__proto__":{"coins":9}},"told":5}')) === true
    && save.data.coins === 0 && !n(save.data.cleared) && !n(save.data.seals) && same(save.data.best, { s2: { time: 3, maxCombo: 0 } }) && save.data.ending === false && save.data.told === '' && !n(save.runOf('hanabi').cleared));
  ok('こわれた金の印も読める', save.importText(HEAD + b64('{"lv":1,"char":"erise","coins":77,"by":{"erise":{"coins":5,"seals":{"s1":15,"s2":"x","s3":0,"__proto__":3}},"hanabi":{"seals":7}},"moved":5}')) === true && save.data.coins === 77 && same(save.data.seals, { s1: 7 }) && save.data.moved === '');
  // キャラを足したあと：新しいキャラは、記録なしから。金貨は共通。前からいるキャラの物は、そのまま
  boot(SAMPLES.all()); save.store(); const had = J(save.data.by.erise);
  setGrowChars([...IDS, 'newchar']); save.load(); save.data.char = 'newchar';
  ok('キャラを足したあと：新しいキャラは0から、前からのキャラは変わらない', save.data.coins === SAMPLES.all().coins && !n(save.data.seals) && !n(save.data.cleared) && J(save.data.by.erise) === had);
  save.data.seals.s1 = 5; reload(); ok('足したキャラの金の印も残る', save.runOf('newchar').seals.s1 === 5);
  setGrowChars(IDS);
  // 一覧を知る前に引きついだ、もういないキャラの記録は、残念院さんが受けとる
  {
    const early = await import('../src/save.js?early'), storiesIn = (m) => n(m.save.runOf('zannenin').cleared);
    wipe(); store.set(KEY, J({ ...SAMPLES.upTo3(), char: 'いないキャラ' })); early.save.load(); early.setGrowChars(IDS);
    ok('一覧を知る前に読んでも、もういないキャラの分は、残念院さんが受けとる', early.save.data.coins === 85 && early.save.runOf('zannenin').seals.s1 === 3 && storiesIn(early) === 3 && early.save.data.told === 'zannenin' && !('いないキャラ' in early.save.data.by) && early.save.heir() === 'zannenin');
  }
  wipe(); save.reset();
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

// 生き残り戦のゴールの印（cleared.survival。2026-12-27 追加。形は変えていない）が、保存・引っこし・全員の合わせで残り、話の数には入らない
{
  const keep = now(), { goalDone } = await import('../src/survival.js'), { storiesOf } = await import('../src/records.js');
  const n = storiesOf(save.data.char);
  save.data.cleared.survival = true; save.data.best.survival = { time: 240, maxCombo: 30, rank: 'A', wave: 15 };
  save.store(); save.load();
  ok('生き残り戦のゴールの印が残る', save.data.cleared.survival === true && goalDone(save.data));
  ok('ゴールの印は、終えた話の数に入らない', storiesOf(save.data.char) === n);
  const text = save.exportText(); save.data = JSON.parse(keep);
  ok('ゴールの印の無い記録は、ゴール済ではない', !goalDone(save.data) && !goalDone(whole(save.data)));
  ok('引っこしで、ゴールの印が渡る', save.importText(text) === true && goalDone(save.data));
  save.data.char = 'hanabi'; ok('ほかのキャラは、自分ではまだ。全員の合わせでは済', !goalDone(save.data) && goalDone(whole(save.data)));
  save.data = JSON.parse(keep); save.store(); save.load();
  ok('もとの記録へ戻る（ゴールの印）', now() === keep);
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

// ── プレイ時間（data.time。数え方は tools/playtime.test.mjs） ──
{
  const TIME = 'zanact.save.time', time = () => JSON.stringify(save.data.time), read = () => JSON.parse(store.get(KEY));
  // 起動しなおす：いまの版が書いた本体を old で書きかえて（古い版のタブが書いた形にして）読む
  const reload = (old = (s) => s) => { store.set(KEY, JSON.stringify(old(read()))); save.load(); };
  const drop = (s) => { delete s.time; return s; };
  save.reset();
  ok('時間の欄の無い記録は、0から', save.importText(HEAD + b64('{"lv":3}')) === true && time() === '{"all":0,"by":{}}');
  Object.assign(save.data, { coins: 50, time: { all: 7300, by: { erise: 4000 } } }); save.data.total.kills = 9; save.store();
  const full = time(); save.load();
  ok('時間は、保存と読み直しで残る', time() === full);
  const text9 = save.exportText();
  reload(drop);
  ok('時間を知らない版のタブが書き戻しても、置き場から戻る', time() === full);
  save.data.time.all += 60; save.data.time.by.hanabi = 20; const main = store.get(KEY); let told = 0; const on = save.onStore; save.onStore = () => { told += 1; };
  save.keepTime();
  ok('時間だけを書くときは、本体を書かず、クラウドへも知らせない', store.get(KEY) === main && told === 0);
  save.onStore = on; save.load();
  ok('本体を書く前に閉じても、時間は残る', save.data.time.all === 7360 && save.data.time.by.hanabi === 20 && save.data.time.by.erise === 4000);
  store.delete(KEY); save.data.time = { all: 0, by: {} }; save.load();
  ok('まだ何も保存していない人の時間も残る', save.data.time.all === 7360);
  save.importText(text9);
  ok('引っこしでは、読み込んだ記録の時間になる', time() === full && (save.load(), time() === full));
  save.restoreBackup(); ok('控えから戻すと、時間も戻る', save.data.time.all === 7360);
  save.importText(text9); save.store();
  { const blank = JSON.parse(JSON.stringify(save.data)); save.reset(); const wiped = drop(JSON.parse(JSON.stringify(save.data))); delete wiped.prologue['time:1']; /* 古い版は、この印を付けない */ save.data = blank; save.store(); reload(() => wiped); }
  ok('時間を知らない版で記録を消したあとは、時間を戻さない', time() === '{"all":0,"by":{}}');
  { const o = JSON.parse(store.get(KEY)); delete o.time; delete o.prologue['time:1']; o.total.kills = 1; o.dex = { 'e-slime': 1 }; store.set(KEY, JSON.stringify(o)); reload(); ok('消したあとの記録を1度読めば、古い版でまた遊んでも、消す前の時間は戻らない', time() === '{"all":0,"by":{}}'); }
  // 時間を知らない版の記録（0.23.6 の「記録を消す」は、印 coins:・raised:st を付けなおすが、time:1 は付けない）
  const old9 = (f) => { const o = drop(JSON.parse(store.get(KEY))); delete o.prologue['time:1']; f(o); return o; };
  for (const late of [true, false]) {
    store.clear(); save.reset(); save.data.total.kills = 9; save.data.dex = { 'e-slime': 9 }; save.store(); if (!late) { store.delete(TIME); save.load(); }
    save.data.total.kills = 60; save.data.time.all = 7300; save.store(); const body = store.get(KEY), side = store.get(TIME), again = (o) => { store.set(TIME, side); store.set(KEY, JSON.stringify(o)); save.load(); return save.data.time.all; }, name = late ? 'はじめから数えた人' : '途中から数えた人';
    ok(`${name}：古い版で消して、少し遊んだあとでも、消す前の時間は戻らない`, again(old9((o) => { o.total.kills = 1; o.dex = { 'e-slime': 1 }; })) === 0);
    store.set(KEY, body); ok(`${name}：この版の記録を読んだタブが、前の形を書き戻しても、時間は残る`, again((() => { const o = drop(JSON.parse(body)); o.total.kills = 20; return o; })()) === 7300);
    store.set(KEY, body); if (!late) ok(`${name}：この版より前から開いていたタブが、前の形を書き戻しても、時間は残る`, again(old9((o) => { o.total.kills = 10; })) === 7300);
  }
  // 話をまだ何も進めていない人：古い版のタブが設定だけを変えて書いても、消したのではないので、時間は残る
  for (const by of ['store', 'keepTime']) {
    store.clear(); save.reset(); save.store(); save.data.time.all = 1700; save[by](); const o = drop(JSON.parse(store.get(KEY))); o.diff = 'hard'; store.set(KEY, JSON.stringify(o)); reload();
    ok(`何も進めていない人の時間は、古い版が書いても残る（${by}）`, save.data.time.all === 1700 && save.data.diff === 'hard');
  }
  // 0.23.8 の形の見本（tools/save-samples.mjs の timed）。ステージの中の時間は by の合計、開いていた時間は all
  { const { timed } = await import('./save-samples.mjs'); store.clear(); store.set(KEY, JSON.stringify(timed())); save.load(); ok('0.23.8 の形の記録は、時間がそのまま残る', time() === JSON.stringify(timed().time) && Object.values(save.data.time.by).reduce((a, n) => a + n, 0) <= save.data.time.all); }
  save.importText(text9); save.reset(); save.load();
  ok('記録を消すと、時間も消える', time() === '{"all":0,"by":{}}');
  save.importText(HEAD + b64(JSON.stringify({ lv: 1, time: { all: 'x', by: { erise: -5, hanabi: 1e99, mahou: '12.7', non: null } } })));
  ok('おかしな時間は、0か上限に直る', time() === '{"all":0,"by":{"hanabi":359999999,"mahou":12}}');
  for (const v of [null, 5, 'x', [], [1]]) ok(`時間の欄が ${JSON.stringify(v)} でも読める`, save.importText(HEAD + b64(JSON.stringify({ lv: 1, time: v }))) === true && time() === '{"all":0,"by":{}}');
  save.hold = true; store.set(TIME, 'そのまま'); save.keepTime(); ok('記録しない回の間は、時間も書かない', store.get(TIME) === 'そのまま'); save.hold = false;
  save.reset(); save.data.time.all = 5; store.set(TIME, 'こわれた'); save.store(); store.set(TIME, 'こわれた'); save.load(); ok('時間の置き場が壊れていても読める', save.data.time.all === 5);
  save.reset();
}

// ── 書けない置き場があるとき：控えと本体の両方を置けたときだけ、記録を置きかえる（引っこしを外すときに、一緒に消す） ──
{
  const COPIES = ['zanact.save.by', 'zanact.save.heir', 'zanact.save.seals', 'zanact.save.time'];
  const deny = (...keys) => { globalThis.localStorage = { ...memoryStorage, setItem: (k, v) => { if (keys.includes(k)) throw new Error('QuotaExceededError'); memoryStorage.setItem(k, v); } }; };
  for (const [what, key] of [['控え', BACKUP], ['本体', KEY]]) {
    save.reset(); save.data.coins = 123; save.store(); store.set(BACKUP, B);
    const mem = now(), disk = JSON.stringify([...store].sort());
    deny(key);
    ok(`${what}だけ書けないときは、読み込まない`, save.importText(text) === false && save.full === true);
    ok(`${what}だけ書けないときは、メモリの記録も、置いてある物も、もとのまま`, now() === mem && JSON.stringify([...store].sort()) === disk);
    globalThis.localStorage = memoryStorage;
  }
  // 写しだけ書けない：前の記録の写しは残さない（残ると、読み直しで、ちがう記録に当たる）
  save.data.seals = { s4: 7 }; save.store(); deny(...COPIES); save.importText(text); save.load();
  ok('写しだけ書けないときは、読み直しても、読み込んだ記録', now() === A);
  globalThis.localStorage = memoryStorage; save.reset();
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
