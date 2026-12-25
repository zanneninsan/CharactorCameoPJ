// アカウントの画面を、1つずつ出す（画面の確かめ用。公開へは写らない）。確認用サーバーで開いて、コンソールで
//   const v = await import('/tools/account-view.js'); await v.start(); await v.go('ask');
// 名前：settings / login / wait / blocked / net / inapp / on / erase / relogin / ask / kept / keep。雲は偽物（tools/cloud-fake.js）。このブラウザの記録は、書きかわる。
// 枠が隠れてコマが間引かれるときも進むように、コマを自分で送る。
import '/tools/test-helper.js';
import * as fake from '/tools/cloud-fake.js';
import { cloud } from '/src/cloud.js';
import { save, cleanRecord } from '/src/save.js';
import { tutorialFlag } from '/src/tutorial-flag.js';

// スクリプトからの操作は「人が押した」と数えられず、小窓の口が（正しく）断る。この道具の中だけ、押したことにする
Object.defineProperty(navigator, 'userActivation', { value: { isActive: true }, configurable: true });
const app = window.__app, tick = window.__tick, nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const run = async (n = 12) => { for (let i = 0; i < n; i += 1) { tick(3); await nap(15); } };
const labels = () => window.__menu.items.map((r) => r.label);
export async function pick(head) {
  const i = labels().findIndex((l) => l.startsWith(head));
  if (i < 0) throw new Error(`行が無い：${head}（${labels().join(' / ')}）`);
  window.__menu.index = i; window.tapk('Enter'); await run();
}
const HERE = { cleared: { s1: true, s2: true }, coins: 420, grow: { zannenin: { lv: 7, exp: 3, skills: { doubleJump: 1 } } }, seals: { s1: 3 } };
const THERE = { cleared: { s1: true, s2: true, s3: true, s4: true, s5: true }, coins: 1280, grow: { zannenin: { lv: 12, exp: 0, skills: {} } }, seals: { s1: 7, s2: 3 }, medals: { a: true } };
let sh = null;
export async function start() {
  tutorialFlag.mark('skip'); await fake.off(); localStorage.removeItem('zanact.cloud.v1'); localStorage.removeItem('zanact.cloud.backup');
  save.data = cleanRecord(HERE); save.store(); sh = await fake.show(app, { delay: 1 }); await run(); return labels();
}
export async function go(name) {
  if (sh) { sh.server.down = ''; sh.server.popup = ''; }
  if (name === 'settings') { await start(); return labels(); }
  if (name === 'login') { await start(); await pick('アカウント'); await run(20); return labels(); }
  if (name === 'wait') { await go('login'); sh.server.delay = 100000; await pick('Google'); return labels(); }
  if (name === 'net') { await start(); sh.server.down = 'unavailable'; await pick('アカウント'); await run(20); return labels(); }
  if (name === 'blocked') { await go('login'); sh.server.popup = 'popup-blocked'; await pick('Google'); await run(20); return labels(); }
  if (name === 'inapp') { const ua = navigator.userAgent; Object.defineProperty(navigator, 'userAgent', { value: `${ua} Line/15.0`, configurable: true }); return go('login'); }
  await go('login'); await pick('Google'); await run(30);
  if (name === 'on') return labels();
  if (name === 'erase' || name === 'relogin') { await pick('アカウントと記録を消す'); if (name === 'relogin') { sh.dev.fresh = false; await pick('アカウントと記録を消す'); await run(20); } return labels(); }
  await fake.other(THERE); save.data.coins = 455; save.store(); await cloud.saveNow(); app.go('title'); await run(30);
  if (name === 'ask') { window.tapk('ArrowDown'); return [app.sceneName, ...labels()]; }
  await pick('クラウドの記録を使う'); await run(20); app.go('account'); await run(20);
  if (name === 'kept') return labels();
  await pick('選ばなかった記録へ戻す'); return labels();
}
