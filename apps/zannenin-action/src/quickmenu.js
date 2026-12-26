// サブメニュー。ステージを遊んでいる間のほかの画面から、キャラクターの画面へ行く・難しさを替える・音量を決める
// （2026-12-25 ユーザー指定：「ステージ中以外のどこの画面でも、サブメニューからキャラメニューにいったり、難易度選択できたら一番いい」）。
// 開き方：見出しの帯の札を押す（マウス・指）か、必殺技のキー／ボタン（はじめの割り当ては V、パッドは Y）。同じキーか「戻る」で閉じる。
// 出す画面：場面（scene）に quick を書く（main.js が、場面の update・draw の外で動かす）。
//   quick: true                         そのまま出す
//   quick: () => ({ chars, params }) | null   chars:false＝キャラクターの行を出さない。params＝キャラクターの画面から戻るときに、この場面へ渡す物。
//                                             null＝いまは出さない（確認の途中など）。hit＝札の押せる範囲を、見た目より広げる（ホーム）
// 札は見出しの帯の、題の右に出る（HEAD_CHIP）。題が6字までの画面で使える。右上の字（heading の sub）は、札に掛からない長さにする。
// 難しさは、話を始めるときに読む（play.js の enter）。遊んでいる間は替えられない（ポーズのメニューには置かない）。
// 結果とゲームオーバーの画面は、メニューの行で替える（同じ nextDiff を使う）。
import { save, DIFFS } from './save.js';
import { DISP, BODY, tracking } from './fonts.js';
import { K } from './ctltext.js';
import { W, H } from './level.js';
import { createMenu, volumeItems, volumeNote } from './ui.js';
import { CHARACTERS, charById } from './characters.js';
import { say } from './voice.js';

// 難しさごとの一言（設定・結果の行の右と、サブメニューに出す）
export const DIFF_NOTE = { easy: '傷が浅い・残機4', normal: '残機2', hard: '敵が強い・残機2', lunatic: '増援つき・残機1' };
export const DIFF_COLOR = { easy: '#9df0c4', normal: '#ffd84a', hard: '#ffa07a', lunatic: '#dcb0ff' };
const MENU_ACTS = ['left', 'right', 'up', 'down', 'ok', 'cancel'];
const COARSE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

// つぎの難しさへ（最後のつぎは最初へ）。記録に書く。
export function nextDiff() {
  const i = DIFFS.findIndex((x) => x.id === save.diff().id);
  save.data.diff = DIFFS[(i + 1) % DIFFS.length].id; save.store();
  return save.diff();
}

// 見出しの帯（題の右）の、札の置き場所
export const HEAD_CHIP = { x: 440, y: 26, w: 400, h: 52 };
const PANEL = { w: 560, x: (W - 560) / 2, y: 150 };

export function createQuickMenu(app) {
  let menu = null, hover = false;
  const conf = () => {
    const q = app.scene && app.scene.quick;
    if (!q) return null;
    return typeof q === 'function' ? q() || null : (q === true ? {} : q);
  };
  const key = () => app.input.pressed('special') && !MENU_ACTS.some((a) => app.input.pressed(a));
  const diffLabel = () => `難しさ：${save.diff().name}`;
  const open = (items, onCancel, at) => {
    menu = createMenu(app, items, { x: PANEL.x + 40, y: PANEL.y + 96, w: PANEL.w - 80, lineH: 58, onCancel });
    if (at) menu.index = Math.max(0, items.findIndex((i) => i.label === at));
  };
  function buildRoot(c, at) {
    const items = [];
    if (c.chars !== false && CHARACTERS.length > 1) {
      items.push({ label: 'キャラクター', sub: charById(save.data.char).name, onPick: () => {
        const back = { scene: app.sceneName, params: c.params };
        menu = null;
        app.go('chars', { back });
      } });
    }
    items.push({ label: diffLabel(), sub: DIFF_NOTE[save.diff().id], onPick: (it) => { nextDiff(); it.label = diffLabel(); it.sub = DIFF_NOTE[save.diff().id]; } });
    items.push({ label: '音量', sub: volumeNote(app), onPick: () => {
      const back = () => buildRoot(c, '音量');
      open([...volumeItems(app, () => say(charById(save.data.char), 'select')), { label: 'もどる', onPick: back }], back);
    } });
    items.push({ label: 'とじる', onPick: () => { menu = null; } });
    open(items, () => { menu = null; }, at);
  }
  return {
    get open() { return !!menu; },
    // 場面が替わるとき（main.js の go）
    reset() { menu = null; hover = false; },
    // 開いている間と、開いた回は true（その回は、場面の update を呼ばない）
    update() {
      const c = conf();
      if (!c) { menu = null; hover = false; return false; }
      if (menu) {
        if (key()) { menu = null; app.audio.sfx('ui_cancel'); return true; }
        menu.update(app.input);
        return true;
      }
      const p = app.pointer, r = c.hit || HEAD_CHIP;
      const over = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      hover = over && !COARSE;
      let hit = false;
      if (p.clicked && over) { p.clicked = false; hit = true; } else if (key()) hit = true;
      if (!hit) return false;
      buildRoot(c);
      app.audio.sfx('ui_ok');
      return true;
    },
    draw(g) {
      const c = conf();
      if (!c) return;
      drawChip(g, hover && !menu);
      if (!menu) return;
      // 開いている間：後ろを暗くして、まん中に札
      const n = menu.items.length, ph = 96 + n * 58 + 26;
      g.save();
      g.fillStyle = 'rgba(12,10,14,0.78)'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(21,18,23,0.96)'; g.beginPath(); g.roundRect(PANEL.x, PANEL.y, PANEL.w, ph, 8); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#d4a72c'; g.fillRect(PANEL.x + 44, PANEL.y + 28, 5, 36); g.fillRect(PANEL.x + 33, PANEL.y + 38, 27, 5);
      g.font = `800 30px ${DISP}`; tracking(g, 4); g.fillStyle = '#ffd84a'; g.fillText('サブメニュー', PANEL.x + 76, PANEL.y + 48); tracking(g, 0);
      if (!COARSE) { g.font = `700 14px ${BODY}`; g.textAlign = 'right'; g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText(`${K('special')} でとじる`, PANEL.x + PANEL.w - 40, PANEL.y + 50); }
      g.restore();
      menu.draw(g);
    },
  };

  // 見出しの帯の札：三本線の印、いまのキャラ、いまの難しさ。右の端は、キーの札（PC）か、「押すと開く」の印（指）
  function drawChip(g, hot) {
    const r = HEAD_CHIP, d = save.diff(), cy = r.y + r.h / 2 + 1;
    g.save();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = hot ? 'rgba(58,44,16,0.92)' : 'rgba(21,18,23,0.82)';
    g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 6); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#d4a72c';
    for (let i = 0; i < 3; i += 1) g.fillRect(r.x + 16, cy - 9 + i * 7, 20, 3);
    let right = r.x + r.w - 14;
    if (COARSE) {
      g.beginPath(); g.moveTo(right - 10, cy - 8); g.lineTo(right, cy); g.lineTo(right - 10, cy + 8); g.closePath(); g.fill();
      right -= 22;
    } else {
      const k = K('special');
      g.font = `900 14px ${BODY}`;
      const kw = Math.max(28, g.measureText(k).width + 16);
      g.fillStyle = '#241d14'; g.beginPath(); g.roundRect(right - kw, cy - 14, kw, 28, 6); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = 'rgba(212,167,44,0.35)'; g.fillRect(right - kw + 3, cy + 10, kw - 6, 2);
      g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(k, right - kw / 2, cy);
      g.textAlign = 'left';
      right -= kw + 12;
    }
    // 難しさは右、キャラの名前は左。名前が長いときは、名前のほうを横に縮める
    g.font = `800 20px ${DISP}`; tracking(g, 1);
    const dw = g.measureText(d.name).width;
    g.fillStyle = DIFF_COLOR[d.id]; g.fillText(d.name, right - dw, cy);
    const x = r.x + 48, room = right - dw - 18 - x;
    g.fillStyle = '#fff3c4'; g.fillText(charById(save.data.char).name, x, cy, Math.max(40, room));
    tracking(g, 0);
    g.restore();
  }
}
