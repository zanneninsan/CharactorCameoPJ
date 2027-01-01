// 大きく立たせたキャラの絵が、札・ボタン・字・印に掛からないかの点検（本物の画面。画面は出さない）。tools/stand.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/stand-play.mjs [--touch] [--list]   --list：掛かっている所を全部書き出すだけ（落とさない）。画面を足したら、VIEWS に1行足す
// きっかけ（2027-01-02 の報告、0.28.9）：「ものがたり」で、エリセの上げた手が章の札に、髪が金の印に掛かっていた。
import assert from 'node:assert/strict';
import { record } from './stand-rec.mjs';

const LIST = process.argv.includes('--list');
const SLACK = 2; // この幅（px）までの重なりは、絵のふちのぼかしと見なす

export default async function run(errors) {
  const app = window.__app, tick = window.__tick;
  const { save, cleanRecord } = await import('/src/save.js');
  const { assets } = await import('/src/assets.js');
  const { CHARACTERS, colorsOf, currentChar } = await import('/src/characters.js');
  for (let i = 0; i < 1000 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const looks = CHARACTERS.flatMap((c) => [[c, null], ...colorsOf(c).map((col) => [c, col])]);
  for (const [c, col] of looks) assert.ok(col ? await assets.loadSkin(col.key, c.key) : await assets.loadChar(c.key), `${c.name} の絵が読めない`);

  // 見張る絵：全キャラの、全部の動きの絵
  const people = new Map();
  for (const [c, col] of looks) for (const [name, s] of Object.entries(assets.sheets)) { const k = col ? col.key : c.key; if (name.startsWith(`${k}p-`)) people.set(s.img, { name, sheet: s }); }

  const cols = (c) => (c.anim?.idle ? assets.sheet(`${c.key}${c.anim.idle.sheet}`).n : 2);
  const step = (c) => (c.anim?.idle ? 60 / (c.anim.idle.fps || 8) : 60 / 1.6);
  // 画面：[名前, 開く, 見る前にすること（あれば、並びで全部見る）]
  const VIEWS = [
    ['ホーム', 'home'], ['話えらび', 'select'], ['話えらび（第二章）', 'select', () => window.tapk('ArrowRight')],
    ...Array.from({ length: 8 }, (_, i) => [`うでだめし（${i + 1}行目）`, 'challenge', () => { window.__menu.index = i; }]),
    ['布教所', 'shop'], ['キャラクター', 'chars'], ['実績の板', 'chars', null, { feats: true }],
  ];
  // 横持ちのスマホ：移動スティックが重なる範囲（644×360 の実測）。一覧の行と説明の文が、右へ寄る
  if (process.argv.includes('--touch')) Object.defineProperty(app, 'padZone', { get: () => ({ x: 190, y: 526, r: 127.5, hit: 170 }) });
  const bad = new Map(); let seen = 0;
  for (const [c, col] of looks) {
    save.data = cleanRecord({ char: c.id === 'zannenin' ? '' : c.id, coins: 99999, cleared: { s1: true } });
    save.data.told = ''; save.data.moved = ''; // ホームの、1度だけ出る知らせの札
    save.data.feats = { [c.id]: { st: { s1: true }, kills: 999, combo: 99, boss: 9, s: true, nd: true, hard: true, sp: true } }; // 色ちがいが開く数
    if (col) save.data.colors = { [c.id]: col.id };
    const me = currentChar(assets); assert.equal(me.skey, col ? col.key : c.key, `${c.name}：色が替わらない`);
    for (const [name, scene, set, params] of VIEWS) {
      app.go(scene, params); tick(30); if (set) { set(); tick(40); }
      for (let f = 0; f < cols(c) + 1; f += 1) {
        const ops = record((g) => app.scene.draw(g), people);
        const bodies = ops.filter((o) => o.kind === 'body');
        assert.ok(bodies.length, `${name}：キャラが描かれていない`);
        for (const b of bodies) {
          seen += 1;
          for (const o of ops) {
            if (o.kind === 'body' || o.kind === 'glow' || (o.w > 1000 && o.h > 400) || (o.w > 1200 && o.kind !== 'text')) continue;
            const w = Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x), h = Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y);
            if (w <= SLACK || h <= SLACK) continue;
            if (o.n < b.n ? o.x <= b.x && o.y <= b.y && o.x + o.w >= b.x + b.w && o.y + o.h >= b.y + b.h : o.h <= 5) continue; // 体がまるごと乗っている板（実績の板など）と、手前の飾りの線は、見ない
            const k = `${c.id}${col ? `/${col.id}` : ''}｜${name}｜${b.what.split(':')[0]}｜${o.n < b.n ? '隠す' : '手前'}｜${o.kind}:${o.what}`, was = bad.get(k);
            if (!was || was.w * was.h < w * h) bad.set(k, { w, h, at: [b.x, b.y, b.x + b.w, b.y + b.h].map(Math.round), ui: [o.x, o.y, o.x + o.w, o.y + o.h].map(Math.round) });
          }
        }
        tick(Math.ceil(step(c)));
      }
    }
  }
  const rows = [...bad].map(([k, v]) => `${k}　${Math.round(v.w)}×${Math.round(v.h)}　絵 ${v.at}　UI ${v.ui}`);
  if (LIST) { console.log(rows.join('\n')); return; }
  assert.deepEqual(rows, [], '立ち絵が、札・印・字に掛かっている（置き方は src/player-look.js の menuStand）');
  assert.deepEqual(errors, []);
  console.log(`ok 立ち絵：${looks.length}通りの見た目、${VIEWS.length}画面、のべ${seen}コマ`);
}
