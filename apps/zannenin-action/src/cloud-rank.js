// ランキングの、クラウドとのやりとり。cloud.js だけが使う（画面は cloud.rank を呼ぶ）。2026-12-27 追加。README「ランキング」。
//
// 決まり：
//   ・載せるのは、ログインしていて、「載らない」にしていなくて、デバッグで書きかえていない記録だけ。どれかに当たれば、載せてあった物を消す
//   ・送るのは、値が変わったときだけ。前に送ってから3分以上あける（ランキングを開いたとき・タブを隠したときは、ルールの間だけ。消すのは、待たない）
//   ・「どちらの記録を使うか」が決まるまでは、送らない（消すのは、待たない）
//   ・見るのは、だれでも（OPEN_TO_ALL）。載るのは、ログインした人だけ。ログインしていない人の分は、読むだけで、何も送らない
//   ・読むのは、画面を開いたときだけ。1つの板は5分おぼえておき、その間は読み直さない（無料枠の読みとりを守るため）
//   ・ほかの人の行は、だれが何を書いたか分からない物として扱う（形を確かめ、名前とアイコンは、出すときに決まりを通す）
import { canon, hash } from './cloud-hash.js';
import { VERSION } from './version.js';
import { cleanName } from './profile.js';
import { iconOf } from './icons.js';
import { scoreOf, scoreIn, placed } from './rank-score.js';

const KEY = 'zanact.cloud.rank';    // { no, sent, at, was }：だれの分を、何を送ったか（中身の要約。消したら 'none'）、いつ、送った中身（JSON の文字。消した・分からなければ空）
export const TOP = 30;              // 1つの板で読む人数
export const COUNT_MAX = 100;       // 自分より上の人を数える上限（ルールの、1回に読める数の上限と合わせる）。数える問い合わせも、一覧と同じルールで見られるので、TOP までは下げられない
// だれでも（ログインしていない人にも）見せるか（2026-12-27 ユーザー指定）。firebase/firestore.rules の ranks の allow list と、いっしょに変える（広げるときはルールが先）。
// ルールがまだ古い・急いで戻したときは、断られるので、画面は「ログインすると見られる」になる（cloud.js の shut）
export const OPEN_TO_ALL = true;
const GAP = 180000, FRESH = 300000; // 送る間の下限／板をおぼえておく時間（ミリ秒）
const RETRY = 60000, REFUSED = 600000;

const blank = () => ({ no: 0, sent: '', at: 0, was: '' });
function readState() {
  const s = blank();
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (r && typeof r === 'object') for (const k of Object.keys(s)) if (typeof r[k] === typeof s[k]) s[k] = r[k]; } catch { /* はじめから */ }
  return s;
}

// link()：{ api, no, rec, ready } か null。rec：保存した記録、ready：記録が決まっているか（見に行ったあとで、選ぶのを待っていない）
// open()：読む口（SDK を読む）。見られない人なら、失敗を投げる
export function createRankSync({ link, open, limit, why }) {
  let st = blank(), timer = 0, running = null, note = '', boards = new Map();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* 覚えられなければ、もう一度送るだけ */ } };
  const bodyOf = (rec) => (rec.profile.hide || rec.debugged ? null : { name: cleanName(rec.profile.name), icon: iconOf(rec), ...scoreOf(rec), v: VERSION });
  const plan = (ms) => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; push(); }, ms); };
  const stop = () => { clearTimeout(timer); timer = 0; };

  // 送る物が変わっていれば送る。now：3分を待たない
  function push(now = false) {
    if (running) return running;
    const l = link();
    if (!l || !l.no) return Promise.resolve();
    if (st.no !== l.no) st = { ...blank(), no: l.no };
    const body = bodyOf(l.rec), sum = body ? hash(canon(body)) : 'none';
    if (sum === st.sent || (body && !l.ready)) return Promise.resolve();
    const rest = body || note ? st.at + (now || !body ? l.api.gap : GAP) - Date.now() : 0; // 消すのに、ルールの間は無い（失敗したあとだけ、間をあける）
    if (rest > 0) { if (!timer || now || !body) plan(Math.min(rest, GAP)); return Promise.resolve(); }
    stop();
    running = (async () => {
      try {
        st.at = Date.now(); keep(); // 返事が届かなくても、書けていることがある
        await limit(body ? l.api.writeRank(l.no, body) : l.api.eraseRank(l.no));
        if (st.no === l.no) { st.sent = sum; st.was = body ? JSON.stringify(body) : ''; st.at = Date.now(); keep(); }
        note = '';
      } catch (e) { note = why(e); console.warn('ランキング:', (e && e.code) || e); }
    })().finally(() => {
      running = null;
      if (note) plan(note === 'denied' ? REFUSED : RETRY); else push(); // 送っている間に変わっていたら、つぎの間で
    });
    return running;
  }

  // クラウドに載っている、自分の点（分からなければ 0）
  const posted = (field) => { try { return st.was ? scoreIn(JSON.parse(st.was), field) : 0; } catch { return 0; } };

  // 1つの板の上位。おぼえていれば、それを返す
  async function read(field) {
    const had = boards.get(field);
    if (had && Date.now() - had.at < FRESH) return had;
    const api = await open();
    const rows = (await limit(api.ranks(field, TOP))).filter((r) => r && Number.isInteger(r.no) && r.no > 0);
    const b = { at: Date.now(), rows, above: null };
    boards.set(field, b);
    return b;
  }
  // 画面に出す形：{ rows（上位。自分の行は、いまの記録の値）, mine（自分の行。載っていなければ null）}
  // mine.rank：順位。mine.over：数える上限より下
  async function board(field) {
    const b = await read(field), l = link(), body = l && l.no ? bodyOf(l.rec) : null;
    const me = body ? { ...body, no: l.no, me: true } : null, score = me ? scoreIn(me, field) : 0;
    const rest = l && l.no ? b.rows.filter((r) => r.no !== l.no) : b.rows, was = rest.length < b.rows.length;
    if (!score) return { rows: placed(rest, field), mine: null };
    // 読んだ中の、いちばん下の人（読んだのが全員なら 0）。これより下なら、上に何人いるかは、数えてもらわないと分からない
    const last = b.rows.length >= TOP ? scoreIn(b.rows[b.rows.length - 1], field) : 0;
    if (score > last || (score === last && was)) { const rows = placed([...rest, me], field).slice(0, TOP); return { rows, mine: rows.find((r) => r.me) }; }
    let n = rest.filter((r) => scoreIn(r, field) > score).length;
    if (score < last) {
      if (!b.above || b.above.score !== score) {
        if (running) await running; // 送っている途中だと、数えた中の自分が、前の点か、いまの点かが分からない
        const own = posted(field) > score ? 1 : 0, all = await limit((await open()).rankAbove(field, score, COUNT_MAX));
        b.above = { score, n: all >= COUNT_MAX ? all : all - own }; // 金貨を使ったあとなど、載っている自分の前の点が上にあれば、自分を数えない
      }
      n = b.above.n;
    }
    return { rows: placed(rest, field), mine: { ...me, score, rank: n + 1, over: n >= COUNT_MAX } };
  }

  // 送っている物が終わるまで待ち、予定を捨てる（終わったあとに、つぎの分が続けて出ることがある）
  async function settle() { stop(); while (running) { await running; stop(); } }

  return {
    get note() { return note; },
    start() { st = readState(); },
    push, board, stop,
    // 送った覚えを消す：記録を選び直したあと（別の端末の値が載っているかもしれない）
    again() { if (st.sent) { st.sent = ''; st.was = ''; keep(); } },
    // アカウントを消した・別の端末で消されていた
    async forget() { stop(); if (running) await running; stop(); st = blank(); note = ''; boards = new Map(); keep(); },
    settle,
    // ログアウトの前に：載せない記録（「載らない」など）なのに、まだ消していなければ、消し終わるまで待つ。返り値：消えているか
    gone: (no) => st.no === no && st.sent === 'none',
    async clear() {
      await settle();
      const l = link();
      if (!l || !l.no || bodyOf(l.rec)) return true;
      note = ''; push(true); await settle();
      return st.sent === 'none';
    },
    clearBoards() { boards = new Map(); },
  };
}
