// 景品の錠（src/gacha-lock.js）の画面を、1つずつ出す（画面の確かめ用。公開へは写らない）。使い方：node tools/rank-look.mjs <出力先> --view lock [--size 1280x720,644x360]
// このブラウザの記録は、書きかわる。
import '/tools/test-helper.js';
import { save, cleanRecord } from '/src/save.js';
import { PRIZES, NEEDS, needFill } from '/src/gacha-prizes.js';
import { GENRES } from '/src/gacha-types.js';
import { tabHit } from '/src/gacha-scene.js';
import { news } from '/src/news.js';

const app = window.__app, tick = window.__tick, nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const run = async (n = 10) => { for (let i = 0; i < n; i += 1) { tick(6); await nap(25); } };
// 条件を満たしていない人。ids：持っている景品（省くと全部）、met：満たしておく条件
function start(ids = PRIZES.map((p) => p.id), met = []) { news.see(); save.data = cleanRecord({ cleared: { s1: true }, coins: 1200, gacha: { tickets: 12, got: Object.fromEntries(ids.map((id) => [id, 1])) } }); Object.assign(save.data, { told: '', moved: false }); for (const k of met) needFill(k, save.data); app.go('home'); tick(2); }
const open = async (genre) => { app.go('gachalist', {}); tick(2); if (genre) { const r = tabHit(GENRES.findIndex((q) => q.id === genre)); Object.assign(app.pointer, { x: r.x + r.w / 2, y: r.y + r.h / 2, clicked: true, moved: true }); tick(1); } await run(20); };
const pick = async (id) => { const s = app.scene; s.show(s.order.findIndex((p) => p.id === id)); await run(8); };
const pull = async (...ids) => { app.go('gacha', { results: ids.map((id, i) => ({ id, isNew: i % 4 !== 3, dup: i % 4 === 3, coins: i % 4 === 3 ? 40 : 0 })), fast: true, next: () => app.go('home') }); await run(40); };
const SOME = ['pv-oto', 'mv-encore', 'song-frame', 'bg-harbor', 'zannenin-title-kv', 'upa-cutin-ultimate', 'upa-talk-before', 'icon-upa-nap', 'icon-zan-calm'];
export const SHOTS = {
  empty: async () => { start([]); await open('movie'); },                 // まっさらな記録の、映像の数
  movie: async () => { start(); await open('movie'); },                   // 見せる側の錠
  music: async () => { start(); await open('music'); },
  hide: async () => { start(SOME); await open('all'); for (let i = 0; i < 3; i += 1) window.tapk('ArrowDown'); await run(12); }, // 伏せる側の錠と、未所持
  shutshow: async () => { start(); await open('movie'); await pick('pv-oto'); },
  shuthide: async () => { start(); await open('all'); await pick('upa-talk-before'); },
  shutlong: async () => { start(); await open('all'); await pick('mv-mahou'); },
  getshow: async () => { start(SOME); await pull('pv-oto'); },
  gethide: async () => { start(SOME); await pull('upa-cutin-ultimate'); },
  ten: async () => { start(); await pull('pv-oto', 'upa-talk-before', 'bg-harbor', 'icon-zan-calm', 'song-frame', 'icon-upa-nap', 'erise-cutin-tea', 'mv-encore', 'zannenin-title-kv', 'upa-cutin-defeat'); },
  odds: async () => { start(SOME); app.go('gachabox', {}); await run(4); window.__menu.index = window.__menu.items.findIndex((x) => x.label === '出るもの'); window.tapk('Enter'); await run(6); },
  result: async () => { start(SOME); app.go('result', { from: 'story', stageId: 's2', stats: { name: '第二話', time: 80, kills: 12, maxCombo: 20, coins: 30, deaths: 0 }, rec: { rank: 'A', score: 80, medals: [] }, gacha: { mode: 'quick', results: [{ id: 'upa-cutin-ultimate', isNew: true }] }, retry() {} }); await run(50); },
  homenew: async () => { start(); needFill('oto', save.data); app.go('home'); await run(20); },   // 条件を満たしたあと
  opened: async () => { start(); needFill('oto', save.data); await open(); },
  all: async () => { start(undefined, Object.keys(NEEDS)); await open('movie'); },
};
export async function go(n) { await SHOTS[n](); return app.sceneName; }
