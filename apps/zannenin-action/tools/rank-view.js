// ランキングとプロフィールの画面を、1つずつ出す（画面の確かめ用。公開へは写らない）。tools/rank-look.mjs が使う。手で見るなら、確認用サーバーで開いて、コンソールで
//   const v = await import('/tools/rank-view.js'); await v.go('far');
// 名前は下の SHOTS。雲は偽物（tools/cloud-fake.js）。このブラウザの記録は、書きかわる。
import '/tools/test-helper.js';
import * as fake from '/tools/cloud-fake.js';
import { cloud } from '/src/cloud.js';
import { save, cleanRecord } from '/src/save.js';
import { tutorialFlag } from '/src/tutorial-flag.js';
import { CHARACTERS } from '/src/characters.js';
import { assets } from '/src/assets.js';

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
  tutorialFlag.mark('skip'); app.go('home'); await fake.off(); for (const k of ['zanact.cloud.v1', 'zanact.cloud.backup', 'zanact.cloud.rank']) localStorage.removeItem(k);
  save.data = cleanRecord(rec); save.store(); sh = await fake.show(null, { delay: 1, gap: 0 }); Object.assign(sh.server.ranks, people(n)); sh.server.last = 5000;
  for (const c of CHARACTERS) await assets.loadLazy(`icon/face-${c.id}`, `assets/icons/face-${c.id}.webp`);
  if (login) { await cloud.prepare(); await cloud.login(); await run(); await cloud.saveNow(); }
}
const rank = async (board = 0) => { app.go('home'); await run(2); app.go('rank'); await run(20); for (let i = 0; i < 6 && app.scene.board !== ['lvAll', 'lv', 'coins', 'clears', 'feats', 'coll'][board]; i += 1) window.tapk('ArrowRight'); await run(20); };
export const SHOTS = {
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
  hide: async () => { await start({ ...REC, profile: { ...REC.profile, hide: true } }); await rank(0); },
  fail: async () => { await start(); sh.server.down = 'unavailable'; await rank(0); },
  loading: async () => { await start(); app.go('home'); await run(2); sh.server.delay = 1e6; app.go('rank'); await run(6); },
  profile: async () => { await start(); app.go('profile'); await run(12); },
  icons: async () => { await start(); app.go('profile'); await run(4); window.tapk('ArrowRight'); window.tapk('ArrowRight'); await run(8); },
  nameless: async () => { await start({ ...REC, profile: {} }, { login: false }); app.go('profile'); await run(12); },
  longname: async () => { await start({ ...REC, profile: { name: '満足教信徒代表見習い', icon: 'face-nike' } }); app.go('profile'); await run(4); window.prompt = () => 'あいうえおかきくけこさ'; window.tapk('Enter'); await nap(150); await run(12); },
  account: async () => { await start(); app.go('account'); await run(20); },
  // 「載らない」にして、消せないままログアウトしたときの知らせ
  left: async () => { await start(); app.go('account'); await run(20); sh.server.down = 'unavailable'; cloud.rank.show(false); await run(10); window.__menu.index = window.__menu.items.findIndex((x) => x.label === 'ログアウト'); window.tapk('Enter'); await run(60); },
  login: async () => { await start(REC, { login: false }); app.go('account'); await run(20); },
};
export async function go(name) { await SHOTS[name](); tick(1); return `${app.sceneName} ${app.scene.state || ''} ${app.scene.focus || ''}`; }
