// 公開先（か、手元で配っている物）のゲームを、本物のブラウザ（表示なしの Chrome か Edge）で開いて、ひととおり動くかを見る。
// 使い方（apps/zannenin-action で）：
//   node tools/site-smoke.mjs                       公開先を見る
//   node tools/site-smoke.mjs --url http://localhost:4821/    手元のサーバー（tools/serve.mjs）を見る
//   … --only 記録,erise    名前にこの字を含む項目だけ　… --list 項目の名前だけ出す
//   … --out 結果.json --shots フォルダ    結果と、画面の写し（どの項目も1枚。失敗した項目は、失敗した時の画面）
//   … --built フォルダ    make-site.mjs で組んだ物と、公開先の目印（build）が同じになるまで待つ（最長 --wait 秒、既定 300）
//   … --sha コミット    同じでなく、main の先頭がもうそのコミットでなければ、「追いこされた」として何も見ずに終わる（失敗にしない）
// 見る物：版／はじめての人（題名 → ホーム → 操作のおけいこ）／昔の版の記録／ホームの全部の行き先／全キャラの第一話。どの項目でも、コンソールのエラー0件。
// 落ちた項目は、新しい窓でもう1回だけやり直す（通信の一時の乱れで、うその知らせを出さないため）。2回とも落ちたら失敗。1つでも失敗したら、終わりの番号が 1。
// 公開版の動作確認用の口（window.__app。src/main.js）だけを使う。画面の見ばえの良し悪しは見ない（写しを人が見る）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';
import { oldSaves, saveGaps, SAVE_KEY } from './old-saves/index.mjs';
import { CHARACTERS } from '../src/characters.js';

const PUBLIC = 'https://zanneninsan.github.io/CharactorCameoPJ/zannenin/action/';
const args = {};
for (let i = 2; i < process.argv.length; i += 1) { const a = process.argv[i]; if (!a.startsWith('--')) continue; const n = process.argv[i + 1]; if (n == null || n.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = n; i += 1; } }
const KNOWN = ['url', 'only', 'list', 'out', 'shots', 'built', 'wait', 'sha', 'browser'];
for (const k of Object.keys(args)) if (!KNOWN.includes(k)) { console.error(`知らない指定：--${k}`); process.exit(2); }
const url = String(args.url || PUBLIC).replace(/\/?$/, '/'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TUTORIAL = { 'zanact.tutorial.v1': JSON.stringify({ done: true, how: 'skip' }) };

// ページの中で使う短い手つだい。モジュールは、いま動いているゲームと同じ物（公開先は src-<目印>/）を読む
const HELP = `window.S = {
  mod: (n) => import(new URL(n, document.querySelector('script[type=module]').src).href),
  at: (x, y) => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left + (x / 1280) * r.width, r.top + (y / 720) * r.height]; },
  item: (key) => { const i = window.__app.scenes.home.items.find((n) => n.key === key); return i && S.at(i.x + i.w / 2, i.y + i.h / 2); },
  // 画面が真っ暗・一色のままでないか：縮めて、色の種類を数える
  colors: () => { const c = document.createElement('canvas'); c.width = 48; c.height = 27; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(document.getElementById('game'), 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return s.size; },
}; true`;
const scene = "window.__app && window.__app.sceneName";

async function toTitle(p, store) {
  await p.open(url, store);
  // 読めないときの案内（index.html の頭の見張り）に「もう一度」が出たら、待つのをやめる
  const end = await p.until(`${scene} === 'title' ? 'title' : [...document.querySelectorAll('[role=alert]')].filter((e) => e.querySelector('button')?.style.display !== 'none').map((e) => e.innerText).join('')`, 60000, '題名の画面まで進まない');
  if (end !== 'title') throw new Error(`題名の画面まで進まず、案内が出た：${end.replace(/\s+/g, ' ')}`);
  await p.ev(HELP);
}
async function toHome(p, store) {
  await toTitle(p, store); await sleep(300);
  await p.tap('Enter');
  await p.until(`${scene} === 'home'`, 10000, '題名で決定を押しても、ホームへ進まない');
}
// ホームより先の絵がそろうまで待つ。ゲームがやり直しをあきらめたら（heavyFailed）、そこで落とす
async function heavy(p) { await p.until('window.__app.heavyReady || window.__app.heavyFailed', 120000, 'ホームより先の絵がそろわない'); if (!(await p.ev('window.__app.heavyReady'))) throw new Error('ホームより先の絵がそろわない（ゲームがやり直しをあきらめた）'); }
async function press(p, key) { const at = await p.ev(`S.item('${key}')`); if (!at) throw new Error(`ホームに「${key}」が無い`); await p.click(...at); }
// 分ける前の記録を引きついだ人と、金貨がキャラごとだった版（0.23.2〜0.23.5）の記録を読んだ人へ、ホームで1度だけ出る札（src/home.js の told）。出ている間は、行き先を押せない。
// id：受けとったキャラ（出ないはずなら ''）。出た直後の一押し（0.5秒）は受けないので、間を置いて押す
async function told(p, id) {
  const now = "(window.__app.scenes.home.told || { id: '' }).id", got = await p.ev(now);
  if (got !== id) throw new Error(`引きついだ知らせの札が「${got}」（はずは「${id}」）`);
  if (!id) return;
  for (let i = 0; i < 6 && (await p.ev(now)); i += 1) { await sleep(700 + i * 400); await p.click(...(await p.ev('S.at(640, 700)'))); await sleep(200); }
  if (await p.ev(now)) throw new Error('引きついだ知らせの札が、押しても閉じない');
  await p.ev("window.__app.go('title')"); await sleep(500); await p.tap('Enter');
  await p.until(`${scene} === 'home'`, 10000, '札を閉じて題名へ戻ったあと、ホームへ進まない');
  if (await p.ev(now)) throw new Error('引きついだ知らせの札が、2度めも出た');
}
// 画面が、本当に見えているか。読み込み画面（index.html の #load）は押す操作を通すので、上に残っていても、ほかの項目は通ってしまう
async function painted(p, what) {
  await p.until("!document.getElementById('load')", 5000, `${what}：読み込み画面が、しまわれずに残っている`); await sleep(250);
  const n = await p.ev('S.colors()'); if (n < 6) throw new Error(`${what}：画面がほとんど一色（色の種類 ${n}）`);
}

const steps = [];
const step = (name, run) => steps.push({ name, run });

step('はじめての人：題名 → ホーム → 操作のおけいこ', async (p) => {
  await toHome(p, {}); await painted(p, 'ホーム'); await heavy(p);
  await press(p, 'story');
  await p.until(`${scene} === 'play' && window.__app.scene.world && window.__app.scene.world.time > 2`, 30000, '操作のおけいこが始まらない');
  await painted(p, 'おけいこ');
});

for (const s of oldSaves()) step(`昔の記録：${s.v} の記録を読んで、ホームへ`, async (p) => {
  await toHome(p, { ...TUTORIAL, [SAVE_KEY]: s.save });
  const gaps = await p.ev(`S.mod('save.js').then(({ save }) => (${saveGaps})(save, ${JSON.stringify(s.expect)}))`);
  if (gaps.length) throw new Error(`記録が変わった：${gaps.join('／')}`);
  await heavy(p); await painted(p, 'ホーム');
  await told(p, s.expect.data.told || s.expect.data.moved || '');
  const id = await p.ev("Promise.all([S.mod('characters.js'), S.mod('assets.js')]).then(([c, a]) => c.currentChar(a.assets).id)");
  if (id !== (s.expect.data.char || 'zannenin')) throw new Error(`選んでいたキャラでなく「${id}」になった`);
});

// ホームの行き先は、ページから読む（足した行き先は、ここへ書かなくても回る）。下の7つは、無くなっていたら失敗にする
const MUST = ['settings', 'credits', 'news', 'chars', 'shop', 'coinshop', 'list', 'pick'];
step('ホームの行き先：全部開いて戻る', async (p) => {
  await toHome(p, TUTORIAL); await heavy(p);
  const keys = await p.ev("window.__app.scenes.home.items.map((i) => i.key).filter((k) => !['char', 'story', 'back'].includes(k))");
  const gone = MUST.filter((k) => !keys.includes(k)); if (gone.length) throw new Error(`ホームに無い：${gone.join('、')}`);
  for (const k of keys) {
    const was = p.errors.length;
    await press(p, k);
    await p.until(`${scene} !== 'home' || window.__app.scene.busy`, 10000, `「${k}」が開かない`);
    const to = await p.ev(`${scene} + (window.__app.scene.busy === true ? '（札）' : '')`);
    await sleep(500); if (to !== 'editor') await painted(p, `「${k}」`);
    if (p.shots) await p.shot(path.join(p.shots, `home-${k}.jpg`));
    if (to === 'editor') await p.ev("window.__app.go('home')"); // 工房は画面の部品（DOM）で出来ていて、終わるには確かめの札が要る
    // 小話は、手を止めてから（0.5秒）の一押しだけを受けるので、押すたびに間を延ばす
    for (let i = 0; i < 6 && !(await p.ev(`${scene} === 'home' && !window.__app.scene.busy`)); i += 1) { await p.tap('Escape'); await sleep(250 + i * 400); }
    if (!(await p.ev(`${scene} === 'home' && !window.__app.scene.busy`))) throw new Error(`「${k}」（${to}）から、ホームへ戻れない`);
    if (p.errors.length > was) throw new Error(`「${k}」（${to}）を開いたら、エラーが出た`);
  }
});

for (const c of CHARACTERS) step(`第一話：${c.id}`, async (p) => {
  await toHome(p, { ...TUTORIAL, [SAVE_KEY]: JSON.stringify({ lv: 1, char: c.id }) }); await heavy(p);
  await press(p, 'story');
  const seen = [];
  // 小話・登場のムービーは、少し見てから送る
  for (let i = 0; i < 60; i += 1) { const now = await p.ev(scene); if (seen.at(-1) !== now) seen.push(now); if (now === 'play') break; await sleep(700); if (now !== 'home') await p.tap('Escape'); }
  if (seen.at(-1) !== 'play') throw new Error(`話が始まらない（${seen.join(' → ')}）`);
  if (!seen.includes('prologue')) throw new Error(`話の前の小話が出ない（${seen.join(' → ')}）`);
  await p.until("window.__app.scene.world && window.__app.scene.world.player", 10000, '自機がいない');
  const who = await p.ev("Promise.all([S.mod('characters.js'), S.mod('assets.js')]).then(([c, a]) => ({ id: c.currentChar(a.assets).id, name: window.__app.scene.world.level.name, x: window.__app.scene.world.player.x }))");
  if (who.id !== c.id) throw new Error(`「${c.id}」でなく「${who.id}」で始まった`);
  if (!who.name.startsWith('第一話')) throw new Error(`第一話でなく「${who.name}」が始まった`);
  // 数秒、右へ走って、攻撃・飛び道具・跳ぶ
  await p.down('ArrowRight');
  try {
    for (const k of ['Space', 'KeyX', 'KeyX', 'KeyC', 'Space', 'KeyX']) { await p.tap(k); await sleep(300); }
    await p.until(`window.__app.scene.world && window.__app.scene.world.player.x - ${who.x} > 200`, 15000, '右へ走れない');
    await p.until(`${scene} !== 'play' || window.__app.scene.world.time > 5`, 30000, 'ゲームの時間が進まない');
  } finally { await p.up('ArrowRight'); }
  const end = await p.ev(scene); if (end !== 'play') throw new Error(`遊んでいる途中で「${end}」になった`);
  await painted(p, '話の画面');
});

const only = typeof args.only === 'string' ? args.only.split(',').filter(Boolean) : [];
const todo = steps.filter((s) => !only.length || only.some((w) => s.name.includes(w)));
if (args.list) { console.log(todo.map((s) => s.name).join('\n')); process.exit(0); }
if (!todo.length) { console.error('当てはまる項目が無い'); process.exit(2); }

const siteVersion = async () => { const r = await fetch(`${url}version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`version.json が ${r.status}`); return r.json(); };
const mainMoved = () => { try { return execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: path.dirname(fileURLToPath(import.meta.url)), encoding: 'utf8' }).split(/\s/)[0] !== args.sha; } catch (e) { console.log(`main の先頭を確かめられない：${e.message}`); return false; } };
const results = [], t00 = Date.now(), caught = new Map(); // caught：ゲームの集め口（src/trouble.js）に入ったエラーの、種類ごとの回数。画面に出なかった、害の無い物も数える
let site = null, overtaken = false;
function record(name, t0, error, extra = {}) { const r = { name, ok: !error, ms: Date.now() - t0, detail: error ? String(error.message || error) : '', ...extra }; results.push(r); console.log(`${r.ok ? '○' : '×'} ${(r.ms / 1000).toFixed(1).padStart(6)}秒  ${name}${r.first ? `　（1回目は失敗：${r.first}）` : ''}${r.detail ? `\n${r.detail}` : ''}`); }

// 1. 版：公開先が、いま組んだ物と同じになっているか
{
  const t0 = Date.now(), want = args.built ? JSON.parse(fs.readFileSync(path.join(String(args.built), 'version.json'), 'utf8')) : null, end = t0 + Number(args.wait || 300) * 1000;
  let err = null;
  for (;;) {
    err = null;
    try {
      site = await siteVersion();
      const html = await (await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' })).text(), inHtml = (/var BUILD = '([0-9a-f]*)'/.exec(html) || [])[1];
      if (want && site.build !== want.build) err = new Error(`公開先は ${site.v}（${site.build}）、main は ${want.v}（${want.build}）`);
      else if (inHtml !== site.build) err = new Error(`index.html の目印（${inHtml}）と version.json（${site.build}）が違う`);
    } catch (e) { err = e; if (!want && !args.built && /404/.test(e.message)) { err = null; site = { v: '（組んでいない物）', build: '' }; } }
    if (err && want && args.sha) overtaken = mainMoved(); // main がもう進んでいたら、待たない。次の見回りが見る
    if (!err || overtaken || Date.now() > end || !want) break;
    await sleep(10000);
  }
  record(want ? '版：公開先が main と同じ' : '版：version.json と index.html がそろっている', t0, overtaken ? null : err);
}

if (!overtaken) {
  if (args.shots) fs.mkdirSync(String(args.shots), { recursive: true });
  const br = await launch({ exe: typeof args.browser === 'string' ? args.browser : '' });
  for (const s of todo) {
    const t0 = Date.now(); let error = null, first = '', shot = '';
    for (let n = 1; n <= 2; n += 1) {
      let p = null; error = null;
      try {
        p = await br.page(); p.shots = args.shots ? String(args.shots) : '';
        await s.run(p);
        if (p.errors.length) throw new Error('コンソールにエラーが出た');
      } catch (e) { error = new Error([e.message, ...(p ? [...new Set(p.errors)].slice(0, 5) : [])].join('\n')); }
      if (p && args.shots) { shot = `${s.name.replace(/[^\p{L}\p{N}.-]+/gu, '_')}.jpg`; await p.shot(path.join(String(args.shots), shot)).catch(() => { shot = ''; }); }
      if (p) for (const x of await p.ev('(window.__app?.trouble?.list || []).map((x) => ({ k: `[${x.where}] ${x.text}${x.at[0] ? ` ${x.at[0]}` : ""}`, n: x.n }))').catch(() => [])) caught.set(x.k, (caught.get(x.k) || 0) + x.n);
      if (p) await p.close();
      if (!error) break;
      if (n === 1) { first = error.message.split('\n').slice(0, 2).join('／').slice(0, 300); error = null; await sleep(3000); }
    }
    record(s.name, t0, error, { ...(first ? { first } : {}), ...(shot ? { shot } : {}) });
  }
  console.log(`集め口に入ったエラー ${[...caught.values()].reduce((a, b) => a + b, 0)}回　${caught.size}種類${[...caught].map(([k, n]) => `\n  ${n}回 ${k}`).join('')}`);
  console.log(`落とした量 ${(br.bytes() / 1e6).toFixed(1)}MB`);
  await br.close();
  // 見ている間に公開が進んでいたら、途中の失敗は当てにならない。次の見回りにまかせる
  if (results.some((r) => !r.ok) && args.sha) { try { overtaken = (await siteVersion()).build !== site.build; } catch { /* 読めないなら、そのまま失敗として知らせる */ } }
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length}項目 ${((Date.now() - t00) / 1000).toFixed(0)}秒　失敗 ${bad.length}件${overtaken ? '（途中で次の公開に追いこされたので、当てにしない）' : ''}`);
if (args.out) fs.mkdirSync(path.dirname(path.resolve(String(args.out))), { recursive: true }); // 追いこされて何も見なかった回は、写しのフォルダも出来ていない
if (args.out) fs.writeFileSync(String(args.out), JSON.stringify({ kind: 'smoke', url, v: site && site.v, build: site && site.build, overtaken, caught: Object.fromEntries(caught), results }, null, 1));
process.exit(bad.length && !overtaken ? 1 : 0);
