// クラウド保存（アカウント）。2026-12-25 追加。README「アカウントとクラウド保存」。
//
// ここが、雲の口の1か所。ほかのファイルには、cloud.… の呼び出しだけを置く。画面は account-scene.js、Firebase の呼び方は cloud-firebase.js。
// 決まり：
//   ・設定（cloud-config.js）が空なら、enabled が false。行も出さず、通信も、記録の見張りもしない
//   ・SDK を読むのは、アカウントの画面を開いたとき（prepare）と、ログイン済みの印があるとき（boot）だけ。読めなくても、ゲームは止めない
//   ・「連携」（はじめてつなぐ。端末の記録を上げる）と「ログイン」（連携ずみの記録を、この端末で使う）は、別の入口。小窓のあとにクラウドを読み、
//     人に確かめる事があれば、答えが出るまで何も書かない（gate）
//   ・端末の記録が、だれの物か（who）を覚えておく。持ち主がいる記録は、その人でログインしている間だけ遊べる（2026-12-30 ユーザー指定）
//     ログアウトしたら、持ち主つきで端末にしまい（cloud-shelf.js）、端末は、まっさらの記録になる。別のアカウントのクラウドへは上げない
//   ・控えも、持ち主が同じときだけ戻せる（keep-owner.js）。同じ記録が、2つのアカウントに入る道を残さない
//   ・勝手に上書き・合成しない。両方に進んだ記録があれば、題名の画面かアカウントの画面で、人に選んでもらう
//   ・記録しない回（デバッグ）の間は save.store が何もしないので、ここへも来ない。雲へ上げるのは、store が知らせてきた文字だけ
//     （save.data をじかに読まない。記録しない回の途中の値が混じるため）
//
// 番号（rev）：クラウドの記録は、書くたびに1つ増える。端末は「自分の記録のもとになった番号と中身」（base）を覚えておき、
//   クラウドの番号が base と違えば、別の端末で進んでいる、と分かる。
import { save, cleanRecord, whole, mark, restarted } from './save.js';
import { ALL_STAGES } from './chapters.js';
import { VERSION } from './version.js';
import { FIREBASE, configured } from './cloud-config.js';
import { canon, hash } from './cloud-hash.js';
import { createStageSync } from './cloud-stages.js';
import { createRankSync, OPEN_TO_ALL } from './cloud-rank.js';
import { readOwner, writeOwner, strange, behind, signs, near } from './cloud-owner.js';
import { keepOwner } from './keep-owner.js';
import { shelf, known } from './cloud-shelf.js';
import { userStages } from './userlevels.js';
import { trouble } from './trouble.js';

const META = 'zanact.cloud.v1', KEEP = 'zanact.cloud.backup', BASE = 'zanact.cloud.base', TURN = 'zanact.cloud.turn';
export const DATA_MAX = 200000;  // 上げる記録の文字の数の上限（firestore.rules と合わせる）
const WAIT = 4000, GAP = 15000;  // 変わってから上げるまでの間と、上げる間の下限（ミリ秒）
const RETRY = 60000, LOOK = 60000; // つながらなかったあとの間と、題名でクラウドを見に行く間の下限
const TIMEOUT = 20000;

// ---- 記録の見くらべ ----
const plain = (rec) => JSON.parse(JSON.stringify(rec));
// プレイ時間（time）は、開いただけで増えるので進みに数えず、どちらの記録を使っても多いほうを残す（keepTime）。
// 進みだけを取り出す。lv〜seals は、いま選んでいるキャラの窓の写し（中身は grow と by にある）なので外す。使うキャラ・難しさ・色・ガチャの出し方・プロフィール（名前・アイコン）と、見た印（博士・変身など）・引きつぎ先を替えた順（heirs）は、遊び方の設定なので外す
function progress(rec) {
  const { char, diff, colors, lv, exp, skills, cleared, best, ending, seals, told, moved, prologue, heirs, doctor, entry, profile, time, ...d } = plain(rec);
  void [char, diff, colors, lv, exp, skills, cleared, best, ending, seals, told, moved, prologue, heirs, doctor, entry, profile, time];
  d.gacha = { tickets: d.gacha.tickets, got: d.gacha.got };
  for (const id of Object.keys(d.grow)) {
    const g = d.grow[id];
    for (const k of Object.keys(g.skills)) if (!g.skills[k]) delete g.skills[k];
    if (g.lv <= 1 && !g.exp && !Object.keys(g.skills).length) delete d.grow[id];
  }
  for (const [id, r] of Object.entries(d.by)) {
    delete r.coins; // 古い版のための写し（財布は頭の coins）
    if (!r.ending && ![r.cleared, r.best, r.seals].some((o) => Object.keys(o).length)) delete d.by[id];
  }
  return canon(d);
}
const BLANK = hash(progress(cleanRecord(null)));
const sizes = new Map(); // 同じ文字を、何度も調べない（いちばん新しい数件だけ）
// 記録の文字 → { rec, all（中身ぜんぶの要約）, prog（進みの要約）, bare（プロフィールの欄が無い＝0.24.0 までの版が書いた） }。読めない文字なら null
function weigh(text) {
  if (sizes.has(text)) return sizes.get(text);
  let r = null;
  try {
    const src = JSON.parse(text);
    if (src && typeof src === 'object' && !Array.isArray(src)) { const rec = cleanRecord(src); r = { rec, all: hash(canon(plain(rec))), prog: hash(progress(rec)), bare: src.profile === undefined }; }
  } catch { /* 読めない */ }
  if (sizes.size > 6) sizes.delete(sizes.keys().next().value);
  sizes.set(text, r);
  return r;
}
// あらまし：選ぶ画面に出す物。クラウドにも置く。終えた話は「だれか1人でも」、金の印は全員の合わせ、金貨は共通の財布、レベルはいちばん高いキャラ
export function outline(rec) {
  const n = (o) => Object.keys(o || {}).length, all = whole(rec);
  return {
    stages: ALL_STAGES.filter((s) => all.cleared[s.id]).length, // 分母は records.js の storyTotal
    lv: Math.max(1, ...Object.values(rec.grow).map((g) => g.lv)),
    coins: Math.min(1000000000, rec.coins), // 上限は firestore.rules と合わせる
    seals: Object.values(all.seals).reduce((a, v) => a + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0),
    medals: n(rec.medals),
    prizes: n(rec.gacha.got),
  };
}
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

// ---- 端末に覚えておく物 ----
// on：ログイン済みの印。uid：だれの記録か。rev・all・prog：もとになったクラウドの番号と中身。sent：最後に送ろうとした中身。
// no：アカウントID（登録した順の番号。まだ分からなければ 0）。at：最後に保存した時刻。removing：アカウントを消している途中。wiped：ログイン中に、自分で「記録をすべて消す」を選んだ
//   （印が無いのに端末がまっさらなら、消したつもりは無い＝クラウドの続きを使う。印があれば、クラウドも消す）
// mine：もとになった記録の続きでなくても、この端末の記録を使うと、人が選んだ（選ぶ画面・控えから戻す）
// gone：このアカウントは、別の端末で消されていた（端末の記録は、もう遊べない）
const blankMeta = (uid = '') => ({ on: false, uid, rev: 0, all: '', prog: '', sent: '', at: 0, no: 0, removing: false, wiped: false, mine: false, gone: false });
function readMeta() {
  const m = blankMeta();
  try {
    const r = JSON.parse(localStorage.getItem(META) || 'null');
    if (r && typeof r === 'object') for (const k of Object.keys(m)) if (typeof r[k] === typeof m[k]) m[k] = r[k];
  } catch { /* 読めなければ、ログインしていない扱い */ }
  return m;
}
const keepMeta = () => { if (elsewhere()) return; userStages.owner = enabled && meta.on ? meta.uid : ''; try { noted = JSON.stringify(meta); localStorage.setItem(META, noted); } catch { /* 覚えられなくても、この回のうちは動く */ } step(); };
// もとになった記録の文字も、番号と一緒に置いておく。要約（all・prog）の出し方は、記録の形が変わった版でちがうので、
// 起動のときに、いまの版で計算し直す。そうしないと、版が上がっただけの端末が「こちらでも進んでいる」と取りちがえて、要らない事を聞く
const keepBase = (rec) => { if (elsewhere()) return; try { localStorage.setItem(BASE, JSON.stringify({ uid: meta.uid, rev: meta.rev, text: JSON.stringify(rec) })); } catch { /* 置けなければ、要約だけで見くらべる */ } };
let origin = null; // もとになった記録の、遊びの見分け（save.js の mark）。置いてある文字から求める。読めなければ null（消したかどうかは見分けられないので、プレイ時間は減らさない）
let stem = null;   // もとになった記録（読めなければ null）
function readBase() {
  origin = null; shape = null; stem = null;
  try {
    const b = JSON.parse(localStorage.getItem(BASE) || 'null'), w = b && meta.rev > 0 && b.uid === meta.uid && b.rev === meta.rev && typeof b.text === 'string' ? weigh(b.text) : null;
    if (w) { meta.all = w.all; meta.prog = w.prog; origin = mark(w.rec); shape = w.rec.profile; stem = w.rec; }
  } catch { /* 読めなければ、要約だけで見くらべる */ }
}
const limit = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('時間切れ'), { code: 'timeout' })), TIMEOUT); })]).finally(() => clearTimeout(t)); };

// 失敗のわけを、画面で出し分ける数だけにまとめる
export function why(e) {
  const c = String((e && e.code) || '').replace(/^(auth|firestore)\//, '');
  if (['popup-closed-by-user', 'cancelled-popup-request', 'user-cancelled'].includes(c)) return 'closed';
  if (c === 'popup-blocked') return 'blocked';
  if (['operation-not-supported-in-this-environment', 'web-storage-unsupported'].includes(c)) return 'unsupported';
  if (c === 'unauthorized-domain') return 'domain';
  if (c === 'user-mismatch') return 'mismatch';
  if (c === 'requires-recent-login') return 'again';
  if (['permission-denied', 'unauthenticated', 'user-token-expired', 'user-disabled'].includes(c)) return 'denied';
  if (['network-request-failed', 'timeout', 'unavailable', 'deadline-exceeded', 'resource-exhausted', 'aborted', 'cancelled'].includes(c) || e instanceof TypeError) return 'net';
  return 'other';
}
// アプリの中のブラウザか（Google が、ログインを断ることが多い）。めやすなので、案内を出すだけで、押すのは止めない
export const inApp = (ua, standalone = false) => /\bLine\/|FBAN|FBAV|Instagram|Twitter|TikTok|musical_ly|Bytedance|MicroMessenger|KAKAOTALK|Discord|; wv\)/i.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua) && !standalone);

let enabled = configured(FIREBASE);
let connect = async () => (await import('./cloud-firebase.js')).connect(FIREBASE);
let meta = blankMeta(), api = null, loading = null, uid = '';
let text = '';      // いちばん新しい、保存した記録の文字
let remote = null;  // 見に行って見つけた、base と違うクラウドの記録（まだ、どうするか決めていない）
let note = '';      // 気になる事：'net'・'denied'・'other'・'newer'・'broken'・'big'・'expired'・'gone'
let running = null, again = false, timer = 0, looked = 0, wrote = 0, wired = false;

const local = () => weigh(text);
const bare = () => local().prog === BLANK; // 端末の記録が、まっさらか（失う物が無い）
// ---- だれの記録か（src/cloud-owner.js） ----
let who = '';      // 端末の記録の持ち主。どのアカウントの物でもなければ ''
let seen = null;   // 端末にある文字のうち、このタブが読んだ・書いた物。ちがう文字があれば、別のタブが書いた物なので、印を付けない（つぎに開いたときに、中身から見分ける）
const rewritten = () => { const t = save.raw(); return t != null && t !== seen; }; // 端末の記録を、別のタブが書きかえている（手もとの中身で上書きしない）
const stamp = () => { keepOwner.who = who; if (save.raw() === seen && !elsewhere()) writeOwner(seen, who, state()); };
// 印を付けたときの、ログインの状態。古い版のタブが変えたときも、前の印を信じないように、番号だけでなく、だれで・ログイン中かも入れる
const state = () => `${turn || ''}|${meta.on}|${meta.uid}`;
// ログインの状態か持ち主が変わるたびに、端末に新しい番号（turn）を置く。手もとの番号とちがえば、別のタブが変えたあと。
// そのタブが思っている持ち主は古いので、印を付けず、覚えも書かず、上げない。つぎに人が何かするときか、ホームに来たときに、先に読み直す（look）
let turn = null, sign = '';
const turnNow = () => { try { return localStorage.getItem(TURN); } catch { return null; } };
// 古い版のタブは番号を置かないので、覚え（META）のログインの状態も見る
let noted = null; // 前に見た覚えの文字（同じ文字を、何度も読まない）
function elsewhere() {
  if (!enabled) return false;
  if (turnNow() !== turn) return true;
  let t = null; try { t = localStorage.getItem(META); } catch { /* 使えない環境では、いつも同じ */ }
  if (t === null || t === noted) return false;
  const m = readMeta(); if (m.on !== meta.on || m.uid !== meta.uid) return true;
  noted = t; if (m.rev > meta.rev) follow(m); return false;
}
// 同じ人のまま、別のタブがクラウドと合わせて、番号を進めていた：番号と、もとの記録だけ引きつぐ。「この端末の記録を使う」と人が選んだ・消した印は、前の番号のときの答えなので、持ちこさない
// （持ちこすと、このタブの古い記録が、あとで選び直した・控えから戻した記録を、聞かずに上書きする）。このタブの記録が、もとの記録の続きでなければ、つぎに上げる前に聞く（cut）
function follow(m) {
  meta.mine = false; meta.wiped = m.wiped && bare();
  let b = null; try { b = JSON.parse(localStorage.getItem(BASE) || 'null'); } catch { /* 下で、引きつがない */ }
  if (!b || b.uid !== m.uid || b.rev !== m.rev || typeof b.text !== 'string') return; // もとの記録が分からない：番号は古いままにする（上げると断られて、見くらべる）
  Object.assign(meta, { rev: m.rev, all: m.all, prog: m.prog, at: m.at, sent: '' }); readBase();
  if (remote && remote.rev <= meta.rev) { remote = null; plan(0); }
}
function step() {
  const s = `${meta.on}|${meta.uid}|${who}`;
  if (s === sign) return;
  sign = s; const t = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  try { localStorage.setItem(TURN, t); turn = t; stamp(); } catch (e) { trouble.note('アカウントの番号', e); }
}
const setWho = (w) => { who = w; stamp(); if (!elsewhere()) step(); };
// だれの物でもない記録を、このアカウントの物にする（連携）。だれの物でもない控えも、一緒に。残すと、あとで戻して、もう1つのアカウントに入れられる
function claim(id) {
  if (who === '' && !bare()) { const b = readKeep(); if (b && keepOf(b) === '') retag(b, id); keepOwner.move('', id); }
  setWho(id);
}
// 端末に置いてある「前に合わせた記録」（BASE）。覚え（META）の番号や人と合わなくても、その人のクラウドにあった物だとは分かる
const synced = () => { try { const b = JSON.parse(localStorage.getItem(BASE) || 'null'); return b && b.uid && typeof b.uid === 'string' && b.uid !== keepOwner.freed && weigh(b.text) ? [b] : []; } catch { return []; } };
// ほかの人の物として取ってある記録（しまった分・控え）が、もう別の人のクラウドにある記録の、前の姿なら、その人の物にする。古い版のタブが、端末に残っていた記録を、別のアカウントに連携した跡。
// 残すと、元の人でログインしたときに、同じ記録が2つめのアカウントに入る。本人のクラウドの続きなら、そのまま。話ごとの時間かガチャの種が1つも同じでなければ、中身がぜんぶ同じでも（始めたばかりなら、たまたま同じになる）、別の遊びとみなして、さわらない
function settled() {
  for (const { uid: id, text: t } of synced()) {
    const w = weigh(t), own = new Set(signs(w.rec).filter((s) => /^[bs]/.test(s)));
    const moved = (e) => { const l = weigh(e.text), b = e.base && weigh(e.base); return !!l && l.prog !== BLANK && !(b && b.prog !== BLANK && !strange(l.rec, b.rec)) && (l.prog === w.prog || behind(l.rec, w.rec)) && signs(l.rec).some((s) => own.has(s)); };
    for (const e of shelf.all()) if (e.uid !== id && moved(e)) shelf.drop(e.uid);
    const k = readKeep(); if (k && keepOf(k) && keepOf(k) !== id && moved(k)) retag(k, id);
  }
}
// 起動のとき：印が合えば、そのまま。合わなければ、印を知らない版（0.28.4 まで）が書いた物なので、中身から見分ける
function whose() {
  const m = readOwner(save.raw(), state());
  if (m !== null) return m && m === keepOwner.freed ? '' : m;
  const l = local(), mine = meta.uid && (meta.rev || meta.on) ? meta.uid : '';
  if (!l) return '';
  if (l.prog === BLANK) return mine;
  // 古いタブが、入れかえる前・しまう前の記録を書き戻した物か：この端末で使ったアカウントと控えのうち、いちばん似ている記録の持ち主にする
  const k = readKeep(), me = signs(l.rec), of = (e) => ({ uid: e.uid, s: weigh(e.text) ? signs(weigh(e.text).rec) : [], was: [e.text, e.base].filter(Boolean).map(weigh).filter(Boolean) });
  // 進みが同じなら、その人の物。始めたばかりで目じるしの無い記録は、減っている物が無ければ、その続き（いまの人の続きでもあるなら、いまの人の物）
  const alike = ({ s, was = [] }) => (was.some((o) => o.prog === l.prog) ? { n: stem && l.prog === meta.prog ? 0 : 1, kin: true } : !me.length && !(stem && !strange(l.rec, stem)) && was.some((o) => o.prog !== BLANK && !strange(l.rec, o.rec)) ? { n: 0.01, kin: true } : near(me, s));
  const others = [...known.all().map((e) => ({ uid: e.uid, s: e.signs })), ...synced().map(of), ...shelf.all().map(of), ...(k && keepOf(k) !== null ? [of({ uid: keepOf(k), text: k.text })] : [])]
    .filter((e) => e.uid !== mine && (!e.uid || e.uid !== keepOwner.freed)).map((e) => ({ uid: e.uid, ...alike(e) })).filter((e) => e.kin).sort((a, b) => b.n - a.n)[0];
  // own：この人の物と見たときの近さ。前に合わせた記録の、続きでも前の姿でもなく、似てもいなければ、消して遊び直した記録（-1）
  const w = stem ? near(me, signs(stem)) : null, was = near(me, known.of(mine)), own = !mine ? -1 : !w || meta.wiped ? was.n : !w.kin && !was.kin && strange(l.rec, stem) && strange(stem, l.rec) ? -1 : Math.max(w.n, was.n);
  if (others && others.n > own) return others.uid;
  return own >= 0 ? mine : '';
}
// ログイン中なのに、端末にあるのが、この人の記録ではない（開いたままの古いタブが、入れかえる前の記録を書き戻した）。上げずに、クラウドと見くらべる
const stray = () => meta.on && who !== meta.uid && !bare();
// 上の記録で、持ち主が分かっている（いまの人の記録で置きかえる。だれの物でもなければ、選んでもらう）
const foreign = () => stray() && !!who;
// 端末の記録が、もとになった記録の続きではない（端末の保存が消えて、クラウドの続きを受け取る前に遊んだ、など）。聞かずには上げない
const cut = () => meta.rev > 0 && !meta.wiped && !meta.mine && !!stem && !bare() && strange(local().rec, stem);
// 覚えている番号・中身を捨てて、このアカウントのはじめからにする
function become(id) { meta = blankMeta(id); origin = null; shape = null; stem = null; keepMeta(); }
// 自作ステージ（記録とは別の文書。src/cloud-stages.js）。記録が「どちらを使うか」を待っている間も、ステージはそのまま合わせる
const stages = createStageSync({ wake: async () => enabled && meta.on && wake(), limit, why, newer, link: () => (active() && !meta.removing && !elsewhere() ? { api, uid } : null), gone: () => lost() });
// ランキング（src/cloud-rank.js）。載せるのは、保存した記録（text）から数えた値だけ
const rank = createRankSync({ limit, why,
  // 端末にあるのが、この人の記録でない（stray）・別のタブがログインの状態を変えていたら、載せない・消さない
  link: () => (active() && !meta.removing && local() && !stray() && !elsewhere() ? { api, no: meta.no, rec: local().rec, ready: looked > 0 && !remote && !cut() && !stopped() } : null),
  open: () => (closed() ? Promise.reject(new Error('ログインした人だけ')) : load()) });
// ランキングを見られないか（設定が空、またはログインしていなくて、だれでも見られる形でない）
// shut：ログインしていない人の読みを、ルールが断った（ルールが、ログインした人だけの形のとき）。ページを読み直すまで、くり返し読みに行かない
let shut = false;
const closed = () => !enabled || !(meta.on || (OPEN_TO_ALL && !shut));
// プロフィール（名前・アイコン・「載らない」）は、どちらの記録を使うときも、欄ごとに、前に合わせたあとで変えたほうを残す（どちらも変えていれば、使うほうの物）。
// 記録の中身ぜんぶの要約（all）では見分けない：プレイ時間は開いているだけで増えるので、別の端末で変えた名前や「載る」を、変えていない端末が前の物で上書きしてしまう。
// 前に合わせた記録が分からないときは、使うほうの物にして、「載らない」だけは、どちらかがそうなら残す（知らないうちに、また載らないように）。
//   端末の記録を使うなら、空の欄はクラウドの物で埋める。逆はしない（同じ端末で別の人がログインしたときに、前の人の名前が載る）
// 合わせた番号を進める（base）より先に呼ぶ。mine：端末の記録のほうを使うか
let shape = null; // 前に合わせた記録のプロフィール（分からなければ null）
function blend(r, mine) {
  const b = meta.rev > 0 && !(lostHere() && meta.prog !== BLANK) ? shape : null;
  const l = local().rec.profile, c = r.bare && b ? b : r.rec.profile, o = { ...(mine ? l : c) }; // 欄が無いのは、変えたのではない
  if (b) { for (const k of Object.keys(o)) if (l[k] === b[k]) o[k] = c[k]; else if (c[k] === b[k]) o[k] = l[k]; return o; }
  o.hide = l.hide || c.hide;
  if (mine) { o.name ||= c.name; o.icon ||= c.icon; }
  return o;
}
const same = (a, b) => canon(a) === canon(b);
const wear = (p) => { if (!same(p, save.data.profile)) { save.data.profile = { ...p }; save.store(); } };
const dressed = (r) => ({ ...plain(r.rec), profile: blend(r, false) });

const lostHere = () => local().prog === BLANK && !meta.wiped; // 端末がまっさらで、ログイン中に自分で消したのでもない
const dirty = () => { const l = local(); return !!l && l.all !== meta.all && !(lostHere() && (meta.rev === 0 || meta.prog !== BLANK)); };
const stopped = () => note === 'newer' || note === 'broken' || meta.removing;
const active = () => enabled && meta.on && !!api && !!uid;

function base(doc, w) { meta.rev = doc.rev; meta.all = w.all; meta.prog = w.prog; origin = mark(w.rec); shape = w.rec.profile; stem = w.rec; meta.at = doc.at || meta.at; meta.sent = ''; if (w.prog === local().prog) meta.wiped = meta.mine = false; remote = null; keepMeta(); keepBase(w.rec); known.put(meta.uid, signs(w.rec)); }
// プレイ時間は、多いほうを残す。これから上げる文字（text）の時間もそろえる（そろえないと、クラウドの長いほうを、短い時間で上書きする）
const keepTime = (t) => { if (save.hold) return; save.raiseTime(t); save.keepTime(); try { text = JSON.stringify({ ...JSON.parse(text), time: save.data.time }); } catch { /* 読めない文字は、上げる前に止まる */ } };
// 前に合わせたあとで「記録をすべて消す」をした記録か（そのあとに遊んだ物も）。前に合わせた記録もまっさらなら、消したのではない。その記録と、ほかの記録の時間は合わせない（消した時間が戻る）
const anew = (w) => meta.rev > 0 && (w.prog === BLANK ? meta.prog !== BLANK : restarted(w.rec, origin));
const anewHere = () => meta.wiped || anew(local());
// 見つけた記録を、どうするか。'' ＝ もう片づいた（同じ、または、この端末の記録を上げればよい）、'take' ＝ クラウドを使う、'ask' ＝ 選んでもらう
function decide() {
  if (!remote || rewritten()) return ''; // 書きかわっていたら、読み直してから決める（due）
  const r = weigh(remote.data), l = local();
  const synced = meta.rev > 0;
  if (stray()) { if (r.prog !== l.prog) return who ? 'take' : 'ask'; if (who) return 'take'; claim(meta.uid); } // 別の人の物と分かっていれば聞かない（端末の物は控えへ）
  if (r.all === l.all) { base(remote, r); return ''; }
  if (synced && l.all === meta.all) return 'take'; // この端末は、前に上げたまま（設定も変えていない）
  if (r.prog !== BLANK && lostHere()) return 'take';
  // まっさらなクラウドに上げてよいのは、はじめて合わせるときだけ。合わせたあとでまっさらなら、別の端末で「記録をすべて消す」をしている（下で、受け取るか、聞く）
  if (r.prog === l.prog || (r.prog === (synced ? meta.prog : BLANK) && !cut())) {
    const p = blend(r, true);
    if (save.hold && !same(p, l.rec.profile)) return 'take'; // 記録しない回の間は、プロフィールを直せない。終わってから合わせる（それまで上げない）
    if (!anewHere()) keepTime(r.rec.time);
    base(remote, r); if (!save.hold) wear(p);
    return '';
  }
  if (synced && l.prog === meta.prog) return 'take';
  return 'ask';
}
function found(doc) {
  if (!doc) { remote = null; if (meta.rev > 0) lost(); else if (!foreign() && who !== meta.uid) claim(meta.uid); return; } // 別の人の物なら、due が片づける
  const r = typeof doc.data === 'string' && Number.isInteger(doc.rev) ? weigh(doc.data) : null;
  // 新しい版で保存された記録は、この版では知らない欄が落ちるので、読みも書きもしない（ページを読み直してもらう）
  if (newer(doc.v, VERSION)) { note = 'newer'; remote = null; return; }
  if (!r) { note = 'broken'; remote = null; return; }
  known.put(meta.uid, signs(r.rec));
  if (note === 'newer' || note === 'broken') note = '';
  if (stray()) { remote = doc; decide(); return; }
  if (doc.rev === meta.rev && !(r.prog !== BLANK && (lostHere() || cut()))) { remote = null; return; }
  // 書けていたのに、返事だけ届かなかったとき：中身が、最後に送った物と同じなら、自分の書いた物
  if (meta.sent && r.all === meta.sent) { base(doc, r); return; }
  rank.again(); // 別の端末が書いている：ランキングも、その端末の物に替わっているかもしれない（「もう消した」とも限らない）
  remote = doc;
  keepMeta();
  decide();
}
// クラウドの記録が、別の端末で消されていた：作り直さずに、ログアウトする
function lost() {
  rank.forget();
  stages.forget(); // ステージの印も外す。残しておくと、つぎのログインで「端末で消した」「別の人の物」と取りちがえる
  // 端末の記録は、消えたアカウントの物のまま（もう遊べない）。だれの物でもない形で残るのは、消した端末の1つだけ（remove）。
  // ここでも残すと、同じ記録を、端末ごとに別のアカウントへ入れられる
  become(meta.uid); meta.gone = true; keepMeta(); uid = ''; note = 'gone';
  if (bare()) { become(''); setWho(''); } // 失う物が無ければ、そのまま、だれの物でもない記録で始まる
  if (api) api.logout().catch(() => {});
}

function plan(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = 0; sync(); }, ms); }

// 見に行って、要れば上げる。look：かならず見に行く。1つずつ動かす
function sync(look = false) {
  if (!enabled || !meta.on) return Promise.resolve();
  if (running) { again = again || look || dirty(); return running; }
  running = (async () => {
    try {
      if (elsewhere() || !(await wake()) || stopped() && !look) return;
      if (meta.removing) return;
      // 前の返事が届いていない（sent が残っている）ときも、先に見に行く。書けていたのかどうかを、つぎを送る前に確かめるため
      // 端末の記録が、この人の続きと言えないとき（別のタブが書いた、など）も、聞く前に上げないように、見に行く
      if (look || !looked || meta.sent || (dirty() && (stray() || cut()))) { const doc = await limit(api.read(uid)); looked = Date.now(); if (!meta.on) return; found(doc); if (note === 'net' || note === 'denied' || note === 'other') note = ''; }
      if (!meta.on || stopped() || remote || foreign() || elsewhere() || !dirty()) return;
      // 前の保存から間もなければ、ルールに断られるので、そのぶん待つ（ふだんは GAP があるので待たない。「いま保存する」・タブを隠したとき・選んだ直後など）
      const rest = Math.min(api.gap, Math.max(wrote, meta.at) + api.gap - Date.now());
      if (rest > 0) { await new Promise((r) => { setTimeout(r, rest); }); if (!active() || stopped() || remote || elsewhere() || !dirty()) return; }
      if (stray() || cut()) { again = true; return; } // 待っている間に、別のタブが先に合わせた：もう一度見に行って、見くらべる
      const l = local(), data = JSON.stringify(l.rec);
      if (data.length > DATA_MAX) { note = 'big'; return; }
      meta.sent = l.all; keepMeta(); wrote = Date.now(); // 返事が届かなくても、書けていることがある
      const r = await limit(api.write(uid, { data, v: VERSION, dbg: l.rec.debugged === true, sum: outline(l.rec) }, meta.rev));
      wrote = Date.now();
      if (r.gone) { lost(); return; }
      if (r.doc) { found(r.doc); if (!remote && !stopped()) again = true; return; }
      note = ''; if (r.rev < meta.rev) { again = true; return; } // 返事を待つ間に、別のタブがもっと先まで合わせた
      base({ rev: r.rev, at: Date.now() }, l);
    } catch (e) {
      note = why(e);
      if (!['net', 'denied'].includes(note)) note = 'other';
      console.warn('クラウド保存:', (e && e.code) || e);
    }
  })().finally(() => {
    running = null;
    if (!meta.on) { again = false; return; }
    rank.push();
    if (['net', 'denied', 'other'].includes(note)) { again = false; plan(RETRY); return; }
    if (again || (!remote && !stopped() && !foreign() && !elsewhere() && note !== 'big' && dirty())) { again = false; plan(Math.max(WAIT, wrote + GAP - Date.now())); }
  });
  return running;
}
// アカウントID：はじめてログインしたときに、つぎの番号をもらう。もらえなければ、つぎに見に行くときに、もう一度
let naming = null;
function number() {
  if (meta.no || meta.removing) return Promise.resolve();
  naming ||= (async () => {
    try {
      if (!(await wake()) || !active()) return;
      const id = uid, no = await limit(api.member(id));
      if (active() && uid === id && Number.isInteger(no) && no > 0) { meta.no = no; keepMeta(); }
    } catch (e) { console.warn('アカウントID:', (e && e.code) || e); }
  })().finally(() => { naming = null; });
  return naming;
}
// 記録とステージを、どちらも見に行く
const both = async () => { if (enabled && meta.on) { await Promise.all([sync(true), stages.sync(true), number()]); rank.push(); } };
// SDK を読む（1回だけ。読めなければ、つぎに要るときに、もう一度）
function load() {
  if (api) return Promise.resolve(api);
  loading ||= limit((async () => { const a = await connect(); await a.ready(); return a; })()).then((a) => { api = a; return a; }).finally(() => { loading = null; });
  return loading;
}
// ログイン済みの印があるとき：SDK を読んで、前のログインが生きているかを見る
async function wake() {
  await load();
  uid = api.uid();
  if (uid && uid === meta.uid) return true;
  meta.on = false; uid = ''; note = 'expired';
  if (readMeta().uid === meta.uid) { keepMeta(); if (bare() && !meta.wiped) { become(''); setWho(''); } } else userStages.owner = ''; // 別のタブが、別の人でログインしていたら、その覚えを上書きしない
  return false;
}

// ---- 控え（選ばなかったほう・ログインで入れかわった記録。1つだけ。uid：だれの物か） ----
function readKeep() { try { const b = JSON.parse(localStorage.getItem(KEEP) || 'null'); return b && typeof b.text === 'string' && weigh(b.text) ? b : null; } catch { return null; } }
function writeKeep(from, t, uid) { try { localStorage.setItem(KEEP, JSON.stringify({ from, at: Date.now(), text: t, uid })); return true; } catch { return false; } }
const keepOf = (b) => (b.uid === undefined ? meta.uid || null : b.uid); // 持ち主の無い控えは、0.28.4 までの版が、最後にログインした人のときに置いた物。その人が分からなければ null（戻せない）
function retag(b, id) { try { localStorage.setItem(KEEP, JSON.stringify({ ...b, uid: id })); } catch { /* 置けなければ、前のまま */ } }
const freeKeep = (id) => { const b = readKeep(); if (b && keepOf(b) === id) retag(b, ''); };
// 端末の記録を置きかえる。端末に置けなければ、何も変えずに false（置けないまま番号だけ進めると、つぎの起動で、古い記録がクラウドを上書きする。だから、base より先に呼ぶ）
// 別のタブが書きかえたあとも、置きかえない（まだ上げていない分が消える。読み直してから、もう一度）
const put = (rec) => { if (rewritten() || !save.replace(plain(rec))) return false; meta.wiped = meta.mine = false; keepMeta(); return true; };
// いまの記録を控えに置いて、id の人の記録で置きかえる。どちらかでも置けなければ、控えも元のまま false
function swap(rec, id) {
  let old = null; try { old = localStorage.getItem(KEEP); } catch { /* 下の writeKeep も失敗する */ }
  const was = who;
  if (!writeKeep('local', text, was)) return false;
  who = id; // 先に替えておくと、置いたときの印が、はじめから正しい
  if (put(rec)) return true;
  setWho(was);
  try { if (old == null) localStorage.removeItem(KEEP); else localStorage.setItem(KEEP, old); } catch { /* 戻せなければ、いまの記録の控えが残る */ }
  return false;
}

// ---- 小窓のあと、記録をどうするか ----
// gate：人に確かめている間の覚え { id, doc, made, kind, say }。say：'lose' ＝ 端末の記録が失われる、'empty' ＝ ログインなのに、まだ記録が無い。端末の記録が別のアカウントの物なら、進むときにしまうので、聞かない。
//   このあいだ、meta.on は false のまま（どこも、上げない・受け取らない・番号をもらわない）
let gate = null, asking = 0, opened = 0, did = '';
// やめる：ログインを外す。小窓でできたばかりのアカウントなら、残さずに消す（記録の無い、名前とメールアドレスだけの登録が残らないように）
async function quit(made) {
  try { if (made) { await limit(api.removeUser()); return; } } catch (e) { console.warn('ログインを外す:', (e && e.code) || e); }
  await api.logout().catch(() => {});
}
// 端末の記録を、クラウドの記録（doc）か、まっさらな記録で置きかえる。前の記録は控えへ。端末に置けなければ、何も変えずに false
function trade(id, doc) {
  const old = meta, w = doc && weigh(doc.data);
  become(''); // 先に、前の人の番号を外す（途中で止まっても、前の人の続きとして上がらないように）
  const rec = w ? w.rec : cleanRecord(null);
  if (!(bare() ? put(rec) : swap(rec, id))) { meta = old; keepMeta(); readBase(); return false; }
  become(id); setWho(id);
  if (doc) base(doc, w);
  return true;
}
// ---- しまう・戻す（cloud-shelf.js） ----
const sentAll = (e) => { const l = weigh(e.text); return !!l && !e.meta.wiped && e.meta.rev > 0 && !!e.base && l.all === (weigh(e.base) || {}).all; }; // ぜんぶ上げてある（版が上がると要約が変わるので、覚えてある文字からくらべる）
// 端末の記録を、持ち主つきでしまい、まっさらの記録にする。端末に置けず、まだ上げていない分があるときは、何も変えずに false
function stow() {
  if (save.hold || !local()) return false;
  const before = meta.on ? meta.uid : '';
  if (rewritten()) reread();
  if (meta.on && meta.uid !== before) return true; // 別のタブで、別の人がログインしていた
  if (!who) { become(''); setWho(''); return true; }
  const id = who, same = meta.uid === id;
  if (!bare() || (same && meta.wiped)) {
    // 前に合わせた記録より古い（開いたままのタブが書き戻した）なら、合わせたほうをしまう
    let e = { uid: id, at: Date.now(), text: same && stem && !meta.wiped && behind(local().rec, stem) ? JSON.stringify(stem) : text, base: same && stem ? JSON.stringify(stem) : '', meta: { ...(same ? meta : blankMeta(id)), on: false } };
    const old = shelf.of(id), o = old && weigh(old.text); let kept = null; try { kept = localStorage.getItem(KEEP); } catch { /* 下の writeKeep も失敗する */ }
    const undo = () => { try { if (kept == null) localStorage.removeItem(KEEP); else localStorage.setItem(KEEP, kept); } catch { /* 戻せなければ、しまってあった分の控えが残る */ } return false; };
    if (o) { // 前にしまった分がある（古いタブが書き戻した、など）：続きのほうを残す。別々に進んでいて、まだ上げていない分は、控えへ
      const l = weigh(e.text).rec;
      if (behind(l, o.rec)) e = old; else { if (e.meta.rev < old.meta.rev) { e.meta = old.meta; e.base = old.base; } if (!old.sent && strange(l, o.rec) && !writeKeep('local', old.text, id)) return false; }
    }
    e.sent = sentAll(e);
    if (!shelf.put(e) && !e.sent) return undo();
    known.put(id, signs(weigh(e.text).rec));
    who = '';
    if (!put(cleanRecord(null))) { if (old) shelf.put(old); else shelf.drop(id); setWho(id); return undo(); }
  }
  become(''); setWho('');
  return true;
}
// しまってあった記録を、端末に戻す（いまの記録は、まっさらでなければ控えへ）。端末に置けなければ、何も変えずに false
function unstow(e) {
  const old = meta, was = who, rec = weigh(e.text).rec;
  become('');
  if (!bare()) { if (!swap(rec, e.uid)) { meta = old; keepMeta(); readBase(); return false; } } else { who = e.uid; if (!put(rec)) { setWho(was); meta = old; keepMeta(); readBase(); return false; } }
  meta = Object.assign(blankMeta(e.uid), e.meta, { uid: e.uid, on: false }); keepMeta(); setWho(e.uid);
  try { if (e.base) localStorage.setItem(BASE, JSON.stringify({ uid: e.uid, rev: meta.rev, text: e.base })); } catch { /* 要約だけで見くらべる */ }
  readBase(); shelf.drop(e.uid);
  return true;
}
// 端末にある物を読み直して、だれの記録かを決める（起動のとき・別のタブが書きかえていたとき）
function reread(loaded = false) {
  if (!loaded) save.load();
  const was = meta.on ? meta.uid : '';
  turn = turnNow(); try { noted = localStorage.getItem(META); } catch { noted = null; } meta = readMeta(); readBase(); if (!meta.on || meta.uid !== was) { remote = null; looked = 0; uid = ''; note = ''; }
  if (stem) known.put(meta.uid, signs(stem));
  userStages.owner = meta.on ? meta.uid : ''; text = JSON.stringify(save.data); seen = save.raw();
  const b = readKeep(); if (b && b.uid === undefined) retag(b, meta.uid || (shelf.all().length ? '?' : ''));
  settled(); who = whose(); if (meta.on && bare()) who = meta.uid; sign = `${meta.on}|${meta.uid}|${who}`; stamp();
  keepOwner.adopt((t, first) => { // 印の無い控え：はじめてなら、最後にログインした人の物。そのあとなら、古い版のタブが書いた物なので、いまの記録に似ているときだけ
    if (first) return who || meta.uid;
    try { const o = JSON.parse(t), r = cleanRecord(o.data || o); return near(signs(r), signs(local().rec)).kin ? who : '?'; } catch { return '?'; }
  });
  // ログインしていないのに、まっさらの記録に持ち主がいる：遊ぶ物は無いので、聞かずに片づける
  if (!meta.on && who && bare()) stow();
  // ログイン中なのに、この人のしまった分がある（古い版でログインした・途中で閉じられた）
  const e = meta.on && who === meta.uid && !save.hold && shelf.of(meta.uid), r = e && weigh(e.text);
  if (e && (sentAll(e) || !r || (!bare() && !strange(local().rec, r.rec)))) shelf.drop(e.uid);
  else if (e && (bare() || !strange(r.rec, local().rec)) && put(r.rec)) shelf.drop(e.uid);
  else if (e && writeKeep('local', e.text, e.uid)) shelf.drop(e.uid);
  // 進んでいるのに、前に合わせた記録が分からない（端末に置けなかった・古い版が番号だけ書いた）：番号を信じると、聞かずに上書きするので、はじめて合わせるときと同じに見くらべる（ちがえば、選んでもらう）
  if (who && who === meta.uid && !stem && meta.rev > 0 && !bare() && local().prog !== meta.prog) Object.assign(meta, { rev: 0, all: '', prog: '', sent: '' });
}

// 別のタブが、アカウントの状態を変えていたら、読み直す。読み直したら true。rec：記録だけが書きかわっているときも
const stale = () => look(true) || (enabled && (elsewhere() || rewritten())); // 別のタブが変えていたか（読み直せたら読み直す）。画面に見せた物が古いので、置きかえる前に見る
function look(rec = false) { if (save.hold || running || !(elsewhere() || (rec === true && rewritten()))) return false; reread(); stages.start(); return true; }

export const cloud = {
  get enabled() { return enabled; },
  // ログイン済みの印があるか
  get on() { return enabled && meta.on; },
  get ready() { return !!api; },
  get at() { return meta.at; },
  // アカウントID（6桁。登録した順の番号で、人に見せてよい物）。ログインしていない・まだ分からないときは、空
  get id() { return this.on && meta.no ? String(meta.no).padStart(6, '0') : ''; },
  get note() { return note; },
  get busy() { return !!running; },
  get removing() { return meta.removing; },
  // 端末の記録が、どこかのアカウントの物か
  get owned() { return enabled && !!who; },
  // 別のタブで、アカウントの状態（ログイン・持ち主）が変わっているか。変わっていたら、look() で読み直す（記録が替わるので、遊んでいない画面でだけ）
  get moved() { return elsewhere() && !save.hold; },
  look,
  // 端末の記録に持ち主がいるのに、ログインしていない（ログインが切れた・前の版でログアウトしていた・古いタブが書き戻した）。'' か、'login'（ログインすれば続きを遊べる）か 'gone'（アカウントが消されている）
  get locked() { return !enabled || meta.on || !who || bare() ? '' : meta.gone ? 'gone' : 'login'; },
  // ログイン中なのに、端末にあるのが、別のアカウントの記録（古いタブが書き戻した）。クラウドとつながれば、いまの人の記録に替わる（due が 'take'）
  get foreign() { return enabled && foreign(); },
  // いまの端末の記録では、遊び始められない（記録しない回は、別）。ホーム・main.js の go・アカウントの画面は、どれもこれを見る。条件を足すときは、ここへ
  get shut() { return !save.hold && (!!this.locked || this.moved || this.foreign); },
  // しまって、まっさらの記録で始める。端末に置けなければ、何も変えずに false
  fresh() { if (look() || !this.locked || !stow()) return false; note = ''; return true; },
  // この端末に、しまってある記録があるか（ログインすると戻る）
  get stowed() { return enabled && shelf.all().length > 0; },
  // 端末の記録が、まっさらか
  get blank() { return bare(); },
  // まだクラウドへ上げていない分があるか
  get waiting() { return this.on && (!!remote || dirty() || stages.waiting); },
  // 自作ステージの様子：{ kept（クラウドにある数）, mine（この人が端末に持っている数）, note }
  get stages() { return stages.info(); },
  // ランキング（画面は src/rank-scene.js）
  rank: {
    // 見られないか。だれでも見られる（cloud-rank.js の OPEN_TO_ALL）。ルールに断られたら、ログインした人だけ
    get closed() { return closed(); },
    // 自分が載るか：'' ＝ 載る、'out' ＝ ログインしていない、'hide' ＝ 載らないにしている、'debug' ＝ デバッグで書きかえた記録、'wait' ＝ まだ番号をもらっていない・記録を選ぶのを待っている
    get state() { return !cloud.on ? 'out' : save.data.profile.hide ? 'hide' : save.data.debugged ? 'debug' : !meta.no || remote ? 'wait' : ''; },
    // デバッグで書きかえた記録か（ログインしていなくても分かる）。記録を初期化すると外れる
    get barred() { return save.data.debugged === true && !cloud.shut; }, // ログインが切れている・別の人の記録が置いてある間は、先にそちらを片づける
    get note() { return rank.note; },
    // 画面を開いたとき：いまの記録を、待たずに送る。読めたら true
    async open() { if (closed()) return false; try { await load(); } catch { return false; } if (meta.on) { try { await wake(); } catch { return false; } if (closed()) return false; if (!looked || !meta.no) both(); else rank.push(true); } return true; },
    // 板（欄の名前は rank-score.js の fieldOf）。{ rows, mine }。読めなければ、失敗を投げる
    board: (field) => (closed() ? Promise.reject(new Error('ログインした人だけ')) : rank.board(field).catch((e) => { if (!meta.on && why(e) === 'denied') shut = true; throw e; })),
    // 載る・載らない。記録に入るので、どの端末でも同じになる。載らないにしたら、載せてあった物を、すぐに消す
    show(on) { save.data.profile.hide = !on; save.store(); rank.push(true); },
  },

  // 起動のとき（記録を読んだあと）に1度
  init() {
    if (!enabled) return;
    keepOwner.on = true; rank.start();
    save.onStore = (t) => { text = t; if (save.raw() === t) { seen = t; stamp(); } if (meta.on && !timer) plan(Math.max(WAIT, wrote + GAP - Date.now())); };
    reread(true); stages.start();
    if (wired || typeof window === 'undefined' || !window.addEventListener) return;
    wired = true;
    const flush = () => { if (enabled && meta.on && !remote && dirty()) { clearTimeout(timer); timer = 0; sync(); } if (enabled && meta.on) { stages.flush(); rank.push(true); } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', () => both());
  },
  // 題名の画面に来たとき：ログイン済みなら、クラウドを見に行く（待たない）
  visit() { if (this.on && Date.now() - looked > LOOK) both(); },
  // アカウントの画面を開いたとき：小窓をすぐ開けるように、SDK を先に読む。読めたら true
  async prepare() {
    if (!enabled) return false;
    try { await load(); } catch (e) { console.warn('クラウド保存:', (e && e.code) || e); return false; }
    if (meta.on) await both(); else if (api && !gate && api.uid() && !readMeta().on) await api.logout().catch(() => {}); // 確かめている途中で、ページが閉じられていた
    return true;
  },
  // 小窓を開いて、つなぐ。kind：'link' ＝ 連携、'login' ＝ ログイン。人が押した直後に、prepare が済んでから呼ぶ。
  // 返り値：'' ＝ できた（何をしたかは did）、'gate' ＝ 人に確かめる（gate を見せて、accept か refuse を呼ぶ）、'room' ＝ 端末に置けない、'newer'・'broken' ＝ クラウドの記録を読めない、ほかは why のわけ
  async login(kind) {
    if (!api) return 'net';
    if (gate) await this.refuse();
    if (running) await running;
    if (look(true) && meta.on) return 'moved';
    const no = asking += 1; let id, made;
    opened = no; did = '';
    try { ({ uid: id, made } = await api.login()); } catch (e) { const r = why(e); if (r === 'other') console.warn('ログイン:', (e && e.code) || e); return r; }
    const stop = async (r) => { if (opened === no) await quit(made); return r; }; // あとの小窓が動いていれば、そちらに任せる
    if (running) await running;
    if (no !== asking) return stop('closed'); // 画面を離れた
    if (look(true) && meta.on) return 'moved'; // 小窓を開いている間に、別のタブがログインした
    let doc; try { doc = await limit(api.read(id)); } catch (e) { console.warn('ログイン:', (e && e.code) || e); return stop(why(e) === 'net' ? 'net' : 'other'); }
    if (no !== asking) return stop('closed');
    if (doc && newer(doc.v, VERSION)) return stop('newer');
    const r = doc && typeof doc.data === 'string' && Number.isInteger(doc.rev) ? weigh(doc.data) : null, l = local();
    if (doc && !r) return stop('broken');
    made &&= !doc;
    // 端末の記録が、このアカウントの物（ログインが切れていた、など）：続きとして合わせる（どちらも進んでいれば、いつもの「どちらの記録を使う？」）
    if (who === id && (meta.wiped || !bare())) { if (meta.uid !== id || (!doc && meta.rev > 0)) become(id); did = 'resume'; await this._enter(id); return ''; }
    // other：端末の記録は、別のアカウントの物。進むときに、しまう（失われないので、確かめない）
    // back：この人の記録が、この端末にしまってある。ぜんぶ上げてあれば、クラウドの記録だけでよい
    const other = !!who && who !== id, none = bare() || other, e = shelf.of(id), cloudy = !!r && r.prog !== BLANK, back = e && weigh(e.text) && !(e.sent && cloudy) ? e : null;
    const full = cloudy || (!!back && weigh(back.text).prog !== BLANK);
    const say = none ? (full || back || kind === 'link' ? '' : 'empty') : full && (back || r.prog !== l.prog) ? 'lose' : full || kind === 'link' ? '' : 'empty';
    gate = { id, doc, made, kind, full, other, none, back, had: !!e && none, say };
    if (say) return 'gate';
    return (await this.accept()) ? '' : 'room';
  },
  // 確かめている事（画面に出す分）。local・cloud：2つのあらまし（クラウドに記録が無ければ null）。none：端末の記録がまっさら。barred：アカウントの記録が、デバッグで書きかえた物（ランキングに載らない）
  get gate() { return gate && { kind: gate.kind, say: gate.say, none: gate.none, barred: gate.full && weigh(gate.back ? gate.back.text : gate.doc.data).rec.debugged === true, local: outline(local().rec), cloud: gate.full ? outline(weigh(gate.back ? gate.back.text : gate.doc.data).rec) : null, at: gate.back ? gate.back.at : gate.doc ? gate.doc.at : 0 }; },
  // 何をしたか：'link' ＝ 端末の記録を連携した、'login' ＝ クラウドの記録にした、'joined' ＝ 連携を選んだが、連携ずみだったのでログインした、'start' ＝ はじめから、'resume' ＝ この端末の続きから、'back' ＝ この端末にしまってあった記録の続きから
  get did() { return did; },
  // 進む。端末に置けなければ、何も変えずにやめて false
  async accept() {
    const g = gate; gate = null;
    if (!g) return false;
    if (look(true)) { did = 'moved'; if (!meta.on) await quit(g.made); return false; } // 確かめている間に、別のタブが変えた：見せた物とちがうので、やめる
    const same = g.full && !g.back && !g.none && weigh(g.doc.data).prog === local().prog; // 中身の進みが同じ：失う物が無い。ふだんの合わせ方に任せる
    const was = g.other ? who : '';
    const done = !save.hold && (!g.other || stow()) && (g.back ? unstow(g.back) : !g.full || same || trade(g.id, g.doc));
    if (!done) { const e = was && !who && shelf.of(was); if (e) unstow(e); await quit(g.made); return false; }
    if (g.back) { if (!g.doc) { const { no } = meta; become(g.id); meta.no = no; keepMeta(); } } else { if (!g.full || same) become(g.id); shelf.drop(g.id); }
    rank.again();
    did = g.back || (g.had && g.full) ? 'back' : g.full ? (g.kind === 'link' ? 'joined' : 'login') : g.other ? 'start' : 'link';
    await this._enter(g.id);
    return true;
  },
  // やめる・画面を離れる：何も変えずに、ログインを外す
  async refuse() { const g = gate; gate = null; asking += 1; if (g) await quit(g.made); },
  async _enter(id) {
    if (who !== id) claim(id);
    uid = id; meta.on = true; meta.gone = false; note = ''; remote = null; keepMeta();
    await both();
  },
  // いま保存する（クラウドも見に行く）
  async saveNow() { clearTimeout(timer); timer = 0; if (running) await running; await both(); return note; },
  // ログアウト。上げていない分があれば、先に上げてみる。端末の記録は、持ち主つきでしまい、まっさらの記録にする
  // 返り値：{ ok（端末に置けなければ false で、ログアウトしない）, left（ランキングに載せない記録なのに、まだ消せていない。圏外など。つぎにログインしたときに消える）, kept（まだ上げていない分を、この端末にしまった）}
  async logout() {
    if (running) await running;
    const was = meta.uid; if (look(true) && !(meta.on && meta.uid === was)) return { ok: false, moved: true, left: false, kept: false };
    const odd = () => stray() && !who; // 端末にあるのが、だれの物か分からない記録
    if (meta.on && (odd() || (!remote && dirty()))) await sync(odd());
    if (running) await running;
    if (odd() && near(signs(local().rec), known.of(meta.uid)).kin) setWho(meta.uid); // この人のクラウドにある物と似ている：だれの物でもない形で残すと、別のアカウントに入れられるので、しまう
    await stages.flush(); stages.stop(); await rank.settle();
    if (naming) await naming;
    let left = false;
    if (meta.on && meta.no && !meta.removing && local() && (local().rec.profile.hide || local().rec.debugged) && !rank.gone(meta.no)) { try { left = !(await wake()) || !(await rank.clear()); } catch { left = true; } }
    clearTimeout(timer); timer = 0;
    if (!meta.on) return { ok: true, left, kept: !!who }; // 上げに行ったら、もう切れていた・消されていた
    const id = meta.uid;
    if (!stow()) { stages.start(); if (dirty()) plan(RETRY); return { ok: false, left: false, kept: false }; }
    if (meta.on) { stages.start(); return { ok: false, moved: true, left: false, kept: false }; } // 別のタブで、別の人がログインしていた
    remote = null; note = ''; uid = '';
    if (api) await api.logout().catch(() => {});
    const e = shelf.of(id);
    return { ok: true, left, kept: !!e && !e.sent };
  },
  // 連携を切る（アカウントとクラウドの記録を消す）。端末の記録は、この端末にだけ、だれの物でもない形で残る。返り値：'' ＝ 消えた、'again' ＝ 先に reauth が要る（まだ何も消していない）
  async remove() {
    if (running) await running;
    const was = meta.uid; if (look(true) && !(meta.on && meta.uid === was)) return 'moved';
    await stages.stop(); await rank.settle();
    if (naming) await naming;
    try {
      if (!(await wake())) return 'expired';
      if (!(await limit(api.fresh()))) return 'again';
      const first = !meta.removing;
      meta.removing = true; remote = null; keepMeta();
      clearTimeout(timer); timer = 0;
      // ルールに断られたときは、束ごと断られていて、何も消えていない。「消している途中」のままにすると保存が止まるので、印を戻す（前の回で消えているかもしれないときは、戻さない）
      await limit(api.erase(uid)).catch((e) => { if (first && why(e) === 'denied') { meta.removing = false; keepMeta(); } throw e; });
      await limit(api.removeUser());
    } catch (e) { console.warn('アカウントを消す:', (e && e.code) || e); return why(e); }
    rank.forget(); stages.forget(); keepOwner.free(meta.uid); freeKeep(meta.uid); keepOwner.move(meta.uid, ''); shelf.drop(meta.uid); known.drop(meta.uid); if (who === meta.uid) setWho(''); become(''); uid = ''; note = '';
    try { localStorage.removeItem(BASE); } catch { /* 番号が合わないので、残っていても使われない */ }
    return '';
  },
  // 本人の確かめ（もう一度ログイン）。人が押した直後に呼ぶ
  async reauth() { try { await api.reauth(); return ''; } catch (e) { return why(e); } },

  // ---- 別の端末で進んだ記録 ----
  // 題名・アカウントの画面で見る。'' ＝ 何もない、'take' ＝ クラウドの続きを使う、'ask' ＝ 選んでもらう
  due() {
    if (!this.on || save.hold || elsewhere()) return '';
    if ((remote || foreign()) && rewritten()) { look(true); if (!this.on || rewritten()) return ''; }
    if (!remote) return looked && meta.rev === 0 && foreign() ? 'take' : ''; // クラウドはまだ空で、端末にあるのは別の人の記録
    const d = decide();
    if (!d && dirty() && !timer) plan(0);
    return d;
  },
  // 選ぶ画面に出す、2つのあらまし
  sides() { return remote ? { local: outline(local().rec), cloud: outline(weigh(remote.data).rec), at: remote.at } : null; },
  // クラウドの記録を、この端末で使う（端末がまっさらか、前に上げたままのとき）。端末に置けなければ、何も変えずに false
  take() {
    if (this.due() !== 'take') return false;
    if (!remote) return swap(cleanRecord(null), meta.uid);
    const doc = remote, r = weigh(doc.data), other = stray(), time = save.data.time, both = !other && !anew(r);
    if (!(other ? swap(r.rec, meta.uid) : put(dressed(r)))) return false; // 別の人の記録が置いてあった：混ぜずに、控えへ
    base(doc, r); rank.again();
    if (both) keepTime(time);
    return true;
  },
  // 選んだほうを使い、選ばなかったほうを控えに残す。端末に置けなければ、何も変えずに false
  pick(side) {
    if (this.due() !== 'ask') return false;
    const doc = remote, r = weigh(doc.data), other = stray(), time = save.data.time, both = !other && !anew(r) && !anewHere(); // both：どちらでも、記録を消していない（プレイ時間は、多いほうを残す）
    if (side === 'cloud') { if (!swap(other ? r.rec : dressed(r), meta.uid)) return false; base(doc, r); rank.again(); if (both) keepTime(time); return true; }
    if (!writeKeep('cloud', doc.data, meta.uid)) return false;
    if (other) claim(meta.uid);
    const p = blend(r, true);
    if (both) keepTime(r.rec.time);
    base(doc, r); rank.again(); wear(p); meta.mine = local().prog !== r.prog; keepMeta(); plan(0);
    return true;
  },
  // 控え：{ from: 'local' | 'cloud', at, sum } か null。ログイン中は、この人の物だけ。ログインしていなければ、だれの物でもない物だけ
  keep() { const b = enabled ? readKeep() : null; return b && (meta.on || !who) && keepOf(b) === (meta.on ? meta.uid : '') ? { from: b.from, at: b.at, sum: outline(weigh(b.text).rec) } : null; },
  // 控えと、いまの記録を入れかえる（もう一度やると、元へ戻る）
  restore() {
    if (stale()) return false;
    const b = readKeep();
    if (!b || save.hold || !this.keep()) return false;
    const to = keepOf(b), rec = plain(weigh(b.text).rec);
    if (to === who) rec.profile.hide ||= save.data.profile.hide;
    const none = bare();
    if (!swap(rec, to)) return false;
    if (none && !meta.on) try { localStorage.removeItem(KEEP); } catch { /* まっさらの控えが残るだけ */ }
    this._chose();
    return true;
  },
  // 人が選んだ記録を、端末に置いたあと：ログイン中なら、もとの記録の続きでなくても、聞かずに上げる
  _chose() { if (meta.on) { if (bare()) this.wiped(); else { meta.mine = true; keepMeta(); plan(0); } } },
  // 記録を消して、はじめから（布教所・アカウントの画面）。確かめている間に、別のタブが記録やログインの状態を変えていたら、見せた物とちがうので、何もしない。
  // 返り値：'' ＝ できた、'moved' ＝ 別のタブが変えていた、'room' ＝ 端末に置けない（どちらも、何も変えていない）
  erase() { if (enabled && stale()) return 'moved'; if (!save.reset()) return 'room'; this.wiped(); return ''; },
  // クラウドを通らない控え（デバッグ前など）へ戻す。go：戻す（置けなければ false）。返り値は erase と同じ
  revert(go) { if (enabled && stale()) return 'moved'; if (!go()) return 'room'; if (enabled) this._chose(); return ''; },
  // 布教所の「記録をすべて消す」のあとに呼ぶ：クラウドの記録も消す（まっさらな記録で置きかえる）。
  // 選ぶのを待っていた記録は、もう画面で知らせてあるので、一緒に消える。まだ見つけていない別の端末の進みは、消さずに、選んでもらう
  // ログインしていなければ、クラウドはそのまま。端末の記録は、だれの物でもなくなる
  wiped() {
    if (!enabled) return;
    if (!meta.on) { if (who) { become(''); setWho(''); } return; }
    if (who !== meta.uid) setWho(meta.uid);
    if (remote) base(remote, weigh(remote.data));
    meta.wiped = true; keepMeta(); plan(0);
  },
  outline: () => outline(local().rec),

  // 点検・画面の確かめ用：雲の口を差し替える（tools/cloud.test.mjs・tools/cloud-fake.js）。null で、設定どおりに戻す。config に {} を渡すと、設定が空のときの動きになる
  _use(fake, config = FIREBASE) {
    clearTimeout(timer);
    enabled = fake ? true : configured(config);
    connect = async () => (fake ? fake() : (await import('./cloud-firebase.js')).connect(config));
    api = null; loading = null; uid = ''; remote = null; note = ''; running = null; naming = null; again = false; timer = 0; turn = null; sign = ''; noted = null; looked = 0; wrote = 0; shut = false; gate = null; asking = 0; opened = 0; did = ''; who = ''; keepOwner.on = false; keepOwner.who = ''; save.onStore = null; stages.stop(); rank.stop(); rank.clearBoards(); userStages.owner = ''; userStages.onChange = null; userStages.onDrop = null;
    this.init();
  },
};
