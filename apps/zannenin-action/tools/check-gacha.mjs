// ガチャの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-gacha.mjs
// 見るもの：
//   景品の表（src/gacha-prizes.js）…… id の重なりと長さ（記録は32字まで）、種類の受け持ちがあるか、レア度・出やすさの値、
//                                    絵のファイルと一覧用の小さい絵があるか（アイコンは、絵そのもの）、ムービーと曲のファイルがあるか・公開用のフォルダへ写しているか、使っていない小さい絵が残っていないか、エンディングの絵が入っていないか
//   レア度 ………… 確率の合計が100か、どの段にも景品があるか、上の段ほど出にくく、かぶりの金貨が多いか
//   引いた結果 …… 確率どおりに出るか（乱数を決めて数える）、条件（need）つきの景品も、満たす前から出て、数に入るか（錠の中身は tools/gacha-lock.test.mjs）、かぶり→金貨、チケット、引けるステージ・引けないステージ、
//                  くり返しもらう種類、知らない種類・知らない id でも落ちないか
//   コレクションのジャンル …… どの種類にも genre があるか、数え方（条件つきの物も数える・どれか1つにだけ入る・未所持の残り）、YouTube の欄（data.youtube）の形、YouTube にだけある物の書き方
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { PRIZES, RARITY, NEEDS, needMet, needFill, needHides, needHint, prizeById, youtubeOf } = await import('../src/gacha-prizes.js');
const { TYPES, GENRES, typeOf, canPlay } = await import('../src/gacha-types.js');
const { MODES, gachaMode, nextGachaMode, setGachaRng, rollPrize, gachaForClear, goResult, useTickets, openPrizes, ownedPrizes, genrePrizes, genreCount } = await import('../src/gacha.js');
const { save, cleanRecord } = await import('../src/save.js');
const { STAGES } = await import('../src/levels.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = [];
const ok = (c, m) => { if (!c) bad.push(m); };
const here = (p) => fs.existsSync(path.join(root, p));
const siteSrc = fs.readFileSync(path.join(root, 'tools/make-site.mjs'), 'utf8');
const inSite = (p) => siteSrc.includes(`copyDir('${p.split('/').slice(0, 2).join('/')}'`) && !path.basename(p).startsWith('_');

// 動画（mp4・H.264）の細かさの段（レベル。42＝4.2）。高すぎると、端末のハードウェアで再生できない・四角いノイズが出る。読めなければ 0
const h264Level = (p) => { const b = fs.readFileSync(path.join(root, p)), i = b.indexOf('avcC'); return i < 0 ? 0 : b[i + 7]; };

// YouTube にだけある物（movie・song で、video・audio を書いていない物）の、だめな所。絵は、リポジトリに置いた物だけ（無くてもよい）
function awayBad(p) {
  const d = p.data, l = [];
  if (!youtubeOf(p)) l.push('流すファイル（video・audio）も、YouTube の URL も無い');
  if (!d.img !== !d.url) l.push('絵は、img（名前）と url（ファイル）の両方を書く（無ければ、どちらも書かない）');
  if (d.url && !d.url.startsWith('assets/')) l.push(`絵は、リポジトリに置いた物だけ（外から読みこまない）: ${d.url}`);
  if (d.gain !== undefined || d.frame !== undefined) l.push('gain・frame は、ゲームの中で流す物だけの欄');
  return l;
}

// 景品の表
const ids = new Set();
for (const p of PRIZES) {
  ok(typeof p.id === 'string' && /^[0-9A-Za-z.-]{1,32}$/.test(p.id), `${p.id}: id の形が違う（英数字・点・ハイフンで32字まで）`);
  ok(!ids.has(p.id), `${p.id}: id が重なっている`); ids.add(p.id);
  ok(Object.hasOwn(TYPES, p.type), `${p.id}: 種類「${p.type}」の受け持ちが src/gacha-types.js に無い`);
  ok(!!RARITY[p.r], `${p.id}: レア度が違う: ${p.r}`);
  ok(p.w == null || (Number.isFinite(p.w) && p.w > 0), `${p.id}: 出やすさ w が違う: ${p.w}`);
  ok(p.need === undefined || Object.hasOwn(NEEDS, p.need) || STAGES.some((x) => x.id === p.need), `${p.id}: need の話・条件が無い: ${p.need}`);
  if (p.need) { // 条件の文は、表に書く。伏せる物の文に、その物の名前・だれの物かを出さない。アイコンは、伏せる側だけ（プロフィールの側が、絵を出さないため）
    const hint = Object.hasOwn(NEEDS, p.need) ? NEEDS[p.need].hint : '';
    ok(!!hint && [...hint].length <= 30, `${p.id}: 条件「${p.need}」の文 hint（30字まで）が、NEEDS に無い`);
    ok(!needHides(p.need) || ![p.name, p.who].some((x) => needHint(p.need).includes(x)), `${p.id}: 伏せる物の条件の文に、名前が出ている: ${hint}`);
    ok(p.type !== 'icon' || needHides(p.need), `${p.id}: 条件つきのアイコンは、伏せる側だけ（NEEDS の of を書かない条件にする）`);
  }
  ok(!!p.name && !!p.who, `${p.id}: 名前か、添え字が無い`);
  ok(p.data.youtube === undefined || !!youtubeOf(p), `${p.id}: YouTube の欄は、https の youtube.com か youtu.be だけ: ${p.data.youtube}`);
  // ムービーと曲：流すファイルがそろっていて、公開用のフォルダへ写す場所にあるか
  if (typeOf(p).play && !canPlay(p)) { for (const m of awayBad(p)) ok(false, `${p.id}: ${m}`); if (p.data.url) ok(inSite(p.data.url), `${p.id}: 公開用のフォルダへ写していない: ${p.data.url}（tools/make-site.mjs）`); }
  if (canPlay(p)) {
    const d = p.data;
    ok(p.type !== 'movie' || !!d.video, `${p.id}: ムービーなのに、動画（data.video）が無い`);
    ok(p.type !== 'song' || (!!d.audio && !d.video), `${p.id}: 曲は、音（data.audio）だけを持つ`);
    for (const f of [d.video, d.audio, d.url].filter(Boolean)) { ok(here(f), `${p.id}: ファイルが無い: ${f}${f === d.url ? '（python tools/make-gacha-art.py）' : ''}`); ok(inSite(f), `${p.id}: 公開用のフォルダへ写していない: ${f}（tools/make-site.mjs）`); }
    if (d.video && here(d.video)) { const lv = h264Level(d.video); ok(lv > 0 && lv <= 42, `${p.id}: 動画のレベルが ${lv / 10}（H.264 の 4.2 まで。ffmpeg に -refs 4 -level:v 3.1 などを付けて作り直す）: ${d.video}`); }
    ok(Number.isFinite(d.gain) && d.gain > 0 && d.gain <= 8, `${p.id}: 音の倍率 gain が違う: ${d.gain}`);
    ok(d.frame === undefined || (d.frame >= 0 && !!d.video && d.url.startsWith('assets/gallery/')), `${p.id}: frame は、動画の時刻（秒）。絵の置き場所は assets/gallery/`);
  }
  if (p.data.url) {
    ok(here(p.data.url), `${p.id}: 絵が無い: ${p.data.url}（${p.id.startsWith('ogp-') ? 'python tools/make-ogp.py' : '絵を置く'}）`);
    ok(here(`assets/gacha/th/${p.id}.jpg`), `${p.id}: 一覧用の小さい絵が無い（python tools/make-gacha-art.py）`);
    ok(!/ending/.test(p.data.url), `${p.id}: エンディングの絵は、景品に入れない（先に見せない決まり）`);
  }
}
// プレイヤーのアイコン：絵があって、公開用のフォルダへ写しているか（表の食い違いと、組んだ物の中の数は tools/icons.test.mjs）
for (const p of PRIZES.filter((x) => x.type === 'icon')) { ok(p.id === `icon-${p.data.icon}`, `${p.id}: id は icon-<アイコンの id>`); ok(here(p.data.img), `${p.id}: 絵が無い: ${p.data.img}（python tools/icons/make-icon-art.py --release）`); ok(inSite(p.data.img), `${p.id}: 公開用のフォルダへ写していない: ${p.data.img}`); }
// YouTube にだけある物の書き方（作り物で見る。表には書いていない）
{
  const y = 'https://youtu.be/kensa', of = (data) => awayBad({ type: 'movie', data }).length;
  ok(!canPlay({ type: 'movie', data: { youtube: y } }) && !canPlay({ type: 'song', data: { youtube: y } }) && canPlay({ type: 'song', data: { audio: 'a.mp3', youtube: y } }) && !canPlay({ type: 'still', data: { video: 'a.mp4' } }), 'ゲームの中で流せる物の見分け方が違う');
  ok(of({ youtube: y }) === 0 && of({ youtube: y, img: 'gallery/x', url: 'assets/gallery/x.jpg' }) === 0, 'YouTube にだけある物の、正しい書き方が通らない');
  for (const d of [{}, { youtube: 'https://example.com/x' }, { youtube: y, img: 'gallery/x' }, { youtube: y, url: 'assets/gallery/x.jpg' }, { youtube: y, img: 'x', url: 'https://i.ytimg.com/vi/x/0.jpg' }, { youtube: y, gain: 1 }]) ok(of(d) > 0, `YouTube にだけある物の、だめな書き方が通る: ${JSON.stringify(d)}`);
}
for (const f of fs.readdirSync(path.join(root, 'assets/gacha/th'))) ok(ids.has(f.replace(/\.jpg$/, '')), `assets/gacha/th/${f}: 景品の表に無い絵が残っている`);
const used = new Set(PRIZES.flatMap((p) => [p.data.url, p.data.video, p.data.audio]));
for (const f of fs.readdirSync(path.join(root, 'assets/gallery'))) ok(used.has(`assets/gallery/${f}`), `assets/gallery/${f}: 景品の表に無いファイルが残っている`);
// コレクションのムービー1本の大きさ（えらんだときに読むので、大きいと、流れはじめるまで長く待つ。数は仮）
for (const f of fs.readdirSync(path.join(root, 'assets/gallery')).filter((x) => x.endsWith('.mp4'))) { const mb = fs.statSync(path.join(root, 'assets/gallery', f)).size / 1e6; ok(mb <= 13, `assets/gallery/${f}: ${mb.toFixed(1)}MB（1本 13MB まで。crf を上げて作り直す）`); }
ok(here('assets/gacha/machine.webp'), 'assets/gacha/machine.webp（ガチャ機の絵）が無い');

// ジャンル（コレクションの札）
const KINDS = GENRES.map((q) => q.id).filter((k) => k !== 'all' && k !== 'rest');
ok(GENRES.length === 5 && new Set(GENRES.map((q) => q.id)).size === 5 && KINDS.length === 3, 'ジャンルの並び（src/gacha-types.js の GENRES）が違う');
for (const [k, ty] of Object.entries(TYPES)) ok(KINDS.includes(ty.genre), `種類「${k}」に、ジャンル genre が無い（src/gacha-types.js。${KINDS.join('・')} のどれか）`);
for (const k of KINDS) ok(Object.values(TYPES).some((ty) => ty.genre === k), `ジャンル「${k}」に入る種類が無い`);

// レア度
const sum = RARITY.reduce((a, q) => a + q.rate, 0);
ok(Math.abs(sum - 100) < 1e-9, `確率の合計が100でない: ${sum}`);
RARITY.forEach((q, r) => {
  ok(PRIZES.some((p) => p.r === r && !p.need), `「${q.name}」の景品が1つも無い（確率の表示とずれる）`);
  if (r) ok(q.rate < RARITY[r - 1].rate && q.coins > RARITY[r - 1].coins, `「${q.name}」が、下の段より出やすいか、かぶりの金貨が少ない`);
});

// 確率どおりに出るか（決めた並びの乱数で数える）。条件（need）つきの景品も、満たす前から、同じ出やすさで出て、数に入る
const SECRET = PRIZES.filter((p) => p.need), clearAll = () => { for (const x of STAGES) save.data.cleared[x.id] = true; for (const k of Object.keys(NEEDS)) needFill(k, save.data); };
for (const done of [false, true]) {
  save.reset();
  if (done) clearAll();
  const open = PRIZES, see = openPrizes();
  ok(see.length === PRIZES.length - (done ? 0 : SECRET.length) && see.every((p) => done || !p.need), `いま見られる景品の数が違う（${done ? '満たしたあと' : '満たす前'}）: ${see.length}`);
  // ジャンル：錠つきの物も、札の数と一覧に入る。どれか1つのジャンルにだけ入る
  ok(GENRES.every((q) => genrePrizes(q.id).every((p) => open.includes(p))) && KINDS.every((k) => genrePrizes(k).length > 0) && genrePrizes('all').length === open.length && genrePrizes('rest').length === open.length && KINDS.reduce((n, k) => n + genrePrizes(k).length, 0) === open.length, `ジャンルの数え方が違う（${done ? '終えたあと' : '終える前'}）`);
  ok(genreCount('all') === `0 / ${open.length}` && genreCount('rest') === `残り ${open.length}`, `札の数が違う: ${genreCount('all')}・${genreCount('rest')}`);
  { const p = open[0], keep = p.type; save.data.gacha.got[p.id] = 2; ok(genreCount('all') === `1 / ${open.length}` && genreCount('rest') === `残り ${open.length - 1}` && !genrePrizes('rest').includes(p), '1つ持ったときの、札の数が違う'); delete save.data.gacha.got[p.id]; p.type = 'nashi'; ok(GENRES.filter((q) => genrePrizes(q.id).includes(p)).map((q) => q.id).join() === 'all,rest', '知らない種類は、「全部」と「未所持」にだけ出す'); p.type = keep; }
  let s = 12345; setGachaRng(() => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 0x1000000; });
  const N = 200000, hit = RARITY.map(() => 0), each = new Map();
  for (let i = 0; i < N; i += 1) { const p = rollPrize(); hit[p.r] += 1; each.set(p.id, (each.get(p.id) || 0) + 1); }
  hit.forEach((n, r) => ok(Math.abs((n / N) * 100 - RARITY[r].rate) < 0.7, `「${RARITY[r].name}」の出方が、確率と違う: ${((n / N) * 100).toFixed(2)}%`));
  // 段の中では、w のとおりの割合で出る（重い物が、軽い物の w 倍くらい）
  RARITY.forEach((q, r) => { const l = open.filter((p) => p.r === r), sumW = l.reduce((a, p) => a + (p.w ?? 1), 0); for (const p of l) { const want = hit[r] * (p.w ?? 1) / sumW; ok(Math.abs((each.get(p.id) || 0) - want) < 5 * Math.sqrt(want) + 5, `${p.id}: 出やすさが w と違う（${each.get(p.id)} 回。めやす ${want.toFixed(0)} 回）`); } });
  ok(each.size === open.length, `出ない景品がある: ${open.filter((p) => !each.has(p.id)).map((p) => p.id).join(' ')}`);
  for (const v of [0, 1, -1, 2, NaN, undefined, 0.9999999999]) { setGachaRng(() => v); ok(!!rollPrize(), `乱数が ${v} のとき、景品が出ない`); }
}

// 条件ごとに：満たすと、その条件の景品だけが見られるようになる。古い記録（印の欄が無い）でも、わかる物は出る
for (const k of Object.keys(NEEDS)) {
  save.reset(); ok(!needMet(k, save.data), `条件「${k}」が、はじめから満たされている`);
  const before = openPrizes().length; needFill(k, save.data);
  ok(needMet(k, save.data) && openPrizes().length === before + PRIZES.filter((p) => p.need === k).length && PRIZES.some((p) => p.need === k), `条件「${k}」を満たしても、その景品だけが見られるようにならない`);
}
save.reset(); save.data.best.special1 = { time: 100 }; ok(needMet('taiban', save.data), '対バンに勝った記録があるのに、曲と MV が見られない');
for (const k of ['mahou', 'vanilla', 'erise', 'oto', 'niku', 'non']) { save.reset(); save.data.feats[k] = { st: {}, kills: 1, combo: 0, boss: 0 }; ok(needMet(k, save.data), `${k} で終えた記録があるのに、そのキャラのムービーが見られない`); }
for (const k of ['__proto__', 'constructor', 'nashi']) ok(!needMet(k, save.data), `知らない条件「${k}」が満たされている`);

// 引き直し：記録を前へ戻しても、同じ物が同じ順に出る（種は save.data.gacha.seed）
{
  setGachaRng(null); const ids = (n) => useTickets(n).map((r) => r.id).join();
  save.reset(); ok(save.data.gacha.seed === 0, 'まっさらな記録に、もう種がある');
  save.data.gacha.mode = 'stock'; gachaForClear({ from: 'story' }); const seed = save.data.gacha.seed; ok(seed > 0, 'チケットをもらったのに、種が決まっていない（引く前の記録で引き直せる）');
  save.data.gacha.tickets = 30; save.store(); const text = JSON.stringify(save.data), take = () => save.replace(JSON.parse(text)), a = ids(12);
  for (let i = 0; i < 3; i += 1) { ok(take() && save.data.gacha.seed === seed, '前の記録を受け取ると、種が変わった'); ok(ids(12) === a, '前の記録へ戻すと、違う物が出る'); }
  take(); ok([1, 1, 5, 5].map(ids).join() === a, '1回ずつとまとめてで、出る順が違う');
  // 種の無い古い記録：同じ控えなら、何度読み込んでも同じ種。中身が違えば、違う種。何も終えていなければ、まだ決めない
  const old = (o) => cleanRecord({ lv: 1, ...o }).gacha.seed, was = { cleared: { s1: true }, coins: 5, gacha: { tickets: 3, got: {} } };
  ok(old(was) > 0 && old(was) === old(JSON.parse(JSON.stringify(was))), '古い記録の種が、読むたびに変わる'); ok(old(was) !== old({ ...was, coins: 6 }), '中身の違う古い記録が、同じ種になる'); ok(old({}) === 0, '何も終えていない記録に、種がある');
  for (const bad of ['x', -1, 1.5, 2 ** 32, null, [], {}]) { const s = old({ ...was, gacha: { ...was.gacha, seed: bad } }); ok(s === old(was), `おかしな種（${JSON.stringify(bad)}）を、そのまま使った`); }
  // キャラごとに分けたあとの記録（0.23.2）でも、選んでいるキャラを替えただけでは変わらない。分ける前の控えとも、同じ種になる
  const split = (char) => { const o = JSON.parse(JSON.stringify(cleanRecord({ lv: 1, char: 'zannenin', ...was }))); delete o.gacha.seed; return cleanRecord({ ...o, char }).gacha.seed; };
  ok(split('zannenin') === old(was) && split('erise') === old(was), '種の無い記録の種が、選んでいるキャラや、キャラごとに分けたかで変わる');
  { // 0.23.3 で済の印を起こす前の控えと、起こしたあとの控え（合わせたときの、終えた話の順だけが違う）
    const run = (...ids) => ({ coins: 0, cleared: Object.fromEntries(ids.map((i) => [i, true])), best: {}, ending: false });
    const a = cleanRecord({ lv: 1, grow: {}, char: 'zannenin', by: { zannenin: run('s2'), hanabi: run('s1', 's2', 's3') }, feats: { zannenin: { st: { s2: true, s3: true } } } }), b = JSON.parse(JSON.stringify(a)); delete b.gacha.seed;
    ok(b.by.zannenin.cleared.s3 === true && a.gacha.seed > 0 && cleanRecord(b).gacha.seed === a.gacha.seed, '済の印を起こす前と後の控えで、種が変わる'); }
  save.reset(); ok(save.data.gacha.seed === 0, '記録をすべて消しても、種が残る');
  // 種から作った列でも、段の出やすさは表のとおり（種を変えながら・同じ種で続けて）
  for (const [name, each] of [['人ごとの1回目', 1], ['1人で100回', 100]]) {
    const hit = RARITY.map(() => 0), N = 40000;
    for (let i = 0; i < N / each; i += 1) { save.data.gacha = { tickets: each, got: {}, bought: {}, mode: 'show', fast: false, seed: i * 7919 + 1 }; save.hold = true; for (const r of useTickets(each)) hit[prizeById(r.id).r] += 1; }
    save.hold = false; hit.forEach((n, r) => ok(Math.abs((n / N) * 100 - RARITY[r].rate) < 1.2, `${name}：「${RARITY[r].name}」の出方が、確率と違う: ${((n / N) * 100).toFixed(2)}%`));
  }
  save.reset();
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
  ok(gachaForClear({ from: 'user' }, 3) === null, '自作ステージで引けてしまう');
  ok(save.data.gacha.got[q.id] === 2, '引けないステージで、回数が動いた');
  { const keep = JSON.stringify(save.data); const sum = () => Object.values(save.data.gacha.got).reduce((a, n) => a + n, 0), n0 = sum();
    ok(gachaForClear({ from: 'survival' }, 0) === null && sum() === n0, '生き残り戦でやられても引けてしまう');
    ok(gachaForClear({ from: 'survival' }, 6)?.results?.length === 6 && sum() === n0 + 6, '生き残り戦で切り上げた枚数だけ引けない');
    ok(gachaForClear({ from: 'story' }, 6)?.results?.length === 1, '話のクリアで、2回以上引けてしまう');
    save.data.gacha.mode = 'stock'; const t0 = save.data.gacha.tickets, s = gachaForClear({ from: 'survival' }, 10);
    ok(s.add === 10 && s.tickets === t0 + 10 && !s.results && JSON.parse(mem.get('zanact.save.v1')).gacha.tickets === t0 + 10, '生き残り戦のチケットが、枚数どおりに貯まらない');
    // 確定の分：貯める設定でも、その場で引く。決めた段より下は出ず、いちばん上の段の出やすさは変わらない
    const h = gachaForClear({ from: 'survival' }, 5, 3, 2);
    ok(h.add === 2 && h.results.length === 3 && h.results.every((x) => prizeById(x.id).r >= 2), '確定の分が、決めた枚数・段で出ない');
    ok(!gachaForClear({ from: 'story' }, 5, 3, 2).results, '話のクリアに、確定が付いてしまう');
    setGachaRng(null); const list = PRIZES, N2 = 40000; let top = 0, low = 0;
    for (let i = 0; i < N2; i += 1) { const { r } = rollPrize(list, 2); if (r === 3) top += 1; if (r < 2) low += 1; }
    ok(low === 0 && Math.abs(top / N2 * 100 - RARITY[3].rate) < 1, `確定の1回で、いちばん上の段が ${(top / N2 * 100).toFixed(1)}%（ふつうの1回は ${RARITY[3].rate}%）`);
    setGachaRng(() => 0);
    save.data = JSON.parse(keep); save.store(); }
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
  // 1画面に入り切らない数：10個ずつ、ぜんぶ見せてから結果へ。貯める設定の、確定の分も見せる
  { const all = Array.from({ length: 23 }, () => first.results[0]), at = went.length; goResult(app, { gacha: { mode: 'stock', tickets: 1, add: 1, results: all } });
    for (let i = 0; i < 3; i += 1) went.at(-1)[1].next(); ok(went.slice(at).map((x) => (x[0] === 'gacha' ? x[1].results.length : x[0])).join() === '10,10,3,result', 'たくさん引いたときに、ぜんぶを見せていない'); }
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
  for (const t of ['video', '__proto__', 'constructor', undefined]) ok(typeof typeOf({ type: t }).draw === 'function', `知らない種類「${t}」で落ちる`);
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
    if (here(`assets/gacha/${e.file}`)) ok(h264Level(`assets/gacha/${e.file}`) <= 42, `videos.json の ${k}: 動画のレベルが高すぎる（H.264 の 4.2 まで）: ${e.file}`);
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

console.log(`景品 ${PRIZES.length} 件を見た（うち ${SECRET.length} 件は、条件を満たすまで錠つき（名前も絵も伏せる ${SECRET.filter((p) => needHides(p.need)).length} 件・見せる ${SECRET.filter((p) => !needHides(p.need)).length} 件）。ムービーと曲 ${PRIZES.filter((p) => typeOf(p).play).length} 件）。`);
RARITY.forEach((q, r) => { const l = PRIZES.filter((p) => p.r === r); console.log(`  ${'★'.repeat(r + 1)} ${q.name}：${l.length}件、${q.rate}%（1件あたり ${(q.rate / l.reduce((a, p) => a + (p.w ?? 1), 0)).toFixed(2)}%${l.some((p) => p.w > 1) ? `。ムービーと曲は ${(q.rate * Math.max(...l.map((p) => p.w ?? 1)) / l.reduce((a, p) => a + (p.w ?? 1), 0)).toFixed(2)}%` : ''}）、かぶりは金貨 ${q.coins}`); });
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
