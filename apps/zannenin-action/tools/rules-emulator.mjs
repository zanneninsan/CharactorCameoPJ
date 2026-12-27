// Firestore のルールを、手元のエミュレータで動かすための道具（rules.test.mjs が使う）。README「ルールを手元で確かめる」。
//
// 決まり：
//   ・つなぐ先は、自分で立てた 127.0.0.1 だけ。プロジェクト名は demo- で始まる、にせ物。本物の Firebase へは、つながない
//   ・エミュレータの本体（公式の .jar）と Java 21 以上は、リポジトリに入れない。置き場所は、メインのリポジトリの .local-tools/za-rules-emulator
//     （別の場所なら、環境変数 ZA_RULES_EMULATOR）。無ければ find() が理由を返し、検査は飛ばす
//   ・立てたエミュレータは、stop() で自分が止める。ほかの物は止めない
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT = 'demo-za-rules';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;

function home() {
  if (process.env.ZA_RULES_EMULATOR) return process.env.ZA_RULES_EMULATOR;
  try { return path.join(path.dirname(path.resolve(HERE, execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: HERE, encoding: 'utf8', windowsHide: true }).trim())), '.local-tools', 'za-rules-emulator'); } catch { return ''; }
}
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
// { jar, java } か { none: 無い理由 }
export function find() {
  const dir = home(), exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const ver = (n) => n.match(/\d+/g).map(Number), up = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const jar = dir && ls(path.join(dir, 'firebase')).filter((n) => /^cloud-firestore-emulator-v\d+\.\d+\.\d+\.jar$/.test(n)).sort(up).pop();
  const java = dir && ls(path.join(dir, 'java')).map((n) => path.join(dir, 'java', n, 'bin', exe)).find((p) => fs.existsSync(p));
  if (!jar || !java) return { none: `Firestore のエミュレータ${jar ? '用の Java 21' : ''}が、この PC に無い` };
  return { jar: path.join(dir, 'firebase', jar), java };
}

const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

// ---- 値の形（REST の書き方） ----
const NOW = Symbol('サーバーの時計');
const enc = (v) => {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: encAll(v) } };
};
const encAll = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== NOW).map(([k, v]) => [k, enc(v)]));
const dec = (v) => {
  const [k, x] = Object.entries(v)[0];
  if (k === 'integerValue') return Number(x);
  if (k === 'timestampValue') return { toMillis: () => Date.parse(x) };
  if (k === 'mapValue') return decAll(x.fields);
  if (k === 'arrayValue') return (x.values || []).map(dec);
  return x;
};
const decAll = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));
const fieldPath = (f) => f.split('.').map((s) => (/^[A-Za-z_]\w*$/.test(s) ? s : `\`${s}\``)).join('.');

export async function start(rules) {
  const { jar, java, none } = find();
  if (none) throw new Error(none);
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const child = spawn(java, ['-Xmx384m', '-jar', jar, '--host', '127.0.0.1', '--port', String(port), '--project_id', PROJECT, '--single_project_mode', 'true'], { windowsHide: true, cwd: path.dirname(jar), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '', dead = false;
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log = (log + d).slice(-4000); });
  child.on('error', (e) => { dead = true; log += e; }); child.on('exit', () => { dead = true; });
  const kill = () => { if (!dead) child.kill(); };
  process.on('exit', kill);
  const stop = () => new Promise((ok) => { process.off('exit', kill); if (dead) { ok(); return; } child.once('exit', ok); child.kill(); });

  async function call(way, where, body, who) {
    const r = await fetch(base + where, { method: way, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(), j = text ? JSON.parse(text) : {}, e = Array.isArray(j) ? (j.find((x) => x.error) || {}).error : j.error;
    if (e) throw Object.assign(new Error(e.message), { code: String(e.status || r.status).toLowerCase().replace(/_/g, '-') });
    if (!r.ok) throw new Error(`${r.status} ${text}`);
    return j;
  }
  // ルールを入れる。文が読めなければ、ここで落ちる
  const setRules = (content) => call('PUT', `emulator/v1/projects/${PROJECT}:securityRules`, { rules: { files: [{ name: 'firestore.rules', content }] } });
  try {
    for (let i = 0; ; i += 1) {
      if (dead || i > 150) throw new Error(`エミュレータが立たない：${log}`);
      if (await fetch(base).then((r) => r.ok, () => false)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await setRules(rules);
  } catch (e) { await stop(); throw e; }

  let games = 0;
  // 人ごとの口。uid が空なら、ログインしていない人。owner なら、ルールを通らない運営（コンソール）
  function as(uid) {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(Date.now() / 1000);
    const who = uid === 'owner' ? 'owner' : uid && `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, user_id: uid, aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, iat: t, auth_time: t, exp: t + 3600, firebase: { sign_in_provider: 'google.com', identities: {} } })}.`;
    const post = (what, body) => call('POST', `v1/${DOCS}:${what}`, body, who);
    const setOf = (p, o, cond) => ({ update: { name: `${DOCS}/${p}`, fields: encAll(o) }, ...(cond ? { currentDocument: cond } : {}), updateTransforms: Object.entries(o).filter(([, v]) => v === NOW).map(([k]) => ({ fieldPath: k, setToServerValue: 'REQUEST_TIME' })) });
    const delOf = (p, cond) => ({ delete: `${DOCS}/${p}`, ...(cond ? { currentDocument: cond } : {}) });
    const raw = async (p) => { const r = (await post('batchGet', { documents: [`${DOCS}/${p}`] })).find((x) => x.found || x.missing); return r.found || null; };
    const query = ({ order, over, limit }) => ({ from: [{ collectionId: 'ranks' }], ...(order ? { orderBy: [{ field: { fieldPath: fieldPath(order) }, direction: 'DESCENDING' }] } : {}), ...(over ? { where: { fieldFilter: { field: { fieldPath: fieldPath(over[0]) }, op: 'GREATER_THAN', value: enc(over[1]) } } } : {}), ...(limit ? { limit } : {}) });
    const me = {
      get: async (p) => { const d = await raw(p); return d && decAll(d.fields); },
      set: (p, o) => post('commit', { writes: [setOf(p, o)] }),
      // 一部の欄だけの書きかえ
      patch: (p, o) => post('commit', { writes: [{ ...setOf(p, o), updateMask: { fieldPaths: Object.keys(o) } }] }),
      del: (p) => post('commit', { writes: [delOf(p)] }),
      batch: (list) => post('commit', { writes: list.map(([p, o]) => (o ? setOf(p, o) : delOf(p))) }),
      list: async (q = {}) => (await post('runQuery', { structuredQuery: query(q) })).filter((x) => x.document).map((x) => ({ id: x.document.name.split('/').pop(), ...decAll(x.document.fields) })),
      all: (col) => call('GET', `v1/${DOCS}/${col}?pageSize=1`, undefined, who),
      count: async (q = {}) => Number((await post('runAggregationQuery', { structuredAggregationQuery: { structuredQuery: query(q), aggregations: [{ alias: 'n', count: {} }] } })).find((x) => x.result).result.aggregateFields.n.integerValue),
    };
    // 本物の src/cloud-firebase.js が SDK から使う物だけを、上の口へつなぐ写し。トランザクションは lite と同じく、読んだ物が変わっていたらやり直す
    const S = {
      getFirestore: () => 0, serverTimestamp: () => NOW, doc: (_, ...p) => p.join('/'),
      getDoc: async (p) => { const d = await me.get(p); return { exists: () => d !== null, data: () => d }; },
      setDoc: me.set, deleteDoc: me.del,
      writeBatch: () => { const w = []; return { delete: (p) => { w.push([p, null]); }, commit: () => me.batch(w) }; },
      collection: () => 0, orderBy: (order) => ({ order }), limit: (limit) => ({ limit }), where: (f, op, v) => { if (op !== '>') throw new Error(op); return { over: [f, v] }; },
      query: (_, ...q) => Object.assign({}, ...q),
      getDocs: async (q) => ({ docs: (await me.list(q)).map(({ id, ...d }) => ({ id, data: () => d })) }),
      getCount: async (q) => { const count = await me.count(q); return { data: () => ({ count }) }; },
      runTransaction: async (_, job) => {
        for (let i = 0; ; i += 1) {
          const seen = new Map(), w = [], cond = (p) => (seen.has(p) ? (seen.get(p) ? { updateTime: seen.get(p) } : { exists: false }) : undefined);
          const out = await job({ get: async (p) => { const d = await raw(p); seen.set(p, d && d.updateTime); return { exists: () => d !== null, data: () => d && decAll(d.fields) }; }, set: (p, o) => { w.push(setOf(p, o, cond(p))); } });
          try { if (w.length) await post('commit', { writes: w }); return out; } catch (e) { if (i >= 4 || !['aborted', 'failed-precondition', 'already-exists', 'not-found'].includes(e.code)) throw e; }
        }
      },
    };
    me.game = async () => {
      const key = `__zaRulesSdk${games += 1}`; // 口ごとに分ける（同時に作っても、人が混ざらないように）
      const src = fs.readFileSync(path.join(HERE, '../src/cloud-firebase.js'), 'utf8'), mine = src.replace('import(SDK + f)', `globalThis.${key}(f)`);
      if (mine === src || /\bimport\s*\(/.test(mine.replace(/\/\/.*/g, ''))) throw new Error('src/cloud-firebase.js の SDK の読み方が変わった。ここの差し替えも直す');
      const sdk = { 'firebase-app.js': { initializeApp: () => 0 }, 'firebase-auth.js': { getAuth: () => ({ currentUser: { uid }, useDeviceLanguage() {} }) }, 'firebase-firestore-lite.js': S };
      globalThis[key] = async (f) => sdk[f];
      return (await import(`data:text/javascript;base64,${Buffer.from(mine).toString('base64')}`)).connect({});
    };
    return me;
  }
  return { as, stop, setRules, clear: () => call('DELETE', `emulator/v1/${DOCS}`) };
}
export { NOW };
