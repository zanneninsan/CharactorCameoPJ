// クラウド保存（アカウント）。2026-12-25 追加。README「アカウントとクラウド保存」。
//
// ここが、雲の口の1か所。ほかのファイルには、cloud.… の呼び出しだけを置く。画面は account-scene.js、Firebase の呼び方は cloud-firebase.js。
// 決まり：
//   ・設定（cloud-config.js）が空なら、enabled が false。行も出さず、通信も、記録の見張りもしない
//   ・SDK を読むのは、アカウントの画面を開いたとき（prepare）と、ログイン済みの印があるとき（boot）だけ。読めなくても、ゲームは止めない
//   ・勝手に上書き・合成しない。両方に進んだ記録があれば、題名の画面かアカウントの画面で、人に選んでもらう
//   ・記録しない回（デバッグ）の間は save.store が何もしないので、ここへも来ない。雲へ上げるのは、store が知らせてきた文字だけ
//     （save.data をじかに読まない。記録しない回の途中の値が混じるため）
//
// 番号（rev）：クラウドの記録は、書くたびに1つ増える。端末は「自分の記録のもとになった番号と中身」（base）を覚えておき、
//   クラウドの番号が base と違えば、別の端末で進んでいる、と分かる。
import { save, cleanRecord, whole } from './save.js';
import { VERSION } from './version.js';
import { FIREBASE, configured } from './cloud-config.js';
import { canon, hash } from './cloud-hash.js';
import { createStageSync } from './cloud-stages.js';
import { createRankSync, OPEN_TO_ALL } from './cloud-rank.js';
import { userStages } from './userlevels.js';

const META = 'zanact.cloud.v1', KEEP = 'zanact.cloud.backup';
export const DATA_MAX = 200000;  // 上げる記録の文字の数の上限（firestore.rules と合わせる）
const WAIT = 4000, GAP = 15000;  // 変わってから上げるまでの間と、上げる間の下限（ミリ秒）
const RETRY = 60000, LOOK = 60000; // つながらなかったあとの間と、題名でクラウドを見に行く間の下限
const TIMEOUT = 20000;

// ---- 記録の見くらべ ----
const plain = (rec) => JSON.parse(JSON.stringify(rec));
// 進みだけを取り出す。lv〜ending は、いま選んでいるキャラの窓の写し（中身は grow と by にある）なので外す。使うキャラ・難しさ・色・ガチャの出し方・プロフィール（名前・アイコン）と、見た印（博士・変身など）・引きつぎ先を替えた順（heirs）は、遊び方の設定なので外す
function progress(rec) {
  const { char, diff, colors, lv, exp, skills, coins, cleared, best, ending, told, prologue, heirs, doctor, entry, profile, ...d } = plain(rec);
  void [char, diff, colors, lv, exp, skills, coins, cleared, best, ending, told, prologue, heirs, doctor, entry, profile];
  d.gacha = { tickets: d.gacha.tickets, got: d.gacha.got };
  for (const id of Object.keys(d.grow)) {
    const g = d.grow[id];
    for (const k of Object.keys(g.skills)) if (!g.skills[k]) delete g.skills[k];
    if (g.lv <= 1 && !g.exp && !Object.keys(g.skills).length) delete d.grow[id];
  }
  for (const [id, r] of Object.entries(d.by)) if (!r.coins && !r.ending && !Object.keys(r.cleared).length && !Object.keys(r.best).length) delete d.by[id];
  return canon(d);
}
const BLANK = hash(progress(cleanRecord(null)));
const sizes = new Map(); // 同じ文字を、何度も調べない（いちばん新しい数件だけ）
// 記録の文字 → { rec, all（中身ぜんぶの要約）, prog（進みの要約） }。読めない文字なら null
function weigh(text) {
  if (sizes.has(text)) return sizes.get(text);
  let r = null;
  try {
    const src = JSON.parse(text);
    if (src && typeof src === 'object' && !Array.isArray(src)) { const rec = cleanRecord(src); r = { rec, all: hash(canon(plain(rec))), prog: hash(progress(rec)) }; }
  } catch { /* 読めない */ }
  if (sizes.size > 6) sizes.delete(sizes.keys().next().value);
  sizes.set(text, r);
  return r;
}
// あらまし：選ぶ画面に出す物。クラウドにも置く。終えた話は「だれか1人でも」、金貨は全員の合計、レベルはいちばん高いキャラ
export function outline(rec) {
  const n = (o) => Object.keys(o || {}).length, all = whole(rec);
  return {
    stages: Object.keys(all.cleared).filter((k) => /^s\d+$/.test(k)).length,
    lv: Math.max(1, ...Object.values(rec.grow).map((g) => g.lv)),
    coins: Math.min(1000000000, all.coins), // 上限は firestore.rules と合わせる
    seals: Object.values(rec.seals).reduce((a, v) => a + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0),
    medals: n(rec.medals),
    prizes: n(rec.gacha.got),
  };
}
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

// ---- 端末に覚えておく物 ----
// on：ログイン済みの印。uid：だれの記録か。rev・all・prog：もとになったクラウドの番号と中身。sent：最後に送ろうとした中身。
// no：アカウントID（登録した順の番号。まだ分からなければ 0）。at：最後に保存した時刻。removing：アカウントを消している途中。wiped：ログイン中に、自分で「記録をすべて消す」を選んだ
//   （印が無いのに端末がまっさらなら、消したつもりは無い＝クラウドの続きを使う。印があれば、クラウドも消す）
const blankMeta = (uid = '') => ({ on: false, uid, rev: 0, all: '', prog: '', sent: '', at: 0, no: 0, removing: false, wiped: false });
function readMeta() {
  const m = blankMeta();
  try {
    const r = JSON.parse(localStorage.getItem(META) || 'null');
    if (r && typeof r === 'object') for (const k of Object.keys(m)) if (typeof r[k] === typeof m[k]) m[k] = r[k];
  } catch { /* 読めなければ、ログインしていない扱い */ }
  return m;
}
const keepMeta = () => { userStages.owner = enabled && meta.on ? meta.uid : ''; try { localStorage.setItem(META, JSON.stringify(meta)); } catch { /* 覚えられなくても、この回のうちは動く */ } };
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
// 自作ステージ（記録とは別の文書。src/cloud-stages.js）。記録が「どちらを使うか」を待っている間も、ステージはそのまま合わせる
const stages = createStageSync({ wake: async () => enabled && meta.on && wake(), limit, why, newer, link: () => (active() && !meta.removing ? { api, uid } : null), gone: () => lost() });
// ランキング（src/cloud-rank.js）。載せるのは、保存した記録（text）から数えた値だけ
const rank = createRankSync({ limit, why,
  link: () => (active() && !meta.removing && local() ? { api, no: meta.no, rec: local().rec, ready: looked > 0 && !remote && !stopped() } : null),
  open: () => (closed() ? Promise.reject(new Error('ログインした人だけ')) : load()) });
// ランキングを見られないか（設定が空・ログインしていない）
const closed = () => !enabled || !(OPEN_TO_ALL || meta.on);
// 端末の記録のほうを使うとき：クラウドの側で「ランキングに載らない」にしてあれば、引きつぐ（選び方のせいで、知らないうちに、また載らないように）
function stayHidden(r) { if (r.rec.profile.hide && !save.hold && !save.data.profile.hide) { save.data.profile.hide = true; save.store(); } }

// クラウドの記録に入れかえるとき：この端末で「載らない」にして、まだ上げていなければ、残す（端末が前に上げたままなら、クラウドの側の選び直しに合わせる）
function keepHidden(rec) { const l = local(), r = plain(rec); if (l && l.rec.profile.hide && l.all !== meta.all) r.profile.hide = true; return r; }

const lostHere = () => local().prog === BLANK && !meta.wiped; // 端末がまっさらで、ログイン中に自分で消したのでもない
const dirty = () => { const l = local(); return !!l && l.all !== meta.all && !(lostHere() && (meta.rev === 0 || meta.prog !== BLANK)); };
const stopped = () => note === 'newer' || note === 'broken' || meta.removing;
const active = () => enabled && meta.on && !!api && !!uid;

function base(doc, w) { meta.rev = doc.rev; meta.all = w.all; meta.prog = w.prog; meta.at = doc.at || meta.at; meta.sent = ''; if (w.prog === local().prog) meta.wiped = false; remote = null; keepMeta(); }
// 見つけた記録を、どうするか。'' ＝ もう片づいた（同じ、または、この端末の記録を上げればよい）、'take' ＝ クラウドを使う、'ask' ＝ 選んでもらう
function decide() {
  if (!remote) return '';
  const r = weigh(remote.data), l = local();
  const synced = meta.rev > 0;
  if (r.all === l.all) { base(remote, r); return ''; }
  if (synced && l.all === meta.all) return 'take'; // この端末は、前に上げたまま（設定も変えていない）
  if (r.prog !== BLANK && lostHere()) return 'take';
  // まっさらなクラウドに上げてよいのは、はじめて合わせるときだけ。合わせたあとでまっさらなら、別の端末で「記録をすべて消す」をしている（下で、受け取るか、聞く）
  if (r.prog === l.prog || r.prog === (synced ? meta.prog : BLANK)) { base(remote, r); stayHidden(r); return ''; }
  if (synced && l.prog === meta.prog) return 'take';
  return 'ask';
}
function found(doc) {
  if (!doc) { remote = null; if (meta.rev > 0) lost(); return; }
  const r = typeof doc.data === 'string' && Number.isInteger(doc.rev) ? weigh(doc.data) : null;
  // 新しい版で保存された記録は、この版では知らない欄が落ちるので、読みも書きもしない（ページを読み直してもらう）
  if (newer(doc.v, VERSION)) { note = 'newer'; remote = null; return; }
  if (!r) { note = 'broken'; remote = null; return; }
  if (note === 'newer' || note === 'broken') note = '';
  if (doc.rev === meta.rev && !(r.prog !== BLANK && lostHere())) { remote = null; return; }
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
  Object.assign(meta, blankMeta(meta.uid)); keepMeta(); uid = ''; note = 'gone';
  if (api) api.logout().catch(() => {});
}

function plan(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = 0; sync(); }, ms); }

// 見に行って、要れば上げる。look：かならず見に行く。1つずつ動かす
function sync(look = false) {
  if (!enabled || !meta.on) return Promise.resolve();
  if (running) { again = again || look || dirty(); return running; }
  running = (async () => {
    try {
      if (!(await wake()) || stopped() && !look) return;
      if (meta.removing) return;
      // 前の返事が届いていない（sent が残っている）ときも、先に見に行く。書けていたのかどうかを、つぎを送る前に確かめるため
      if (look || !looked || meta.sent) { const doc = await limit(api.read(uid)); looked = Date.now(); if (!meta.on) return; found(doc); if (note === 'net' || note === 'denied' || note === 'other') note = ''; }
      if (!meta.on || stopped() || remote || !dirty()) return;
      // 前の保存から間もなければ、ルールに断られるので、そのぶん待つ（ふだんは GAP があるので待たない。「いま保存する」・タブを隠したとき・選んだ直後など）
      const rest = Math.min(api.gap, Math.max(wrote, meta.at) + api.gap - Date.now());
      if (rest > 0) { await new Promise((r) => { setTimeout(r, rest); }); if (!active() || stopped() || remote || !dirty()) return; }
      const l = local(), data = JSON.stringify(l.rec);
      if (data.length > DATA_MAX) { note = 'big'; return; }
      meta.sent = l.all; keepMeta(); wrote = Date.now(); // 返事が届かなくても、書けていることがある
      const r = await limit(api.write(uid, { data, v: VERSION, dbg: l.rec.debugged === true, sum: outline(l.rec) }, meta.rev));
      wrote = Date.now();
      if (r.gone) { lost(); return; }
      if (r.doc) { found(r.doc); if (!remote && !stopped()) again = true; return; }
      base({ rev: r.rev, at: Date.now() }, l); note = '';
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
    if (again || (!remote && !stopped() && note !== 'big' && dirty())) { again = false; plan(Math.max(WAIT, wrote + GAP - Date.now())); }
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
  meta.on = false; uid = ''; note = 'expired'; keepMeta();
  return false;
}

// ---- 控え（選ばなかったほうの記録。1つだけ） ----
function readKeep() { try { const b = JSON.parse(localStorage.getItem(KEEP) || 'null'); return b && typeof b.text === 'string' && weigh(b.text) ? b : null; } catch { return null; } }
function writeKeep(from, t) { try { localStorage.setItem(KEEP, JSON.stringify({ from, at: Date.now(), text: t })); return true; } catch { return false; } }
const put = (rec) => { meta.wiped = false; keepMeta(); save.data = plain(rec); save.store(); };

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
  // まだクラウドへ上げていない分があるか
  get waiting() { return this.on && (!!remote || dirty() || stages.waiting); },
  // 自作ステージの様子：{ kept（クラウドにある数）, mine（この人が端末に持っている数）, note }
  get stages() { return stages.info(); },
  // ランキング（画面は src/rank-scene.js）
  rank: {
    // 見られないか。見られるのは、ログインした人だけ（cloud-rank.js の OPEN_TO_ALL）
    get closed() { return closed(); },
    // 自分が載るか：'' ＝ 載る、'out' ＝ ログインしていない、'hide' ＝ 載らないにしている、'debug' ＝ デバッグで書きかえた記録、'wait' ＝ まだ番号をもらっていない・記録を選ぶのを待っている
    get state() { return !cloud.on ? 'out' : save.data.profile.hide ? 'hide' : save.data.debugged ? 'debug' : !meta.no || remote ? 'wait' : ''; },
    get note() { return rank.note; },
    // 画面を開いたとき：いまの記録を、待たずに送る。読めたら true
    async open() { if (closed()) return false; try { await load(); } catch { return false; } if (meta.on) { try { await wake(); } catch { return false; } if (closed()) return false; if (!looked || !meta.no) both(); else rank.push(true); } return true; },
    // 板（欄の名前は rank-score.js の fieldOf）。{ rows, mine }。読めなければ、失敗を投げる
    board: (field) => (closed() ? Promise.reject(new Error('ログインした人だけ')) : rank.board(field)), // 覚えてある板も、ログアウトしたら出さない
    // 載る・載らない。記録に入るので、どの端末でも同じになる。載らないにしたら、載せてあった物を、すぐに消す
    show(on) { save.data.profile.hide = !on; save.store(); rank.push(true); },
  },

  // 起動のとき（記録を読んだあと）に1度
  init() {
    if (!enabled) return;
    meta = readMeta(); rank.start(); userStages.owner = meta.on ? meta.uid : ''; text = JSON.stringify(save.data);
    stages.start();
    save.onStore = (t) => { text = t; if (meta.on && !timer) plan(Math.max(WAIT, wrote + GAP - Date.now())); };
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
    if (meta.on) await both();
    return true;
  },
  // Google でログイン。人が押した直後に、prepare が済んでから呼ぶ。返り値：'' ＝ できた、ほかは why のわけ
  async login() {
    if (!api) return 'net';
    let id;
    try { id = await api.login(); } catch (e) { const r = why(e); if (r === 'other') console.warn('ログイン:', (e && e.code) || e); return r; }
    if (running) await running;
    if (meta.uid !== id) meta = blankMeta(id);
    uid = id; meta.on = true; note = ''; remote = null; keepMeta();
    await both();
    return '';
  },
  // いま保存する（クラウドも見に行く）
  async saveNow() { clearTimeout(timer); timer = 0; if (running) await running; await both(); return note; },
  // ログアウト。上げていない分があれば、先に上げてみる。端末の記録は、そのまま残す
  // 返り値：ランキングに載せない記録なのに、まだ消せていないか（圏外など。つぎにログインしたときに消える）
  async logout() {
    if (active() && !remote && dirty()) await sync();
    if (running) await running;
    await stages.flush(); stages.stop(); await rank.settle();
    if (naming) await naming;
    let left = false;
    if (meta.on && meta.no && !meta.removing && local() && (local().rec.profile.hide || local().rec.debugged) && !rank.gone(meta.no)) { try { left = !(await wake()) || !(await rank.clear()); } catch { left = true; } }
    clearTimeout(timer); timer = 0;
    meta.on = false; remote = null; note = ''; uid = ''; keepMeta();
    if (api) await api.logout().catch(() => {});
    return left;
  },
  // アカウントとクラウドの記録を消す。端末の記録は残す。返り値：'' ＝ 消えた、'again' ＝ 先に reauth が要る（まだ何も消していない）
  async remove() {
    if (running) await running;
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
    rank.forget(); stages.forget(); meta = blankMeta(); uid = ''; note = ''; keepMeta();
    return '';
  },
  // 本人の確かめ（もう一度ログイン）。人が押した直後に呼ぶ
  async reauth() { try { await api.reauth(); return ''; } catch (e) { return why(e); } },

  // ---- 別の端末で進んだ記録 ----
  // 題名・アカウントの画面で見る。'' ＝ 何もない、'take' ＝ クラウドの続きを使う、'ask' ＝ 選んでもらう
  due() {
    if (!this.on || !remote || save.hold) return '';
    const d = decide();
    if (!d && dirty() && !timer) plan(0);
    return d;
  },
  // 選ぶ画面に出す、2つのあらまし
  sides() { return remote ? { local: outline(local().rec), cloud: outline(weigh(remote.data).rec), at: remote.at } : null; },
  // クラウドの記録を、この端末で使う（端末がまっさらか、前に上げたままのとき）
  take() {
    if (this.due() !== 'take') return false;
    const doc = remote, r = weigh(doc.data);
    const rec = keepHidden(r.rec);
    base(doc, r); put(rec); rank.again();
    return true;
  },
  // 選んだほうを使い、選ばなかったほうを控えに残す。控えを置けなければ、何も変えずに false
  pick(side) {
    if (this.due() !== 'ask') return false;
    const doc = remote, r = weigh(doc.data);
    rank.again();
    if (side === 'cloud') { if (!writeKeep('local', text)) return false; const rec = keepHidden(r.rec); base(doc, r); put(rec); return true; }
    if (!writeKeep('cloud', doc.data)) return false;
    base(doc, r); stayHidden(r); plan(0);
    return true;
  },
  // 控え：{ from: 'local' | 'cloud', at, sum } か null
  keep() { const b = enabled ? readKeep() : null; return b ? { from: b.from, at: b.at, sum: outline(weigh(b.text).rec) } : null; },
  // 控えと、いまの記録を入れかえる（もう一度やると、元へ戻る）
  restore() {
    const b = readKeep();
    if (!b || save.hold || !writeKeep('local', text)) return false;
    const rec = plain(weigh(b.text).rec); rec.profile.hide ||= save.data.profile.hide;
    put(rec);
    if (local().prog === BLANK) this.wiped();
    return true;
  },
  // 布教所の「記録をすべて消す」のあとに呼ぶ：クラウドの記録も消す（まっさらな記録で置きかえる）。
  // 選ぶのを待っていた記録は、もう画面で知らせてあるので、一緒に消える。まだ見つけていない別の端末の進みは、消さずに、選んでもらう
  wiped() {
    if (!this.on) return;
    if (remote) base(remote, weigh(remote.data));
    meta.wiped = true; keepMeta(); plan(0);
  },
  outline: () => outline(local().rec),

  // 点検・画面の確かめ用：雲の口を差し替える（tools/cloud.test.mjs・tools/cloud-fake.js）。null で、設定どおりに戻す。config に {} を渡すと、設定が空のときの動きになる
  _use(fake, config = FIREBASE) {
    clearTimeout(timer);
    enabled = fake ? true : configured(config);
    connect = async () => (fake ? fake() : (await import('./cloud-firebase.js')).connect(config));
    api = null; loading = null; uid = ''; remote = null; note = ''; running = null; naming = null; again = false; timer = 0; looked = 0; wrote = 0; save.onStore = null; stages.stop(); rank.stop(); rank.clearBoards(); userStages.owner = ''; userStages.onChange = null; userStages.onDrop = null;
    this.init();
  },
};
