// ガチャの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-gacha.mjs
// 見るもの：
//   景品の表（src/gacha-prizes.js）…… id の重なりと長さ（記録は32字まで）、種類の受け持ちがあるか、レア度・出やすさの値、
//                                    絵のファイルと一覧用の小さい絵があるか、使っていない小さい絵が残っていないか、エンディングの絵が入っていないか
//   レア度 ………… 確率の合計が100か、どの段にも景品があるか、上の段ほど出にくく、かぶりの金貨が多いか
//   引いた結果 …… 確率どおりに出るか（乱数を決めて数える）、話を終えるまで出ない景品（need）が、終える前に出ない・数に入らないか、かぶり→金貨、チケット、引けるステージ・引けないステージ、
//                  くり返しもらう種類、知らない種類・知らない id でも落ちないか
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { PRIZES, RARITY, prizeById } = await import('../src/gacha-prizes.js');
const { TYPES, typeOf } = await import('../src/gacha-types.js');
const { MODES, gachaMode, nextGachaMode, setGachaRng, rollPrize, gachaForClear, goResult, useTickets, openPrizes, ownedPrizes } = await import('../src/gacha.js');
const { save } = await import('../src/save.js');
const { STAGES } = await import('../src/levels.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = [];
const ok = (c, m) => { if (!c) bad.push(m); };
const here = (p) => fs.existsSync(path.join(root, p));

// 景品の表
const ids = new Set();
for (const p of PRIZES) {
  ok(typeof p.id === 'string' && /^[0-9A-Za-z.-]{1,32}$/.test(p.id), `${p.id}: id の形が違う（英数字・点・ハイフンで32字まで）`);
  ok(!ids.has(p.id), `${p.id}: id が重なっている`); ids.add(p.id);
  ok(Object.hasOwn(TYPES, p.type), `${p.id}: 種類「${p.type}」の受け持ちが src/gacha-types.js に無い`);
  ok(!!RARITY[p.r], `${p.id}: レア度が違う: ${p.r}`);
  ok(p.w == null || (Number.isFinite(p.w) && p.w > 0), `${p.id}: 出やすさ w が違う: ${p.w}`);
  ok(p.need === undefined || STAGES.some((x) => x.id === p.need), `${p.id}: need の話が無い: ${p.need}`);
  ok(!!p.name && !!p.who, `${p.id}: 名前か、添え字が無い`);
  if (p.type === 'still') {
    ok(here(p.data.url), `${p.id}: 絵が無い: ${p.data.url}（${p.id.startsWith('ogp-') ? 'python tools/make-ogp.py' : '絵を置く'}）`);
    ok(here(`assets/gacha/th/${p.id}.jpg`), `${p.id}: 一覧用の小さい絵が無い（python tools/make-gacha-art.py）`);
    ok(!/ending/.test(p.data.url), `${p.id}: エンディングの絵は、景品に入れない（先に見せない決まり）`);
  }
}
for (const f of fs.readdirSync(path.join(root, 'assets/gacha/th'))) ok(ids.has(f.replace(/\.jpg$/, '')), `assets/gacha/th/${f}: 景品の表に無い絵が残っている`);
ok(here('assets/gacha/machine.webp'), 'assets/gacha/machine.webp（ガチャ機の絵）が無い');

// レア度
const sum = RARITY.reduce((a, q) => a + q.rate, 0);
ok(Math.abs(sum - 100) < 1e-9, `確率の合計が100でない: ${sum}`);
RARITY.forEach((q, r) => {
  ok(PRIZES.some((p) => p.r === r && !p.need), `「${q.name}」の景品が1つも無い（確率の表示とずれる）`);
  if (r) ok(q.rate < RARITY[r - 1].rate && q.coins > RARITY[r - 1].coins, `「${q.name}」が、下の段より出やすいか、かぶりの金貨が少ない`);
});

// 確率どおりに出るか（決めた並びの乱数で数える）。話を終えるまで出ない景品（need）は、記録が無い間は1度も出ない・数にも入らない
const SECRET = PRIZES.filter((p) => p.need), clearAll = () => { for (const x of STAGES) save.data.cleared[x.id] = true; };
for (const done of [false, true]) {
  save.reset();
  if (done) clearAll();
  // 終えていないときは、need の話のほかを全部終え、景品の記録だけ残っていても（記録の書きかえなど）、出ない・見せない
  else { clearAll(); for (const p of SECRET) { delete save.data.cleared[p.need]; save.data.gacha.got[p.id] = 1; } }
  const open = openPrizes();
  ok(open.length === PRIZES.length - (done ? 0 : SECRET.length), `出す景品の数が違う（${done ? '終えたあと' : '終える前'}）: ${open.length}`);
  ok(ownedPrizes() === 0, 'まだ見せない景品が、持っている数に入っている');
  let s = 12345; setGachaRng(() => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 0x1000000; });
  const N = 200000, hit = RARITY.map(() => 0), each = new Map();
  for (let i = 0; i < N; i += 1) { const p = rollPrize(); hit[p.r] += 1; each.set(p.id, (each.get(p.id) || 0) + 1); }
  hit.forEach((n, r) => ok(Math.abs((n / N) * 100 - RARITY[r].rate) < 0.7, `「${RARITY[r].name}」の出方が、確率と違う: ${((n / N) * 100).toFixed(2)}%`));
  ok(done || !SECRET.some((p) => each.has(p.id)), `話を終える前に出てしまう: ${SECRET.filter((p) => each.has(p.id)).map((p) => p.id).join(' ')}`);
  ok(each.size === open.length, `出ない景品がある: ${open.filter((p) => !each.has(p.id)).map((p) => p.id).join(' ')}`);
  for (const v of [0, 1, -1, 2, NaN, undefined, 0.9999999999]) { setGachaRng(() => v); ok(!!rollPrize(), `乱数が ${v} のとき、景品が出ない`); }
}

// クリアのごほうび
{
  save.reset(); setGachaRng(() => 0);
  const first = gachaForClear({ from: 'story' }), q = prizeById(first.results[0].id);
  ok(first.mode === 'show' && first.results.length === 1 && first.results[0].isNew && !first.results[0].dup && save.data.coins === 0, 'はじめての1回が、新しい景品にならない');
  ok(JSON.parse(mem.get('zanact.save.v1')).gacha.got[q.id] === 1, '引いた物が、その場で保存されていない');
  const again = gachaForClear({ from: 'challenge' });
  ok(again.results[0].dup && again.results[0].coins === RARITY[q.r].coins && save.data.coins === RARITY[q.r].coins && save.data.total.coins === 0, 'かぶりが、金貨に替わらない（ひろった金貨の合計には入れない）');
  for (const from of ['user', 'share', 'editor', 'training', 'tutorial', 'survival', undefined]) ok(gachaForClear({ from }) === null, `from=${from} で引けてしまう`);
  ok(save.data.gacha.got[q.id] === 2, '引けないステージで、回数が動いた');
  // 出し方の切り替えと、チケット
  ok(gachaMode().id === 'show' && nextGachaMode().id === 'stock', '出し方の順が違う');
  const st = gachaForClear({ from: 'story' });
  ok(st.mode === 'stock' && st.tickets === 1 && !st.results && save.data.gacha.tickets === 1, 'チケットが貯まらない');
  ok(useTickets(10) === null && useTickets(0) === null && save.data.gacha.tickets === 1, '足りないチケットで引けてしまう');
  save.data.gacha.tickets = 12;
  ok(useTickets(10).length === 10 && save.data.gacha.tickets === 2, '10回まとめて引けない');
  ok(nextGachaMode().id === 'quick' && gachaForClear({ from: 'story' }).mode === 'quick' && nextGachaMode() === MODES[0], '演出無しの出し方が違う');
  // 結果の画面への進み方
  const went = [], app = { go: (n, p) => went.push([n, p]) };
  goResult(app, { gacha: null }); goResult(app, { gacha: { mode: 'stock', tickets: 1 } }); goResult(app, { gacha: { mode: 'quick', results: [first.results[0]] } });
  ok(went.map((x) => x[0]).join() === 'result,result,gacha' && went[2][1].fast === true, '結果の画面への進み方が違う');
  went[2][1].next(); ok(went.at(-1)[0] === 'result', 'ガチャのあと、結果の画面へ進まない');
  // 全部そろえたあとは、必ず金貨
  clearAll();
  for (const p of PRIZES) save.data.gacha.got[p.id] = 1;
  setGachaRng(null);
  ok(ownedPrizes() === PRIZES.length, '全部持っているのに、そろった数が合わない');
  for (let i = 0; i < 200; i += 1) if (!gachaForClear({ from: 'story' }).results[0].dup) { bad.push('全部そろえたあとに、金貨にならないことがある'); break; }
}

// 種類を足したとき：くり返しもらう種類は毎回 grant、ふつうの種類は、はじめての1回だけ
{
  save.reset(); let n = 0;
  const p = PRIZES[0], keep = p.type;
  try {
    TYPES.testGrant = { ...TYPES.still, grant: () => { n += 1; } }; p.type = 'testGrant';
    let k = PRIZES.filter((q) => q.r === p.r).indexOf(p); const list = PRIZES.filter((q) => q.r === p.r).length, tier = RARITY.slice(0, p.r).reduce((a, q) => a + q.rate, 0) / 100;
    let c = 0; setGachaRng(() => ((c += 1) % 2 ? tier + 1e-6 : (k + 0.5) / list));
    const a = gachaForClear({ from: 'story' }).results[0]; gachaForClear({ from: 'story' });
    ok(a.id === p.id && n === 1, `ふつうの種類の grant が ${n} 回（1回のはず）`);
    TYPES.testGrant.repeat = true; const coins = save.data.coins, b = gachaForClear({ from: 'story' }).results[0];
    ok(n === 2 && !b.dup && save.data.coins === coins, 'くり返しもらう種類が、金貨に替わってしまう');
  } finally { p.type = keep; delete TYPES.testGrant; setGachaRng(null); }
  for (const t of ['movie', '__proto__', 'constructor', undefined]) ok(typeof typeOf({ type: t }).draw === 'function', `知らない種類「${t}」で落ちる`);
  save.data.gacha.got = { 'someday-new': 3 };
  ok(ownedPrizes() === 0 && prizeById('someday-new') === null, '表に無い id を、持っている数に入れている');
}

// 演出の動画（assets/gacha/videos.json。無い鍵は、機械の絵の演出になる）
{
  const { pickGachaVideo } = await import('../src/gacha-video.js');
  let m = null;
  try { m = JSON.parse(fs.readFileSync(path.join(root, 'assets/gacha/videos.json'), 'utf8')); } catch { bad.push('assets/gacha/videos.json が無いか、読めない（動画が無いときは {} と書く）'); }
  const sfxSrc = fs.readFileSync(path.join(root, 'src/audio.js'), 'utf8');
  const KEYS = [...RARITY.map((q, r) => `r${r + 1}`), 'many', 'all'];
  for (const [k, v] of Object.entries(m || {})) {
    ok(KEYS.includes(k), `videos.json: 知らない鍵「${k}」（使えるのは ${KEYS.join('・')}）`);
    const e = pickGachaVideo(0, false, { all: v });
    if (!e) { bad.push(`videos.json の ${k}: ファイル名が無い`); continue; }
    ok(here(`assets/gacha/${e.file}`), `videos.json の ${k}: 動画が無い: assets/gacha/${e.file}`);
    ok(!e.file.startsWith('_'), `videos.json の ${k}: 「_」で始まるファイルは公開されない: ${e.file}`);
    if (v && typeof v === 'object') for (const [q, type] of [['at', 'number'], ['volume', 'number'], ['se', 'boolean']]) ok(v[q] === undefined || typeof v[q] === type, `videos.json の ${k}: ${q} の値の形が違う`);
    if (v && v.hot !== undefined) ok(e.hot && (!e.at || e.hot[1] <= e.at), `videos.json の ${k}: hot は [出す秒, 消す秒]（消すのは at まで）`);
    if (v && v.cues !== undefined) {
      ok(Array.isArray(v.cues) && e.cues.length === v.cues.length, `videos.json の ${k}: cues は [[秒, 効果音の名前], …]`);
      for (const [at, name] of e.cues) { ok(new RegExp(`^  ${name}\\(k`, 'm').test(sfxSrc), `videos.json の ${k}: 知らない効果音「${name}」（src/audio.js）`); ok(!e.at || at < e.at, `videos.json の ${k}: 効果音「${name}」が、景品の出る時刻より後`); }
    }
  }
  const t = { r4: { file: 'd.mp4', at: 2.5, volume: 3, se: false }, many: 'm.mp4', all: 'a.mp4' };
  const d = pickGachaVideo(3, false, t);
  ok(d.file === 'd.mp4' && d.at === 2.5 && d.volume === 1 && d.se === false, '動画の選び方が違う（レア度ごと）');
  ok(pickGachaVideo(3, true, t).file === 'm.mp4' && pickGachaVideo(0, false, t).file === 'a.mp4' && pickGachaVideo(0, false, {}) === null && pickGachaVideo(0, false, { all: 5 }) === null, '動画の選び方が違う（まとめて・ほか・なし）');
}

console.log(`景品 ${PRIZES.length} 件を見た（うち ${SECRET.length} 件は、話を終えた人にだけ出る）。`);
RARITY.forEach((q, r) => { const l = PRIZES.filter((p) => p.r === r); console.log(`  ${'★'.repeat(r + 1)} ${q.name}：${l.length}件、${q.rate}%（1件あたり ${(q.rate / l.length).toFixed(2)}%）、かぶりは金貨 ${q.coins}`); });
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
