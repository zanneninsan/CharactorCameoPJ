// 更新履歴の画面。ホームの右上と、設定の「更新履歴」から開く。2026-12-24 追加（ユーザー指定：
// 「押すと、更新履歴がバージョン番号付きで見られる。どのような更新があったか。上ほど新しく、下ほど古い」）。
// 中身は src/version.js の HISTORY をそのまま出す（新しい順に並んでいるので、上が新しい）。見た目・文言は仮。
// 送り方：上下で送る、左右で1画面ぶん、マウスのホイール、指やマウスでなぞる、右の ▲▼。
// 1度に出すのは PER_PAGE 版まで（2026-12-28 ユーザー指定「50件づつ表示」）。その前後へは、右下の「◀ 新しい」「古い ▶」か、割り当てた「奥義」「ダッシュ」のボタン（コレクションのジャンルの札と同じ）。
import { H } from './level.js';
import { DISP, BODY, NUM, tracking } from './fonts.js';
import { createMenu, padFit, HEAD_DODGE } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { capName, keyCap } from './gallery-movie.js';
import { watchDevice } from './ctltext.js';
import { uiIdle } from './idle.js';
import { news } from './news.js';
import { VERSION, VERSION_DATE, HISTORY } from './version.js';

const BOX = { x: 60, y: 116, w: 940, h: 572 };   // 一覧の枠（この中だけに描く）
const CARD_W = BOX.w - 24;                        // 1件の札の幅（右の 24 は送りの棒のぶん）
const NOTE_FONT = `700 17px ${BODY}`, LH = 26;    // 更新の中身の字と、行の高さ
const NOTE_X = 46, NOTE_W = CARD_W - NOTE_X - 24; // 中身の文の左の余白と、折り返す幅
const SIDE = { x: 1024, w: 200 };                 // 右の列（いまの版、▲▼、もどる）
const BTN_UP = { x: SIDE.x, y: 300, w: SIDE.w, h: 46 }, BTN_DOWN = { x: SIDE.x, y: 356, w: SIDE.w, h: 46 };
// 前後の PER_PAGE 版へ送るボタン。見える高さは 84、押せる高さは 132（スマホの横持ちで 0.78 倍に縮んでも、指の大きさになるように。下は「決定」「戻る」の手前まで）
const PAGE_Y = 500, PAGE_H = 84, PAGE_W = 97;
const pageBtn = (d) => ({ x: d < 0 ? SIDE.x : SIDE.x + SIDE.w - PAGE_W, y: PAGE_Y, w: PAGE_W, h: PAGE_H });
export const pageHit = (d) => ({ ...pageBtn(d), y: PAGE_Y - 6, h: 132 });
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;

// 1度に出す版の数と、切り方（i は 0 から。0 がいちばん新しい）
export const PER_PAGE = 50;
export const pageCount = (n) => Math.max(1, Math.ceil(n / PER_PAGE));
export const pageSpan = (n, i) => ({ from: i * PER_PAGE, to: Math.min(n, (i + 1) * PER_PAGE) });

export function createHistoryScene(app) {
  let menu = null, layout = null;
  let pg = 0;                   // いま出している所（0 がいちばん新しい PER_PAGE 版）
  let scroll = 0, target = 0;   // いま描いている位置と、向かう先（上端からの画素）
  let drag = null;              // なぞっている間：{ id, y, s }
  let from = null;              // 戻るときに、ホームへ渡す物（設定の「更新履歴」から来たときは、設定の行へ）
  const back = () => app.go('home', from || { at: 'news' });
  const maxScroll = () => (layout ? Math.max(0, layout.total - BOX.h) : 0);
  const clamp = (v) => Math.max(0, Math.min(maxScroll(), v));
  const page = (d) => { const to = clamp(target + d * (BOX.h - 90)); if (to !== target) app.audio.sfx('ui_move'); target = to; };
  const sizeAt = (i) => { if (i < 0 || i >= pageCount(HISTORY.length)) return 0; const s = pageSpan(HISTORY.length, i); return s.to - s.from; }; // その所の版の数（無ければ 0）
  // 前後の PER_PAGE 版へ。送ったら、先頭から
  const turn = (d) => { if (!sizeAt(pg + d)) return; pg += d; layout = null; scroll = 0; target = 0; drag = null; app.audio.sfx('ui_move'); };
  // 早道のボタン。割り当てを変えて、決定・戻る・上下左右と同じボタンになったときは、そちらが先
  const turnKey = () => (['left', 'right', 'up', 'down', 'ok', 'cancel'].some((a) => app.input.pressed(a)) ? 0 : (app.input.pressed('dash') ? 1 : 0) - (app.input.pressed('ultimate') ? 1 : 0));

  // マウスのホイールと、なぞって送る操作。この画面が出ている間だけ聞く（enter で付けて、exit で外す）。
  function onWheel(e) {
    const r = app.canvas.getBoundingClientRect();
    const k = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? BOX.h : H / Math.max(1, r.height);
    target = clamp(target + e.deltaY * k);
    e.preventDefault();
  }
  // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）。指の位置も、その配置で当てる
  const fit = () => padFit(app, 104, BOX.x);
  function onDown(e) { const p = fit().map(app.toLogical(e)); if (!e.button && inside(p, BOX)) drag = { id: e.pointerId, y: p.y, s: target }; }
  function onMove(e) { if (!drag || e.pointerId !== drag.id) return; target = clamp(drag.s - (fit().map(app.toLogical(e)).y - drag.y)); scroll = target; }
  function onUp(e) { if (drag && e.pointerId === drag.id) drag = null; }

  // 札の高さを、文の折り返しから決める（字の幅を測るので、描くときに1回だけ作る）
  function build(g) {
    const blocks = []; let y = 0;
    g.font = NOTE_FONT;
    const span = pageSpan(HISTORY.length, pg);
    for (const hst of HISTORY.slice(span.from, span.to)) {
      const notes = (hst.notes || []).map((n) => wrapText(g, n, NOTE_W));
      const head = hst.headline ? 92 : 54;
      const h = head + notes.reduce((a, lines) => a + lines.length * LH + 6, 0) + 14;
      blocks.push({ hst, y, h, head, notes });
      y += h + 12;
    }
    layout = { blocks, total: Math.max(0, y - 12) };
    target = clamp(target); scroll = clamp(scroll);
  }

  // メニュー（もどる）には、上下のキーを渡さない（上下は一覧を送るのに使う）
  const quiet = { pressed: (a) => a !== 'up' && a !== 'down' && app.input.pressed(a) };

  return {
    // p.back：ホームへ戻るときに渡す物。開いたら、ホームの「更新履歴」の印を消す（src/news.js）
    enter(p) {
      from = (p && p.back) || null; news.see();
      pg = 0; layout = null; scroll = 0; target = 0; drag = null;
      menu = createMenu(app, [{ label: 'もどる', onPick: back }], { x: SIDE.x, y: 636, w: SIDE.w, lineH: 52, onCancel: back, fit, dodge: HEAD_DODGE });
      app.canvas.addEventListener('wheel', onWheel, { passive: false });
      app.canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      app.audio.bgm('title');
    },
    exit() {
      app.canvas.removeEventListener('wheel', onWheel);
      app.canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      drag = null;
    },
    update(dt) {
      const input = app.input, p = app.pointer, d = turnKey(); watchDevice(input);
      if (d) turn(d);
      if (input.down('down')) target = clamp(target + 620 * dt);
      if (input.down('up')) target = clamp(target - 620 * dt);
      if (input.pressed('right')) page(1);
      if (input.pressed('left')) page(-1);
      fit().point(() => {
        if (p.clicked && inside(p, BTN_UP)) { p.clicked = false; page(-1); }
        else if (p.clicked && inside(p, BTN_DOWN)) { p.clicked = false; page(1); }
        else if (p.clicked) { const to = [-1, 1].find((q) => sizeAt(pg + q) && inside(p, pageHit(q))); if (to) { p.clicked = false; turn(to); } }
        menu.update(quiet);
      });
      if (!drag) scroll += (target - scroll) * Math.min(1, dt * 16);
    },
    draw(g) {
      if (!layout) build(g);
      backdrop(g);
      heading(g, '更新履歴', '上ほど新しく、下ほど古い');
      g.textBaseline = 'alphabetic';
      g.save(); fit().apply(g);

      // 一覧
      g.save();
      g.beginPath(); g.rect(BOX.x, BOX.y, BOX.w, BOX.h); g.clip();
      layout.blocks.forEach((b) => {
        const x = BOX.x, y = BOX.y + b.y - scroll, hst = b.hst, major = !!hst.headline;
        if (y + b.h < BOX.y || y > BOX.y + BOX.h) return;
        g.fillStyle = major ? 'rgba(58,44,14,0.9)' : 'rgba(21,18,23,0.8)';
        g.beginPath(); g.roundRect(x, y, CARD_W, b.h, 8); g.fill();
        g.strokeStyle = major ? '#d4a72c' : 'rgba(212,167,44,0.4)'; g.lineWidth = major ? 2 : 1.2; g.stroke();
        // 番号と日付
        g.textAlign = 'left';
        g.font = `900 30px ${NUM}`; tracking(g, 1); g.fillStyle = '#ffd84a'; g.fillText(hst.v, x + 22, y + 39);
        let cx = x + 22 + g.measureText(hst.v).width + 18; tracking(g, 0);
        g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.72)'; g.fillText(hst.date, cx, y + 37);
        cx += g.measureText(hst.date).width + 16;
        if (hst === HISTORY[0]) {
          g.font = `800 14px ${BODY}`; const tw = g.measureText('いまの版').width + 20;
          g.fillStyle = '#9dffb0'; g.beginPath(); g.roundRect(cx, y + 20, tw, 24, 12); g.fill();
          g.fillStyle = '#151217'; g.fillText('いまの版', cx + 10, y + 37);
        }
        // 大きな更新の告知
        if (major) {
          g.font = `800 24px ${DISP}`; tracking(g, 2); g.fillStyle = '#fff3c4'; g.fillText(hst.headline, x + 22, y + 76);
          const hw = g.measureText(hst.headline).width; tracking(g, 0);
          if (hst.sub) { g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.8)'; g.fillText(hst.sub, x + 22 + hw + 18, y + 75, CARD_W - 64 - hw); }
        }
        // 更新の中身
        let yy = y + b.head;
        g.font = NOTE_FONT;
        for (const lines of b.notes) {
          g.fillStyle = '#d4a72c'; g.fillRect(x + 26, yy + 9, 7, 7);
          g.fillStyle = '#fff3c4';
          for (const ln of lines) { g.fillText(ln, x + NOTE_X, yy + 19); yy += LH; }
          yy += 6;
        }
      });
      g.restore();

      // 上下に続きがある印（枠の端を、背景の色でぼかす）
      const max = maxScroll();
      const fade = (y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(21,18,23,0.95)'); gr.addColorStop(1, 'rgba(21,18,23,0)'); g.fillStyle = gr; g.fillRect(BOX.x, Math.min(y0, y1), CARD_W, Math.abs(y1 - y0)); };
      if (scroll > 2) fade(BOX.y, BOX.y + 26);
      if (scroll < max - 2) fade(BOX.y + BOX.h, BOX.y + BOX.h - 26);
      // 送りの棒
      if (max > 0) {
        const bx = BOX.x + BOX.w - 12, th = Math.max(40, BOX.h * BOX.h / layout.total), ty = BOX.y + (BOX.h - th) * (scroll / max);
        g.fillStyle = 'rgba(255,243,196,0.14)'; g.beginPath(); g.roundRect(bx, BOX.y, 6, BOX.h, 3); g.fill();
        g.fillStyle = '#d4a72c'; g.beginPath(); g.roundRect(bx, ty, 6, th, 3); g.fill();
      }

      // 右の列：いまの版
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.beginPath(); g.roundRect(SIDE.x, BOX.y, SIDE.w, 164, 8); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
      g.textAlign = 'center';
      g.font = `800 17px ${DISP}`; tracking(g, 3); g.fillStyle = '#d4a72c'; g.fillText('いまの版', SIDE.x + SIDE.w / 2 + 1, BOX.y + 34); tracking(g, 0);
      g.font = `900 40px ${NUM}`; g.fillStyle = '#ffd84a'; g.fillText(VERSION, SIDE.x + SIDE.w / 2, BOX.y + 86);
      g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(VERSION_DATE, SIDE.x + SIDE.w / 2, BOX.y + 116);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText(`これまでの更新 ${HISTORY.length} 件`, SIDE.x + SIDE.w / 2, BOX.y + 144);
      // ▲▼（マウス・タッチ用。押すとページ送り）
      const btn = (q, label, on) => {
        g.globalAlpha = on ? 1 : 0.35;
        g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
        g.font = `800 18px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText(label, q.x + q.w / 2, q.y + 30);
        g.globalAlpha = 1;
      };
      btn(BTN_UP, '▲ 新しいほうへ', target > 0);
      btn(BTN_DOWN, '▼ 古いほうへ', target < max);
      g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)';
      g.fillText('上下：送る　左右：1画面ぶん', SIDE.x + SIDE.w / 2, 432, SIDE.w);
      g.fillText('ホイール・なぞっても送れる', SIDE.x + SIDE.w / 2, 454, SIDE.w);
      // 前後の PER_PAGE 版へ（1つで収まるときは出さない）
      if (pageCount(HISTORY.length) > 1) {
        const span = pageSpan(HISTORY.length, pg);
        g.font = `800 17px ${BODY}`; g.fillStyle = '#ffd84a'; g.fillText(`${span.from + 1}〜${span.to}／全${HISTORY.length}件`, SIDE.x + SIDE.w / 2, 488, SIDE.w);
        for (const d of [-1, 1]) {
          const q = pageBtn(d), n = sizeAt(pg + d), cx = q.x + q.w / 2, cap = n ? capName(d < 0 ? 'ultimate' : 'dash') : '';
          g.textAlign = 'center'; g.globalAlpha = n ? 1 : 0.35;
          g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
          g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
          g.font = `800 18px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText(d < 0 ? '◀ 新しい' : '古い ▶', cx, q.y + (n ? 36 : 49));
          if (n) g.fillText(`${n}件`, cx, q.y + 64);
          if (cap) { g.globalAlpha = uiIdle.alpha; g.font = `800 15px ${NUM}`; keyCap(g, cap, cx + Math.max(24, g.measureText(cap).width + 14) / 2, q.y + q.h + 20); }
        }
        g.globalAlpha = 1;
      }
      g.textAlign = 'left';
      menu.draw(g);
      g.restore();
    },
  };
}
