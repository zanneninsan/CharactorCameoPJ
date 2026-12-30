// プロフィールの画面（ホーム → プロフィール、ランキングの自分の行）。プレイヤー名とアイコンを選ぶ。2026-12-27 追加。文・並びは仮。
// 名前の決まりは profile.js、アイコンの表は icons.js。どちらも記録（save.data.profile）に入り、ログイン中の人は、ランキングでほかの人に見える。
import { W } from './level.js';
import { DISP, BODY, tracking } from './fonts.js';
import { createMenu } from './ui.js';
import { backdrop, heading, wrapText } from './ui/screen.js';
import { TOUCH_CAPABLE } from './input.js';
import { save } from './save.js';
import { cloud } from './cloud.js';
import { askText } from './dialog.js';
import { checkName, showName, nameLength, NAME_MAX } from './profile.js';
import { drawIcon, iconName, iconNote, iconOf, ownedIcons } from './icons.js';
import { createScroll, inside } from './rank-scroll.js';

const X = 64, LEFT = 452, COLS = 5, CH = 128, TOP = 160, BOTTOM = 672;
const PALE = '#fff3c4', DIM = 'rgba(255,243,196,0.75)', GREEN = '#9dffb0';
const ASK = { notes: ['本名は入れないでください。ランキングで公開されます。'], hint: '空のまま決定すると、名前なし（ID の番号）になります。', max: NAME_MAX, count: nameLength };

export function createProfileScene(app) {
  let menu = null, focus = 'menu', sel = 0, list = [], from = '', msg = '', visit = 0, live = false;
  const right = () => (TOUCH_CAPABLE && !app.portrait ? 1156 : W - 64);
  const box = () => ({ x: X + LEFT + 36, y: TOP, w: right() - X - LEFT - 36, h: BOTTOM - TOP });
  const cw = () => box().w / COLS, rows = () => Math.ceil(list.length / COLS);
  const at = (p) => { const b = box(), i = Math.floor((p.y - b.y + scroll.y) / CH) * COLS + Math.floor((p.x - b.x) / cw()); return i >= 0 && i < list.length && p.x < b.x + b.w ? i : -1; };
  const scroll = createScroll(app, { box, full: () => rows() * CH, tap: (p) => { const i = at(p); if (i >= 0) { sel = i; focus = 'icons'; menu.index = -1; choose(i); } } });
  const back = () => (from === 'rank' ? app.go('rank') : app.go('home', { at: 'profile' }));
  const tell = (t) => { msg = t; };
  function choose(i) { save.data.profile.icon = list[i].id; save.store(); tell(`アイコンを「${list[i].name}」にした`); app.audio.sfx('ui_ok'); }
  async function name() {
    const mine = visit, now = save.data.profile.name, here = () => live && mine === visit;
    const t = await askText('プレイヤー名', { ...ASK, value: now, still: here, check: (v) => { const { bad } = checkName(v); if (bad) app.audio.sfx('ui_cancel'); return bad; } });
    if (t == null || !here()) return;
    const r = checkName(t);
    if (r.name === now) return;
    save.data.profile.name = r.name; save.store(); build(); app.audio.sfx('ui_ok');
    tell(r.name ? `名前を「${r.name}」にした` : '名前を消した');
  }
  function build() {
    const i = menu ? menu.index : 0;
    menu = createMenu(app, [
      { label: save.data.profile.name ? '名前を変える' : '名前を決める', sub: `${NAME_MAX}文字まで`, onPick: name },
      { label: 'もどる', onPick: back },
    ], { x: X, y: BOTTOM + 8 - 144, w: LEFT, lineH: 72, onCancel: back });
    menu.index = i;
  }
  const toIcons = () => { focus = 'icons'; menu.index = -1; scroll.show(Math.floor(sel / COLS) * CH, Math.floor(sel / COLS) * CH + CH); app.audio.sfx('ui_move'); };
  const toMenu = () => { focus = 'menu'; menu.index = 0; app.audio.sfx('ui_move'); };

  return {
    get focus() { return focus; }, get sel() { return sel; }, get msg() { return msg; }, get list() { return list; }, // 動作確認用
    cell: (i) => { const b = box(); return { x: b.x + ((i % COLS) + 0.5) * cw(), y: b.y + (Math.floor(i / COLS) + 0.5) * CH - scroll.y }; },
    touchHide: () => (app.portrait ? '' : 'cine'),
    enter(p = {}) {
      live = true; visit += 1; from = (p && p.back) || ''; list = ownedIcons(); tell(''); focus = 'menu'; menu = null; build(); menu.index = 0;
      sel = Math.max(0, list.findIndex((r) => r.id === iconOf())); scroll.top(); scroll.show(Math.floor(sel / COLS) * CH, Math.floor(sel / COLS) * CH + CH); scroll.on(); app.audio.bgm('title');
    },
    exit() { live = false; scroll.off(); },
    update(dt) {
      scroll.update(dt);
      const input = app.input, p = app.pointer;
      if (p.clicked && inside(p, box())) p.clicked = false; // 一覧は、離したときに受ける（なぞって送れるように）
      if ((p.moved || p.clicked) && menu.over()) { if (focus !== 'menu') { focus = 'menu'; menu.index = 0; } menu.update(input); return; }
      if (focus === 'menu') {
        if (input.pressed('right')) { toIcons(); return; }
        menu.update(input); return;
      }
      const go = (n) => { if (n < 0 || n >= list.length) return; sel = n; const y = Math.floor(sel / COLS) * CH; scroll.show(y, y + CH); app.audio.sfx('ui_move'); };
      if (input.pressed('left')) { if (sel % COLS) go(sel - 1); else toMenu(); return; }
      if (input.pressed('right')) { if (sel % COLS < COLS - 1) go(sel + 1); return; }
      if (input.pressed('up')) { go(sel - COLS); return; }
      if (input.pressed('down')) { if (Math.floor(sel / COLS) < rows() - 1) go(Math.min(sel + COLS, list.length - 1)); return; }
      if (input.pressed('ok')) { choose(sel); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); toMenu(); }
    },
    draw(g) {
      if (!menu) return;
      const d = save.data, cur = iconOf(), b = box();
      backdrop(g); heading(g, 'プロフィール');
      g.save(); tracking(g, 0);
      // 左：いまの自分
      const h = menu.y - 16 - TOP;
      g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(X, TOP, LEFT, h, 8); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
      drawIcon(g, cur, X + 92, TOP + 92, 136);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = `800 16px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText('プレイヤー名', X + 180, TOP + 52);
      g.font = `700 28px ${BODY}`; g.fillStyle = '#fff'; g.fillText(d.profile.name ? showName(d.profile.name) : 'まだ決めていない', X + 180, TOP + 90, LEFT - 200);
      g.font = `800 16px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText('アカウントID', X + 180, TOP + 126);
      g.font = `700 20px ${BODY}`; g.fillStyle = PALE; g.fillText(cloud.id || 'アカウント連携で付く', X + 180, TOP + 154, LEFT - 200);
      let y = TOP + 200;
      const put = (t, color, size) => { g.font = `700 ${size}px ${BODY}`; g.fillStyle = color; for (const l of wrapText(g, t, LEFT - 44)) { g.fillText(l, X + 22, y); y += Math.round(size * 1.45); } y += 8; };
      if (msg) put(msg, GREEN, 18);
      put('本名は入れないでください。', PALE, 17); y -= 8; put('ランキングで公開されます。', PALE, 17);
      if (!d.profile.name) put('名前を決めるまでは、ID の番号で出る', DIM, 15);
      // 右：アイコンの一覧
      g.font = `800 20px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText('アイコン', b.x, TOP - 14); g.font = `700 15px ${BODY}`; g.fillStyle = DIM; g.fillText(`${list.length}${list.length < 10 ? 'つ' : '個'}持っている`, b.x + 100, TOP - 15);
      g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
      list.forEach((r, i) => {
        const x = b.x + ((i % COLS) + 0.5) * cw(), cy = b.y + Math.floor(i / COLS) * CH - scroll.y + 52, on = focus === 'icons' && i === sel, mine = r.id === cur;
        if (cy + CH < b.y || cy - CH > b.y + b.h) return;
        drawIcon(g, r.id, x, cy, 88, { ring: mine ? '#ffd84a' : 'rgba(212,167,44,0.6)' });
        if (mine) { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x + 32, cy - 32, 13, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#151217'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 26, cy - 32); g.lineTo(x + 31, cy - 27); g.lineTo(x + 39, cy - 37); g.stroke(); }
        if (on) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, cy, 49, 0, Math.PI * 2); g.stroke(); }
        g.textAlign = 'center'; g.font = `800 14px ${DISP}`; g.fillStyle = mine || on ? '#ffd84a' : PALE; g.fillText(iconName(r.id), x, cy + 66, cw() - 6);
      });
      g.restore(); scroll.bar(g);
      // 権利の一言（公式の決まりで明記が要るゲストの顔が並んでいる間）
      const notes = [...new Set(list.map((r) => iconNote(r.id)).filter(Boolean))];
      g.textAlign = 'left'; g.font = `700 14px ${BODY}`; g.fillStyle = DIM; if (notes.length) g.fillText(notes.join('・'), X, 702);
      g.restore();
      menu.draw(g);
    },
  };
}
