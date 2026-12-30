// クラウド保存の、偽物の雲（src/cloud-firebase.js と同じ形の口）。通信をしない。公開へは写らない。
//
// 使い方1（点検）：tools/cloud.test.mjs。createServer() が「クラウド」、server.device() が「1台の端末の口」。
// 使い方2（画面の確かめ）：確認用サーバーで開いて、コンソールで
//     const f = await import('/tools/cloud-fake.js'); await f.show(window.__app);
//   → 設定に「アカウント」の行が出る。クラウドの中身は、このブラウザの localStorage（zanact.fakecloud）に覚える。
//     f.other({ cleared: { s1: true }, coins: 500 }) で「別の端末が保存した」ことにできる。f.off() で、設定どおり（空なら何も無し）へ戻す。
const fail = (code) => Object.assign(new Error(code), { code });
const RULE_KEYS = ['data', 'dbg', 'sum', 'v'];
const bodyOk = (b) => Object.keys(b).sort().join() === RULE_KEYS.join() && b.data.length <= 200000;
const valueOf = (r, field) => field.split('.').reduce((o, k) => (o ? o[k] : undefined), r);
const stagesOk = (b) => { const l = Object.values(b.stages); return Object.keys(b).sort().join() === 'stages,v' && l.length <= 10 && l.every((t) => typeof t === 'string' && t.length <= 90000); };

const RANK_READ = 100; // 1回に読める・数えられる数の上限（ルールの allow list）
// ランキングの1件の形（ルールの rankOk と同じ欄）
const RANK_KEYS = 'clears,coins,coll,feats,icon,lv,lvAll,name,v';
const rankOk = (b) => Object.keys(b).sort().join() === RANK_KEYS && b.name.length <= 40 && /^[a-z0-9-]{1,32}$/.test(b.icon) && Object.values(b.lv).every((n) => n >= 2 && n <= 50);

export function createServer({ open = true, docs = {}, stages = {}, members = {}, ranks = {}, last = 0, users = {}, onChange = () => {}, gap = 5000 } = {}) {
  const s = {
    docs, stages, members, ranks, last, users, log: [], // members：アカウントID。last：最後に配った番号
    down: '',        // 空でなければ、読み書きがこのわけで失敗する（'unavailable' など）
    dropReply: 0,    // 書けたのに、返事が届かない回の数
    popup: '',       // 空でなければ、小窓がこのわけで失敗する
    delay: 0,
    open,            // ランキングを、ログインしていない人も読めるか（false ＝ 前のルール）
    gap,             // 書きかえの間の下限（ルールと同じ。早すぎれば断る）
    now: () => Date.now(),
    device(account = 'user-a') {
      const st = { uid: '', account, fresh: true };
      const go = async (name, id) => {
        s.log.push(name);
        if (s.delay) await new Promise((r) => setTimeout(r, s.delay));
        if (s.down) throw fail(s.down);
        if (id !== undefined && (!st.uid || id !== st.uid)) throw fail('permission-denied');
      };
      const open = async (name) => { s.log.push(name); if (s.delay) await new Promise((r) => setTimeout(r, s.delay * 2)); if (s.popup) throw fail(`auth/${s.popup}`); };
      const copy = (d) => JSON.parse(JSON.stringify(d));
      const read = (name, box) => async (id) => { await go(name, id); return box[id] ? copy(box[id]) : null; };
      const write = (name, box, ok) => async (id, body, base) => {
        await go(name, id);
        const cur = box[id];
        if (!cur && base > 0) return { gone: true };
        if (cur && cur.rev !== base) return { doc: copy(cur) };
        if (!ok(body) || (cur && s.now() - cur.at < s.gap)) throw fail('permission-denied');
        box[id] = { ...copy(body), rev: base + 1, at: s.now() };
        onChange(s);
        if (s.dropReply > 0) { s.dropReply -= 1; throw fail('unavailable'); }
        return { rev: base + 1 };
      };
      return Object.assign(st, {
        connect: async () => { s.log.push('connect'); if (s.down) throw new TypeError('読めない'); return st.api; },
        api: {
          gap,
          ready: async () => {},
          uid: () => st.uid,
          login: async () => { await open('login'); const made = !users[st.account]; st.uid = st.account; st.fresh = true; users[st.uid] = true; onChange(s); return { uid: st.uid, made }; },
          logout: async () => { s.log.push('logout'); st.uid = ''; onChange(s); },
          read: read('read', docs), write: write('write', docs, bodyOk),
          readStages: read('readStages', stages), writeStages: write('writeStages', stages, stagesOk),
          erase: async (id) => { await go('erase', id); if (members[id]) delete ranks[members[id].no]; delete docs[id]; delete stages[id]; delete members[id]; onChange(s); },
          // 0.24.0 の消し方：ランキングの物を一緒に消さない。載っていれば、ルールが、束ごと断る（どれも消えない）
          erase0240: async (id) => { await go('erase', id); if (members[id] && ranks[members[id].no]) throw fail('permission-denied'); delete docs[id]; delete stages[id]; delete members[id]; onChange(s); },
          // ランキング。書く・消すのは自分の番号だけ、読むのはだれでも（open が false なら、ログインした人だけ）
          writeRank: async (no, body) => { await go('writeRank', st.uid); const cur = ranks[no], m = members[st.uid]; if (!m || m.no !== no || m.mute || !rankOk(body) || (cur && s.now() - cur.at < s.gap)) throw fail('permission-denied'); ranks[no] = { ...copy(body), at: s.now() }; onChange(s); },
          eraseRank: async (no) => { await go('eraseRank', st.uid); if (!members[st.uid] || members[st.uid].no !== no) throw fail('permission-denied'); delete ranks[no]; onChange(s); },
          ranks: async (field, n) => { await go('ranks', s.open ? undefined : st.uid); if (!(n <= RANK_READ)) throw fail('permission-denied'); return Object.entries(ranks).filter(([, r]) => valueOf(r, field) !== undefined).sort((a, b) => valueOf(b[1], field) - valueOf(a[1], field)).slice(0, n).map(([no, r]) => ({ ...copy(r), no: Number(no) })); },
          rankAbove: async (field, score, max) => { await go('rankAbove', s.open ? undefined : st.uid); if (!(max <= RANK_READ)) throw fail('permission-denied'); return Math.min(max, Object.values(ranks).filter((r) => valueOf(r, field) > score).length); },
          member: async (id) => { await go('member', id); if (!members[id]) { s.last += 1; members[id] = { no: s.last }; onChange(s); } return members[id].no; },
          fresh: async () => st.fresh,
          reauth: async () => { await open('reauth'); if (st.account !== st.uid) throw fail('auth/user-mismatch'); st.fresh = true; },
          removeUser: async () => { await go('removeUser'); if (!st.fresh) throw fail('auth/requires-recent-login'); delete users[st.uid]; st.uid = ''; onChange(s); },
        },
      });
    },
  };
  return s;
}

// ---- 画面の確かめ用 ----
const KEY = 'zanact.fakecloud';
let shown = null;
export async function show(app, { delay = 400, gap = 5000 } = {}) {
  const { cloud } = await import('/src/cloud.js');
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* はじめから */ }
  const server = createServer({ docs: kept.docs || {}, stages: kept.stages || {}, members: kept.members || {}, ranks: kept.ranks || {}, last: kept.last || 0, users: kept.users || {}, gap, onChange: (s) => localStorage.setItem(KEY, JSON.stringify({ docs: s.docs, stages: s.stages, members: s.members, ranks: s.ranks, last: s.last, users: s.users, uid: dev.uid })) });
  const dev = server.device();
  dev.uid = kept.uid || ''; server.delay = delay;
  shown = { cloud, server, dev };
  cloud._use(dev.connect);
  if (app) app.go('home', { open: 'settings', at: 'アカウント' });
  return shown;
}
// 別の端末が、この中身の記録を保存したことにする（足りない欄は、まっさらな記録のもの）
export async function other(src, v) {
  const [{ cleanRecord }, { outline }, { VERSION }] = await Promise.all([import('/src/save.js'), import('/src/cloud.js'), import('/src/version.js')]);
  const rec = cleanRecord(src), id = shown.dev.account, cur = shown.server.docs[id];
  shown.server.docs[id] = { data: JSON.stringify(rec), rev: (cur ? cur.rev : 0) + 1, v: v || VERSION, dbg: false, sum: outline(rec), at: Date.now() };
  return shown.server.docs[id].rev;
}
export async function off() { if (shown) shown.cloud._use(null); localStorage.removeItem(KEY); shown = null; }
