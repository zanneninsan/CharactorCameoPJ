// 自作ステージのクラウド保存（2026-12-27 追加）。README「アカウントとクラウド保存」。いつ動かすか・ログインの様子は cloud.js が持つ。
//
// 決まり：
//   ・1人に1つの文書 stages/<uid>。中は { ステージの番号: 文字 } で、10本（STAGE_MAX）まで。本数は、ルールでも数える
//   ・記録と違って、人に選んでもらわない。1本ずつ、「前に合わせたときの中身」（seen）と、端末・クラウドの3つを見くらべて合わせる
//       片方だけ変わった → 変わったほう。両方で直した → 端末の物はそのまま、クラウドの物を「（別の端末）」の名前で足す。
//       片方で消して、もう片方で直した → 直したほうを残す
//   ・上限からはみ出した分は、消さずに、この端末だけに残す（空きができたら上がる）
//   ・工房で編集中の1本は、クラウドで変わっていても、入れかえない（保存したときに、両方で直した扱いになる）
//   ・同じ端末にある、別のアカウントの物（entry.acct）は、いまの人のクラウドへ混ぜない。直して保存すると、いまの人の新しい1本になる（userlevels.js）
//   ・合わせた覚え（seen など）は、アカウントごとに取っておく（others）。戻ってきたときに、別の端末で消した物・直した物を見分けるため
import { userStages, STAGE_MAX } from './userlevels.js';
import { canon, hash } from './cloud-hash.js';
import { VERSION } from './version.js';

const KEY = 'zanact.cloud.stages';
export const STAGE_LEN = 90000;   // 1本の文字の数の上限（firestore.rules と合わせる）
const BYTES = 1000000;            // 1つの文書に入る大きさ（1MiB）より、少し下
const WAIT = 4000, GAP = 15000, RETRY = 60000; // cloud.js と同じ間合い
const ID = /^u[a-z0-9]{4,40}$/;   // ステージの番号の形（userlevels.js の newId）

const mark = (e) => hash(canon(e.level));
const pack = (e) => JSON.stringify({ at: e.updatedAt || 0, level: e.level });
const size = (s) => new TextEncoder().encode(s).length;
function unpack(id, text) { // 読めなければ null
  try {
    const o = JSON.parse(text);
    if (ID.test(id) && o.level && typeof o.level === 'object' && Array.isArray(o.level.tiles)) return userStages.entry(id, o.level, Number(o.at) || 0);
  } catch { /* 読めない */ }
  return null;
}
const OTHERS = 4; // 覚えておく、ほかのアカウントの数
const blank = (uid = '', others = []) => ({ uid, rev: 0, seen: {}, sent: {}, others });
const okBase = (s) => !!s && typeof s.uid === 'string' && Number.isInteger(s.rev) && !!s.seen && !!s.sent;
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (okBase(s)) return { ...s, others: Array.isArray(s.others) ? s.others.filter(okBase) : [] }; } catch { /* はじめから */ }
  return blank();
}

export function createStageSync({ link, wake, limit, why, newer, gone }) {
  let st = blank();   // uid・rev：だれの、何番と合わせたか。seen：そのときの中身の要約。sent：最後に送ろうとした中身（返事が届かないときのため）。others：ほかのアカウントの、同じ物（新しい順）
  let back = false;   // ほかのアカウントから戻ってきて、まだ見に行っていないか
  let cur = null;     // いま分かっているクラウドの中身 { rev, at, v, list }
  let running = null, again = false, timer = 0, wrote = 0, pending = false, note = '';
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* 覚えられなくても、この回のうちは動く */ } };
  const shape = (d) => (d ? { rev: d.rev, at: d.at || 0, v: d.v, list: d.stages && typeof d.stages === 'object' ? { ...d.stages } : {} } : null);
  // だれの覚えを使うかを替える。いままでの分は、しまっておく
  function change(uid) {
    const { others, ...now } = st, had = others.find((o) => o.uid === uid);
    const rest = [...(now.uid ? [now] : []), ...others.filter((o) => o.uid !== uid)].slice(0, OTHERS);
    st = had ? { ...had, others: rest } : blank(uid, rest);
    back = !!had; cur = null;
  }
  function plan(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = 0; sync(); }, ms); }

  // 3つを見くらべる。端末に入れる分は、その場で入れる。返り値：{ next, marks, write, big }。端末に書けなければ null
  function merge(uid) {
    if (!userStages.safe) return null;
    const all = userStages.read();
    if (!all) { st.seen = {}; st.sent = {}; } // 端末のしまい場所ごと無い：消したのではないので、クラウドの物を受け取り直す
    const here = {}, there = {}, next = { ...cur.list }, marks = {}, put = [], del = [], up = [];
    for (const [id, e] of Object.entries(all || {})) if (ID.test(id) && (userStages.mine(e) || id in cur.list)) here[id] = e;
    for (const [id, t] of Object.entries(cur.list)) there[id] = unpack(id, t);
    const pin = userStages.editing(), seen = { ...st.seen };
    for (const id of new Set([...Object.keys(here), ...Object.keys(there), ...Object.keys(seen)])) {
      const mineNow = here[id], got = there[id];
      if (got === null) continue; // 読めない物には、さわらない
      const l = mineNow ? mark(mineNow) : '', c = got ? mark(got) : '';
      const b = id in st.sent && c === st.sent[id] ? c : seen[id] || ''; // 書けていたのに、返事だけ届かなかったとき
      if (l === c) { if (c) seen[id] = c; else delete seen[id]; continue; }
      if (l === b) { // クラウドだけが変わった
        if (id === pin && l) continue;
        if (got) { put.push(got); seen[id] = c; } else { del.push(id); delete seen[id]; }
      } else if (c === b) { // 端末だけが変わった
        if (mineNow) up.push(mineNow); else { delete next[id]; marks[id] = ''; }
      } else if (!mineNow) { put.push(got); seen[id] = c; } // 端末で消して、クラウドで直した
      else {
        up.push(mineNow);
        if (got) { // 両方で直した：クラウドの物を、別の1本にする
          const level = { ...got.level, name: `${String(got.level.name || '').slice(0, 30)}（別の端末）` }, copy = userStages.entry(userStages.newId(), level, got.updatedAt);
          put.push(copy); up.push(copy);
          seen[id] = c; // この1本は受け取りずみ。つぎに見くらべても、もう一度は増やさない
        }
      }
    }
    for (const e of put) { e.acct = uid; if (e.id in cur.list) e.up = true; } // このあとの書きこみが失敗しても、だれの物かが残るように
    if ((put.length || del.length) && !userStages.apply(put, del)) return null;
    st.seen = seen; st.rev = cur.rev; keep();
    // 上げる分を、入るだけ入れる。もうクラウドにある物が先、あとは新しい順
    let big = false;
    up.sort((a, b) => (b.id in cur.list) - (a.id in cur.list) || b.updatedAt - a.updatedAt);
    for (const e of up) {
      const t = pack(e), old = next[e.id];
      if (old === undefined && Object.keys(next).length >= STAGE_MAX) continue;
      next[e.id] = t;
      if (t.length > STAGE_LEN || size(JSON.stringify(next)) > BYTES) { big = true; if (old === undefined) delete next[e.id]; else next[e.id] = old; continue; }
      marks[e.id] = mark(e);
    }
    return { next, marks, write: Object.keys(marks).length > 0, big };
  }

  async function work(look) {
    if (!(await wake())) return;
    let c = link();
    if (!c) return;
    const { api, uid } = c, still = () => { c = link(); return !!c && c.uid === uid; };
    if (st.uid !== uid) change(uid);
    if (userStages.safe) userStages.adopt(uid); // 読み書きの前に。いっぱい・失敗で上がれない物も、つぎに入った別の人へ混ざらないように
    if (look || !cur || Object.keys(st.sent).length) {
      const d = shape(await limit(api.readStages(uid)));
      if (!still()) return;
      if (!d && back) st = blank(uid, st.others); // 前に入っていたときの分は、もう無い。はじめから
      if (!d && st.rev > 0) { gone(); return; } // 別の端末で、アカウントごと消されていた
      back = false;
      cur = d || { rev: 0, at: 0, v: VERSION, list: {} };
    }
    for (let i = 0; i < 8; i += 1) {
      if (newer(cur.v, VERSION)) { note = 'newer'; return; } // 新しい版の部品が入っているかもしれない
      pending = false;
      const m = merge(uid);
      if (!m) { note = 'full'; pending = true; return; }
      if (!m.write) { st.sent = {}; keep(); note = m.big ? 'big' : ''; userStages.claim(uid, (id) => id in cur.list); return; }
      pending = true;
      const rest = Math.min(api.gap, Math.max(wrote, cur.at) + api.gap - Date.now());
      if (rest > 0) { await new Promise((r) => { setTimeout(r, rest); }); if (!still()) return; continue; } // 待つ間に変わった分も、一緒に上げる
      st.sent = m.marks; keep(); wrote = Date.now();
      const r = await limit(api.writeStages(uid, { stages: m.next, v: VERSION }, cur.rev));
      wrote = Date.now();
      if (!still()) return;
      if (r.gone) { gone(); return; }
      if (r.doc) { cur = shape(r.doc); continue; }
      cur = { rev: r.rev, at: wrote, v: VERSION, list: m.next };
      for (const [id, k] of Object.entries(m.marks)) if (k) st.seen[id] = k; else delete st.seen[id];
      st.rev = r.rev; st.sent = {}; keep();
      userStages.claim(uid, (id) => id in cur.list);
    }
  }
  function sync(look = false) {
    if (running) { again = true; return running; }
    clearTimeout(timer); timer = 0;
    const run = work(look).catch((e) => {
      note = why(e);
      if (!['net', 'denied'].includes(note)) note = 'other';
      pending = true;
      console.warn('ステージのクラウド保存:', (e && e.code) || e);
    }).finally(() => {
      if (running !== run) return; // 口を差し替えた（点検）あとの、前の動き
      running = null;
      const more = again; again = false;
      if (!link()) return;
      if (['net', 'denied', 'other'].includes(note)) plan(RETRY);
      else if (more && pending) plan(Math.max(WAIT, wrote + GAP - Date.now()));
    });
    running = run;
    return run;
  }

  return {
    sync,
    // まだ上げていない分があるか
    get waiting() { return pending; },
    info() {
      const all = Object.values(userStages.read() || {}).filter(userStages.mine);
      return { kept: all.filter((e) => e.acct && e.acct === userStages.owner && e.up).length, mine: all.length, note };
    },
    start() {
      st = load(); cur = null; back = false; running = null; note = ''; pending = false; again = false; wrote = 0;
      userStages.onChange = () => { if (!userStages.owner) return; pending = true; if (running) again = true; else if (!timer) plan(Math.max(WAIT, wrote + GAP - Date.now())); };
      // 別のアカウントの物を端末から消しても、その人のクラウドからは消さない（覚えを外すと、戻ったときに受け取り直す）
      userStages.onDrop = (uid, id) => { const o = st.uid === uid ? st : st.others.find((x) => x.uid === uid); if (o) { delete o.seen[id]; delete o.sent[id]; keep(); } };
    },
    // 上げていない分があれば、いま上げる
    flush() { return pending || running ? sync() : Promise.resolve(); },
    // 止める。動いている途中なら、終わるのを待てる
    stop() { clearTimeout(timer); timer = 0; pending = false; again = false; note = ''; return running || Promise.resolve(); },
    // アカウントが消えた：合わせた覚えと、端末のステージの印を外す（ステージは、端末に残る）
    forget() { const { uid } = st; this.stop(); st = blank('', st.others); cur = null; back = false; keep(); if (uid) userStages.release(uid); },
  };
}
