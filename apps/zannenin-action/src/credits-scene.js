// クレジットの画面。ホームの左上と、設定の「クレジット」から開く（ほかの画面からは app.go('credits', { back: { scene, params }, at: キャラなどの id })）。
// 2026-12-26 追加。2026-12-29、行の一覧から、1つの作品（1人のキャラ）＝1枚のカードに替えた（ユーザー指定：「もっと上手い今風な見せ方ないもんかな」）。寸法・文言は仮。
// 出す物は src/credits-list.js の creditSections('credits')＝制作者が、ここへ出してよいと返事をした項目だけ。
//
// カード：顔（assets/icons/face-<id>.webp があるキャラだけ）・名前・活動名・公式の決まりで要る明記・リンクの丸いボタン（リンクが無ければ、ボタンも無い）。
// 開くのは、ボタンだけ（名前やカードを押しても、何も起きない）。行き先は、選んでいるボタンの分だけを、下の1行に出す。
//   キー・パッド：左右でボタン→となりのカード、上下で上下のカード（いちばん下の次は「もどる」）、決定で開く
//   マウス：乗せると選び、押すと開く　／　指：1回目は選ぶだけ、同じボタンの2回目で開く（押しまちがいで、外のページへ飛ばない）
import { W } from './level.js';
import { DISP, BODY, tracking } from './fonts.js';
import { EXT_NOTE, NAV as HIT, extMark } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { TOUCH_CAPABLE } from './input.js';
import { openPage } from './share.js';
import { creditSections } from './credits-list.js';
import { CHARACTERS, HIDDEN_CHARS } from './characters.js';
import { RIVALS, rivalStage } from './dex-rivals.js';
import { drawFace, validIcon } from './icons.js';
import { createScroll, inside } from './rank-scroll.js';
import { save } from './save.js';

const NOTE = '制作者から「載せてよい」と返事をもらった物だけを、載せています。';
const X = 64, TOP = 108, BOTTOM = 628, COLS = 2, GAP = 20, HEAD = 34, MIN_H = 146, FACE = 92; // 一覧の枠と、カードの並び
const LINE = 24, BTN_Y = 46; // 名前の下の字の行の高さ、ボタンの段の上端（字の行が無いとき。カードの上から）
const FOOT = { y: 638, h: 62, back: 200 }; // 下の1行と「もどる」
export const BTN_R = 28; // ボタンの見た目の半径。指を受けるのは HIT 四方（となりのボタンと、すき間なく並ぶ）
const GOLD = '#d4a72c', LIT = '#ffd84a', PALE = '#fff3c4', INK = '#151217', DARK = 'rgba(21,18,23,0.88)';

// まだ会っていない相手役（かくしキャラ）は、名前を先に見せない（図鑑と同じ）
const secret = (r) => r.role === 'character' && HIDDEN_CHARS.some((c) => c.id === r.id) && !RIVALS.some((x) => x.art === r.id && rivalStage(x.id, save.data) > 0);
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
export const markOf = (l) => (l.kind === 'x' ? 'x' : /(^|\.)(youtube\.com|youtu\.be)$/.test(hostOf(l.url)) ? 'play' : l.kind === 'site' ? 'globe' : 'chain');
// 折り返しは、描く前に高さを決めたいので、字の幅を見積もって数える（全角＝字の大きさ、半角＝その6割）
const ruler = (size) => ({ measureText: (s) => ({ width: [...s].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.6 : 1), 0) * size }) });

// ボタンの印。どれも、線と形だけで自前で描く（公式のロゴは使わない）
function mark(g, kind, x, y, ink) {
  g.save(); g.translate(x, y); g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'x') { // 字の「X」（太い線と細い線、上下に小さな止め）
    g.lineCap = 'butt';
    g.lineWidth = 5.5; g.beginPath(); g.moveTo(-8, -11); g.lineTo(8, 11); g.stroke();
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(8, -11); g.lineTo(-8, 11); g.stroke();
    for (const [a, b] of [[-13, -11], [4, -11], [-12, 11], [3, 11]]) g.fillRect(a, b - 1.2, 9, 2.4);
  } else if (kind === 'play') {
    g.lineWidth = 3; g.beginPath(); g.moveTo(-7, -11); g.lineTo(12, 0); g.lineTo(-7, 11); g.closePath(); g.fill(); g.stroke();
  } else if (kind === 'globe') {
    g.lineWidth = 2.4;
    g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.ellipse(0, 0, 5.5, 13, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-13, 0); g.lineTo(13, 0); g.moveTo(-11, -7); g.lineTo(11, -7); g.moveTo(-11, 7); g.lineTo(11, 7); g.stroke();
  } else {
    g.rotate(-Math.PI / 4); g.lineWidth = 3;
    for (const x0 of [-15, -1]) { g.beginPath(); g.roundRect(x0, -5.5, 16, 11, 5.5); g.stroke(); }
  }
  g.restore();
}

export function createCreditsScene(app) {
  let list = [], back = null, msg = '', seq = 0, at = { i: 0, b: 0 }, armed = '', finger = TOUCH_CAPABLE, laid = null;
  // at：カーソル。i＝カードの番号（-1 は「もどる」）、b＝その中のボタンの番号（ボタンが無ければ -1）。armed：指で1回押したボタン（もう1回で開く）
  const right = () => (TOUCH_CAPABLE && !app.portrait ? 1156 : W - X); // 横持ちのスマホでは、右上の全画面のボタンをよける
  const box = () => ({ x: X, y: TOP, w: right() - X, h: BOTTOM - TOP });
  const backHit = () => ({ x: right() - FOOT.back, y: BOTTOM + 4, w: FOOT.back, h: HIT });
  // カードの置き場所（中身の上からの高さ。画面の上の位置は、box の上端を足して、送った分を引く）
  function lay() {
    const wide = box().w;
    if (laid && laid.wide === wide) return laid;
    const w = (wide - GAP * (COLS - 1)) / COLS, cards = [], heads = [], rows = [];
    let y = 0;
    for (const s of list) {
      heads.push({ title: s.title, y }); const headY = y; y += HEAD;
      for (let k = 0; k < s.rows.length; k += COLS) {
        const row = s.rows.slice(k, k + COLS).map((r, col) => {
          const c = r.role === 'character' && CHARACTERS.find((q) => q.id === r.id), face = !!c && validIcon(`face-${c.id}`);
          const x = X + col * (w + GAP), tx = x + 18 + (face ? FACE + 18 : 0), tw = x + w - 18 - tx;
          const by = r.names.length ? `${r.kind === 'キャラクター' ? '制作' : r.kind}：${r.names.join('・')}` : '';
          const lines = [by, r.note].filter(Boolean).flatMap((t) => wrapText(ruler(18), t, tw));
          const per = Math.max(1, Math.floor((tw + 18 + HIT / 2 - BTN_R - HIT) / HIT) + 1), top = BTN_Y + lines.length * LINE;
          const btns = r.links.map((l, i) => ({ ...l, mark: markOf(l), dx: tx + BTN_R + (i % per) * HIT, dy: top + (Math.floor(i / per) + 0.5) * HIT }));
          return { r, face, color: (c && c.color) || GOLD, x, w, tx, tw, lines, btns, need: top + (btns.length ? Math.ceil(btns.length / per) * HIT + 2 : 24) };
        });
        const h = Math.max(MIN_H, ...row.map((c) => c.need));
        rows.push(row.map((c) => {
          // 中身（名前の頭から、ボタンの下まで）を、カードの縦のまん中へ。ボタンの押せる範囲は、カードから出ない
          const end = c.btns.length ? c.btns.at(-1).dy + BTN_R : 0, down = c.btns.length ? Math.floor((h - 14 - end) / 2) : Math.round((h - (38 + c.lines.length * LINE + 14)) / 2);
          for (const b of c.btns) b.dy += down;
          Object.assign(c, { y, h, down, seenFrom: k ? y : headY }); cards.push(c); return cards.length - 1;
        }));
        y += h + GAP - 4;
      }
      y += 8;
    }
    laid = { wide, cards, heads, rows, full: Math.max(0, y - GAP - 4) };
    return laid;
  }
  const scroll = createScroll(app, { box, full: () => lay().full, tap });
  const key = (i, b) => `${i}/${b}`;
  const cardAt = () => lay().cards[at.i], linkAt = () => (cardAt() && cardAt().btns[at.b]) || null;
  const hitOf = (c, b) => ({ x: b.dx - HIT / 2, y: TOP + c.y + b.dy - HIT / 2 - scroll.y, w: HIT, h: HIT });
  // その位置にあるボタン（枠の外へ送った分は押せない）
  function find(p) {
    if (!inside(p, box())) return null;
    const cards = lay().cards;
    for (let i = 0; i < cards.length; i += 1) for (let b = 0; b < cards[i].btns.length; b += 1) { const q = hitOf(cards[i], cards[i].btns[b]); if (p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h) return { i, b }; }
    return null;
  }
  function select(i, b, show = true) {
    if (at.i === i && at.b === b) return;
    at = { i, b }; armed = ''; msg = ''; app.audio.sfx('ui_move');
    if (show && i >= 0) reveal();
  }
  function reveal() { const c = cardAt(); if (c) scroll.show(c.seenFrom, c.y + c.h); }
  const leave = () => app.go(back.scene, back.params);
  function open() {
    const l = linkAt(), mine = seq;
    if (!l) return;
    msg = ''; armed = ''; app.audio.sfx('ui_ok');
    openPage(l.url, () => mine === seq).then((why) => { if (mine === seq) msg = why; });
  }
  // 一覧の中を、なぞらずに離したとき
  function tap(p) {
    const f = find(p);
    if (!f) return;
    if (finger && armed !== key(f.i, f.b)) { select(f.i, f.b, false); armed = key(f.i, f.b); msg = ''; return; }
    select(f.i, f.b, false); open();
  }
  const kind = (e) => { finger = e.pointerType ? e.pointerType !== 'mouse' : TOUCH_CAPABLE; };
  const lastOf = (i) => lay().cards[i].btns.length - 1;
  // 上下左右。左右：同じカードのボタン → となりのカード。上下：となりの段の同じ列（無ければ、いちばん右）の、同じ番目のボタン
  function step(dx, dy) {
    const { rows, cards } = lay();
    if (!cards.length) return;
    if (at.i < 0) { if (dy < 0) { const row = rows.at(-1), i = row.at(-1); select(i, Math.min(0, lastOf(i))); } return; }
    const r = rows.findIndex((q) => q.includes(at.i)), col = rows[r].indexOf(at.i);
    if (dx) {
      const b = at.b + dx, next = rows[r][col + dx];
      if (at.b >= 0 && b >= 0 && b <= lastOf(at.i)) select(at.i, b);
      else if (next !== undefined) select(next, dx > 0 ? Math.min(0, lastOf(next)) : lastOf(next));
      return;
    }
    const row = rows[r + dy];
    if (row) { const i = row[Math.min(col, row.length - 1)]; select(i, Math.min(Math.max(0, at.b), lastOf(i))); } else if (dy > 0) select(-1, -1);
  }

  return {
    // 動作確認用（tools/credits-play.mjs・tools/credits-cards-play.mjs）：カードとボタンの、画面の上の位置／カーソル／送り／下の1行の知らせ
    get cells() { return lay().cards.map((c) => ({ id: c.r.id, name: c.r.work, lines: c.lines, x: c.x, y: TOP + c.y - scroll.y, w: c.w, h: c.h, btns: c.btns.map((b) => ({ label: b.label, url: b.url, mark: b.mark, hit: hitOf(c, b) })) })); },
    get cur() { return { back: at.i < 0, id: cardAt() ? cardAt().r.id : '', label: linkAt() ? linkAt().label : '' }; },
    get scroll() { return scroll; }, get msg() { return msg; }, get backHit() { return backHit(); }, get box() { return box(); },
    touchHide: () => (app.portrait ? '' : 'cine'), // 横持ちでは、スティックと「決定」「戻る」を消す（カード・「もどる」を、じかに押せる）
    enter(p) {
      back = (p && p.back) || { scene: 'home', params: { at: 'credits' } };
      msg = ''; armed = ''; seq += 1; laid = null; finger = TOUCH_CAPABLE;
      list = creditSections('credits').map((s) => ({ ...s, rows: s.rows.filter((r) => !secret(r)) })).filter((s) => s.rows.length);
      const { cards } = lay(), i = cards.length ? Math.max(0, p && p.at ? cards.findIndex((c) => c.r.id === p.at) : 0) : -1;
      at = { i, b: i < 0 ? -1 : Math.min(0, lastOf(i)) };
      scroll.top(); reveal(); scroll.on(); window.addEventListener('pointermove', kind); window.addEventListener('pointerdown', kind, true);
      app.audio.bgm('title');
    },
    exit() { seq += 1; scroll.off(); window.removeEventListener('pointermove', kind); window.removeEventListener('pointerdown', kind, true); },
    update(dt) {
      scroll.update(dt);
      const input = app.input, p = app.pointer;
      if (p.clicked && inside(p, box())) p.clicked = false; // 一覧は、離したときに受ける（なぞって送れるように）
      if (inside(p, backHit())) {
        if (p.clicked) { p.clicked = false; app.audio.sfx('ui_ok'); leave(); return; }
        if (p.moved && !finger) select(-1, -1);
      } else if (p.moved && !finger) { const f = find(p); if (f) select(f.i, f.b, false); }
      const dx = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), dy = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
      if (dx || dy) { finger = false; step(dy ? 0 : dx, dy); return; }
      if (input.pressed('ok')) { if (at.i < 0) { app.audio.sfx('ui_ok'); leave(); } else open(); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); leave(); }
    },
    draw(g) {
      const { cards, heads } = lay(), b = box(), R = right(), sy = TOP - scroll.y;
      backdrop(g); heading(g, 'クレジット');
      g.save(); tracking(g, 0); g.textBaseline = 'alphabetic';
      g.textAlign = 'right'; g.font = `700 18px ${BODY}`; g.fillStyle = PALE; g.fillText(NOTE, R, 70, R - 420);
      g.save(); g.beginPath(); g.rect(b.x - 6, b.y, b.w + 12, b.h); g.clip();
      for (const h of heads) {
        g.textAlign = 'left'; g.font = `800 22px ${DISP}`; g.fillStyle = LIT; tracking(g, 4); g.fillText(h.title, X + 2, sy + h.y + 22);
        const w = g.measureText(h.title).width; tracking(g, 0);
        g.fillStyle = 'rgba(212,167,44,0.6)'; g.fillRect(X + w + 18, sy + h.y + 15, b.w - w - 18, 2);
      }
      cards.forEach((c, i) => { if (sy + c.y < b.y + b.h && sy + c.y + c.h > b.y) card(g, c, sy + c.y, i === at.i); });
      g.restore(); scroll.bar(g);
      foot(g, R);
      g.restore();
    },
  };

  function card(g, c, y, on) {
    g.fillStyle = DARK; g.beginPath(); g.roundRect(c.x, y, c.w, c.h, 12); g.fill();
    // キャラの色を、左からうっすら
    const tint = g.createLinearGradient(c.x, 0, c.x + c.w * 0.7, 0); tint.addColorStop(0, c.color); tint.addColorStop(1, 'rgba(21,18,23,0)');
    g.globalAlpha = on ? 0.3 : 0.16; g.fillStyle = tint; g.fill(); g.globalAlpha = on ? 1 : 0.55;
    g.strokeStyle = on ? LIT : c.color; g.lineWidth = on ? 3 : 2; g.stroke(); g.globalAlpha = 1;
    if (c.face) drawFace(g, c.r.id, c.x + 18 + FACE / 2, y + c.h / 2, FACE, { ring: c.color });
    const top = y + c.down;
    g.textAlign = 'left'; g.font = `800 28px ${DISP}`; g.fillStyle = '#fff'; tracking(g, 1); g.fillText(c.r.work, c.tx, top + 38, c.tw); tracking(g, 0);
    g.font = `700 18px ${BODY}`; g.fillStyle = PALE; c.lines.forEach((s, k) => g.fillText(s, c.tx, top + 40 + (k + 1) * LINE, c.tw));
    c.btns.forEach((q, k) => {
      const hot = on && k === at.b, cy = y + q.dy;
      g.beginPath(); g.arc(q.dx, cy, BTN_R, 0, Math.PI * 2); g.fillStyle = hot ? LIT : 'rgba(58,47,74,0.95)'; g.fill();
      g.strokeStyle = hot ? '#fff' : c.color; g.lineWidth = hot ? 4 : 2; g.stroke();
      mark(g, q.mark, q.dx, cy, hot ? INK : PALE);
    });
  }
  // 下の1行：選んでいるボタンの、リンクの名前・外のページである印・行き先。右に「もどる」
  function foot(g, R) {
    const { cards } = lay(), l = linkAt(), w = R - X - FOOT.back - 16, cy = FOOT.y + FOOT.h / 2, x1 = X + w - 20;
    g.fillStyle = DARK; g.beginPath(); g.roundRect(X, FOOT.y, w, FOOT.h, 8); g.fill(); g.strokeStyle = 'rgba(212,167,44,0.6)'; g.lineWidth = 2; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    if (msg) { g.font = `700 20px ${BODY}`; g.fillStyle = '#9dffb0'; g.fillText(msg, X + 20, cy + 1, w - 40); }
    else if (l) {
      g.font = `700 24px ${BODY}`; g.fillStyle = LIT; g.fillText(l.label, X + 20, cy + 1);
      const x = X + 20 + g.measureText(l.label).width + 24, hint = armed ? 'もう一度押すと開きます' : finger ? '2回押すと開きます' : '別のタブで開きます';
      g.font = `700 17px ${BODY}`; g.textAlign = 'right'; g.fillStyle = armed ? '#9dffb0' : PALE; g.fillText(hint, x1, cy + 1);
      extMark(g, x, cy, { url: l.url, size: 18, room: x1 - g.measureText(hint).width - 20 - x });
    } else if (cards.some((c) => c.btns.length)) { g.font = `700 18px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)'; g.fillText(`丸いボタンを選ぶと、${EXT_NOTE}`, X + 20, cy + 1, w - 40); }
    const hot = at.i < 0, bx = R - FOOT.back;
    g.fillStyle = hot ? 'rgba(212,167,44,0.95)' : DARK; g.beginPath(); g.roundRect(bx, FOOT.y, FOOT.back, FOOT.h, 8); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
    g.fillStyle = hot ? INK : PALE; g.font = `800 26px ${DISP}`; g.textAlign = 'center'; tracking(g, 1.5); g.fillText('もどる', bx + FOOT.back / 2, cy + 1); tracking(g, 0);
  }
}
