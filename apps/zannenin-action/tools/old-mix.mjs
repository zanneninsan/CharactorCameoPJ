// 公開ずみの古い版の本物のコードと、いまの版を、同じ端末の保存の上で、でたらめな順に動かす。記録がこわれない・混ざらない・減らない事を見る。
// 使い方：node tools/old-mix.mjs [--runs 400] [--seed 1] [--steps 26] [--old 6d335511,f5667252] [--show <番号> [--trace <段>]]
//   --old：公開したコミット（git log --first-parent origin/main から選ぶ。版の番号だけで選ばない）。空の文字なら、いまの版どうしの2つのタブだけ
//   --show：その番号の回だけを、手順を書き出しながら動かす。使い方の説明は docs/testing.md
//   --trace：--show と一緒に。その段から先は、1段ごとに、端末・だれの記録かの印・しまった分・控え・クラウドのようすも書き出す（どの段で取りちがえたかを追うとき）
//
// 1回ぶん：1台の端末に、タブが2つ（片方は、いまの版。もう片方は、古い版か、いまの版の写し）。遊ぶ・消す・連携・ログイン・ログアウト・選ぶ・控えから戻す・
// 開き直す・別の端末が進める、を混ぜる。雲は偽物（tools/cloud-fake.js）で、通信はしない。
//
// 見分け方：まっさらから遊びはじめるたびに、新しい「組」の番号を作り、遊ぶたびに、組の番号の入った印を1つ足す（称号の欄に置く。どの版も、知らない称号を残す）。
//   こわれない … 端末・クラウド・控えの記録が、いつも読める
//   混ざらない … 1つの記録に、2つの組の印が入らない。ログインで、前の人のプレイ時間が混ざらない。人が選んでいないのに、アカウントの記録が、ほかの組に替わらない
//   減らない   … いまの版が書いたあと、前の印が消えていない（人が選んだ・消した時を除く）。端末から消えた印は、クラウドか控えか、しまった中にある
//   写らない   … 同じ組の記録を、いまの版が、2つめのアカウントへ上げない（連携を切った端末から、つぎのアカウントへ移すのは、よい）
// 古い版が自分で起こす事は数えるだけで、失敗にしない（合否は、いまの版が起こした事だけ）
//   見分けられない組 … 古い版のタブの中だけで起きていて、いまの版が動いた時には、端末に跡が1つも無かった物。いまの版からは止められないので、
//     失敗にせず、終わりの行に件数を出す（課題-138。2026-12-30 メインの決め）。跡が1度でもあった・いまの版がつないだ・いまの版が関わっていたなら、失敗のまま
import { mock } from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const RUNS = Number(arg('runs', 400)), SEED = Number(arg('seed', 1)), STEPS = Number(arg('steps', 26)), SHOW = arg('show', ''), TRACE = SHOW ? Number(arg('trace', Infinity)) : Infinity;
const OLD = arg('old', '6d335511,f5667252').split(',').filter(Boolean);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
let disk = new Map();
set('localStorage', { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: (k) => { disk.delete(k); } });
set('window', { addEventListener() {}, localStorage: globalThis.localStorage }); set('document', { addEventListener() {}, visibilityState: 'visible' });
console.warn = () => {};

// ---- 版を取り出す ----
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'zanact-mix-'));
process.on('exit', () => fs.rmSync(box, { recursive: true, force: true }));
function unpack(ref) {
  const dir = path.join(box, ref || 'copy'); fs.mkdirSync(dir, { recursive: true });
  if (!ref) fs.cpSync(path.join(APP, 'src'), path.join(dir, 'src'), { recursive: true });
  else {
    execFileSync('git', ['archive', '-o', path.join(dir, 'src.tar'), ref, 'src'], { cwd: APP });
    execFileSync('tar', ['-xf', 'src.tar'], { cwd: dir });
  }
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  return dir;
}
async function open(dir, old) {
  const at = (f) => import(pathToFileURL(path.join(dir, 'src', f)).href);
  await at('characters.js');
  const [{ save, cleanRecord }, { cloud }, { VERSION }, { userStages }] = await Promise.all([at('save.js'), at('cloud.js'), at('version.js'), at('userlevels.js')]);
  return { save, cloud, cleanRecord, VERSION, old, uid: () => userStages.owner, // uid：このタブが、いまログインしていると思っているアカウント
    name: old ? VERSION : `いま${dir === APP ? '' : '（写し）'}` };
}
const now = await open(APP, false), others = [];
for (const r of OLD.length ? OLD : ['']) others.push(await open(unpack(r), !!r));
const { createServer } = await import('./cloud-fake.js');

const settle = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r)); };
const pass = async (sec) => { for (let i = 0; i < sec; i += 1) { mock.timers.tick(1000); await settle(); } };
const w = async (p) => { let end = false; const q = Promise.resolve(p).finally(() => { end = true; }); q.catch(() => {}); await settle(); for (let i = 0; i < 90 && !end; i += 1) await pass(1); if (!end) throw new Error('終わらない'); return q; };

const KEY = 'zanact.save.v1', KEEP = 'zanact.cloud.backup', SHELF = 'zanact.cloud.shelf';
const tags = (rec) => new Set(Object.keys(rec.medals || {}).filter((k) => /^g\d+-/.test(k)));
const groups = (rec) => [...new Set([...tags(rec)].map((k) => k.split('-')[0]))];
const lost = (a, b) => [...a].filter((x) => !b.has(x));
const before = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] < y[i]; }; // 版 a が b より前か
const parse = (t) => { try { const r = JSON.parse(t); return r && typeof r === 'object' ? r : null; } catch { return null; } };

const tally = { 回: 0, 手順: 0, 連携とログイン: 0, 確かめた: 0, 選んだ: 0, 戻した: 0, しまった: 0, 戻ってきた: 0, 古い版の組: 0, 見分けられない組: 0, 古い版が混ぜた: 0, 古い版が減らした: 0 }, bad = [];

async function run(no) {
  let x = (no * 2654435761) >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  disk = new Map();
  const server = createServer(), other = others[no % others.length], tabs = [now, other], history = [], fault = [];
  const ever = new Set();    // 一度でもクラウドに上がった印
  const chosen = new Map();  // このアカウントの記録を置きかえてよいと、人が決めた回数（選んだ・消した・控えから戻した）。2つのタブが続けて決めることがある
  const dropped = new Set(); // 人が決めて消した印（消した・控えの入れかえで押し出された）
  const born = { 'user-a': 1, 'user-b': 1 }, idOf = (n) => `${n}${born[n]}`; // アカウントを消して作り直すと、識別子は変わる（本物と同じ）
  const leaked = new Set(); // 古い版の中で起きた組（数えるだけ）
  const wrote = new Set();   // いまの版が上げた「アカウント|組」
  const handed = new Set();  // 古い版がつないだ時に、端末にあった「アカウント|組」。いまの版がつなぐときは、ぜんぶ外す
  const saw = new Set();     // いまの版が動いた時に、端末に跡があった「アカウント|組」
  const belongs = new Map(); // 組 → いまの版で、ログインして遊んでいたアカウント（どちらの版で起きた事かを見分ける）
  let group = 0, count = 0; tally.回 += 1;
  const say = (s) => { history.push(s); if (SHOW) console.log(`  ${history.length}. ${s}`); };
  const wrong = (s) => { fault.push(`${s}（手順 ${history.length}：${history.at(-1)}）`); if (SHOW) console.log(`     ✖ ${s}`); };
  const cloudRec = (id) => (server.docs[id] ? parse(server.docs[id].data) : null);

  // 雲の口：だれが書いたかを見て、書く前と後をくらべる
  const dev = server.device(idOf('user-a'));
  function mouth(tab) {
    const real = dev.api, api = { ...real };
    api.write = async (id, body, base) => {
      const before = cloudRec(id), next = parse(body.data), r = await real.write(id, body, base);
      if (!r.rev) return r;
      if (!next) { wrong(`${tab.name}：クラウドに、読めない記録を書いた`); return r; }
      for (const t of tags(next)) ever.add(t);
      for (const g of groups(next)) {
        const at = Object.keys(server.docs).filter((x) => groups(cloudRec(x)).includes(g)); // いま、入っているアカウント（消した・選ばなかった分は、もう入っていない）
        if (tab.old && belongs.has(g) && belongs.get(g) !== id) leaked.add(g);
        if (!tab.old) { notice(); wrote.add(`${id}|${g}`); }
        if (at.some((x) => x !== id) && !leaked.has(g)) {
          if (tab.old) { leaked.add(g); tally.古い版の組 += 1; }
          else if (handed.has(`${id}|${g}`) && at.every((x) => x === id || !(wrote.has(`${x}|${g}`) || saw.has(`${x}|${g}`)))) { leaked.add(g); tally.見分けられない組 += 1; if (SHOW) console.log(`     （見分けられない組 ${g}：数えるだけ）`); }
          else wrong(`${id} に、ほかのアカウント（${at.filter((x) => x !== id)}）と同じ組 ${g} の記録が入った`);
        }
      }
      const gone = before ? lost(tags(before), tags(next)) : [], swap = before && groups(before).length && groups(next).some((g) => !groups(before).includes(g));
      if (groups(next).length > 1) { if (tab.old) tally.古い版が混ぜた += 1; else wrong(`クラウド（${id}）の記録に、2つの組が混ざった`); }
      if (gone.length && !chosen.has(id)) { if (tab.old) tally[swap ? '古い版が混ぜた' : '古い版が減らした'] += 1; else wrong(swap ? `選んでいないのに、${id} の記録が、別の組に替わった` : `選んでいないのに、${id} の記録が減った：${gone}`); }
      if (gone.length) { const n = (chosen.get(id) || 0) - 1; if (n > 0) chosen.set(id, n); else chosen.delete(id); }
      return r;
    };
    // 雲の口の形は、版で替わっている（合わない形を渡すと、だれのログインか分からないまま動き、にせの失敗が出る）
    if (tab.old && before(tab.VERSION, '0.28.5')) api.login = async () => (await real.login()).uid;
    if (tab.old && before(tab.VERSION, '0.25.0')) api.erase = real.erase0240;
    return async () => { await dev.connect(); return api; };
  }
  // 途中の通信は、ページと一緒に消える物。ここではモジュールが生き残るので、終わらせてから開き直す（残すと、つぎの回へ漏れる）
  const still = async (tab) => { for (let i = 0; i < 60 && tab.cloud.busy; i += 1) await pass(1); await pass(1); };
  const start = async (tab) => { await still(tab); if (!disk.has(KEY)) tab.save.data = tab.cleanRecord(null); tab.save.load(); tab.cloud._use(mouth(tab)); await w(tab.cloud.prepare()); };
  const localRec = () => (disk.has(KEY) ? parse(disk.get(KEY)) : {});
  const kept = () => { const b = parse(disk.get(KEEP)); return b ? parse(b.text) : null; };
  const shelved = () => { try { return JSON.parse(disk.get(SHELF) || '[]').map((e) => parse(e.text) || {}); } catch { return []; } };
  // 端末に残っている、どの組がどのアカウントの物かの跡：目じるし・前に合わせた記録・しまった中・控え
  function notice() {
    const add = (uid, rec) => { if (uid && rec) for (const g of groups(rec)) saw.add(`${uid}|${g}`); }, list = (k) => { try { return JSON.parse(disk.get(k) || '[]'); } catch { return []; } };
    for (const e of list('zanact.cloud.known')) for (const s of e.signs) { const m = /^m(g\d+)-/.exec(s); if (m) saw.add(`${e.uid}|${m[1]}`); }
    for (const e of [...list(SHELF), parse(disk.get('zanact.cloud.base')), parse(disk.get(KEEP))]) if (e) add(e.uid, parse(e.text));
  }
  function trace() { // 見るだけ。cloud.due() など、呼ぶと中身が動く物は使わない
    const at = (k) => parse(disk.get(k)) || {}, of = (t) => { const r = parse(t); return r ? `${groups(r).join('+') || '印なし'}(${tags(r).size})` : 'なし'; }, tell = (s) => console.log(`       ${s}`);
    const m = at('zanact.cloud.v1'), b = at('zanact.cloud.base'), o = at('zanact.cloud.owner'), k = at(KEEP), known = Object.values(at('zanact.cloud.known'));
    tell(`端末 ${of(disk.get(KEY))}　ログイン ${m.on ? m.uid : `なし（${m.uid || '-'}）`} 番号${m.rev} 消した${m.wiped} 選んだ${m.mine}　前に合わせた ${b.uid || '-'} 番号${b.rev} ${of(b.text)}　印 ${o.who || '-'}`);
    tell(`目じるし ${known.map((e) => `${e.uid}(${[...new Set(e.signs.map((s) => /^m(g\d+)-/.exec(s)?.[1]).filter(Boolean))]})`).join(' ') || 'なし'}　しまった分 ${Object.values(at(SHELF)).map((e) => `${e.uid} ${of(e.text)}`).join('・') || 'なし'}　控え ${k.text ? `${k.uid || '-'} ${of(k.text)}` : 'なし'}`);
    tell(`タブ ${tabs.map((t) => `${t.name} ${of(JSON.stringify(t.save.data))} ${t.cloud.on ? 'ログイン中' : '-'}`).join('｜')}　クラウド ${Object.keys(server.docs).map((id) => `${id} ${of(server.docs[id].data)} 番号${server.docs[id].rev}`).join('・') || 'なし'}`);
  }
  const uidOf = () => parse(disk.get('zanact.cloud.v1'))?.uid || '';
  const free = (id) => { if (id) chosen.set(id, (chosen.get(id) || 0) + 1); };

  const acts = {
    async 遊ぶ(tab) {
      const d = tab.save.data, g = groups(d)[0] || `g${group += 1}`;
      d.medals[`${g}-${count += 1}`] = true; d.coins += 10; d.total.clears += 1; d.total.kills += 9; d.total.coins += 10; const s = `s${1 + (count % 9)}`; d.cleared[s] = true; d.best[s] ??= { time: 40 + count / 7, maxCombo: count, rank: 'A' }; // 本物と同じに、話ごとの時間も残す
      d.time.all = Number(g.slice(1)) * 1e5 + count * 60; if (d.profile) d.profile.name ||= g; tab.save.store(); return g;
    },
    async 待つ() { await pass(pick([3, 20, 70])); },
    async 開き直す(tab) { await start(tab); },
    async つなぐ(tab) {
      if (tab.cloud.on) return false;
      const kind = pick(['link', 'login']); dev.account = idOf(pick(['user-a', 'user-a', 'user-b'])); tally.連携とログイン += 1;
      const before = cloudRec(dev.account), r = await w(tab.cloud.login(kind)); if (r !== 'gate') return `${kind} ${dev.account} → ${r || tab.cloud.did || 'できた'}`;
      const g = tab.cloud.gate; tally.確かめた += 1; if (JSON.stringify(cloudRec(dev.account)) !== JSON.stringify(before)) wrong('答える前に、クラウドが変わった');
      const old = kept(), mine = groups(localRec())[0]; if (rnd() < 0.3) { await w(tab.cloud.refuse()); return `${kind} ${dev.account} → ${g.say} → やめる`; }
      if (old && !g.none) for (const t of tags(old)) dropped.add(t); const own = Number(before?.time?.all) || 0; await w(tab.cloud.accept());
      // 入れかわったあとの時間は、そのアカウントの物だけ（同じ人の2つの記録では、多いほうを残す決まりなので、ここだけで見る）
      if (['login', 'joined', 'start'].includes(tab.cloud.did) && groups(before || {})[0] !== mine && Number(localRec().time?.all) !== own) wrong(`プレイ時間が、前の人の物と混ざった：${localRec().time?.all}（アカウントの物は ${own}）`);
      if (tab.cloud.did === 'back') tally.戻ってきた += 1;
      return `${kind} ${dev.account} → ${g.say} → 進む（${tab.cloud.did}）`;
    },
    async ログアウト(tab) { if (!tab.cloud.on) return false; const id = uidOf(), r = await w(tab.cloud.logout()); if (!tab.old && r.ok === false && !r.moved) wrong('ログアウトできなかった'); if (shelved().length) tally.しまった += 1; return id; },
    async 札(tab) { if (tab.cloud.moved) { tab.cloud.look(); return '別のタブに合わせた'; } if (!tab.cloud.locked) return false; tally.しまった += 1; if (!tab.cloud.fresh()) wrong('まっさらで始められなかった'); return ''; },
    async 選ぶ(tab) {
      const due = tab.cloud.due(); if (!due) return false;
      tally.選んだ += 1; const old = kept(); if (old) for (const t of tags(old)) dropped.add(t);
      if (due === 'take') { tab.cloud.take(); return 'クラウドの続き'; }
      const side = pick(['cloud', 'local']); if (side === 'local') { free(tab.uid()); for (const t of tags(cloudRec(tab.uid()) || {})) ever.add(t); } tab.cloud.pick(side); return side;
    },
    async 戻す(tab) { if (!tab.cloud.keep()) return false; tally.戻した += 1; tab.cloud.restore(); free(tab.uid()); return ''; },
    async 消す(tab) { for (const t of tags(localRec())) dropped.add(t); for (const t of tags(tab.save.data)) dropped.add(t); if (tab.cloud.on) free(tab.uid()); tab.save.reset(); tab.cloud.wiped(); return ''; },
    // 別の端末が、このアカウントの続きを進めた
    async 別の端末() { const id = idOf(pick(['user-a', 'user-b'])), r = cloudRec(id); if (!r || !groups(r).length || !server.users[id]) return false; const g = groups(r)[0], t = `${g}-${count += 1}`; r.medals[t] = true; r.total.clears += 1; r.coins += 10; ever.add(t); server.docs[id] = { ...server.docs[id], data: JSON.stringify(r), rev: server.docs[id].rev + 1, at: Date.now() }; return `${id} ${g}`; },
    async アカウントを消す(tab) { if (!tab.cloud.on) return false; const id = uidOf(), had = tags(cloudRec(id) || {}); const r = await w(tab.cloud.remove()); if (!server.docs[id]) for (const t of had) dropped.add(t); if (!server.users[id]) for (const n of Object.keys(born)) if (idOf(n) === id) born[n] += 1; return `${id} ${r || '消えた'}`; },
  };
  const often = ['遊ぶ', '遊ぶ', '遊ぶ', '遊ぶ', '待つ', '待つ', '待つ', '開き直す', '開き直す', 'つなぐ', 'つなぐ', 'つなぐ', 'ログアウト', 'ログアウト', '札', '札', '選ぶ', '選ぶ', '選ぶ', '戻す', '消す', '別の端末', 'アカウントを消す'];

  for (const t of tabs) await start(t);
  for (let i = 0; i < STEPS && !fault.length; i += 1) {
    const tab = pick(tabs), name = pick(often), before = localRec(), mine = JSON.stringify(tab.save.data) === JSON.stringify(tab.cleanRecord(before));
    say(`${tab.name}：${name}`);
    if (!tab.old) { notice(); if (name === 'つなぐ' && !tab.cloud.on) handed.clear(); }
    const r = await acts[name](tab);
    if (!tab.old) notice(); else if (name === 'つなぐ' && r !== false && tab.cloud.on) for (const g of groups(localRec() || {})) handed.add(`${tab.uid()}|${g}`);
    if (r === false) { history[history.length - 1] += '（しない）'; continue; }
    if (r) { history[history.length - 1] += `：${r}`; if (SHOW) console.log(`       ${r}`); }
    tally.手順 += 1; await settle(); if (history.length >= TRACE) trace();
    if (!tab.old && tab.cloud.on && !tab.cloud.moved) for (const g of groups(tab.save.data)) if (!belongs.has(g)) belongs.set(g, tab.uid());
    const after = localRec(), k = kept();
    if (!after) { wrong('端末の記録が読めない'); break; }
    for (const [label, rec] of [['端末', after], ['控え', k || {}], ...shelved().map((r) => ['しまった中', r]), ...Object.keys(born).map((n) => [`クラウド ${idOf(n)}`, cloudRec(idOf(n)) || {}])]) {
      if (groups(rec).length > 1) { if (tab.old) { tally.古い版が混ぜた += 1; i = STEPS; break; } wrong(`${label}の記録に、2つの組が混ざった：${groups(rec)}`); }
    }
    if (tab.old || (!mine && name === '遊ぶ')) continue; // 古い版か、開いたままの前の中身を持つタブ：遊べば、その中身で上書きする（いまの版どうしでも前からある事）。遊ぶ以外では、上書きしない
    const gone = lost(tags(before), tags(after)).filter((t) => !ever.has(t) && !dropped.has(t) && !(k && tags(k).has(t)) && !shelved().some((r) => tags(r).has(t)));
    if (gone.length) wrong(`端末の印が、クラウドにも控えにも、しまった中にも無いまま消えた：${gone}`);
  }
  for (const t of tabs) { t.cloud._use(null, {}); await still(t); }
  if (fault.length) bad.push({ no, with: other.name, fault, history });
}

const t0 = process.hrtime.bigint();
if (SHOW) await run(Number(SHOW)); else for (let i = 0; i < RUNS; i += 1) { try { await run(SEED + i); } catch (e) { bad.push({ no: SEED + i, fault: [e.stack], history: [] }); } if (process.stdout.isTTY === false && i % 200 === 199) console.log(`  … ${i + 1}回`); }
console.log(`相手：${others.map((o) => o.name).join('・')}　${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join('　')}　${Math.round(Number(process.hrtime.bigint() - t0) / 1e9)}秒`);
for (const b of bad.slice(0, 5)) console.log(`✖ ${b.no}（${b.with}）：${b.fault.join(' / ')}\n    node tools/old-mix.mjs --old ${OLD.join(',') || '""'} --steps ${STEPS} --show ${b.no}`);
console.log(bad.length ? `失敗 ${bad.length}回` : 'ok');
process.exit(bad.length ? 1 : 0);
