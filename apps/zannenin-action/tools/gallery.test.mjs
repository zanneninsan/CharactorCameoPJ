// コレクションのジャンルの札・再生の帯・YouTube のボタンの点検。ブラウザなしで動く。
//   配置 …… 押せる大きさ（88 以上）、重なり、画面の内側
//   時刻 …… 棒の上の位置 → 秒、行ける範囲、「分:秒」
//   YouTube …… https の youtube.com・youtu.be だけを受ける
//   通し（tools/gallery-play.mjs）…… 本物のゲームで、切り替え・となりへ送る・棒・一時停止・閉じ方（動画と音は代用品）
// 使い方：node --test apps/zannenin-action/tools/gallery.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { UI, timeAt, clampTime, clockText, button, TUBE_LABEL, WATCH_LABEL } = await import('../src/gallery-movie.js');
const { youtubeOf } = await import('../src/gacha-prizes.js');
const { NAV } = await import('../src/ui.js');

test('再生の帯：押せる大きさで、重ならず、画面の内側にある', () => {
  const all = { seek: UI.seek.hit, play: UI.play.hit, close: UI.close.hit, tube: UI.tube.hit };
  for (const [k, r] of Object.entries(all)) {
    assert.ok(r.w >= NAV && r.h >= NAV, `${k} が小さい（${r.w}×${r.h}）`);
    assert.ok(r.x >= 0 && r.y >= UI.top && r.x + r.w <= 1280 && r.y + r.h <= 720, `${k} が画面の外か、絵の所に掛かる`);
    for (const [j, q] of Object.entries(all)) if (j !== k) assert.ok(r.x + r.w <= q.x || q.x + q.w <= r.x || r.y + r.h <= q.y || q.y + q.h <= r.y, `${k} と ${j} が重なる`);
  }
});
test('時刻：棒の両はしと、まん中。はみ出しても、範囲の中', () => {
  assert.equal(timeAt(UI.seek.x0, 200), 0); assert.equal(timeAt(UI.seek.x1, 200), 200); assert.equal(timeAt((UI.seek.x0 + UI.seek.x1) / 2, 200), 100);
  assert.equal(timeAt(-50, 200), 0); assert.equal(timeAt(5000, 200), 200);
  assert.equal(clampTime(-3, 200), 0); assert.equal(clampTime(500, 200), 199); assert.equal(clampTime(5, 0), 0); assert.equal(clampTime(NaN, 200), 0); assert.equal(clampTime(0.7, 0.5), 0);
  assert.equal(clockText(0), '0:00'); assert.equal(clockText(65.9), '1:05'); assert.equal(clockText(600), '10:00'); assert.equal(clockText(NaN), '0:00');
});
test('YouTube の URL：https の youtube.com と youtu.be だけ', () => {
  const of = (youtube) => youtubeOf({ data: { youtube } });
  for (const u of ['https://www.youtube.com/watch?v=abc', 'https://youtube.com/watch?v=abc', 'https://m.youtube.com/watch?v=abc', 'https://youtu.be/abc']) assert.equal(of(u), u);
  for (const u of [undefined, null, '', 5, 'abc', 'http://youtu.be/abc', 'https://youtube.com.example.com/x', 'https://example.com/?u=https://youtu.be/abc', 'javascript:alert(1)', 'https://a:b@youtu.be/abc', 'https://youtu.be:8443/abc', 'https://notyoutube.com/abc']) assert.equal(of(u), '', String(u));
  assert.equal(youtubeOf({}), ''); assert.equal(youtubeOf(null), '');
});
test('YouTube の札：外部サイトの印が付き、字と重ならない。ほかの札には付かない', () => {
  const out = []; let align = 'left';
  const g = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (s) => ({ width: [...s].length * 21 }) : k === 'fillText' ? (s, x) => out.push({ s, x0: align === 'center' ? x - [...s].length * 10.5 : x, x1: align === 'center' ? x + [...s].length * 10.5 : x + [...s].length * 21 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (_, k, v) => { if (k === 'textAlign') align = v; return true; } });
  for (const [label, w] of [[TUBE_LABEL, 600], [WATCH_LABEL, 600]]) {
    out.length = 0; button(g, { x: 100, y: 0, w, h: 50 }, label, '', '', 'https://youtu.be/kensa');
    const ext = out.find((o) => o.s === '外部サイト'), text = out.find((o) => o.s === label); assert.ok(ext && text, '印か、字が無い'); assert.ok(text.x0 >= 100 && ext.x1 <= 100 + w, '札からはみ出す'); assert.ok(text.x1 < ext.x0, '字と印が重なる');
  }
  out.length = 0; button(g, UI.close, 'とじる'); assert.deepEqual(out.map((o) => o.s), ['とじる']);
});
test('通し：ジャンル・再生・YouTube', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/gallery-play.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', timeout: 120000 });
  assert.match(stdout, /ok 全部集めた人/);
});
