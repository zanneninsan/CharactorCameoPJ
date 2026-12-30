// ランキングとプロフィールの画面を、1つずつ出す（画面の確かめ用。公開へは写らない）。tools/rank-look.mjs が使う。手で見るなら、確認用サーバーで開いて、コンソールで
//   const v = await import('/tools/rank-view.js'); await v.go('far');
// 名前は下の SHOTS。雲は偽物（tools/cloud-fake.js）。このブラウザの記録は、書きかわる。
import '/tools/test-helper.js';
import * as fake from '/tools/cloud-fake.js';
import { cloud } from '/src/cloud.js';
import { save, cleanRecord } from '/src/save.js';
import { askCard } from '/src/dialog.js';
import { tutorialFlag } from '/src/tutorial-flag.js';
import { CHARACTERS } from '/src/characters.js';
import { assets } from '/src/assets.js';
import { ICONS } from '/src/icons.js';
import { PRIZES } from '/src/gacha-prizes.js';

Object.defineProperty(navigator, 'userActivation', { value: { isActive: true }, configurable: true }); // 小窓の口が断らないように、この道具の中だけ、押したことにする
const app = window.__app, tick = window.__tick, nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const run = async (n = 10) => { for (let i = 0; i < n; i += 1) { tick(6); await nap(12); } };
const NAMES = ['あいうえおかきくけこ', '👨‍👩‍👧‍👦と🐸🎉', 'まんぞく太郎', '', 'WWWWWWWWWW', '夜ふかし名人', '運営', 'Zoë', '한국어이름', '金貨あつめ', '😀😃😄😁😆😅😂🙂🙃😉', 'ｶﾀｶﾅ', '最後の一葉', '', 'もち'];
const people = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => {
  const lv = Object.fromEntries(CHARACTERS.map((c, k) => [c.id, 50 - ((i * (k + 1)) % 48)]).filter(([, v]) => v > 1));
  return [String(101 + i * 7), { name: NAMES[i % NAMES.length], icon: i === 5 ? 'face-himitsu' : `face-${CHARACTERS[(i * 4 + 4) % CHARACTERS.length].id}`, lvAll: 450 - i * 6, lv, coins: 1234567 - (i >> 1) * 23456, clears: 940 - i * 13, feats: 105 - i * 2, coll: 99 - i * 2, v: '0.25.0', at: 1 }];
}));
const REC = { coins: 40000, cleared: { s1: true }, total: { clears: 31 }, grow: { zannenin: { lv: 21 }, erise: { lv: 7 } }, profile: { name: 'ためしの名前', icon: 'face-oto' } };
let sh = null;
async function start(rec = REC, { n = 44, login = true } = {}) {
  tutorialFlag.mark('skip'); app.go('home'); await fake.off(); for (const k of ['v1', 'backup', 'owner', 'base', 'rank', 'turn', 'tags', 'shelf', 'known']) localStorage.removeItem(`zanact.cloud.${k}`); // 前の場面のログインの印を残さない
  save.data = cleanRecord(rec); save.store(); sh = await fake.show(null, { delay: 1, gap: 0 }); Object.assign(sh.server.ranks, people(n)); sh.server.last = 5000;
  for (const c of CHARACTERS) await assets.loadLazy(`icon/face-${c.id}`, `assets/icons/face-${c.id}.webp`);
  if (login) { await cloud.prepare(); await cloud.login('link'); await run(); await cloud.saveNow(); }
}
const ask = async () => { app.go('profile'); await run(4); window.__menu.index = 0; window.tapk('Enter'); await nap(150); tick(2); return askCard(); };
const rank = async (board = 0) => { app.go('home'); await run(2); app.go('rank'); await run(20); for (let i = 0; i < 6 && app.scene.board !== ['lvAll', 'lv', 'coins', 'clears', 'feats', 'coll'][board]; i += 1) window.tapk('ArrowRight'); await run(20); };
// ガチャの景品のアイコン（src/icons-gacha.js）。upa：第十九話を終えた人として、うーぱも持つ
const PRIZE = ICONS.filter((i) => i.get === 'gacha'), got = (upa, all = false) => ({ ...REC, cleared: { s1: true, ...(upa && { s19: true }) }, gacha: { got: Object.fromEntries((all ? PRIZES.map((p) => p.id) : PRIZE.map((i) => `icon-${i.id}`)).map((id) => [id, 1])) } });
const warm = async () => { for (const i of PRIZE) await assets.loadLazy(`icon/${i.id}`, i.img); };
const face = (name, icon) => ({ ...got(true), profile: { name, icon } });
const list = async (id) => { app.go('gachalist', {}); await run(4); const s = app.scene, i = s.order.findIndex((p) => p.id === id); s.show(i); await run(20); };
const pull = async (...ids) => { app.go('gacha', { results: ids.map((id, i) => ({ id, isNew: i % 3 !== 2, dup: i % 3 === 2, coins: i % 3 === 2 ? 20 : 0 })), fast: true, next: () => {} }); await run(60); };
const withIcons = async (upa) => { await start(got(upa)); await warm(); Object.values(sh.server.ranks).forEach((r, i) => { r.icon = PRIZE[(i * 7) % PRIZE.length].id; }); };
export const SHOTS = {
  // アイコンの景品：プロフィール（全部持っている・いちばん下）、ほかの人の板（うーぱを見せる前とあと）、コレクション、大きい表示、引いたとき、出るもの
  owned: async () => { await start(got(true)); await warm(); app.go('profile'); await run(12); },
  ownedend: async () => { await start(face('ためしの名前', 'nike-imo')); await warm(); app.go('profile'); await run(4); window.tapk('ArrowRight'); for (let i = 0; i < 15; i += 1) window.tapk('ArrowDown'); await run(20); },
  board: async () => { await withIcons(false); await rank(0); },
  boardupa: async () => { await withIcons(true); await rank(0); },
  list: async () => { await start(got(true)); await warm(); app.go('gachalist', {}); await run(20); },
  listsome: async () => { await start({ ...REC, gacha: { got: { 'icon-zan-calm': 1, 'icon-nike-imo': 2, 'icon-foe-slime': 1 } } }); await warm(); app.go('gachalist', {}); await run(20); },
  big: async () => { await start(got(true)); await warm(); await list('icon-zan-calm'); },
  bignike: async () => { await start(got(true)); await warm(); await list('icon-nike-imo'); },
  get: async () => { await start(got(true)); await warm(); await pull('icon-nike-imo'); },
  getdup: async () => { await start(got(true)); await warm(); app.go('gacha', { results: [{ id: 'icon-erise-grin', isNew: false, dup: true, coins: 40 }], fast: true, next: () => {} }); await run(60); },
  ten: async () => { await start(got(true)); await warm(); await pull('icon-zan-calm', 'icon-upa-nap', 'bg-harbor', 'icon-nike-good', 'erise-cutin-tea', 'icon-foe-octo', 'icon-item-ramen', 'icon-oto-nui', 'icon-niku-smile', 'icon-mahou-mini-wand'); },
  odds: async () => { await start({ ...got(true, true), met: { boss5: true }, entry: { mahou: true, vanilla: true } }); app.go('gachabox'); await run(4); window.__menu.index = window.__menu.items.findIndex((x) => x.label === '出るもの'); window.tapk('Enter'); await run(12); },
  machine: async () => { await start(got(true, true)); app.go('gachabox'); await run(20); },
  home: async () => { await start(); save.data.told = ''; app.go('home', { at: 'rank' }); await run(20); },
  top: async () => { await start({ ...REC, coins: 1200000 }); await rank(2); },
  far: async () => { await start(); await rank(0); },
  farend: async () => { await start(); await rank(0); for (let i = 0; i < 12; i += 1) window.tapk('ArrowDown'); await run(20); },
  lv: async () => { await start(); await rank(1); window.tapk('ArrowUp'); await run(8); },
  feats: async () => { await start(); await rank(4); },
  coll: async () => { await start({ ...REC, gacha: { got: {} } }); await rank(5); },
  few: async () => { await start(REC, { n: 2 }); await rank(3); },
  none: async () => { await start({ profile: { ...REC.profile, hide: true } }, { n: 0 }); await rank(3); },
  out: async () => { await start(REC, { login: false }); await rank(0); },
  outlv: async () => { await start(REC, { login: false }); await rank(1); },
  outold: async () => { await start(REC, { login: false }); sh.server.open = false; await rank(0); }, // ルールが前のまま
  // デバッグで書きかえた記録の人：ホームの印、ランキングの知らせ（ログインしていない・している）
  homebarred: async () => { await start({ ...REC, debugged: true }); save.data.told = ''; app.go('home', { at: 'rank' }); await run(20); },
  barredout: async () => { await start({ ...REC, debugged: true }, { login: false }); await rank(0); window.tapk('Enter'); await run(4); },
  barred: async () => { await start({ ...REC, debugged: true }); await rank(1); },
  hide: async () => { await start({ ...REC, profile: { ...REC.profile, hide: true } }); await rank(0); },
  fail: async () => { await start(); sh.server.down = 'unavailable'; await rank(0); },
  loading: async () => { await start(); app.go('home'); await run(2); sh.server.delay = 1e6; app.go('rank'); await run(6); },
  profile: async () => { await start(); app.go('profile'); await run(12); },
  icons: async () => { await start(); app.go('profile'); await run(4); window.tapk('ArrowRight'); window.tapk('ArrowRight'); await run(8); },
  nameless: async () => { await start({ ...REC, profile: {} }, { login: false }); app.go('profile'); await run(12); },
  // 名前の札（src/dialog.js の askText）：開いたところ・だめな名前・名前が無い人
  ask: async () => { await start(); await ask(); },
  askbad: async () => { await start(); const c = await ask(); c.field.value = 'あいうえおかきくけこさ'; c.field.dispatchEvent(new Event('input')); c.decide(); },
  askempty: async () => { await start({ ...REC, profile: {} }, { login: false }); await ask(); },
  askshare: async () => { await start(); app.go('userlevels'); await run(4); window.__menu.index = window.__menu.items.findIndex((x) => x.label.startsWith('共有コード')); window.tapk('Enter'); await nap(150); },
  longname: async () => { await start({ ...REC, profile: { name: '満足教信徒代表見習い', icon: 'face-nike' } }); app.go('profile'); await run(12); },
  account: async () => { await start(); app.go('account'); await run(20); },
  // 「載らない」にして、消せないままログアウトしたときの知らせ
  left: async () => { await start(); app.go('account'); await run(20); sh.server.down = 'unavailable'; cloud.rank.show(false); await run(10); window.__menu.index = window.__menu.items.findIndex((x) => x.label === 'ログアウト'); window.tapk('Enter'); await run(4); window.__menu.index = 1; window.tapk('Enter'); await run(60); },
  login: async () => { await start(REC, { login: false }); app.go('account'); await run(20); },
};
export async function go(name) { await SHOTS[name](); tick(1); return `${app.sceneName} ${app.scene.state || ''} ${app.scene.focus || ''}`; }
