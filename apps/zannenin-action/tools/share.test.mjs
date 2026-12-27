// 「シェア」の点検（src/share.js）。使い方：node --test tools/share.test.mjs
// ブラウザの部品（共有シート・コピー・別タブ）を代わりの物に差し替えて、渡る物と、失敗したときの進み方を見る。絵の見ばえは見ない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const calls = [];
let active = true, coarse = false, blob = true;
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (t) => ({ width: [...t].length * 20 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const listeners = {};
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
set('window', {
  addEventListener: (n, f) => { (listeners[n] ||= []).push(f); }, dispatchEvent: (e) => { calls.push(['event', e.type]); return true; },
  matchMedia: () => ({ matches: coarse }), open: (u) => { calls.push(['open', u]); return win; },
});
let win = {};
set('document', { createElement: (t) => (t === 'a' ? { click() { calls.push(['save', this.download]); } } : { getContext: () => ctx, toBlob: (f) => f(blob ? new Blob(['x'], { type: 'image/png' }) : null) }) });
const nav = {}; set('navigator', nav);
Object.defineProperty(nav, 'userActivation', { get: () => ({ isActive: active }) });
set('ClipboardItem', class { constructor(o) { this.o = o; } });
URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
const st = globalThis.setTimeout; set('setTimeout', (f, ms) => { const h = st(f, Math.min(ms, 5)); return h; });

const { shareData, gachaShareData, drawGachaCard, intentUrl, wrap, createShare, SHARE_URL, SHARE_TAG, SECRET } = await import('../src/share.js');
const { PRIZES, prizeById, shareSecret } = await import('../src/gacha-prizes.js'), { typeOf } = await import('../src/gacha-types.js'), { assets } = await import('../src/assets.js');
const wait = () => new Promise((r) => st(r, 40));
const P = (o = {}, s = {}, rec = {}) => ({ from: 'story', stageId: 's1', stats: { name: '第一話　下北沢の夕暮れ', time: 83, kills: 14, maxCombo: 22, diff: 'normal', ...s }, rec: { rank: 'S', score: 93, ...rec }, ...o });
const app = { audio: { sfx() {} }, pointer: {}, padZone: null, btnZone: null };
async function setup(o = {}) {
  active = true; coarse = false; blob = true; win = {};
  nav.share = async (x) => { calls.push(['share', x]); }; nav.canShare = (x) => !!x.files; nav.clipboard = { write: async (x) => { calls.push(['copy', x]); } };
  Object.assign(nav, o.nav); if ('coarse' in o) coarse = o.coarse; if ('active' in o) active = o.active;
  const s = createShare(app); s.prepare(P()); await wait(); calls.length = 0; return s;
}
const press = async (s, label) => { const hit = s.items.find((x) => x.label.startsWith(label)); assert.ok(hit, label); hit.onPick(); await wait(); };
const kinds = () => calls.filter((c) => c[0] !== 'event').map((c) => c[0]);

test('投稿の文：話の名前・ランク・タグ。生き残り戦と、ランクの無い結果と、名前の無いステージ', () => {
  assert.equal(shareData(P(), 'x').text, '「第一話 下北沢の夕暮れ」を S ランクでクリア！ #残念院さんACT');
  assert.equal(shareData(P({ from: 'survival', stageId: null }, { name: '生き残り戦', wave: 7 }, { rank: 'B', label: '第 7 波まで' }), 'x').text, '「生き残り戦」で 第7波まで進んだ！（Bランク） #残念院さんACT');
  assert.equal(shareData(P({ from: 'survival', stageId: null }, { name: '生き残り戦', wave: 15, goal: true }, { rank: 'A' }), 'x').text, '「生き残り戦」を 生き残った！（Aランク） #残念院さんACT');
  assert.equal(shareData(P({ from: 'survival', stageId: null }, { name: '生き残り戦', wave: 18, goal: true, extra: true }, { rank: 'A' }), 'x').text, '「生き残り戦」を 生き残った！延長戦で 第18波まで進んだ！（Aランク） #残念院さんACT');
  assert.equal(shareData({ from: 'user', stats: { name: '' }, rec: null }, 'x').text, '「名前のないステージ」をクリア！ #残念院さんACT');
});
test('権利の一言：明記の要るゲストだけ、カードと文に入る。題名の画面・公開ページにもある', async () => {
  const { CHARACTERS } = await import('../src/characters.js'), nike = CHARACTERS.find((c) => c.id === 'nike');
  assert.equal(nike.fanwork, 'AIニケちゃんの非公式ファンメイド作品');
  const d = shareData(P(), nike.name, undefined, nike.fanwork);
  assert.equal(d.fanwork, nike.fanwork); assert.equal(d.text, '「第一話 下北沢の夕暮れ」を S ランクでクリア！（AIニケちゃんの非公式ファンメイド作品） #残念院さんACT');
  assert.match(shareData(P({ from: 'survival' }, { name: '生き残り戦', wave: 7 }), 'x', undefined, nike.fanwork).text, /（AIニケちゃんの非公式ファンメイド作品） #/);
  assert.equal(shareData(P(), 'x').fanwork, '');
  assert.equal(shareData(P(), 'x').id, ''); const n = shareData(P(), 'x', undefined, '', '000012'); assert.equal(n.id, '000012'); assert.ok(!n.text.includes('000012'));
  assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes(nike.fanwork));
});
test('カードの題：「第一話」と題に分ける。自作は分けない', () => {
  const a = shareData(P(), 'x'); assert.deepEqual([a.head, a.title], ['第一話', '下北沢の夕暮れ']);
  const b = shareData(P({ from: 'user' }, { name: 'ぼくの　面' }), 'x'); assert.deepEqual([b.head, b.title], ['自作ステージ', 'ぼくの　面']);
  assert.equal(shareData(P(), 'x').file, 'zannenin-action-s1-S.png');
  assert.equal(shareData(P({}, { diff: 'lunatic' }), 'x').diff, 'ルナティック'); assert.equal(a.diff, '');
});
test('X の投稿リンクは公式の形で、文とURLが元に戻る', () => {
  const u = new URL(intentUrl(shareData(P(), 'x')));
  assert.equal(u.origin + u.pathname, 'https://x.com/intent/tweet');
  assert.equal(u.searchParams.get('text'), shareData(P(), 'x').text); assert.equal(u.searchParams.get('url'), SHARE_URL);
});
test('公開先のURLが index.html と同じ', () => {
  assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes(`rel="canonical" href="${SHARE_URL}"`));
});
test('行の分け方：入らない分は「…」', () => {
  const m = (t) => [...t].length;
  assert.deepEqual(wrap(m, 'あいうえお', 3, 2), ['あいう', 'えお']); assert.deepEqual(wrap(m, 'あいうえおかきく', 3, 2), ['あいう', 'えお…']); assert.deepEqual(wrap(m, '', 3, 2), []);
  assert.deepEqual(wrap(m, 'あいう、えお', 3, 2), ['あいう、', 'えお']); assert.deepEqual(wrap(m, 'あいう、', 3, 1), ['あい…']);
});
test('投稿の文の下見：ハッシュタグの途中で、行が折れない（投稿される文は変えない）', () => {
  const m = (t) => [...t].length, tag = SHARE_TAG;
  assert.deepEqual(wrap(m, `あいうえおかき ${tag}`, 14, 2, tag), ['あいうえおかき', tag]);           // 入りきらないので、前で替える
  assert.deepEqual(wrap(m, `あい ${tag}`, 14, 2, tag), [`あい ${tag}`]);                             // 入るなら、続けて出す
  assert.deepEqual(wrap(m, `𠮷いうえおかき ${tag}`, 14, 2, tag), ['𠮷いうえおかき', tag]);           // 2つ組の字があっても、場所がずれない
  assert.deepEqual(wrap(m, 'あいうえお', 3, 2, tag), ['あいう', 'えお']);                             // タグの無い文は、いままでどおり
  // 本物の文で、行の幅を変えていっても、タグはいつも1つの行の中（行が足りるとき）
  const text = `投稿の文：${shareData(P(), 'x').text}`;
  for (let w = m(tag) + 1; w <= m(text) + 2; w += 1) { const l = wrap(m, text, w, 9, tag); assert.equal(l.filter((x) => x.includes(tag)).length, 1, `幅 ${w}: ${l.join('／')}`); assert.equal(l.join('').replace(/\s/g, ''), text.replace(/\s/g, '')); }
  assert.equal(new URL(intentUrl(shareData(P(), 'x'))).searchParams.get('text'), '「第一話 下北沢の夕暮れ」を S ランクでクリア！ #残念院さんACT');
});
test('指で使う端末：すぐ共有シート。PNG・文・URLが渡る', async () => {
  const s = await setup({ coarse: true }); s.start(); await wait();
  assert.deepEqual(kinds(), ['share']); const x = calls.find((c) => c[0] === 'share')[1];
  assert.equal(x.files[0].type, 'image/png'); assert.equal(x.files[0].name, 'zannenin-action-s1-S.png'); assert.equal(x.url, SHARE_URL); assert.match(x.text, /S ランクでクリア/);
  assert.equal(s.open, false);
});
test('取り消しは何も言わずに戻る。ほかの失敗は、メニューを出す', async () => {
  const fail = (name) => ({ share: async () => { const e = new Error(name); e.name = name; throw e; } });
  for (const [n, open] of [['AbortError', false], ['InvalidStateError', false], ['NotAllowedError', true], ['DataError', true]]) {
    const s = await setup({ coarse: true, nav: fail(n) }); s.start(); await wait(); assert.equal(s.open, open, n);
  }
});
test('パッドなど「押した」に数えられないとき：開かずに、案内を出す', async () => {
  const s = await setup({ coarse: true, active: false }); s.start(); await wait();
  assert.deepEqual(kinds(), []); assert.equal(s.open, true); assert.match(s.note, /キーボードか画面のタッチ/);
});
test('PC：メニューから、コピーしてから X を開く。2回目はコピーし直さない', async () => {
  const s = await setup(); s.start(); assert.equal(s.open, true);
  await press(s, '画像をコピー'); assert.deepEqual(kinds(), ['copy', 'open']);
  calls.length = 0; await press(s, 'X を開く'); assert.deepEqual(kinds(), ['open']);
});
test('コピーできないときは X を開かず、保存をすすめる。別タブが止められたら、もう一度押せる', async () => {
  let s = await setup({ nav: { clipboard: { write: async () => { throw new Error('no'); } } } }); s.start(); await press(s, '画像をコピー');
  assert.deepEqual(kinds(), []); assert.match(s.note, /画像を保存/);
  // 断られたあとは、保存してから、コピーを試さずに X を開ける
  await press(s, '画像を保存'); await press(s, 'X を開く'); assert.deepEqual(kinds(), ['save', 'open']); assert.match(s.note, /保存した画像/);
  s = await setup(); win = null; s.start(); await press(s, '画像をコピー'); assert.match(s.note, /もう一度/);
});
test('画像の保存と、画像を作れなかったとき', async () => {
  const s = await setup(); s.start(); await press(s, '画像を保存'); assert.deepEqual(calls.filter((c) => c[0] === 'save'), [['save', 'zannenin-action-s1-S.png']]);
  blob = false; s.prepare(P()); await wait(); calls.length = 0; s.start(); await press(s, '画像を保存'); assert.deepEqual(kinds(), []); assert.match(s.note, /作れません/);
});
test('待っている間に画面を離れたら、何も開かない', async () => {
  const s = await setup(); s.start(); const it = s.items.find((x) => x.x); it.onPick(); s.reset(); await wait(); assert.deepEqual(kinds(), []); assert.equal(s.open, false);
});

// ---- ガチャの結果のシェア ----
const G = (...ids) => ids.map((id, i) => { const prize = prizeById(id); assert.ok(prize, id); return { prize, isNew: i === 0 }; });
// カードを描かせて、出た字と、使った絵の名前を集める（絵は、どれも「届いた」ことにする。名前つきの代わりの物）
function drawnBy(d) {
  const words = [], pics = [], was = [assets.img, assets.loadLazy];
  assets.img = (name) => ({ name, width: 300, height: 200 }); assets.loadLazy = () => Promise.resolve(true);
  const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (t) => words.push(String(t)) : k === 'drawImage' ? (im) => pics.push(im.name) : k === 'measureText' ? (t) => ({ width: [...t].length * 20 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  try { drawGachaCard(g, d, null); } finally { [assets.img, assets.loadLazy] = was; }
  return { words: words.join('\n'), pics: pics.join('\n') };
}
const NIKE = 'AIニケちゃんの非公式ファンメイド作品';
test('ガチャ：1点の文・ファイルの名前・カード', () => {
  const d = gachaShareData(G('zannenin-title-kv')), c = drawnBy(d);
  assert.equal(d.text, '「満足教幸運ガチャ」で 極満足「夜景を背に」（残念院さん）が出た！ #残念院さんACT'); assert.equal(d.file, 'zannenin-action-gacha.png');
  assert.deepEqual([d.n, d.rest.length, d.fanwork, d.id], [1, 0, '', '']);
  for (const w of ['満足教幸運ガチャ', '極満足', '夜景を背に', '残念院さん', SHARE_URL.replace('https://', '')]) assert.ok(c.words.includes(w), w);
  assert.match(c.pics, /title-kv/);
  assert.equal(new URL(intentUrl(d)).searchParams.get('text'), d.text);
  const n = gachaShareData(G('zannenin-title-kv'), undefined, '000012'); assert.ok(drawnBy(n).words.includes('ID 000012')); assert.ok(!n.text.includes('000012')); // アカウントID は、カードにだけ
});
test('ガチャ：何点も出たら、いちばん上の段の1点が大きく、残りも全部カードに載る。同じ段なら、伏せない物・はじめての物が先', () => {
  const ids = ['bg-harbor', 'zannenin-cutin-tea', 'ogp-0.19.0', 'hanabi-title-kv', 'icon-zan-point', 'non-result-over', 'bg-cathedral', 'oto-cutin-tea', 'erise-title-kv', 'niku-result-clear'];
  const d = gachaShareData(ids.map((id) => ({ prize: prizeById(id), isNew: id === 'erise-title-kv' }))), c = drawnBy(d);
  assert.equal(d.top.p.id, 'erise-title-kv'); assert.equal(d.n, 10); assert.equal(d.fresh, 1); assert.ok(d.rest.every((x, i, l) => !i || l[i - 1].r >= x.r));
  assert.equal(d.text, '「満足教幸運ガチャ」を 10回引いて、極満足「夜景を背に」（エリセ・ヴーガ）が出た！ #残念院さんACT'); assert.equal(d.file, 'zannenin-action-gacha-10.png');
  for (const id of ids) assert.match(c.pics, new RegExp(typeOf(prizeById(id)).label === 'アイコン' ? 'icon/zan-point' : id === 'erise-title-kv' ? 'erise/title-kv' : `gacha-th/${id.replace(/\./g, '\\.')}`), id);
  assert.equal(gachaShareData(G('upa-cutin-ultimate', 'zannenin-title-kv')).top.p.id, 'zannenin-title-kv');
  assert.match(drawnBy(gachaShareData(G(...Array(12).fill('bg-harbor')))).words, /ほか 3/); // 9点までは並べる。11点からは数で
});
test('ガチャ：先に見せない景品は、絵も名前も、カード・文・ファイルの名前に出ない（1点でも、まとめてでも）', () => {
  const secret = PRIZES.filter(shareSecret);
  assert.deepEqual(new Set(secret), new Set(PRIZES.filter((p) => p.need || p.id === 'ogp-0.15.0'))); // 0.15.0 の告知の絵には、うーぱの姿と名前がある
  for (const p of secret) for (const d of [gachaShareData(G(p.id)), gachaShareData(G('bg-harbor', p.id, 'zannenin-cutin-tea')), gachaShareData(G('zannenin-title-kv', p.id))]) {
    const c = drawnBy(d), all = `${d.text}\n${d.file}\n${c.words}\n${c.pics}\n${JSON.stringify(d)}`;
    for (const x of [p.id, p.name, p.data.img, p.data.icon].filter(Boolean)) if (x !== '力尽きて' || !all.includes('ノン')) assert.ok(!all.includes(x), `${p.id}：「${x}」が出ている`);
    assert.ok(!all.includes('うーぱ') && !/upa|ending/.test(all), p.id); assert.ok(c.words.includes(SECRET), `${p.id}：伏せた札が無い`);
  }
  assert.equal(gachaShareData(G('upa-cutin-ultimate')).text, '「満足教幸運ガチャ」で 極満足「ひみつの景品」が出た！ #残念院さんACT');
  // 伏せない物に、うーぱの名前・エンディングの絵が残っていない
  for (const p of PRIZES.filter((x) => !shareSecret(x))) assert.ok(!`${p.name}${p.who}`.includes('うーぱ') && !/upa|ending/.test(`${p.id}${p.data.img}`), p.id);
});
test('ガチャ：AIニケちゃんの絵が1枚でも入れば、カードと文に明記が入る（告知の絵・アイコン・小さい札でも）。無ければ、入らない', () => {
  const nike = PRIZES.filter((p) => /nike/.test(p.id) || p.who.includes('AIニケちゃん') || p.name.includes('AIニケちゃん') || p.id === 'ogp-0.16.0');
  assert.ok(nike.length >= 12);
  for (const p of nike) for (const d of [gachaShareData(G(p.id)), gachaShareData(G('zannenin-title-kv', 'bg-harbor', p.id))]) { assert.ok(d.text.includes(`（${NIKE}）`), p.id); assert.ok(drawnBy(d).words.includes(NIKE), p.id); }
  assert.equal(gachaShareData(G('nike-title-kv', 'nike-cutin-tea')).text.split(NIKE).length, 2); // 2枚でも、1回だけ
  for (const p of PRIZES.filter((x) => !nike.includes(x))) assert.equal(gachaShareData(G(p.id)).fanwork, '', p.id);
});
test('ガチャ：投稿の文は、いちばん長くても X の1件に入る（全角は2、URLは23で数えて 280 まで）', () => {
  const long = (t) => [...t].reduce((a, c) => a + (c.codePointAt(0) < 0x1100 ? 1 : 2), 0) + 24;
  for (const p of PRIZES) for (const n of [1, 10]) { const d = gachaShareData(G(p.id, ...Array(n - 1).fill('nike-cutin-defeat'))); assert.ok(long(d.text) <= 280, `${p.id}：${long(d.text)}`); }
});
test('ガチャ：押して開くのは1つだけ。カードは、押される前にできている。絵が届かなくても、カードはできる', async () => {
  const lazy = assets.loadLazy; let asked = [];
  for (const lazyFn of [(n) => { asked.push(n); return Promise.resolve(false); }, () => new Promise(() => {})]) {
    assets.loadLazy = lazyFn;
    try {
      let s = await setup({ coarse: true }); s.prepareGacha(G('zannenin-title-kv', 'nike-cutin-tea', 'upa-cutin-tea')); await wait(); calls.length = 0;
      s.start(); s.start(); await wait(); assert.deepEqual(kinds(), ['share']); const x = calls.find((c) => c[0] === 'share')[1];
      assert.equal(x.files[0].name, 'zannenin-action-gacha-3.png'); assert.equal(x.files[0].type, 'image/png'); assert.equal(x.url, SHARE_URL); assert.ok(x.text.includes(NIKE)); assert.equal(s.open, false);
      assert.deepEqual(calls.filter((c) => c[0] === 'event').map((c) => c[1]), ['blur', 'blur']); // 開く前とあとに、押しっぱなしを忘れさせる
      s = await setup(); s.prepareGacha(G('bg-harbor')); await wait(); calls.length = 0; s.start(); await press(s, '画像をコピー'); assert.deepEqual(kinds(), ['copy', 'open']);
      s.prepareGacha(G('bg-harbor')); s.reset(); await wait(); calls.length = 0; s.start(); await wait(); assert.deepEqual(kinds(), []); assert.equal(s.open, false); // 作っている間に画面を離れた
    } finally { assets.loadLazy = lazy; }
  }
  assert.ok(asked.includes('title-kv') && asked.includes('gacha-th/nike-cutin-tea')); assert.ok(!asked.some((n) => /upa/.test(n)), '伏せる景品の絵まで読んでいる');
});
test('通し：引いた物の画面の「シェア」', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/gacha-share-play.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', timeout: 120000 });
  assert.match(stdout, /ok デバッグの回/);
});
