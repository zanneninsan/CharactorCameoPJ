// ランキングの画面（ホーム → ランキング）。2026-12-27 追加。README「ランキング」。文・並びは仮。
// 種類（6つ）は左右、キャラ別レベルのキャラは、その下の段。上位30人と、自分の順位。点数の計算は rank-score.js、やりとりは cloud-rank.js（cloud.rank）。
//
// 決まり：
//   ・ほかの人の名前は showName（使えない名前は ID）、アイコンは drawIcon（先に見せない物は「？」）を通して出す
//   ・だれでも見られる。ログインしていない人には、右の札で「ログインすると、あなたも載る」と誘うだけ。ルールに断られたとき（cloud.rank.closed）は、案内だけにして、くり返し読まない
//   ・読めなくても、場面は止めない。文を出して「もう一度読む」を足す
//   ・設定（cloud-config.js）が空のあいだは、ここへ来る道が無い（home.js）
import { W } from './level.js';
import { DISP, BODY, NUM, tracking } from './fonts.js';
import { createMenu } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { TOUCH_CAPABLE } from './input.js';
import { CHARACTERS, charById } from './characters.js';
import { save } from './save.js';
import { cloud } from './cloud.js';
import { BARRED } from './account-scene.js';
import { BOARDS, fieldOf } from './rank-score.js';
import { showName } from './profile.js';
import { drawIcon, drawFace, faceNote, iconOf, iconNote } from './icons.js';
import { createScroll, inside } from './rank-scroll.js';

const ROW = 52, X = 64, CARD = 332, BOTTOM = 672;
const WAIT = 0.25; // 種類を替えてから、読みに行くまで（秒）。続けて送ったときに、途中の種類まで読まない
const PLACE = { 1: '#ffd84a', 2: '#dfe6ee', 3: '#e0a06a' };
const PALE = '#fff3c4', DIM = 'rgba(255,243,196,0.75)', RED = '#ff9d8a';

let bi = 0, ci = -1; // 見ている種類とキャラ（画面を離れても、ゲームを閉じるまで覚えておく）

export function createRankScene(app) {
  let menu = null, focus = 'list', state = 'load', data = null, wait = 0, visit = 0, asked = 0, live = false, opened = false, mark = '', sig = '';
  // 右端：スマホの横持ちでは、右上の全画面のボタンをよける
  const right = () => (TOUCH_CAPABLE && !app.portrait ? 1156 : W - 64);
  const board = () => BOARDS[bi], chars = () => !!board().chars;
  const top = () => (chars() ? 256 : 160);
  const pinned = () => !!data && !!data.mine && !data.rows.some((r) => r.me); // 自分が上位の外：下に、自分の行を留める
  const box = () => ({ x: X, y: top(), w: right() - 28 - CARD - X, h: BOTTOM - top() - (pinned() ? ROW + 12 : 0) });
  const scroll = createScroll(app, { box, full: () => (data ? data.rows.length * ROW : 0), tap: (p) => { if (!data) return; const r = data.rows[Math.floor((p.y - box().y + scroll.y) / ROW)]; if (r && r.me) profile(); } });
  const tabW = () => (right() - X + 8) / BOARDS.length;
  const tab = (i) => ({ x: X + i * tabW(), y: 104, w: tabW() - 8, h: 42 });
  const tabHit = (i) => ({ x: X - 4 + i * tabW(), y: 64, w: tabW(), h: 88 });
  const charHit = (i) => { const b = box(), w = b.w / CHARACTERS.length; return { x: b.x + i * w, y: 160, w, h: 88 }; };

  const back = () => app.go('home', { at: 'rank' });
  const profile = () => { app.audio.sfx('ui_ok'); app.go('profile', { back: 'rank' }); };
  const load = (now = false) => { asked += 1; data = null; scroll.top(); if (cloud.rank.closed) { state = 'closed'; wait = 0; return; } state = 'load'; wait = now ? 0.001 : WAIT; };
  async function read() {
    const no = asked, mine = visit, still = () => live && mine === visit && no === asked;
    try {
      if (!opened) { opened = await cloud.rank.open(); if (!still()) return; if (!opened) { state = cloud.rank.closed ? 'closed' : 'fail'; return; } }
      const d = await cloud.rank.board(fieldOf(board(), CHARACTERS[ci].id));
      if (still()) { data = d; state = 'ok'; }
    } catch (e) { console.warn('ランキングを読めない:', (e && e.code) || e); if (still()) state = cloud.rank.closed ? 'closed' : 'fail'; }
  }
  const pickBoard = (i) => { bi = (i + BOARDS.length) % BOARDS.length; if (!chars() && focus === 'chars') focus = 'list'; app.audio.sfx('ui_move'); load(); };
  const pickChar = (i) => { ci = (i + CHARACTERS.length) % CHARACTERS.length; app.audio.sfx('ui_move'); load(); };
  const turnTo = (f) => { focus = f; if (f !== 'menu') menu.index = -1; else if (menu.index < 0) menu.index = 0; app.audio.sfx('ui_move'); };

  // 自分のこと（右の札）。返り値：[字, 色]
  function about() {
    const s = cloud.rank.state;
    if (cloud.rank.barred) return [BARRED, RED]; // ログインしていなくても、先に知らせる
    if (s === 'out') return ['アカウント連携をすると、あなたも自動で載る。載りたくないときは、設定の「アカウント」で外せる', PALE];
    if (s === 'hide') return ['いまは「ランキングに載る：いいえ」。設定の「アカウント」で変えられる', PALE];
    if (cloud.due() === 'ask') return ['どちらの記録を使うか、設定の「アカウント」で選ぶと載る', RED];
    if (s === 'wait') return ['あなたの順位を用意している…', DIM];
    if (cloud.rank.note) return ['いまは、あなたの成績を送れていない。あとで、もう一度ためす', RED];
    if (data && !data.mine) return [chars() ? 'このキャラは、レベル2になると載る' : 'この種類は、まだ点数が無い', PALE];
    return ['名前とアイコンは「プロフィール」で変えられる', DIM];
  }
  function rows() {
    const barred = cloud.rank.barred, out = cloud.rank.state === 'out' && !barred; // 載らない記録なら、つなぐ前に、初期化をすすめる
    return [
      ...(state === 'fail' ? [{ label: 'もう一度読む', onPick: () => { opened = false; load(true); } }] : []),
      ...(barred ? [{ label: '記録を初期化する', onPick: () => app.go('account', { back: 'rank', wipe: true }) }] : []),
      ...(out ? [{ label: 'ログイン・連携', onPick: () => app.go('account', { back: 'rank' }) }] : []),
      { label: 'プロフィール', onPick: profile },
      { label: 'もどる', onPick: back },
    ];
  }
  function refresh() {
    const list = rows(), s = `${right()}|${list.map((r) => r.label).join()}`;
    if (s === sig) return;
    const old = menu && menu.index >= 0 ? menu.items[menu.index].label : '';
    sig = s;
    menu = createMenu(app, list, { x: right() - CARD, y: BOTTOM + 8 - list.length * 72, w: CARD, lineH: 72, onCancel: back });
    menu.index = focus === 'menu' ? Math.max(0, list.findIndex((r) => r.label === old)) : -1;
  }

  // ---- 描く ----
  function drawRow(g, r, y, w) {
    const mid = y + ROW / 2, text = board().text(r.score);
    if (r.me) { g.fillStyle = 'rgba(212,167,44,0.34)'; g.beginPath(); g.roundRect(X, y + 2, w, ROW - 4, 6); g.fill(); g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.stroke(); }
    else { g.fillStyle = 'rgba(21,18,23,0.72)'; g.fillRect(X, y + 2, w, ROW - 4); }
    g.textBaseline = 'middle'; g.textAlign = 'right';
    const place = r.over ? `${r.rank - 1}〜` : String(r.rank);
    g.font = `900 ${r.rank <= 3 ? 28 : place.length > 3 ? 18 : 22}px ${NUM}`; g.fillStyle = PLACE[r.rank] || PALE; g.fillText(place, X + 58, mid + 1, 54);
    drawIcon(g, r.icon, X + 94, mid, 42, { ring: r.me ? '#ffd84a' : 'rgba(212,167,44,0.7)' });
    // 点数（右）→ 残りの幅に名前
    g.textAlign = 'right'; g.font = `700 15px ${BODY}`; const uw = g.measureText(text[1]).width; g.fillStyle = DIM; g.fillText(text[1], X + w - 16, mid + 3);
    g.font = `900 25px ${NUM}`; const nw = g.measureText(text[0]).width; g.fillStyle = r.me ? '#ffd84a' : '#fff'; g.fillText(text[0], X + w - 24 - uw, mid + 1);
    const room = w - 128 - 24 - uw - nw - 24;
    g.textAlign = 'left'; g.font = `700 21px ${BODY}`; g.fillStyle = '#fff'; g.fillText(showName(r.name, r.no), X + 128, mid + 1, room);
  }
  function drawList(g) {
    const b = box();
    if (state !== 'ok' || !data.rows.length) {
      g.fillStyle = 'rgba(21,18,23,0.72)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 8); g.fill();
      const [t, sub] = state === 'load' ? ['読み込んでいる…', ''] : state === 'closed' ? ['ログインすると見られる', 'いまは、ログインした人だけが見られる'] : state === 'fail' ? ['いまは読めない', 'つながる所で「もう一度読む」。ゲームは、このまま遊べる'] : ['まだ、だれも載っていない', chars() ? 'レベル2になった人から載る' : ''];
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `800 32px ${DISP}`; g.fillStyle = state === 'fail' ? RED : PALE; g.fillText(t, b.x + b.w / 2, b.y + b.h / 2 - 6);
      if (sub) { g.font = `700 18px ${BODY}`; g.fillStyle = DIM; g.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 32, b.w - 40); }
      return;
    }
    g.save(); g.beginPath(); g.rect(b.x - 3, b.y, b.w + 6, b.h); g.clip();
    data.rows.forEach((r, i) => { const y = b.y + i * ROW - scroll.y; if (y + ROW > b.y && y < b.y + b.h) drawRow(g, r, y, b.w); });
    g.restore();
    scroll.bar(g);
    if (pinned()) { g.fillStyle = '#d4a72c'; g.fillRect(b.x, b.y + b.h + 5, b.w, 2); drawRow(g, data.mine, BOTTOM - ROW, b.w); }
  }
  function drawTabs(g) {
    BOARDS.forEach((q, i) => {
      const b = tab(i), on = i === bi;
      g.fillStyle = on ? '#d4a72c' : 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill(); g.strokeStyle = on ? '#ffd84a' : 'rgba(212,167,44,0.6)'; g.lineWidth = 2; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 18px ${DISP}`; g.fillStyle = on ? '#151217' : PALE; g.fillText(q.name, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 14);
    });
  }
  function drawChars(g) {
    CHARACTERS.forEach((c, i) => {
      const b = charHit(i), x = b.x + b.w / 2, on = i === ci;
      g.globalAlpha = on ? 1 : 0.6; drawFace(g, c.id, x, b.y + 34, on ? 62 : 52, { ring: on ? '#ffd84a' : '#d4a72c' }); g.globalAlpha = 1;
      if (on && focus === 'chars') { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, b.y + 34, 35, 0, Math.PI * 2); g.stroke(); }
      if (on) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 15px ${DISP}`; g.fillStyle = '#ffd84a'; const half = g.measureText(c.name).width / 2; g.fillText(c.name, Math.max(X + half, Math.min(X + box().w - half, x)), b.y + 78); }
    });
  }
  function drawCard(g) {
    const x = right() - CARD, y = 160, h = menu.y - 16 - y, d = save.data, s = cloud.rank.state;
    g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(x, y, CARD, h, 8); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    drawIcon(g, iconOf(d), x + 56, y + 56, 76);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 15px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText('あなた', x + 108, y + 36);
    g.font = `700 21px ${BODY}`; g.fillStyle = '#fff'; g.fillText(showName(d.profile.name, Number(cloud.id)), x + 108, y + 64, CARD - 124);
    if (cloud.id) { g.font = `700 14px ${BODY}`; g.fillStyle = DIM; g.fillText(`ID ${cloud.id}`, x + 108, y + 86); }
    let ty = y + 124;
    if (data && data.mine && !s) {
      g.font = `900 40px ${NUM}`; g.fillStyle = PLACE[data.mine.rank] || '#ffd84a'; const t = data.mine.over ? `${data.mine.rank - 1}` : String(data.mine.rank); g.fillText(t, x + 22, ty + 20); const w = g.measureText(t).width;
      g.font = `800 20px ${DISP}`; g.fillStyle = PALE; g.fillText(data.mine.over ? '位より下' : '位', x + 30 + w, ty + 18); ty += 50;
    }
    const [t, color] = about();
    g.font = `700 16px ${BODY}`; g.fillStyle = color; for (const l of wrapText(g, t, CARD - 44)) { g.fillText(l, x + 22, ty); ty += 24; }
  }

  return {
    get board() { return board().id; }, get field() { return fieldOf(board(), CHARACTERS[ci].id); }, get state() { return state; }, get data() { return data; }, get focus() { return focus; }, // 動作確認用
    tabHit, charHit,
    touchHide: () => (app.portrait ? '' : 'cine'),
    enter() {
      live = true; visit += 1; opened = false; focus = 'list'; sig = ''; menu = null;
      if (ci < 0) ci = Math.max(0, CHARACTERS.indexOf(charById(save.data.char)));
      cloud.visit(); mark = `${cloud.rank.state}/${cloud.id}`; load(true); refresh(); scroll.on(); app.audio.bgm('title');
    },
    exit() { live = false; scroll.off(); },
    update(dt) {
      if (wait > 0) { wait -= dt; if (wait <= 0) read(); }
      // 番号が付いた・ログインが切れたなどで、自分の載り方が変わったら、読み直す（板は覚えてあるので、通信はほとんど増えない）
      const m = `${cloud.rank.state}/${cloud.id}`;
      if (m !== mark) { mark = m; if (state === 'ok' || state === 'closed') load(true); }
      scroll.update(dt); refresh();
      const input = app.input, p = app.pointer;
      if (p.clicked) {
        const i = BOARDS.findIndex((_, k) => inside(p, tabHit(k)));
        if (i >= 0) { p.clicked = false; if (i !== bi) pickBoard(i); return; }
        const c = chars() ? CHARACTERS.findIndex((_, k) => inside(p, charHit(k))) : -1;
        if (c >= 0) { p.clicked = false; if (c !== ci) pickChar(c); return; }
        if (inside(p, box())) p.clicked = false; // 一覧は、離したときに受ける
        if (pinned() && inside(p, { x: X, y: BOTTOM - ROW, w: box().w, h: ROW })) { p.clicked = false; profile(); return; }
      }
      if ((p.moved || p.clicked) && menu.over()) { if (focus !== 'menu') { focus = 'menu'; menu.index = 0; } menu.update(input); return; } // 乗った行の番号は、menu.update が入れる
      if (focus === 'menu') {
        if (input.pressed('left')) { turnTo('list'); return; }
        if (input.pressed('up') && menu.step(-1) < 0) { turnTo('list'); return; }
        if (input.pressed('down') && menu.step(1) < 0) return;
        menu.update(input); return;
      }
      const d = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
      if (d) { if (focus === 'chars') pickChar(ci + d); else pickBoard(bi + d); return; }
      if (input.pressed('up')) { if (focus === 'list' && !scroll.by(-ROW * 3) && chars()) turnTo('chars'); else if (focus === 'chars') turnTo('list'); return; }
      if (input.pressed('down')) { if (focus === 'chars') turnTo('list'); else if (!scroll.by(ROW * 3)) turnTo('menu'); return; }
      if (input.pressed('ok')) { turnTo('menu'); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      if (!menu) return;
      backdrop(g); heading(g, 'ランキング', '', 0);
      g.save(); tracking(g, 0);
      // 見出しの右：この種類の数え方。スマホでは、右上のボタンをよける
      g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.font = `700 18px ${BODY}`; g.fillStyle = PALE; g.fillText(`${board().name}：${board().note}`, right(), 58);
      drawTabs(g); if (chars()) drawChars(g); drawList(g); drawCard(g);
      // いちばん下：権利の一言（公式の決まりで明記が要るゲストのアイコンが出ているとき）と、キーの案内
      const notes = [...new Set([...(chars() ? CHARACTERS.map((c) => faceNote(c.id)) : []), ...(data ? data.rows.map((r) => iconNote(r.icon)) : []), iconNote(iconOf(save.data))].filter(Boolean))];
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 14px ${BODY}`; g.fillStyle = DIM;
      if (notes.length) g.fillText(notes.join('・'), X, 702);
      if (!TOUCH_CAPABLE) { g.textAlign = 'right'; g.fillText(`← → ${focus === 'chars' ? 'キャラ' : '種類'}　↑ ↓ 送る${chars() && focus !== 'chars' ? '・キャラの段へ' : ''}`, X + box().w, 702); }
      g.restore();
      menu.draw(g);
    },
  };
}
