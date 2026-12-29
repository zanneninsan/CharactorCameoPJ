// コインショップを、本物のブラウザ（表示なしの Chrome か Edge）で通し、画面の写しを残す。PC（キーとマウス）と、横持ちのスマホのふり（指）。
// 使い方：node tools/coin-shop-shots.mjs [--out 出力先（省くと _demo/coin-shop）] [--port 4896] [--only pc|phone]
// 見る事：ホームから入る → チケットをもらって金貨が減る → アイコンをもらう → プロフィールで選べる → もどる。コンソールのエラー0件。見ばえの良し悪しは、写しを人が見る
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const out = path.resolve(opt('out', path.join(ROOT, '_demo/coin-shop'))), port = Number(opt('port', 4896)), only = opt('only', ''), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
process.once('exit', () => server.kill());
const br = await launch({ size: '1300,800' });
const SAVE = { lv: 9, coins: 3480, char: 'zannenin', cleared: { s1: true, s2: true, s3: true }, gacha: { tickets: 2, got: { 'icon-item-ramen': 1 }, seed: 77 } };
const STORE = { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}', 'zanact.save.v1': JSON.stringify(SAVE) };

async function start(phone) {
  const p = await br.page();
  await p.to('Emulation.setDeviceMetricsOverride', phone ? { width: 740, height: 360, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  if (phone) await p.to('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.open(`http://localhost:${port}/`, STORE);
  await p.until("window.__app && window.__app.sceneName === 'title' && window.__app.heavyReady", 90000, '題名まで進まない');
  await p.ev("window.S = window.__app.scenes.coinshop; window.__app.go('home'); true"); await sleep(400);
  // 引きついだ知らせの札（昔の形の記録なので出る）を閉じる
  for (let i = 0; i < 10 && await p.ev('window.__app.scene.busy'); i += 1) { await sleep(600); await p.tap('Enter'); }
  const at = async (q) => p.ev(`(() => { const q = ${q}, r = document.getElementById('game').getBoundingClientRect(); return [r.left + (q.x + q.w / 2) / 1280 * r.width, r.top + (q.y + q.h / 2) / 720 * r.height]; })()`);
  const press = async (q) => {
    const [x, y] = await at(q);
    if (phone) { await p.to('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(60); await p.to('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await p.click(x, y);
    await sleep(450); // 札は、手を止めてからの一押しだけを受ける
  };
  const has = () => p.ev("import('/src/save.js').then(({ save }) => [save.data.coins, save.data.gacha.tickets])");
  const home = (k) => `window.__app.scenes.home.items.find((i) => i.key === '${k}')`, good = (id) => `S.cells.find((c) => c.id === '${id}').hit`;
  const is = async (js, want, what) => assert.deepEqual(await p.ev(js), want, what);
  return { p, press, has, home, good, is };
}
async function pass(phone) {
  const { p, press, has, home, good, is } = await start(phone), name = phone ? 'phone' : 'pc', shot = (n) => p.shot(path.join(out, `${n}.jpg`)), twice = async (q) => { await press(q); if (phone) await press(q); };
  await sleep(600); await shot(`home-${name}`);
  await press(home('coinshop')); await is('window.__app.sceneName', 'coinshop', '店に入れない'); await sleep(900);
  if (phone) { await press(good('icon-zan-moon')); await is('S.phase', 'list', '指の1回目で、札が出た'); }
  await shot(phone ? '3-phone' : '1-pc');
  await twice(good('ticket-1')); await is('S.phase', 'ask', '確かめが出ない'); await press('S.buttons[0]'); await is('S.phase', 'got'); assert.deepEqual(await has(), [3230, 3]); await shot(`got-ticket-${name}`);
  await press('S.buttons[1]'); await is('S.phase', 'list');
  await twice(good('icon-zan-moon')); await is('S.phase', 'ask'); await sleep(300); await shot(phone ? 'ask-phone' : '2-ask'); await press('S.buttons[0]'); assert.deepEqual(await has(), [1230, 3]); await sleep(300); await shot(`got-icon-${name}`);
  await press('S.buttons[0]'); await press(good('icon-zan-point')); await is('S.phase', 'list'); await sleep(200); await shot(`short-${name}`);
  assert.deepEqual(await p.ev("(() => { const d = JSON.parse(localStorage.getItem('zanact.save.v1')); return [d.coins, d.gacha.tickets, d.gacha.bought['icon-zan-moon']]; })()"), [1230, 3, true], '記録されていない');
  await press('S.backHit'); await is('window.__app.sceneName', 'home', 'もどれない'); await is('window.__app.scene.cur', 'coinshop');
  await is("import('/src/icons.js').then((m) => m.ownedIcons().some((i) => i.id === 'zan-moon'))", true, 'プロフィールで選べない');
  await p.ev("window.__app.go('profile'); true"); await sleep(900); await shot(`profile-${name}`);
  assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []); await p.close(); console.log(`ok ${name}`);
}
try { if (only !== 'phone') await pass(false); if (only !== 'pc') await pass(true); console.log(`写し：${out}`); } catch (e) { console.error(e); process.exitCode = 1; } finally { await br.close(); server.kill(); }
