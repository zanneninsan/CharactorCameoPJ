// コインショップの画面。ホームの右の列から開く。2026-12-29 追加。品・お代・もらう計算は src/coin-shop.js。寸法・文言は仮。
//
// 品は、1つ＝1枚のカード（クレジット・キャラクターの画面と同じ作り）。上に金貨とチケットの数、下の1行に、選んでいる品の説明。
//   選ぶ（list）→ 確かめの札（ask）→ 受け取りの札（got）。ブラウザのダイアログは使わない
//   キー・パッド：上下左右でカード（いちばん下の次は「もどる」）、決定で確かめへ
//   マウス：乗せると選び、押すと確かめへ　／　指：1回目は選ぶだけ、同じカードの2回目（か、右下の「決定」）で確かめへ
// 札が出ているあいだは、手を止めて QUIET 秒たってからの一押しだけを受ける（連打で、2回もらわない・受け取りを見ないまま閉じない）。
import { W, H } from './level.js';
import { DISP, BODY, NUM, tracking, outlined } from './fonts.js';
import { NAV as HIT } from './ui.js';
import { backdrop, heading } from './ui/screen.js';
import { TOUCH_CAPABLE } from './input.js';
import { save } from './save.js';
import { drawIcon } from './icons.js';
import { RARITY } from './gacha-prizes.js';
import { rareColor, stars, starsW, clamp01 } from './gacha-mark.js';
import { ticket, coinIcon } from './gacha-scene.js';
import { comma } from './rank-score.js';
import { createScroll, inside } from './rank-scroll.js';
import { openGoods, whyNot, lacking, buy, askLine } from './coin-shop.js';

const X = 64, TOP = 108, BOTTOM = 604, COLS = 5, GAP = 14, CARD_H = 240; // 一覧の枠と、カードの並び（2段がちょうど入る。増えたら、縦に送る）
const FOOT = { y: 618, h: HIT, w: 176 };  // 下の帯：左に「もどる」、まん中に説明、横持ちのスマホだけ、右に「決定」
const BOX = { w: 720, h: 440 }, BTN = { w: 264, h: HIT }; // 確かめ・受け取りの札と、そのボタン
const QUIET = 0.3;
const GOLD = '#d4a72c', LIT = '#ffd84a', PALE = '#fff3c4', INK = '#151217', RED = '#ff8a7a', GREEN = '#9dffb0', DARK = 'rgba(21,18,23,0.88)';

export function createCoinShopScene(app) {
  let goods = [], at = 0, armed = -1, finger = TOUCH_CAPABLE, t = 0; // at：カーソル（-1 は「もどる」）。armed：指で1回押したカード（もう1回で確かめへ）
  let phase = 'list', btn = 0, quiet = 0, pt = 0, from = 'list'; // btn：札の中のカーソル。quiet：最後に押してからの秒数。from：いま押している指が、どの場面で触れたか
  const cine = () => TOUCH_CAPABLE && !app.portrait;
  const right = () => (cine() ? 1156 : W - X); // 横持ちのスマホでは、右上の全画面のボタンをよける
  const box = () => ({ x: X, y: TOP, w: right() - X, h: BOTTOM - TOP });
  const backHit = () => ({ x: X, y: FOOT.y, w: FOOT.w, h: FOOT.h });
  const okHit = () => (cine() ? { x: right() - FOOT.w, y: FOOT.y, w: FOOT.w, h: FOOT.h } : null);
  const cell = (i) => { const w = (box().w - GAP * (COLS - 1)) / COLS; return { x: X + (i % COLS) * (w + GAP), y: Math.floor(i / COLS) * (CARD_H + GAP), w, h: CARD_H }; };
  const full = () => Math.ceil(goods.length / COLS) * (CARD_H + GAP) - GAP;
  const scroll = createScroll(app, { box, full, tap });
  const cardAt = (i) => { const c = cell(i); return { ...c, y: TOP + c.y - scroll.y }; };
  const good = () => goods[at] || null;
  const find = (p) => (inside(p, box()) ? goods.findIndex((_, i) => inside(p, cardAt(i))) : -1);
  const leave = () => app.go('home', { at: 'coinshop' });

  function select(i, show = true) {
    if (at === i) return;
    at = i; armed = -1; app.audio.sfx('ui_move');
    if (show && i >= 0) { const c = cell(i); scroll.show(c.y, c.y + c.h); }
  }
  function to(next) { phase = next; btn = next === 'got' && good().kind === 'ticket' ? 1 : 0; quiet = 0; pt = 0; armed = -1; }
  function ask() {
    if (!good()) return;
    if (whyNot(good())) { app.audio.sfx('ui_cancel'); return; } // わけは、下の1行に出ている
    app.audio.sfx('ui_ok'); to('ask');
  }
  function take() {
    if (!buy(good())) { app.audio.sfx('ui_cancel'); to('list'); return; } // 別のタブで使って足りなくなった など
    app.audio.sfx('coin'); app.audio.sfx('gacha_get'); to('got');
  }
  const close = () => { app.audio.sfx('ui_ok'); to('list'); };
  // 札のボタン。はじめのカーソルは、確かめでは「もらう」、チケットの受け取りでは「つづける」
  const buttons = () => {
    const list = phase === 'ask' ? [['もらう', take], ['やめる', () => { app.audio.sfx('ui_cancel'); to('list'); }]]
      : phase === 'got' ? (good().kind === 'ticket' ? [['ガチャへ', () => { app.audio.sfx('ui_ok'); app.go('gachabox'); }], ['つづける', close]] : [['とじる', close]]) : [];
    const y = (H + BOX.h) / 2 - 24 - BTN.h, all = list.length * BTN.w + (list.length - 1) * 24;
    return list.map(([label, run], i) => ({ label, run, x: (W - all) / 2 + i * (BTN.w + 24), y, w: BTN.w, h: BTN.h }));
  };
  // 一覧の中を、なぞらずに離したとき
  function tap(p) {
    if (phase !== 'list' || from !== 'list') return; // 札のボタンを押した指を離しただけ
    const i = find(p);
    if (i < 0) return;
    if (finger && armed !== i) { select(i, false); armed = i; return; }
    select(i, false); ask();
  }
  const kind = (e) => { finger = e.pointerType ? e.pointerType !== 'mouse' : TOUCH_CAPABLE; if (e.type === 'pointerdown') from = phase; };
  function step(dx, dy) {
    const n = goods.length;
    if (at < 0) { if (dy < 0 && n) select(Math.floor((n - 1) / COLS) * COLS); return; }
    if (dx) { const i = at + dx; if (i >= 0 && i < n && Math.floor(i / COLS) === Math.floor(at / COLS)) select(i); return; }
    const row = Math.floor(at / COLS) + dy;
    if (row < 0) return;
    if (row * COLS >= n) select(-1); else select(Math.min(n - 1, at + dy * COLS));
  }

  return {
    // 動作確認用（tools/coin-shop-play.mjs）
    get cells() { return goods.map((q, i) => ({ ...q, why: whyNot(q), hit: cardAt(i) })); },
    get phase() { return phase; }, get cur() { return at; }, get buttons() { return buttons(); }, get btn() { return btn; }, get backHit() { return backHit(); }, get okHit() { return okHit(); }, get box() { return box(); }, get quiet() { return quiet; },
    touchHide: () => (app.portrait ? '' : 'cine'), // 横持ちでは、スティックと「決定」「戻る」を消す（画面の中のボタンを、じかに押せる）
    enter() {
      goods = openGoods(); at = goods.length ? 0 : -1; armed = -1; t = 0; phase = 'list'; from = ''; finger = TOUCH_CAPABLE;
      scroll.top(); scroll.on(); window.addEventListener('pointermove', kind); window.addEventListener('pointerdown', kind, true);
      app.audio.bgm('shop');
    },
    exit() { scroll.off(); window.removeEventListener('pointermove', kind); window.removeEventListener('pointerdown', kind, true); },
    update(dt) {
      t += dt; pt += dt; quiet += dt;
      const input = app.input, p = app.pointer;
      const dx = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), dy = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
      if (dx || dy) finger = false;
      if (phase !== 'list') { card(input, p, dx || dy); return; }
      scroll.update(dt);
      if (p.clicked && inside(p, box())) p.clicked = false; // 一覧は、離したときに受ける（なぞって送れるように）
      if (inside(p, backHit())) {
        if (p.clicked) { p.clicked = false; app.audio.sfx('ui_cancel'); leave(); return; }
        if (p.moved && !finger) select(-1);
      } else if (okHit() && p.clicked && inside(p, okHit())) { p.clicked = false; ask(); return; } else if (p.moved && !finger) { const i = find(p); if (i >= 0) select(i, false); }
      if (dx || dy) { step(dy ? 0 : dx, dy); return; }
      if (input.pressed('ok')) { if (at < 0) { app.audio.sfx('ui_cancel'); leave(); } else ask(); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); leave(); }
    },
    draw(g) {
      const b = box(), R = right();
      g.save(); tracking(g, 0);
      backdrop(g); heading(g, 'コインショップ'); purse(g, R);
      g.save(); g.beginPath(); g.rect(b.x - 4, b.y - 4, b.w + 8, b.h + 8); g.clip();
      goods.forEach((q, i) => { const c = cardAt(i); if (c.y < b.y + b.h && c.y + c.h > b.y) drawGood(g, q, c, i === at); });
      g.restore(); scroll.bar(g);
      foot(g, R);
      if (phase !== 'list') sheet(g);
      g.restore();
    },
  };

  // 札が出ているあいだの操作
  function card(input, p, d) {
    const list = buttons(), on = list.findIndex((q) => inside(p, q)), ok = input.pressed('ok'), no = input.pressed('cancel'), hit = p.clicked;
    p.clicked = false;
    if (d && list.length > 1) { const n = Math.max(0, Math.min(list.length - 1, btn + d)); if (n !== btn) { btn = n; app.audio.sfx('ui_move'); } }
    if (p.moved && !finger && on >= 0 && on !== btn) { btn = on; app.audio.sfx('ui_move'); }
    if (!ok && !no && !hit) return;
    const calm = quiet >= QUIET; quiet = 0;
    if (!calm) return;
    if (hit) { if (on >= 0) { btn = on; list[on].run(); } } else if (ok) list[btn].run(); else if (phase === 'ask') list[1].run(); else close();
  }

  // ---- 描く ----
  // 見出しの右：持っている金貨とチケット
  function purse(g, R) {
    const chip = (x1, w, v, art) => {
      g.fillStyle = 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(x1 - w, 26, w, 50, 25); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
      art(x1 - w + 32, 51); g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = `900 26px ${NUM}`; g.fillStyle = LIT; g.fillText(comma(v), x1 - 20, 52, w - 86);
    };
    chip(R, 170, save.data.gacha.tickets, (x, y) => ticket(g, x + 4, y, 0.36));
    chip(R - 184, 210, save.data.coins, (x, y) => coinIcon(g, x - 2, y, 16));
    g.textBaseline = 'alphabetic';
  }
  // 品の絵。(x, y) がまん中、k は大きさ（1＝カードの中）
  function art(g, q, x, y, k = 1) {
    if (q.kind === 'icon') { drawIcon(g, q.icon, x, y, 112 * k, { ring: rareColor(q.prize.r, t) }); return; }
    if (q.n > 1) for (const [dx, dy, r] of [[-13, 15, -0.2], [11, 7, 0.16]]) ticket(g, x + dx * k, y + dy * k, 0.86 * k, r);
    ticket(g, x, y - (q.n > 1 ? 7 * k : 0), (q.n > 1 ? 0.94 : 1.04) * k);
    if (q.n > 1) { g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.font = `900 ${Math.round(34 * k)}px ${NUM}`; outlined(g, `×${q.n}`, x + 84 * k, y + 50 * k, '#fff', 7 * k); }
  }
  // お代：金貨の印と数。(x) はまん中
  function price(g, q, x, y, size, col) {
    const s = comma(q.cost), r = size * 0.5;
    g.font = `900 ${size}px ${NUM}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const w = r * 2 + 8 + g.measureText(s).width;
    coinIcon(g, x - w / 2 + r, y, r); g.fillStyle = col; g.fillText(s, x - w / 2 + r * 2 + 8, y + 1); g.textBaseline = 'alphabetic';
  }
  function drawGood(g, q, c, on) {
    const why = whyNot(q), have = why === 'have', col = q.kind === 'icon' ? RARITY[q.prize.r].color || GOLD : GOLD, cx = c.x + c.w / 2;
    g.fillStyle = DARK; g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 12); g.fill();
    const tint = g.createRadialGradient(cx, c.y + 82, 10, cx, c.y + 82, 150); tint.addColorStop(0, col); tint.addColorStop(1, 'rgba(21,18,23,0)');
    g.globalAlpha = on ? 0.36 : 0.18; g.fillStyle = tint; g.fill();
    g.globalAlpha = have ? 0.42 : 1; art(g, q, cx, c.y + 82);
    if (q.kind === 'icon') stars(g, cx - starsW(7, q.prize.r) / 2 + 7, c.y + 152, 7, q.prize.r, t);
    g.textAlign = 'center'; g.font = `800 22px ${DISP}`; g.fillStyle = '#fff'; g.fillText(q.name, cx, c.y + 186, c.w - 20);
    // 下の帯：お代か、「入手ずみ」
    g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,0.42)'; g.beginPath(); g.roundRect(c.x + 12, c.y + c.h - 44, c.w - 24, 34, 17); g.fill();
    if (have || why === 'full') { g.font = `800 18px ${DISP}`; g.textBaseline = 'middle'; g.fillStyle = GREEN; g.fillText(have ? '入手ずみ' : 'いっぱい', cx, c.y + c.h - 26); g.textBaseline = 'alphabetic'; } else price(g, q, cx, c.y + c.h - 27, 24, why === 'short' ? RED : LIT);
    g.globalAlpha = on ? 1 : 0.5; g.strokeStyle = on ? LIT : col; g.lineWidth = on ? 4 : 2; g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 12); g.stroke(); g.globalAlpha = 1;
  }
  function words() {
    const q = good();
    if (!q) return ['ホームへ もどる', '', PALE];
    const why = whyNot(q), hint = armed === at ? (cine() ? 'もう一度押すか、「決定」で もらう' : 'もう一度押すと もらう') : '';
    const about = q.kind === 'ticket' ? `「ガチャ」を ${q.n}回 引ける札。` : 'プロフィールで選べる アイコン。ガチャから出る物と 同じ。';
    if (why === 'have') return [`アイコン「${q.name}」`, 'もう 持っています。プロフィールで選べます。', GREEN];
    if (why === 'full') return [q.name, 'これ以上は 持てません。', RED];
    if (why === 'short') return [q.kind === 'icon' ? `アイコン「${q.name}」` : q.name, `金貨が あと ${comma(lacking(q))}枚 足りません。`, RED];
    return [q.kind === 'icon' ? `アイコン「${q.name}」` : q.name, hint || about, hint ? GREEN : PALE];
  }
  function button(g, r, label, on, dim = false) {
    g.globalAlpha = dim ? 0.45 : 1; g.fillStyle = on ? 'rgba(212,167,44,0.96)' : 'rgba(44,36,44,0.96)'; g.beginPath(); g.roundRect(r.x, r.y + 4, r.w, r.h - 8, 10); g.fill(); g.strokeStyle = on ? '#fff' : GOLD; g.lineWidth = on ? 3 : 2; g.stroke();
    g.fillStyle = on ? INK : PALE; g.font = `800 28px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; tracking(g, 1.5); g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1, r.w - 16); tracking(g, 0); g.textBaseline = 'alphabetic'; g.globalAlpha = 1;
  }
  function foot(g, R) {
    const x = X + FOOT.w + 14, w = R - x - (okHit() ? FOOT.w + 14 : 0), [name, note, col] = words();
    button(g, backHit(), 'もどる', at < 0);
    g.fillStyle = DARK; g.beginPath(); g.roundRect(x, FOOT.y + 4, w, FOOT.h - 8, 10); g.fill(); g.strokeStyle = 'rgba(212,167,44,0.6)'; g.lineWidth = 2; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left'; const cy = FOOT.y + FOOT.h / 2 + 1;
    g.font = `800 23px ${DISP}`; g.fillStyle = LIT; const nw = Math.min(w * 0.42, g.measureText(name).width); g.fillText(name, x + 22, cy, w * 0.42);
    g.font = `700 20px ${BODY}`; g.fillStyle = col; g.fillText(note, x + 22 + nw + 22, cy, w - nw - 66); g.textBaseline = 'alphabetic';
    if (okHit()) button(g, okHit(), '決定', false, !good() || !!whyNot(good()));
  }
  // 確かめの札・受け取りの札
  function sheet(g) {
    const q = good(), k = clamp01(pt / 0.16), x = (W - BOX.w) / 2, y = (H - BOX.h) / 2, got = phase === 'got';
    g.save(); g.globalAlpha = k; g.fillStyle = 'rgba(8,6,12,0.74)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(30,24,30,0.98)'; g.beginPath(); g.roundRect(x, y, BOX.w, BOX.h, 14); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 3; g.stroke();
    const cx = W / 2, ay = y + 104;
    if (got) { // うしろに、ゆっくり回る光。絵は、少し大きく出てから、おさまる
      g.save(); g.beginPath(); g.roundRect(x, y, BOX.w, BOX.h, 14); g.clip(); g.translate(cx, ay); g.rotate(pt * 0.25); const glow = g.createRadialGradient(0, 0, 40, 0, 0, 260); glow.addColorStop(0, 'rgba(255,216,74,0.32)'); glow.addColorStop(1, 'rgba(255,216,74,0)'); g.fillStyle = glow;
      for (let i = 0; i < 12; i += 1) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, -260); g.lineTo(24, -260); g.closePath(); g.fill(); }
      g.restore();
    }
    const pop = got ? 1 + 0.35 * (1 - clamp01(pt / 0.28)) ** 2 : 1;
    art(g, q, cx, ay, 1.16 * pop);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (got) {
      g.font = `800 32px ${DISP}`; tracking(g, 1); outlined(g, `${q.kind === 'icon' ? `アイコン「${q.name}」` : q.name}を もらいました`, cx, y + 232, LIT, 6); tracking(g, 0);
      g.font = `700 20px ${BODY}`; g.fillStyle = PALE; g.fillText(q.kind === 'icon' ? 'プロフィールの アイコンで 選べます。' : `いま ${comma(save.data.gacha.tickets)}枚。「ガチャ」で引けます。`, cx, y + 274, BOX.w - 60);
    } else {
      g.font = `800 28px ${DISP}`; g.fillStyle = '#fff'; g.fillText(askLine(q), cx, y + 232, BOX.w - 48);
      g.font = `700 21px ${BODY}`; g.fillStyle = PALE; g.fillText(`持っている金貨　${comma(save.data.coins)} 枚 → ${comma(save.data.coins - q.cost)} 枚`, cx, y + 276, BOX.w - 60);
    }
    buttons().forEach((b, i) => button(g, b, b.label, i === btn));
    g.restore();
  }
}
