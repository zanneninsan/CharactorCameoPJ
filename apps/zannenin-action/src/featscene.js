// キャラ別の実績の画面。キャラクターの画面の「実績を見る」から開く。2026-12-23 追加。並び・文言は仮。
// 実績の中身と数え方は src/feats.js、色ちがいの決まりは src/characters.js（colors）。
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, tracking } from './fonts.js';
import { createMenu, padFit, HEAD_DODGE } from './ui.js';
import { backdrop, heading } from './menus.js';
import { STAGES } from './levels.js';
import { playerScale, idleFrame } from './player.js';
import { CHARACTERS, currentChar, colorsOf, colorOpen, colorOf } from './characters.js';
import { FEATS, featsOf, featCount, featData, storiesDone } from './feats.js';

export function createFeatsScene(app) {
  let idx = 0, menu = null, t = 0;
  const N = CHARACTERS.length;
  // 上のキャラの見出し（押すと、そのキャラへ）。キャラが増えたら、幅を詰めて1行に収める
  const TAB = { x: 60, y: 110, w: Math.min(284, Math.floor((880 - 12 * (N - 1)) / N)), h: 36, gap: 12 };
  const tabRect = (i) => ({ x: TAB.x + i * (TAB.w + TAB.gap), y: TAB.y, w: TAB.w, h: TAB.h });
  const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
  const back = () => app.go('chars', { char: CHARACTERS[idx].id });
  const FIT_TOP = 100, FIT_LEFT = 60; // 縮めるときに止める高さ（見出しの下）と、中身の左端
  // 見ているキャラの絵（色ちがいも）を読む。読めるまでは、立ち姿を出さないだけ
  function load() {
    const c = CHARACTERS[idx];
    assets.loadChar(c.key);
    for (const col of colorsOf(c)) if (colorOpen(c, col)) assets.loadSkin(col.key, c.key);
  }
  const go = (i) => { if (i === idx) return; idx = (i + N) % N; app.audio.sfx('ui_move'); load(); };

  return {
    enter(p) {
      t = 0;
      const want = (p && p.char) || currentChar(assets).id;
      idx = Math.max(0, CHARACTERS.findIndex((c) => c.id === want));
      menu = createMenu(app, [
        ...(N > 1 ? [{ label: 'つぎのキャラ', onPick: () => go(idx + 1) }] : []),
        { label: 'もどる', onPick: back },
      ], { x: 960, y: 592, w: 260, lineH: 42, onCancel: back, fit: () => padFit(app, FIT_TOP, FIT_LEFT), dodge: HEAD_DODGE });
      load();
      app.audio.bgm('title');
    },
    exit() {},
    update(dt) {
      t += dt;
      const input = app.input, p = app.pointer;
      if (input.pressed('left')) go(idx - 1);
      else if (input.pressed('right')) go(idx + 1);
      // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）。指の位置も、その配置で当てる
      padFit(app, FIT_TOP, FIT_LEFT).point(() => {
        if (p.clicked) for (let i = 0; i < N; i += 1) if (inside(p, tabRect(i))) { p.clicked = false; go(i); break; }
        menu.update(input);
      });
    },
    draw(g) {
      const c = CHARACTERS[idx], list = featsOf(c.id), n = featCount(c.id), f = featData(c.id);
      backdrop(g);
      heading(g, '実績', `${c.name}　${n} / ${FEATS.length}`);
      g.textBaseline = 'alphabetic';
      g.save(); padFit(app, FIT_TOP, FIT_LEFT).apply(g);
      // キャラの見出し
      CHARACTERS.forEach((x, i) => {
        const q = tabRect(i), sel = i === idx;
        g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
        g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
        g.font = `800 19px ${DISP}`; g.textAlign = 'left'; g.fillStyle = sel ? '#151217' : '#fff3c4';
        g.fillText(x.name, q.x + 14, q.y + 25, q.w - 72);
        g.font = `700 14px ${BODY}`; g.textAlign = 'right'; g.fillStyle = sel ? '#151217' : 'rgba(255,243,196,0.7)';
        g.fillText(`${featCount(x.id)}/${FEATS.length}`, q.x + q.w - 10, q.y + 24);
      });
      // 一覧（取れたものは金、まだのものは薄く。条件はいつでも読める）
      const rows = Math.ceil(list.length / 2), rh = 50, colW = 440, X0 = 60, Y0 = 164;
      list.forEach((m, i) => {
        const x = X0 + Math.floor(i / rows) * colW, y = Y0 + (i % rows) * rh, have = m.have;
        g.fillStyle = have ? 'rgba(212,167,44,0.16)' : 'rgba(21,18,23,0.6)'; g.fillRect(x, y, colW - 14, rh - 6);
        if (have) { g.fillStyle = '#ffd84a'; g.fillRect(x + 21, y + rh / 2 - 17, 5, 28); g.fillRect(x + 12, y + rh / 2 - 9, 23, 5); }
        else { g.strokeStyle = 'rgba(255,243,196,0.35)'; g.lineWidth = 2; g.strokeRect(x + 14, y + rh / 2 - 12, 18, 18); }
        g.textAlign = 'left';
        g.font = `800 20px ${DISP}`; g.fillStyle = have ? '#ffd84a' : 'rgba(255,243,196,0.55)'; g.fillText(m.name, x + 48, y + rh / 2 + 4);
        g.font = `700 14px ${BODY}`; g.fillStyle = have ? '#fff3c4' : 'rgba(255,243,196,0.5)'; g.fillText(m.desc, x + 184, y + rh / 2 + 3, colW - 14 - 190);
      });
      // 色ちがい
      const cols = colorsOf(c), by = Y0 + rows * rh + 14;
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(X0, by, colW * 2 - 14, 112);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(X0, by, colW * 2 - 14, 112);
      g.textAlign = 'left'; g.font = `800 18px ${DISP}`; g.fillStyle = '#d4a72c'; tracking(g, 3); g.fillText('色ちがい', X0 + 18, by + 30); tracking(g, 0);
      g.font = `700 17px ${BODY}`;
      if (!cols.length) { g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText('このキャラの色ちがいは、まだ無い。', X0 + 18, by + 64); }
      cols.forEach((col, i) => {
        const open = colorOpen(c, col), yy = by + 64 + i * 30;
        g.fillStyle = open ? '#ffd84a' : 'rgba(255,243,196,0.75)';
        g.fillText(`${col.label}カラー「${col.name}」`, X0 + 18, yy);
        g.fillStyle = open ? '#9dffb0' : '#fff3c4';
        g.fillText(open ? '解放した。キャラクターの画面で、左右で切り替える。' : `実績を ${col.need} つ集めると解放（あと ${col.need - n} つ）`, X0 + 250, yy);
      });
      // これまでの数
      g.font = `700 17px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'left';
      g.fillText(`このキャラで　終えた話 ${storiesDone(c.id)}/${STAGES.length}　　倒した敵 ${f.kills || 0}　　連撃の最高 ${f.combo || 0}　　倒したボス ${f.boss || 0}`, 64, 672, 860);
      // 立ち姿（選んでいる色。色ちがいを解放してあれば、その色も横に並べる）
      if (assets.charReady(c.key)) {
        const fr = idleFrame(c, t), fy = 560;
        const shown = [c.key, ...cols.filter((col) => colorOpen(c, col) && assets.charReady(col.key)).map((col) => col.key)];
        const zoom = shown.length > 1 ? 1.25 : 1.5, cur = colorOf(c);
        shown.forEach((key, i) => {
          const x = shown.length > 1 ? 1010 + i * 150 : 1090;
          g.fillStyle = 'rgba(21,18,23,0.6)'; g.beginPath(); g.ellipse(x, fy + 4, 70, 9, 0, 0, Math.PI * 2); g.fill();
          drawFrame(g, key + fr.sheet, fr.frame, x, fy, playerScale(fr.sheet, c, fr.frame) * zoom);
          // いま選んでいる色に、小さな印
          if ((cur ? cur.key : c.key) === key && shown.length > 1) { g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(x - 8, fy + 20); g.lineTo(x + 8, fy + 20); g.lineTo(x, fy + 10); g.fill(); }
        });
      }
      g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)'; g.textAlign = 'left';
      g.fillText('実績は、キャラごとに数える。数えるのは、ステージを終えたとき（自作ステージは数えない）。', 64, 700, 860);
      menu.draw(g);
      g.restore();
    },
  };
}
