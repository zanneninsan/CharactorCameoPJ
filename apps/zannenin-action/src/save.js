// 進行状況（レベル、経験値、金貨、覚えた技、クリア記録）の保存。
//
// 成長（レベル・経験値・布教所で授かった技と強化）は、キャラごとに持つ（2026-12-24 ユーザー指定）。
//   記録の形：data.grow[キャラのID] = { lv, exp, skills }。クリアの成績と金の印も、いまはキャラごと（すぐ下）。金貨・称号・図鑑などは、全キャラ共通。
//   data.lv・data.exp・data.skills は「いま選んでいるキャラの成長」を指す窓で、読み書きとも data.grow へ届く。
//   保存した文字にも、この3つは入る（いま選んでいるキャラの値）。開いたままの古い版のゲームが読んでも、レベル1に戻らないようにするため。
//   grow の無い記録（キャラごとに分ける前の記録）は、その成長を全キャラへ写す（今あそんでいる人の成長を、一旦全キャラへ）。
//   二段跳びは、この先ずっと要る技なので、だれか1人が覚えれば全キャラが使える（SKILLS の shared）。
//
// クリアの成績と金の印も、キャラごとに持つ（2026-12-27 ユーザー指定）。金貨は、全キャラで1つの財布（data.coins）。
//   記録の形：data.by[キャラのID] = { cleared, best, ending, seals }。金貨・称号・図鑑・ガチャ・合計などは、全キャラ共通。
//   data.cleared・data.best・data.ending・data.seals は、成長と同じく「いま選んでいるキャラの物」を指す窓。
//   全キャラを合わせて見るときは whole(data)（終えた話は「だれか1人でも」、成績は話ごとにいちばん良い物、金の印は話ごとの合わせ）。
//   by の無い記録（分ける前の記録）は、そのとき選んでいるキャラだけに渡す（成長とは違う）。
//   ほかのキャラには、実績の記録（feats[キャラ].st。2026-12-23 の 0.7.7 から）に残っている「自分で終えた話」の済の印だけを起こす（2026-12-27 ユーザー指定。raiseCleared）。
//   ランク・時間・エンディングを見た印・金の印は、もとの記録に「だれの物か」が無いので起こさない。
//   引きつぎ先は、あとから選びなおせる（2026-12-27 ユーザー指定。過渡期の物。swapHeir）。いまの引きつぎ先と、選んだキャラの by を、丸ごと入れかえるだけ。
//   whole() の話・成績・金の印は変わらない。金貨・成長・実績・選んでいるキャラなども動かない。
// プレイ時間：data.time = { all: 秒, by: { キャラのID: 秒 } }（数え方は src/playtime.js）。時間だけの置き場 TIME_KEY にも書く。
//   この欄を知らない古い版のタブが書き戻すと、本体からは消えるので、読むときに、置き場との多いほうを使う（消したあとの記録には戻さない）。
// 0.23.2〜0.23.5 は、逆に、金貨がキャラごと（by[キャラ].coins）で、金の印が共通（頭の seals）だった（0.23.6 で直した。ユーザーの言う「金貨」は、金の印の事だった）。
//   その形の記録は、by の中に seals が無いので見分けられる（isKept）。読むときに、金貨は全員の分を合わせて1つにし、金の印は引きつぎ先（いなければ、いま選んでいるキャラ）へ渡す（shareSeals）。
//   書き出す文字は、開いたままの古い版が読んでも困らない形にする（toJSON）：頭の seals は全員の合わせ、by の coins は、いま選んでいるキャラに財布の全部（ほかは0）。
import { rivalsFromOld } from './dex-rivals.js';
import { keepOwner } from './keep-owner.js';

const KEY = 'zanact.save.v1';

// 布教所で覚える技・強化。max は買える回数、prices は お代の金貨（1段ごと。max と同じ数だけ並べる）。名前と値段は仮。
// 段で上がる強化は、1段ごとに約3倍（2026-12-28 ユーザー指定：「布教所のスキルの価格が安すぎる。特に、段階で上がるやつはあげるごとに滅茶苦茶高くしたい」）。
// 値段を読むのは、下の priceOf だけ（prices をじかに読まない。tools/shop.test.mjs が見る）。二段跳びだけは、第一話で必ず授かる物なので、30枚のまま。
const UP_DESC = '段が上がるほど、お代も上がる。';
export const SKILLS = [
  { id: 'doubleJump', name: '二段跳び', desc: '空中でもう一度跳べる', prices: [30], max: 1, shared: true },
  { id: 'launcher', name: '打ち上げ', desc: '↑＋攻撃。敵を上へ打ち上げる', prices: [90], max: 1 },
  { id: 'dive', name: '急降下蹴り', desc: '空中で ↓＋攻撃', prices: [90], max: 1 },
  { id: 'airDash', name: '空中ダッシュ', desc: '空中でもダッシュできる', prices: [120], max: 1 },
  { id: 'combo4', name: '掌底', desc: '攻撃の4段目。敵を吹き飛ばす', prices: [150], max: 1 },
  { id: 'tea', name: 'お茶の時間', desc: '↓＋必殺。ゲージ1本で体力を回復', prices: [180], max: 1 },
  { id: 'pillar', name: '昇天十字', desc: '↑＋必殺。まわりの敵をまとめて打ち上げる', prices: [240], max: 1 },
  { id: 'hpUp', name: '体力の上限＋20', desc: UP_DESC, prices: [100, 300, 900, 2700, 8100], max: 5 },
  { id: 'atkUp', name: '攻撃力＋15%', desc: UP_DESC, prices: [130, 380, 1150, 3400, 10100], max: 5 },
  { id: 'gaugeUp', name: 'ゲージのたまり＋25%', desc: UP_DESC, prices: [110, 330, 990], max: 3 },
];

// そのキャラが布教所で授かれる物：共通の技と、キャラだけの強化（定義の extraSkills。形は SKILLS と同じ）
export const skillsOf = (c) => SKILLS.concat((c && c.extraSkills) || []);
// つぎの1段の お代。have：いま持っている段の数（書かなければ、いま選んでいるキャラの数）。もう上がらなければ Infinity（いくらあっても買えない）
export const priceOf = (sk, have = save.skill(sk.id)) => sk.prices[have] ?? Infinity;

// 難しさ。数字はすべて仮。
//   dmg：敵から受ける傷の倍率。
//   floor：1発の重さの下限。標準の一撃（balance.js の STD_HIT）が、体力の上限のこの割合を下回らない。
//          育って体力が増えても、「むずかしい」より上では、1発がそれ以上は軽くならない（やさしいは下限なし）。
//   hp：敵の体力の倍率。gain：経験値と金貨の倍率。
//   foe：敵の体力の下限。敵の体力の倍率が「自機の攻撃力 × この値」を下回らない（balance.js の foeHp）。
//        育って攻撃力が増えても、「むずかしい」より上では、敵がそれ以上は早く倒れなくなる。
//   lives：残機（やられても、中間地点からやり直せる回数。使い切ってやられると、ゲームオーバー）。
//   drop：倒した敵が回復（ラーメン）を落とす出やすさの倍率。speed：敵と敵の弾の速さの倍率。
//   luna：ルナティックだけの強化（敵の増援、離れて倒すと撃ち返す。src/lunatic.js と play/combat.js）。
export const DIFFS = [
  { id: 'easy', name: 'やさしい', dmg: 0.8, floor: 0, hp: 0.8, foe: 0, gain: 1, lives: 4, drop: 1.5, speed: 1 },
  { id: 'normal', name: 'ふつう', dmg: 1.4, floor: 0.07, hp: 1, foe: 0, gain: 1, lives: 2, drop: 1, speed: 1 },
  { id: 'hard', name: 'むずかしい', dmg: 2.0, floor: 0.17, hp: 1.3, foe: 0.6, gain: 1.3, lives: 2, drop: 0.6, speed: 1 },
  { id: 'lunatic', name: 'ルナティック', dmg: 2.6, floor: 0.25, hp: 1.5, foe: 0.75, gain: 1.6, lives: 1, drop: 0, speed: 1.2, luna: true },
];

// ---- キャラごとの成長 ----
// 成長を持つキャラのID（先頭が残念院さん）。characters.js が、読み込まれたときに知らせる（save.js からは characters.js を読まない）。
let GROW_IDS = null;
const VIEWS = new WeakSet(); // fresh() で作った記録（成長の窓が付いている）
const EARLY = new WeakSet(); // キャラの一覧を知る前に引きついだ記録（渡した相手を、一覧を知ってから確かめる）
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const growBlank = () => ({ lv: 1, exp: 0, skills: {} });
const growCopy = (g) => ({ lv: g.lv, exp: g.exp, skills: { ...g.skills } });
// いま選んでいるキャラの、成長の入れ物の名前。知らないキャラは、残念院さんとして扱う（characters.js の charById と同じ）。
const growKey = (d) => { const c = (typeof d.char === 'string' && d.char) || (GROW_IDS ? GROW_IDS[0] : 'zannenin'); return !GROW_IDS || GROW_IDS.includes(c) ? c : GROW_IDS[0]; };
// キャラの成長（無ければ作る。引きつぐ元 carry があれば、その写し）。
function growOf(d, id = growKey(d)) {
  if (!has(d.grow, id)) d.grow[id] = d.carry ? growCopy(d.carry) : growBlank();
  return d.grow[id];
}
// ---- キャラごとの成績と金の印 ----
const RANKS = ['C', 'B', 'A', 'S'];
const runBlank = () => ({ cleared: {}, best: {}, ending: false, seals: {} });
function runOf(d, id = growKey(d)) { if (!has(d.by, id)) d.by[id] = runBlank(); return d.by[id]; }
const runEmpty = (r) => !r.ending && ![r.cleared, r.best, r.seals].some((o) => Object.keys(o).length);
// 金の印（話ごとに、取った印のビット）を足し合わせる
const addSeals = (to, from) => { for (const k of Object.keys(from)) to[k] = (to[k] || 0) | from[k]; return to; };
// 同じステージの2つの成績を、良いほうを取って1つにする
function mergeBest(a, b) {
  if (!a) return { ...b };
  if ((a.seed || 0) !== (b.seed || 0)) return { ...((b.seed || 0) > (a.seed || 0) ? b : a) }; // 日替わり：新しい日のほう
  const o = { ...a, maxCombo: Math.max(a.maxCombo || 0, b.maxCombo || 0) };
  if ((b.wave || 0) !== (a.wave || 0)) { if ((b.wave || 0) > (a.wave || 0)) { o.wave = b.wave; o.time = b.time; } } else o.time = Math.min(a.time, b.time); // 生き残り戦は、進んだ波が先
  if (RANKS.indexOf(b.rank) > RANKS.indexOf(a.rank)) o.rank = b.rank;
  if (b.hard) o.hard = true;
  if (b.luna) o.luna = true;
  if ((b.score || 0) > (a.score || 0)) o.score = b.score;
  return o;
}
function mergeRuns(list) {
  const o = runBlank();
  for (const r of list) {
    Object.assign(o.cleared, r.cleared); o.ending ||= r.ending; addSeals(o.seals, r.seals);
    for (const k of Object.keys(r.best)) o.best[k] = mergeBest(o.best[k], r.best[k]);
  }
  return o;
}
// 全キャラを合わせた記録（見るだけ。書いても残らない）。cleared・best・ending・seals のほかは、もとの記録がそのまま見える
export function whole(d) {
  if (!d.by) return d;
  const m = mergeRuns(Object.values(d.by));
  return Object.create(d, Object.fromEntries(Object.keys(m).map((k) => [k, { value: m[k], enumerable: true }])));
}
// 実績に残っている「そのキャラが終えた話」を、そのキャラの済の印に起こす。足すだけで、減らさない・ほかの欄には触らない。
// 全体でだれも終えていない話は起こさない（消した印が戻らないように。全体の数・称号・ガチャの中身も、これで変わらない）
function raiseCleared(d) {
  const all = whole(d).cleared;
  for (const id of Object.keys(d.feats)) for (const s of Object.keys(d.feats[id].st)) if (/^s\d+$/.test(s) && all[s] === true) runOf(d, id).cleared[s] = true;
}
// ---- 分ける前の記録の引きつぎ先（過渡期の物。消すときに外す所は README の「引きつぎ先を選びなおす」）----
// 印は prologue に { 'heir:いまの引きつぎ先#入れかえた回数': true } の形で置く（置き場の理由は OWNER と同じ）。引きついだ物が無い記録には付かない。
// OWNER の印は「いま選んでいるキャラ」で、こちらとは別の物。
const HEIR = 'heir:';
const heirIn = (prologue) => { const m = Object.keys(isObj(prologue) ? prologue : {}).map((x) => /^heir:(.+)#(\d+)$/.exec(x)).find(Boolean); return m ? { now: m[1], n: Number(m[2]) } : null; };
function setHeir(d, now, n = 0) {
  for (const k of Object.keys(d.prologue)) if (k.startsWith(HEIR)) delete d.prologue[k];
  if (now) d.prologue[`${HEIR}${now}#${n}`] = true;
}
// 引きつぎ先の移りかわり { n: 入れかえた回数, path: [引きつぎ先…（最後が、いま）] }。記録の中（d.heirs。0.24.0 から）と、端末（HEIR_KEY）の両方に置く。
// 記録の中にも要る：別の端末で替えた記録をクラウドから受け取ると、順が分からず、開いたままの古い版が書き戻したときに、足す先を読みかえられない（ほかのキャラの記録がずれる）
const PATH_MAX = 64; // 覚えておく順の数
const trailIn = (v) => (isObj(v) && Array.isArray(v.path) && v.path.length && v.path.every((x) => typeof x === 'string' && x && x !== '__proto__' && x.length <= 32) && Number.isInteger(v.n) && v.n >= v.path.length - 1 ? { n: v.n, path: v.path.slice(-PATH_MAX) } : null);
const fits = (t, h) => !!t && !!h && t.n === h.n && t.path[t.path.length - 1] === h.now; // 記録の中の印と合っているか
// 2人の成績と金の印を、丸ごと入れかえる。実績から起こした済（最高記録が無く、ほかのキャラの記録にもある話）は、記録ではなく、そのキャラの実績の写しなので、
// 先に外して、入れかえたあとに起こし直す（外さないと、相手へ移って、2回入れかえても元に戻らない）
function swapRuns(d, a, b) {
  for (const id of [a, b]) {
    const r = runOf(d, id), st = has(d.feats, id) ? d.feats[id].st : {};
    for (const s of Object.keys(r.cleared)) if (st[s] && !r.best[s] && Object.keys(d.by).some((x) => x !== id && d.by[x].cleared[s])) delete r.cleared[s];
  }
  [d.by[a], d.by[b]] = [d.by[b], d.by[a]];
  raiseCleared(d);
}
// 引きつぐ元（分ける前の記録の成長）を、まだ成長を持たない全キャラへ写して、片づける。キャラの一覧を知ってから行う。
function settle(d) {
  if (!GROW_IDS || !d) return;
  // 一覧を知る前に、知らないキャラの名前で受けた、分ける前の成績と金の印は、残念院さんの物（growKey と同じ扱い）
  if (EARLY.delete(d) && d.told && !GROW_IDS.includes(d.told)) {
    const id = GROW_IDS[0];
    d.by[id] = mergeRuns([runOf(d, id), runOf(d, d.told)]); delete d.by[d.told]; d.told = id;
    if (heirIn(d.prologue)) setHeir(d, id);
  }
  if (!d.carry || !d.grow) return;
  for (const id of GROW_IDS) if (!has(d.grow, id)) d.grow[id] = growCopy(d.carry);
  delete d.carry;
}
// 記録の中の、すべてのキャラの成長（称号の「だれか1人が〜」に使う）。
export const growAll = (d) => [...Object.values(d.grow || {}), ...(d.carry ? [d.carry] : [])];
// 成長 g での技の数。全キャラ共通の技（shared）は、だれか1人が覚えていれば 1。
export function skillIn(d, g, id) {
  const own = (g && g.skills && g.skills[id]) || 0;
  if (own || !SKILLS.some((sk) => sk.id === id && sk.shared)) return own;
  return growAll(d).some((x) => x.skills && x.skills[id] > 0) ? 1 : 0;
}
export function setGrowChars(ids) { GROW_IDS = [...ids]; settle(save.data); }

// ガチャ（src/gacha.js）。tickets：チケットの枚数、got：景品のid → 出た回数、mode：クリアしたときの出し方、fast：チケットで引くとき演出を飛ばすか。
// bought：コインショップ（src/coin-shop.js）でもらった景品のid → true。got にも1回ぶん入るが、引いた回数には数えない（drawnTimes）。
// seed：出る物を決める種（1〜4294967295。0 は、まだ引いていない）。記録を前へ戻して引き直しても、同じ物が出るようにするため（src/gacha.js）。
const GACHA_MODES = ['show', 'stock', 'quick'];
const gachaBlank = () => ({ tickets: 0, got: {}, bought: {}, mode: 'show', fast: false, seed: 0 });
// 種の無い古い記録の種。中身から決めるので、同じ控えを何度読み込んでも、同じ種になる（乱数で決めると、古い控えで引き直せる）。まだ何も終えていなければ 0。
// 金貨と終えた話は、全キャラを合わせて見る（whole）。窓の値で決めると、選んでいるキャラを替えただけで、別の種になる
// 終えた話は、並べ直してから使う。済の印を起こす（raiseCleared）と、合わせたときの順だけが変わるため
function oldSeed(d) {
  const g = d.gacha, all = whole(d);
  if (!g.tickets && !Object.keys(g.got).length && !Object.keys(all.cleared).length) return 0;
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([all.coins, d.total, g.tickets, g.got, Object.keys(all.cleared).sort(), d.dex])) h = Math.imul(h ^ c.codePointAt(0), 0x01000193);
  return (h >>> 0) || 1;
}

function fresh() {
  // lv・exp・skills・cleared・best・ending・seals は、いま選んでいるキャラの物を指す窓（頭の説明）。grow・by より先に置く（書き出すとき、窓を読んでから grow・by を書くため）。
  const d = {}, box = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  Object.defineProperties(d, {
    lv: { enumerable: true, get() { return growOf(d).lv; }, set(v) { growOf(d).lv = v; } },
    exp: { enumerable: true, get() { return growOf(d).exp; }, set(v) { growOf(d).exp = v; } },
    skills: { enumerable: true, get() { return growOf(d).skills; }, set(v) { growOf(d).skills = box(v); } },
    cleared: { enumerable: true, get() { return runOf(d).cleared; }, set(v) { runOf(d).cleared = box(v); } },
    best: { enumerable: true, get() { return runOf(d).best; }, set(v) { runOf(d).best = box(v); } },
    ending: { enumerable: true, get() { return runOf(d).ending; }, set(v) { runOf(d).ending = v === true; } },
    seals: { enumerable: true, get() { return runOf(d).seals; }, set(v) { runOf(d).seals = box(v); } },
    // JSON にするときの形（頭の説明の「書き出す文字」）。文字にする所は、どこもこれを通る
    toJSON: { value() {
      const o = { ...d }, id = growKey(d);
      o.seals = whole(d).seals; o.by = Object.fromEntries(Object.entries(d.by).map(([k, r]) => [k, { coins: k === id ? d.coins : 0, ...r }]));
      return o;
    } },
  });
  VIEWS.add(d);
  // told：分ける前の記録を引きついだキャラのID。moved：0.23.2〜0.23.5 の形から直したとき、金の印を受けとったキャラのID。どちらも、ホームで1度知らせたら '' に戻す（src/home.js）
  return Object.assign(d, { coins: 0, grow: {}, by: {}, told: '', moved: '', char: '', diff: 'normal', medals: {}, total: { kills: 0, coins: 0, clears: 0, daily: 0 }, time: { all: 0, by: {} }, dex: {}, feats: {}, colors: {}, gacha: gachaBlank(), prologue: {}, doctor: false, entry: {}, met: {}, profile: { name: '', icon: '', hide: false } });
}

const num = (v, min, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.floor(Number(v))) : def);
// 金の印：話ごとに、取った印のビット（0〜7）
const sealsIn = (v) => { const o = {}; if (isObj(v)) for (const k of Object.keys(v)) { const b = num(v[k], 0, 0) & 7; if (b && k !== '__proto__') o[k.slice(0, 32)] = b; } return o; };
// 分けたあとの記録のうち、金の印がキャラごとの形（0.23.6 から）か。0.23.2〜0.23.5 が書くと、by の中の seals は消える
const isKept = (src) => isObj(src.by) && Object.values(src.by).some((r) => isObj(r) && isObj(r.seals));
const sumCoins = (by) => Object.keys(by).reduce((n, k) => n + (isObj(by[k]) && k !== '__proto__' ? num(by[k].coins, 0, 0) : 0), 0);
// 共通だった金の印を、引きつぎ先（いなければ、いま選んでいるキャラ）へ渡す。ほかのキャラは、何も持たない形から
function shareSeals(d, seals) {
  const h = heirIn(d.prologue), id = h && (!GROW_IDS || GROW_IDS.includes(h.now)) ? h.now : growKey(d);
  for (const r of Object.values(d.by)) r.seals = {};
  if (Object.keys(seals).length) runOf(d, id).seals = seals;
  d.moved = d.coins || !Object.values(d.by).every(runEmpty) ? id : ''; // まっさらの人には知らせない
}

// プレイ時間（秒）。上限は、壊れた値で画面があふれないため
const timeIn = (v) => {
  const o = isObj(v) ? v : {}, sec = (x) => Math.min(359999999, num(x, 0, 0)), by = {};
  if (isObj(o.by)) for (const k of Object.keys(o.by).slice(0, 64)) if (k !== '__proto__' && sec(o.by[k])) by[k.slice(0, 32)] = sec(o.by[k]);
  return { all: sec(o.all), by };
};

const profileIn = (p) => ({ name: typeof p.name === 'string' ? p.name.slice(0, 40) : '', icon: typeof p.icon === 'string' && /^[a-z0-9-]{1,32}$/.test(p.icon) ? p.icon : '', hide: p.hide === true });
// 読み込んだ記録を、1つずつ確かめて取り込む（欄が欠けている・型が違う記録でも起動できるように）。知らない欄は捨てる。
function clean(src) {
  const d = fresh();
  if (src && typeof src === 'object') {
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    // 使うキャラ（'' は残念院さん）。知らない名前は characters.js が残念院さんとして扱う。
    d.char = typeof src.char === 'string' ? src.char.slice(0, 32) : '';
    // 成長（キャラごと）。grow のある記録は、キャラごとに取り込む（頭の lv・exp・skills は窓の写しなので読まない）。
    // grow の無い記録は、分ける前の記録：頭の lv・exp・skills を「引きつぐ元」に置き、全キャラへ写す（settle）。
    const growIn = (v) => {
      const o = obj(v), sk = obj(o.skills), skills = {};
      for (const k of Object.keys(sk).slice(0, 64)) if (k !== '__proto__') skills[k.slice(0, 32)] = num(sk[k], 0, 0);
      return { lv: Math.min(999, num(o.lv, 1, 1)), exp: num(o.exp, 0, 0), skills };
    };
    if (src.grow && typeof src.grow === 'object' && !Array.isArray(src.grow)) {
      for (const k of Object.keys(src.grow).slice(0, 16)) if (k !== '__proto__') d.grow[k.slice(0, 32)] = growIn(src.grow[k]);
      if (src.carry && typeof src.carry === 'object' && !Array.isArray(src.carry)) d.carry = growIn(src.carry);
    } else d.carry = growIn(src);
    // 成績（終えた話・最高記録・エンディングを見た印）と金の印（キャラごと）
    const runIn = (v, ending) => {
      const o = obj(v), cl = obj(o.cleared), bs = obj(o.best), r = { cleared: {}, best: {}, ending, seals: sealsIn(o.seals) };
      for (const k of Object.keys(cl).slice(0, 256)) if (cl[k] && k !== '__proto__') r.cleared[k.slice(0, 32)] = true;
      for (const k of Object.keys(bs).slice(0, 256)) { const b = bestIn(bs[k]); if (b && k !== '__proto__') r.best[k.slice(0, 32)] = b; }
      return r;
    };
    const bestIn = (b) => {
      if (!b || typeof b !== 'object' || !Number.isFinite(b.time)) return null;
      // ランクは S/A/B/C だけ。知らない値は「まだ無い」として扱う。
      return { time: b.time, maxCombo: num(b.maxCombo, 0, 0), ...(['S', 'A', 'B', 'C'].includes(b.rank) ? { rank: b.rank } : {}), ...(b.hard === true ? { hard: true } : {}), ...(b.luna === true ? { luna: true } : {}), ...(Number.isFinite(b.score) ? { score: Math.max(0, Math.floor(b.score)) } : {}), ...(Number.isFinite(b.wave) ? { wave: Math.max(0, Math.floor(b.wave)) } : {}), ...(Number.isFinite(b.seed) ? { seed: Math.max(0, Math.floor(b.seed)) } : {}) };
    };
    // 第一章のエンディングを見たか（話えらびの「エンディング」の行）。この欄の無い古い記録は、第十八話がまだ最後だったころの物なので、
    // そこを終えていれば「見た」とする（2026-12-25 に第十九話を足しても、行が消えないように）。
    const old = src.ending === undefined;
    if (src.by && typeof src.by === 'object' && !Array.isArray(src.by)) {
      // 分けたあとの記録。頭の cleared・best・ending・seals は窓の写しなので読まない。金貨は、頭の coins（0.23.2〜0.23.5 の形なら、全員の分を合わせる）
      for (const k of Object.keys(src.by).slice(0, 64)) if (k !== '__proto__') d.by[k.slice(0, 32)] = runIn(src.by[k], obj(src.by[k]).ending === true);
      if (typeof src.told === 'string') d.told = src.told.slice(0, 32);
      d.coins = isKept(src) ? num(src.coins, 0, 0) : sumCoins(src.by);
      if (isKept(src) && typeof src.moved === 'string') d.moved = src.moved.slice(0, 32);
    } else {
      // 分ける前の記録：いま選んでいるキャラだけに渡す（金の印も）。渡す物があれば、ホームで1度知らせる。金貨は、そのまま共通の財布へ
      d.coins = num(src.coins, 0, 0);
      const r = runIn(src, src.ending === true || (old && obj(src.cleared).s18 === true)), id = growKey(d);
      d.by[id] = r;
      if (!runEmpty(r)) d.told = id;
      EARLY.add(d);
    }
    settle(d);
    d.diff = DIFFS.some((x) => x.id === src.diff) ? src.diff : 'normal';
    const md = obj(src.medals);
    for (const k of Object.keys(md)) if (md[k] === true) d.medals[k.slice(0, 32)] = true;
    const tt = obj(src.total);
    d.total = { kills: num(tt.kills, 0, 0), coins: num(tt.coins, 0, 0), clears: num(tt.clears, 0, 0), daily: num(tt.daily, 0, 0) };
    d.time = timeIn(src.time);
    // 図鑑：敵の種類ごとの倒した数。
    const dx = obj(src.dex);
    for (const k of Object.keys(dx)) { const v = Math.min(9999999, num(dx[k], 0, 0)); if (v) d.dex[k.slice(0, 32)] = v; }
    // 図鑑の相手役に会った印（src/dex-rivals.js）。欄の無い古い記録は、勝った記録から起こす。勝った数（dex）があれば、会っている
    const mt = obj(src.met);
    for (const k of Object.keys(mt).slice(0, 64)) if (mt[k] === true && k !== '__proto__') d.met[k.slice(0, 32)] = true;
    if (src.met === undefined) rivalsFromOld(d);
    // キャラ別の実績の元になる数（src/feats.js）。キャラのID → { st: 終えた話, kills, combo, boss, s, nd, hard, sp, all }
    const ft = obj(src.feats);
    for (const k of Object.keys(ft).slice(0, 16)) {
      const f = obj(ft[k]), fs = obj(f.st), st = {};
      for (const s of Object.keys(fs).slice(0, 64)) if (fs[s] === true) st[s.slice(0, 32)] = true;
      const o = { st, kills: Math.min(9999999, num(f.kills, 0, 0)), combo: Math.min(9999, num(f.combo, 0, 0)), boss: Math.min(999999, num(f.boss, 0, 0)) };
      for (const flag of ['s', 'nd', 'hard', 'sp', 'all']) if (f[flag] === true) o[flag] = true;
      // 全話を終えた印。古い記録で、あのころの全話（第一話〜第十八話）を終えていれば、話が増えても取れたまま（実績で開いた色ちがいが閉じないように）
      if (old && Array.from({ length: 18 }, (_, i) => `s${i + 1}`).every((s) => st[s])) o.all = true;
      d.feats[k.slice(0, 32)] = o;
    }
    // 選んでいる色ちがい（キャラのID → 色のID）。知らない色・まだ解放していない色は、characters.js が元の色として扱う。
    const cl = obj(src.colors);
    for (const k of Object.keys(cl).slice(0, 16)) if (typeof cl[k] === 'string' && cl[k]) d.colors[k.slice(0, 32)] = cl[k].slice(0, 16);
    // ガチャ。欄の無い古い記録は、0枚・何も持っていない・その場で引く。知らない景品のidも残す（新しい版で足した景品を、失わせない）。
    const ga = obj(src.gacha), gg = obj(ga.got);
    d.gacha.tickets = Math.min(9999999, num(ga.tickets, 0, 0));
    for (const k of Object.keys(gg).slice(0, 1024)) { const v = Math.min(9999999, num(gg[k], 0, 0)); if (v && k !== '__proto__') d.gacha.got[k.slice(0, 32)] = v; }
    for (const k of Object.keys(obj(ga.bought))) if (ga.bought[k] === true && has(d.gacha.got, k)) d.gacha.bought[k] = true;
    if (GACHA_MODES.includes(ga.mode)) d.gacha.mode = ga.mode;
    d.gacha.fast = ga.fast === true;
    d.gacha.seed = Number.isInteger(ga.seed) && ga.seed > 0 && ga.seed <= 0xffffffff ? ga.seed : oldSeed(d);
    // 物語の導入を見たキャラ（キャラのID → true）。0.14.1 からは毎回流すので使っていない。古い記録のために、欄だけ残す
    const pr = obj(src.prologue);
    for (const k of Object.keys(pr).slice(0, 16)) if (pr[k] === true && k !== '__proto__') d.prologue[k.slice(0, 32)] = true;
    // 済の印を起こすのは1度だけ：分ける前の記録か、まだ起こしていない（0.23.2 が書いた）記録のとき。起こしたあとは signOwner が印を付ける
    if (!isObj(src.by) || d.prologue[RAISED] !== true) raiseCleared(d);
    if (!isObj(src.by) || (d.told && !heirIn(d.prologue))) setHeir(d, d.told);
    if (isObj(src.by) && !isKept(src)) shareSeals(d, sealsIn(src.seals));
    signOwner(d);
    // 引きつぎ先を替えた順。1度も替えていなければ、いまの所だけ（ここで置かないと、受け取っただけの記録が、つぎの保存で変わって、上げ直しになる）
    const heir = heirIn(d.prologue), road = trailIn(src.heirs);
    if (fits(road, heir)) d.heirs = road; else if (heir && !heir.n) d.heirs = { n: 0, path: [heir.now] };
    // ザンネーン博士（ドパモードのおすすめ。src/dopa-doctor.js）を見たか。この欄の無い古い記録は「見ていない」
    d.doctor = src.doctor === true;
    // 登場のムービーを見たキャラ（キャラのID → true。src/entry.js）。この欄の無い古い記録は「見ていない」
    const en = obj(src.entry);
    for (const k of Object.keys(en).slice(0, 16)) if (en[k] === true && k !== '__proto__') d.entry[k.slice(0, 32)] = true;
    // プレイヤー名（決まりは src/profile.js。ここでは落とさず、使う所で確かめる）・アイコンの id（src/icons.js）・ランキングに載らない印。欄の無い古い記録は、どれも空
    d.profile = profileIn(obj(src.profile));
    // デバッグで書きかえたことのある記録の印（src/debug.js の write が付ける。付いていない記録には、この欄そのものが無い）
    if (src.debugged === true) d.debugged = true;
  }
  return d;
}
// 記録らしき物（JSON から戻した物）を、起動のときと同じ確かめ方で、記録の形にする。何も渡さなければ、まっさらな記録（src/cloud.js が使う）
export const cleanRecord = (src) => clean(src);

const BACKUP_KEY = 'zanact.save.backup'; // 記録を丸ごと置きかえる前の控え（1回ぶん。swapIn）。0.25.2 までの「記録の引っこし」で読み込んだ人の、前の記録も入っている。消さない

// 開いたままの古い版（0.22.9 まで）は、by を知らないので、書き戻すと by が消える（ほかのキャラの成績と金の印が無くなる）。
// 保存のたびに、by の写しを別の名前でも置いておき、読むときに by が消えていたら、写しから戻す。
const BY_KEY = 'zanact.save.by';
// 頭の cleared などが、だれの物かの印。使わなくなった欄 prologue に { 'by:キャラのID': true } の形で置く（古い版は、この欄を中身を見ずに残して書き戻す）
const OWNER = 'by:';
// 済の印を、実績から起こし終えた印（raiseCleared）。同じ理由で prologue に置く。どの記録にも付ける（これが無いと、あとで消した印が、読むたびに戻る）
const RAISED = 'raised:st';
// 頭の coins が、財布の全部だという印（0.23.6 から）。{ 'coins:キャラのID': true } のキャラが OWNER と同じなら、書いた古い版は、この形の記録を読んで持っていた。
// 0.23.2〜0.23.5 も残して書くが、そこでキャラを替えて書くと OWNER だけが変わるので、頭の coins が1人分になった事が分かる
const PURSE = 'coins:';
// プレイ時間を知っている版（0.23.8 から）が書いた記録の印。古い版は残して書き、「記録を消す」をすると無くなる
const TIMED = 'time:1';
function signOwner(d) {
  const o = { [OWNER + growKey(d)]: true, [RAISED]: true, [PURSE + growKey(d)]: true, [TIMED]: true };
  for (const k of Object.keys(d.prologue)) if (k.startsWith(HEIR)) o[k] = true; // 読むのは16個までなので、昔の鍵より先に置く
  for (const k of Object.keys(d.prologue)) if (!k.startsWith(OWNER) && !k.startsWith(PURSE)) o[k] = true;
  d.prologue = o;
}
const BEFORE_KEY = 'zanact.save.before-by'; // 分ける前の記録の控え（はじめて引きついだときに1度だけ置く）
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
// 引きつぎ先の移りかわり（trailIn）の、端末での置き場（引きついだ物が無ければ ''）。古い版は、この名前を知らないので書きかえない。
// 記録の中の印の回数が、ここより少なければ、入れかえる前から開いていた古い版のタブが、前の形を書き戻した物なので、そのあとの入れかえを、同じ順にやり直す。
// はじめと終わりだけでなく、途中も要る：3人以上にわたって替えると、途中のキャラの物も動いている
const HEIR_KEY = 'zanact.save.heir';
let trail = null; // いまの記録の移りかわり
// 金の印の写し { trail: 書いたときの引きつぎ先の移りかわり, root: 遊びの見分け（rootOf）, by: { キャラ: 金の印 } } の置き場。0.23.2〜0.23.5 は、写し（BY_KEY）ごと by の中の seals を消すので、古い版が知らない名前に分けて置く
const SEALS_KEY = 'zanact.save.seals';
const readSeals = () => { const v = readJson(SEALS_KEY); return isObj(v) && isObj(v.by) ? { trail: trailIn(v.trail), root: isObj(v.root) && isObj(v.root.best) ? v.root : null, by: Object.fromEntries(Object.keys(v.by).filter((k) => k !== '__proto__').map((k) => [k, sealsIn(v.by[k])])) } : null; };
const PROFILE_KEY = 'zanact.save.profile'; // プロフィールの写し。0.24.0 までの版は、書き戻すときに data.profile を落とす（消えると、「ランキングに載らない」にした人が、知らないうちに載る）
const TIME_KEY = 'zanact.save.time'; // プレイ時間だけの置き場（src/playtime.js が、遊んでいる間に1分ごとに書く）
// 時間を数えている遊びの見分け（rootOf の形）。時間と一緒に置く。数えはじめたときの物。まだ何も進めていなかった遊びは、進むまでは無く、そのあとは、いちばん新しく書いた物（late）
let played = { root: null, late: true };
const playedAt = (d) => { const r = rootOf(d); return { root: r, late: !r }; };
const timeText = (d) => JSON.stringify({ ...d.time, ...played });
// どの遊びの記録か：いまの形にしたときの、遊びつづけるかぎり減らない数（合計・敵ごとに倒した数）と、縮む一方の、話ごとの時間（だれの物でも）。
// 古い版のタブが書いた物が、写しと同じ遊びの続きか、「記録を消す」のあとの別の遊びかを見分ける（isOther）
let root = null;
const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* 使えない環境では、もともと無い */ } };
function rootOf(d) {
  const best = {};
  for (const r of Object.values(d.by)) for (const id of Object.keys(r.best)) (best[id] ||= []).push(r.best[id].time);
  return Object.keys(best).length || Object.values(d.total).some(Boolean) ? { best, total: { ...d.total }, dex: { ...d.dex } } : null; // まだ何もしていない記録は、見分ける物が無い
}
// 引きつぎ先の移りかわり。0.23.4・0.23.5 のタブは HEIR_KEY を書きかえるので、金の印の写しのほうが先へ進んでいれば、そちらを使う
const readTrail = (kept) => { const t = trailIn(readJson(HEIR_KEY)), k = kept && kept.trail; return t && k && k.n > t.n ? k : t; };
// mark の印の記録に、まだ効いていない入れかえ（[だれ, だれ] の並び）。印の無い記録は、0.23.4 より前の版が書いた物＝0回。たどれなければ null
function stepsSince(mark, to) {
  const from = (mark ? mark.n : 0) - (to.n - to.path.length + 1);
  if (from < 0 || from >= to.path.length || (mark && mark.now !== to.path[from])) return null;
  return to.path.slice(from + 1).map((id, i) => [to.path[from + i], id]);
}
// 保存してあった記録を読んだときだけの、引きつぎ先の仕上げ。src：写しから戻した（revive）あとの、読んだままの記録
function settleHeir(d, src, kept) {
  const mark = heirIn(src.prologue); let known = false;
  try { known = localStorage.getItem(HEIR_KEY) != null; } catch { /* 読めなければ、まだ無いのと同じ */ }
  trail = readTrail(kept);
  if (!known) {
    // 0.23.4 より前の版が書いた記録を、はじめて読んだ。分けたあとの記録なら、引きつぎ先を、知らせの印（told）か、分ける前の控えから求める。
    // 控えから求めるのは、控えの話が、そのキャラの記録に全部残っているときだけ（記録を消して始め直した人には出さない）
    if (mark || !isObj(src.by)) return;
    if (!d.told) {
      const b = readJson(BEFORE_KEY), old = isObj(b) ? clean(b) : null, id = old ? old.told : '';
      const r = id && has(d.by, id) ? d.by[id] : null;
      if (r && !runEmpty(r) && Object.keys(old.by[id].cleared).every((s) => r.cleared[s])) d.told = id; // 選べるようになった事を、もう1度だけ知らせる
    }
    setHeir(d, d.told);
    return;
  }
  const steps = trail && stepsSince(mark, trail);
  if (!steps) return;
  for (const [a, b] of steps) swapRuns(d, a, b);
  if (steps.length) { d.told = ''; d.moved = ''; }
  setHeir(d, trail.path[trail.path.length - 1], trail.n);
}
// 古い版が書いた頭の seals（全員の合わせ）のうち、写しにまだ無い印＝古い版で新しく取った分
function newSeals(src, kept) {
  const had = Object.values(kept.by).reduce(addSeals, {}), o = sealsIn(src.seals);
  for (const k of Object.keys(o)) { o[k] &= ~(had[k] || 0); if (!o[k]) delete o[k]; }
  return o;
}
// 0.23.2〜0.23.5 で「記録を消す」をした直後の記録か（中身が何も無い）
const isWiped = (src) => !sumCoins(src.by) && !Object.keys(sealsIn(src.seals)).length && !(isObj(src.total) && Object.values(src.total).some(Boolean)) && Object.values(clean(src).by).every(runEmpty);
// 0.23.2〜0.23.5 が書いた記録が、写しとは別の遊びの物か（消したあとに、また遊んだ物も）。別なら、写しから何も戻さない。
//   いまの版が書いた記録を読んだタブには PURSE の印が残り、「記録を消す」をすると無くなる。印が無いのは、消したあとか、いまの版より前から開いていたタブ。
//   後の物なら、いまの形にしたときの話の時間を1つでもそのまま持っているか、減らないはずの物が1つも減っていない（古い版のタブで、時間をぜんぶ縮めた人もいる）。
//   日替わりの道と生き残り戦の時間は、延びる事があるので、記録があるかだけを見る
const LONGER = ['daily', 'survival'];
function isOther(src, kept) {
  if (isObj(src.prologue) && Object.keys(src.prologue).some((k) => k.startsWith(PURSE))) return false;
  return !kept.root || differs(clean(src), kept.root);
}
// 記録 d が、was（rootOf の形）の遊びの続きではないか
function differs(d, was) {
  const now = rootOf(d) || { best: {} }, up = (a, b) => a - b;
  const times = Object.keys(was.best).filter((id) => Array.isArray(was.best[id])).map((id) => [id, [...was.best[id]].sort(up), [...(now.best[id] || [])].sort(up)]);
  if (times.some(([, a, b]) => b.some((t) => a.includes(t)))) return false;
  const less = (a, b) => isObj(a) && Object.keys(a).some((k) => num(b[k], 0, 0) < num(a[k], 0, 0));
  return less(was.total, d.total) || less(was.dex, d.dex) || times.some(([id, a, b]) => b.length < a.length || (!LONGER.includes(id) && a.some((t, i) => b[i] > t)));
}
// src/cloud.js が使う。mark：遊びの見分け（まだ何も進めていなければ null）。restarted：記録 rec が、その遊びの続きではなく、「記録を消す」のあとの別の遊びか
export const mark = (rec) => rootOf(rec);
export const restarted = (rec, was) => isObj(was) && isObj(was.best) && differs(rec, was);
// 時間を知らない版が書いた記録（time の欄が無い）が、時間を数えていた遊び（置き場の root）とは別の遊びか。印が残っていれば、同じ遊びの続き
const lostTime = (src, at) => isObj(src) && src.time === undefined && isObj(at) && isObj(at.root) && !(isObj(src.prologue) && src.prologue[TIMED] === true) && differs(clean(src), at.root);
// 0.23.2〜0.23.5 が書き戻した記録（金の印がキャラごとの形を、もう持っているとき）：新しく取った印だけを、そこで選んでいたキャラの物にする。
// 前からの印は、引きつぎ先を仕上げたあとに、写しから足す（returnSeals）。金貨は、書いた版が全員の分を持っているので、その合計
function reclaim(src, kept) {
  const by = Object.fromEntries(Object.entries(src.by).map(([k, r]) => [k, { ...(isObj(r) ? r : {}), seals: {} }])), who = growKey({ char: src.char });
  by[who] = { ...by[who], seals: newSeals(src, kept) };
  return { ...src, coins: sumCoins(src.by), by };
}
// 写しの金の印を足す。写しを書いたあとに、古い版で引きつぎ先を入れかえていたら、写しのほうも同じ順に入れかえてから
function returnSeals(d, kept) {
  const by = { ...kept.by }, k = kept.trail, steps = (k && trail && stepsSince({ now: k.path[k.path.length - 1], n: k.n }, trail)) || [];
  for (const [a, b] of steps) [by[a], by[b]] = [by[b] || {}, by[a] || {}];
  for (const id of Object.keys(by)) if (Object.keys(by[id]).length) addSeals(runOf(d, id).seals, by[id]);
}
// 保存してあった記録（src）に by が無いとき：写しがあれば戻す。無ければ、分ける前の記録なので、控えを置く。kept：金の印の写し（無ければ null）
function revive(src, kept) {
  if (!isObj(src) || isObj(src.by)) return src;
  const k = readJson(BY_KEY);
  if (!isObj(k) || !isObj(k.by)) {
    try { if (localStorage.getItem(BEFORE_KEY) == null) localStorage.setItem(BEFORE_KEY, JSON.stringify(src)); } catch { /* 控えを置けなくても、引きつぐ */ }
    return src;
  }
  // 古い版で進んだ分（頭の値）が、だれの物か：
  //   持ち主の印（OWNER）があれば、そのキャラ（古い版が、分けたあとの記録を読んだ）。
  //   無ければ、分ける前から開いたままの古い版の物なので、分ける前の記録を引きついだキャラ。引きつぐ物が無かったなら、いま選んでいるキャラ
  const marks = isObj(src.prologue) ? src.prologue : {}, mark = Object.keys(marks).find((x) => x.startsWith(OWNER)), before = readJson(BEFORE_KEY);
  const old = isObj(before) && !Object.values(clean(before).by).every(runEmpty) ? before : src;
  const whose = growKey({ char: mark ? mark.slice(OWNER.length) : (typeof old.char === 'string' ? old.char : '') });
  // 写しのほうが、あとで引きつぎ先を入れかえた形なら、足す先も読みかえる
  const to = readTrail(kept), steps = to && stepsSince(heirIn(src.prologue), to);
  const follow = (id) => { for (const [a, b] of steps || []) id = id === a ? b : (id === b ? a : id); return id; };
  const owner = follow(whose);
  // 終えた話は足し合わせ、成績は良いほう。
  // 順がたどれないとき（受け取った記録と、別の順に入れかえた物を持っていた古い版など）は、だれの成績か分からないので、終えた話だけを足す
  const lost = to && !steps;
  const now = clean({ by: { [owner]: { cleared: src.cleared, best: lost ? {} : src.best, ending: !lost && src.ending } } }).by[owner];
  const was = clean({ by: { [owner]: k.by[owner] } }).by[owner];
  // 足す先が変わったら、実績から起こした済は足さない（swapRuns と同じ理由）
  const st = isObj(src.feats) && isObj(src.feats[whose]) && isObj(src.feats[whose].st) ? src.feats[whose].st : {};
  if (owner !== whose) for (const s of Object.keys(now.cleared)) if (st[s] && !now.best[s] && Object.values(k.by).some((r) => isObj(r) && isObj(r.cleared) && r.cleared[s])) delete now.cleared[s];
  // 金貨（財布の全部）。頭の coins が財布の全部だと分かるとき（PURSE）は、その値：レベル・技・ガチャも、この記録の物になるので、使った分も合う。
  //   分からないとき（1人分か、分ける前から開いたままの古い版）は、写しとの多いほう。足さない（二重に増やさないため）。
  //   写しが 0.23.2〜0.23.5 の物（k.coins が無い）なら、頭の coins は1人分なので、その人の分だけを多いほうにする
  const had = num(src.coins, 0, 0), sum = sumCoins(k.by), own = isObj(k.by[owner]) ? num(k.by[owner].coins, 0, 0) : 0, full = !!mark && marks[PURSE + mark.slice(OWNER.length)] === true;
  let coins = Math.max(sum, had);
  if (Number.isFinite(k.coins)) { if (full) coins = had; } else if (!full) coins = sum - own + Math.max(own, had);
  // 起こし終えた印は外して渡す：古い版で、別のキャラが終えた話（実績には、そのキャラの物として入る）も、もう1度起こす
  const { [RAISED]: raised, ...prologue } = marks; void raised;
  if (steps) { for (const x of Object.keys(prologue)) if (x.startsWith(HEIR)) delete prologue[x]; prologue[`${HEIR}${to.path[to.path.length - 1]}#${to.n}`] = true; }
  // 金の印は、ここでは付けない（写しがあれば reclaim と returnSeals、無ければ clean の shareSeals）
  const by = Object.fromEntries(Object.entries({ ...k.by, [owner]: mergeRuns([was, now]) }).map(([id, r]) => { const { seals, ...o } = isObj(r) ? r : {}; void seals; return [id, { ...o, coins: id === owner ? coins : 0 }]; }));
  const next = { ...src, told: '', prologue, by };
  return kept ? { ...reclaim({ ...next, char: follow(growKey({ char: src.char })) }, kept), char: src.char } : next;
}

export const LV_MAX = 50; // レベルの上限（経験値で上がるのは、ここまで）
// レベル lv から次のレベルまでに要る経験値（2026-12-28 ユーザー指定：「もう少し指数的にあげていく。最初のレベルの上がりは変えずに」。数字は仮）。
// LV_EASY までは 0.25.9 までと同じ数字（50 + 40×レベル）。そこから先は、1レベルごとに 9% ずつ増える（10を単位に丸める）。50までの合計は 51,450 → 154,300。
// 式を書くのは、ここの1か所だけ（棒・デバッグ・点検も、これか save.expNext() を読む）。変えたら node tools/check-exp.mjs と、tools/level-measure.mjs で測り直す
export const LV_EASY = 10;
export const needExp = (lv) => (lv <= LV_EASY ? 50 + lv * 40 : Math.round(((50 + LV_EASY * 40) / 10) * 1.09 ** (Math.min(lv, LV_MAX) - LV_EASY)) * 10);
let current = fresh();

// ---- 話の間に手に入れた分（2026-12-29 ユーザー指定：「途中でゲームを辞めた場合は、コイン、金印、経験値は没収にしたい」）。README「途中でやめたとき」----
// 話に入ったときの控え { id：キャラ, coins, lv, exp, seals }。話の中でなければ null。メモリの中だけに持ち、記録には書かない。
// 控えがある間は、金貨・レベルと経験値・金の印を「入ったときの値」にして書き出す（write）。だから、途中で閉じても、手に入れた分は端末にもクラウドにも残っていない。
// 技・図鑑・会った印・プレイ時間などは、いつもどおり書く。
let trip = null;
const tripOf = (d, id = growKey(d)) => { const g = growOf(d, id); return { id, coins: d.coins, lv: g.lv, exp: g.exp, seals: { ...runOf(d, id).seals } }; };
const tripTo = (d, t) => { d.coins = t.coins; Object.assign(growOf(d, t.id), { lv: t.lv, exp: t.exp }); runOf(d, t.id).seals = { ...t.seals }; };

// いまの記録と、遊びの見分けを覚える。返り値を呼ぶと、元へ戻す
const snap = () => { const was = { current, root, trail, played, trip }; return () => { ({ current, root, trail, played, trip } = was); }; };

export const save = {
  get data() { return current; },
  // ただの入れ物（JSON から戻した記録など）を置かれても、確かめ直して、成長の窓が付いた形にする（撮影の道具が、控えた記録を戻すときに置く）。
  set data(v) { current = VIEWS.has(v) ? v : clean(v); played = playedAt(current); },
  load() {
    trip = null; // 読み直した記録に、前の記録の「入ったときの値」を当てはめない（ふだん、話の中では来ない。エラーで片づけが途中のときの備え）
    let gone = false; const at = readJson(TIME_KEY), pf = readJson(PROFILE_KEY); // gone：時間を知らない版で「記録を消す」をしたあとの記録か（置き場の時間を戻さない）
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const read = JSON.parse(raw), kept = readSeals();
        let src = revive(read, kept);
        const old = isObj(src) && isObj(src.by) && !isKept(src), other = old && (kept ? isOther(src, kept) : isWiped(src)); // old：0.23.2〜0.23.5 の形
        if (old && kept && !other) src = reclaim(src, kept);
        gone = lostTime(src, at);
        const d = clean(src);
        if (isObj(src) && src.profile === undefined && isObj(pf)) d.profile = profileIn(pf); // プロフィールを知らない版（0.24.0 まで）のタブが書き戻した
        if (other) { trail = null; if (kept) d.moved = ''; } else if (isObj(src)) settleHeir(d, src, kept);
        if (kept && isKept(src) && !isKept(read)) returnSeals(d, kept);
        else if (old && !kept) shareSeals(d, sealsIn(src.seals)); // 引きつぎ先が、いま分かった人もいる
        root = kept && !other ? kept.root : rootOf(d);
        this.data = d;
        this.heirText();
      }
    } catch { this.data = fresh(); root = null; }
    played = !gone && isObj(at) && (at.root === null || (isObj(at.root) && isObj(at.root.best))) ? { root: at.root, late: at.late === true } : playedAt(this.data);
    if (gone) this.keepTime(); else this.raiseTime(at); // 消したあとの記録なら、置き場の時間も消す（つぎに読むときには、もう見分けられない）
    return this.data;
  },
  // hold：保存を止める（デバッグの「記録しない回」の間だけ。src/debug.js）
  hold: false,
  // unsaved：さいごの保存で、記録の本体を置けなかった（エラーの報告に入れる印。src/trouble-facts.js）
  unsaved: false,
  // onStore：保存した中身（文字）を知らせる先（クラウド保存を使うときだけ、src/cloud.js が入れる。ふだんは null）
  onStore: null,
  // 端末に置いてある、記録の本体の文字（無い・読めなければ null）。src/cloud.js が、だれの記録かの印と組にする
  raw() { try { return localStorage.getItem(KEY); } catch { return null; } },
  // 返すのは、記録の本体を置けたか。保存できない環境でも、メモリの中の記録で遊べる（クラウドへは、置けなくても知らせる）
  store() {
    if (this.hold) return false;
    const { ok, text } = this.write();
    if (this.onStore) this.onStore(text);
    return ok;
  },
  // ---- 話の出入り（src/play.js・src/play/outcome.js） ----
  // 話に入る。遊んでいる途中で呼ぶと、ここまでの分を確かにする（生き残り戦の5波ごとの確認）。記録しない回の途中の分は、確かにしない
  tripStart() { if (!(trip && this.hold)) trip = tripOf(this.data); },
  // 話が終わった（クリア・ゲームオーバー）：手に入れた分を、持ち帰る
  tripKeep() { trip = null; },
  // 途中でやめた：入ったとき（か、最後に確かにしたとき）の値へ戻す。記録しない回の間は、控えを残す（回の終わりに記録が戻ったあと、もう一度戻すため。src/debug.js の end）
  tripDrop() { if (!trip) return; tripTo(this.data, trip); if (!this.hold) trip = null; },
  // エラーで立て直す（src/main.js の leave）：自分からやめたのではないので、手に入れた分は持ち帰る。数がこわれていたら、入ったときの値へ戻す。返すのは、持ち帰ったか
  tripRescue() {
    if (!trip) return false;
    const n = tripOf(this.data, trip.id);
    if ([n.coins, n.lv, n.exp, ...Object.values(n.seals)].every((v) => Number.isFinite(v) && v >= 0)) { this.tripKeep(); return true; }
    this.tripDrop(); return false;
  },
  // いまやめると失う分 { coins, seals, exp, from, to（レベル）}。何も無ければ null
  tripGain() {
    if (!trip) return null;
    const now = tripOf(this.data, trip.id), bits = (o) => Object.values(o).reduce((n, v) => n + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0);
    let exp = now.exp - trip.exp; for (let l = trip.lv; l < now.lv; l += 1) exp += needExp(l);
    const g = { coins: Math.max(0, now.coins - trip.coins), seals: bits(now.seals) - bits(trip.seals), exp, from: trip.lv, to: now.lv };
    return g.coins || g.seals || g.exp ? g : null;
  },
  // 話の中で金貨を納めた（出張布教所）：手に入れた分から先に使い、足りない分は、入る前から持っていた分から。記録しない回の買い物は、技ごと消えるので数えない
  tripPaid() { if (trip && !this.hold) trip.coins = Math.min(trip.coins, this.data.coins); },
  // わざとの書きかえ（デバッグ）を、控えのほうにも効かせる
  tripEdit(fn) {
    if (!trip) return;
    const cur = current;
    try { current = clean(JSON.parse(JSON.stringify(cur))); tripTo(current, trip); fn(); trip = tripOf(current, trip.id); } finally { current = cur; }
  },
  // 本体と、写し（古い版が書き戻したときの控え）を書く。話の途中なら、手に入れた分を除いて書く
  write() {
    if (!trip) return this.writeNow();
    const now = tripOf(this.data, trip.id);
    tripTo(this.data, trip);
    try { return this.writeNow(); } finally { tripTo(this.data, now); }
  },
  // 写しだけ置けないときは、前の写しを消す（前の記録の写しが残ると、読むときに、ちがう記録へ当てはめてしまう）
  writeNow() {
    signOwner(this.data);
    const heir = this.heirText(), text = JSON.stringify(this.data), { coins, by } = this.data.toJSON(), ok = put(KEY, text);
    this.unsaved = !ok;
    if (ok && played.late) played.root = rootOf(this.data);
    const seals = Object.fromEntries(Object.entries(this.data.by).map(([k, r]) => [k, r.seals]));
    if (ok) for (const [k, v] of [[BY_KEY, JSON.stringify({ coins, by })], [HEIR_KEY, heir], [SEALS_KEY, JSON.stringify({ trail, root, by: seals })], [TIME_KEY, timeText(this.data)], [PROFILE_KEY, JSON.stringify(this.data.profile)]]) if (!put(k, v)) drop(k);
    return { ok, text };
  },
  // プレイ時間だけを置く（記録の本体は書かない。クラウドへも知らせない）
  keepTime() { if (!this.hold) put(TIME_KEY, timeText(this.data)); },
  // プレイ時間を、多いほうにそろえる（減らさない）
  raiseTime(v) {
    const t = this.data.time, o = timeIn(v);
    t.all = Math.max(t.all, o.all);
    for (const k of Object.keys(o.by)) t.by[k] = Math.max(t.by[k] || 0, o.by[k]);
  },
  // 記録を丸ごと置きかえる（分ける前の控えから戻す＝restoreBefore）。いまの記録を控えに置けて、新しい記録も保存できたときだけ true。
  // どちらかがだめなら、メモリの中身も控えも、もとのまま false。端末に記録が何も無い（保存がまるごと使えない）ときは、守る物が無いので、メモリの中だけ替える
  swapIn(next) {
    const was = this.data, wasRoot = root, wasTrail = trail, wasPlayed = played, text = JSON.stringify(was);
    let old = null, kept = false;
    if (this.hold) return false; // 記録しない回の間は、置く先が無い
    trip = null;
    try { old = localStorage.getItem(BACKUP_KEY); kept = localStorage.getItem(KEY) != null; } catch { /* 下の put も失敗する */ }
    if (!put(BACKUP_KEY, text) && kept) return false;
    keepOwner.mark(BACKUP_KEY);
    if (was.profile.hide) next.profile.hide = true; // ランキングに「載らない」は、入れかえても残す（知らないうちに、また載らないように）
    this.data = next; root = rootOf(next);
    const r = this.write();
    if (!r.ok && kept) { this.data = was; root = wasRoot; trail = wasTrail; played = wasPlayed; if (old == null || !put(BACKUP_KEY, old)) drop(BACKUP_KEY); return false; }
    if (this.onStore) this.onStore(r.text);
    return true;
  },
  // 別の端末の記録（クラウド）で置きかえて保存する。遊びの見分け（root・played）は、受け取った記録がこの端末の遊びの続きなら、そのまま：
  // 新しいほうへ進めると、受け取る前から開いていた古い版のタブが書き戻したときに、別の遊びと取りちがえて、金の印とプレイ時間を戻せない
  // 本体を置けなければ、何も変えずに false（端末に記録が何も無い＝保存がまるごと使えないときは、メモリの中だけ替える）
  replace(rec) {
    if (this.hold) return false;
    const old = [root, trail, played], undo = snap();
    trip = null; // 記録を丸ごと替える（話の中では来ない）
    this.data = clean(rec);
    if (!root || differs(this.data, root)) root = rootOf(this.data);
    if (old[2].root && !differs(this.data, old[2].root)) played = { ...old[2] };
    return this.settle(undo);
  },
  // 置きかえた記録を書く。本体を置けなければ、undo で元へ戻して false（replace・swap・reset）。
  // 書けたかを見ないで「できた」と出すと、読み直したときに前の記録へ戻り、片づけた控えも無い
  settle(undo) {
    const r = this.write(); let kept = false;
    try { kept = localStorage.getItem(KEY) != null; } catch { /* 使えない環境では、もともと無い */ }
    if (!r.ok && kept) { undo(); return false; }
    if (this.onStore) this.onStore(r.text);
    return true;
  },
  // 引きつぎ先の移りかわりを、いまの記録の印に合わせて、記録の中（heirs）に置き、その文字を返す。
  // 記録が持って来た順（クラウド・控え）を先に使い、無ければ端末の順。どちらも印と合わなければ、いまの所から数え直す
  heirText() {
    const d = this.data, h = heirIn(d.prologue);
    trail = h && ([d.heirs, trail].find((t) => fits(t, h)) || { n: h.n, path: [h.now] });
    if (trail) d.heirs = trail; else delete d.heirs;
    return trail ? JSON.stringify(trail) : '';
  },
  // 分ける前の記録の、いまの引きつぎ先のキャラのID（引きついだ物が無い記録では ''）
  heir() { const h = heirIn(this.data.prologue); return h && (!GROW_IDS || GROW_IDS.includes(h.now)) ? h.now : ''; },
  // 引きつぎ先を選びなおす：いまの引きつぎ先と、選んだキャラの、成績と金の印を入れかえて保存する。変えられないときは、何もせずに false
  swapHeir(id) {
    const now = this.heir();
    if (this.hold || !now || id === now || !GROW_IDS || !GROW_IDS.includes(id)) return false;
    this.heirText(); trail = { n: trail.n + 1, path: [...trail.path, id].slice(-PATH_MAX) };
    swapRuns(this.data, now, id); setHeir(this.data, id, trail.n); this.data.told = ''; this.data.moved = '';
    this.store();
    return true;
  },
  // 控えを取らずに入れかえて保存する（デバッグの控えへ戻すとき。src/debug.js）。ランキングに「載らない」は残す（swapIn と同じ）。置けなければ、何も変えずに false
  swap(next) { if (this.hold) return false; const undo = snap(); trip = null; if (this.data.profile.hide) next.profile.hide = true; this.data = next; return this.settle(undo); },
  // キャラごとに分ける前の記録の控え：あるか／戻す（いまの記録は、BACKUP_KEY へ移す。デバッグの「記録と解放」から）
  // 別のアカウントの物なら、無いのと同じ（src/keep-owner.js）
  hasBefore() { return isObj(readJson(BEFORE_KEY)) && keepOwner.mine(BEFORE_KEY); },
  restoreBefore() {
    const b = readJson(BEFORE_KEY);
    return isObj(b) && keepOwner.mine(BEFORE_KEY) && this.swapIn(clean(b));
  },
  // 記録を消す。使うキャラ・難しさ・ガチャの出し方（遊び方の設定）と、プロフィールは残す。全キャラの成長も、キャラ別の実績も、ガチャのチケットと景品も消える（色ちがいは元の色へ戻る）。置けなければ、何も変えずに false
  reset() { if (this.hold) return false; const undo = snap(); trip = null; const { char, diff, profile, gacha: { mode, fast } } = this.data; this.data = fresh(); root = null; Object.assign(this.data, { char, diff, profile: { ...profile } }); Object.assign(this.data.gacha, { mode, fast }); return this.settle(undo); },
  diff() { return DIFFS.find((x) => x.id === this.data.diff) || DIFFS[1]; },
  // いま選んでいるキャラが覚えている技の数（全キャラ共通の技は、だれか1人が覚えていれば 1）。
  skill(id) { return skillIn(this.data, this.data, id); },
  // いま選んでいるキャラに、技・強化を授ける（n：授かったあとの数）。
  learn(id, n = 1) { this.data.skills[id] = n; },
  // キャラの成長を見る（キャラを選ぶ画面などの表示用。記録は変えない）。
  growOf(id) { const d = this.data; return (has(d.grow, id) && d.grow[id]) || d.carry || growBlank(); },
  // キャラの成績と金の印を見る（表示用。記録は変えない）
  runOf(id) { const d = this.data; return (has(d.by, id) && d.by[id]) || runBlank(); },
  maxHp() { return 100 + (this.data.lv - 1) * 12 + this.skill('hpUp') * 20; },
  atk() { return 1 + (this.data.lv - 1) * 0.08 + this.skill('atkUp') * 0.15; },
  gaugeRate() { return 1 + this.skill('gaugeUp') * 0.25; },
  // いま選んでいるキャラの、次のレベルまでに要る経験値
  expNext() { return needExp(this.data.lv); },
  // 経験値を足す。上がったレベル数を返す。
  addExp(n) {
    this.data.exp += n;
    let ups = 0;
    while (this.data.exp >= this.expNext() && this.data.lv < LV_MAX) { this.data.exp -= this.expNext(); this.data.lv += 1; ups += 1; }
    return ups;
  },
};
