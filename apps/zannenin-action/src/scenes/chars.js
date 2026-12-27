// キャラクターの画面。文言はすべて仮。
import { W } from '../level.js';
import { assets, drawFrame } from '../assets.js';
import { DISP, BODY, tracking } from '../fonts.js';
import { createMenu, padEdge, extMark, EXT_NOTE } from '../ui.js';
import { save } from '../save.js';
import { sealCount, SEAL_TOTAL, charCompletion, storiesOf } from '../records.js';
import { STAGES } from '../levels.js';
import { playerScale, idleFrame, lookReady, loadLook } from '../player-look.js';
import { CHARACTERS, setChar, charById, colorsOf, colorOpen, colorOf, setColor } from '../characters.js';
import { featCount } from '../feats.js';
import { BOARD, CLOSE_HIT, drawFeatsRow, drawFeatsBoard } from '../feats-board.js';
import { watchDevice, menuButton } from '../ctltext.js';
import { TOUCH_CAPABLE } from '../input.js';
import { createCharQueue, createAhead } from '../char-queue.js';
import { say, warmVoice } from '../voice.js';
import { hasPickEntry, warmEntry } from '../entry.js';
import { openPage } from '../share.js';
import { creditOf } from '../credits.js';
import { backdrop, heading } from '../ui/screen.js';

// キャラクターを選ぶ画面。左で名前を選ぶと、右に立ち姿と紹介が出る。決めるとホームへ戻る
// （サブメニューから来たときは、来た画面へ戻る。p.back = { scene, params }）。
// 読む絵は2つに分ける（README「キャラクターの画面で読む絵」）：
//   見るための絵（待機の絵）…… この画面を開いたときに、カーソルの合っているキャラから、全員ぶんを読む（src/char-queue.js）
//   遊ぶための絵（動き・一枚絵・声）…… 決めたキャラの分だけ。読めるまで待つ1行を出し（decide）、読めたらそのまま進む
// キャラクターの画面。左に一覧と札（紹介・特長・実績の行・色ちがい・制作者）、右に立ち姿。
// 札の「実績 n / 12」の行を押すと、場面を替えずに、右側へ「実績の板」（src/feats-board.js）が開く。一覧は、そのまま動かせる（板の中身も替わる）。
//   開け閉め：実績の行・「とじる」・割り当てた「奥義」のボタン（この画面では、ほかに使わない）。「戻る」は、板が開いていれば、板を閉じるだけ
export function createCharsScene(app) {
  let menu = null, t = 0, note = '', last = CHARACTERS[0], from = null;
  let open = false, k = 0, hot = ''; // 実績の板：開いているか、開きぐあい（0〜1）、マウスが乗っている所（'row'・'close'）
  const inside = (p, r, dx = 0) => p.x >= r.x + dx && p.x <= r.x + dx + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const setOpen = (v) => { open = v; hot = ''; app.audio.sfx(v ? 'ui_ok' : 'ui_cancel'); };
  const back = () => { if (pend) giveUp(); else if (open) { open = false; hot = ''; } else leave(); };
  // 板のボタン。割り当てを変えて、決定・戻る・上下左右と同じボタンになったときは、そちらを優先する（quickmenu.js と同じ）
  const boardKey = () => app.input.pressed('ultimate') && !['left', 'right', 'up', 'down', 'ok', 'cancel'].some((a) => app.input.pressed(a));
  // いま札に出すキャラ（板が開いている間は、「もどる」の行へ来ても、さいごのキャラのまま）
  const shown = () => { const it = menu.items[menu.index]; return (it && it.c) || (open ? last : null); };
  const leave = () => (from ? app.go(from.scene, from.params) : app.go('home'));
  const pick = {}; // この画面で見ている色（キャラのID → 色ちがいのID。'' は元の色）
  const openColors = (c) => colorsOf(c).filter((col) => colorOpen(c, col));
  const picked = (c) => colorsOf(c).find((x) => x.id === pick[c.id]) || null;
  // 1体ぶんの、見るための絵：立ち姿と、解放してある色の立ち姿
  const queue = createCharQueue((c) => Promise.all([
    loadLook(c).then((ok) => { if (!ok && app.sceneName === 'chars') note = `${c.name}の絵を読み込めなかった。通信を確かめて、もう一度この画面を開いてください。`; }),
    ...openColors(c).map((x) => loadLook(c, x.key)),
  ]));
  const ahead = createAhead();
  // 決めたあとに要る物。voice：決めたときのひとこと（先に読む。絵がそろうまでに間に合うように）
  const warm = (c) => { app.audio.warmVoices?.([].concat((c.voice && c.voice.select) || [])); if (hasPickEntry(c, curId)) warmEntry(c, 'short'); };
  const loadPlay = (c, col) => Promise.all([assets.loadChar(c.key), col ? assets.loadSkin(col.key, c.key) : true]).then((r) => r.every(Boolean));
  const playReady = (c, col) => assets.charReady(c.key) && (!col || assets.charReady(col.key));
  // 先読みの手順（とどまっているキャラ）。さいごの loadPlay で「遊べる」の印が付く
  const aheadJobs = (c, col) => (playReady(c, col) ? [() => warm(c)] : [() => warm(c), ...assets.charJobs(c.key).run, ...(col ? assets.charJobs(col.key, assets.skinOpt(c.key)).run : []), () => loadPlay(c, col)]);
  // 決める。絵がまだなら読みはじめて、そろうのを待つ（update が見る）。待つ間にカーソルや色を動かす・「戻る」で、とりやめ
  let curId = '', pend = null; // pend：待っているキャラ { c, col, state：''（読んでいる）・'ok'・'bad' }
  function commit(c, col) {
    setChar(c.id); setColor(c, col ? col.id : ''); say(c, 'select');
    if (hasPickEntry(c, curId)) app.go('entry', { char: c, onExit: leave }); else leave(); // 変身の短いムービー（src/entry.js）
  }
  function decide(c) {
    const col = picked(c);
    if (pend && pend.c === c && pend.col === col) return;
    warm(c); warmVoice(c);
    if (playReady(c, col)) { commit(c, col); return; }
    const mine = pend = { c, col, state: '' };
    note = ''; queue.stop(); ahead.stop(); // 決めたキャラの絵を、いちばん先に
    loadPlay(c, col).catch(() => false).then((ok) => { mine.state = ok ? 'ok' : 'bad'; });
  }
  function giveUp(text = '') { pend = null; note = text; queue.start(CHARACTERS, last); }
  let linkBtns = [], colBtn = null; // いま札に出ている、ページを開く小さな札 [{ x, y, w, h, hit, label, url }] と、色の行（どれも、寄せる前の座標）
  // 制作者クレジット（src/credits.js。出してよい場所が card の物だけ）。リンク1つだけで、いちばん下の行が空いていれば、そこに出す。
  // 活動名がある・リンクが2つ以上・色ちがいやことわり書きで行がふさがっているときは、専用の行を1つ足す。出す物が無いキャラは、行そのものが無い
  const credit = (c) => creditOf('character', c.id, 'card');
  const hasFoot = (c) => !!(colorsOf(c).length || c.notice);
  const ownRow = (c) => { const m = credit(c); return m.names.length > 0 || m.links.length > 1 || (m.links.length > 0 && hasFoot(c)); };
  const LINK_MAX = 3; // 札に並べるリンクの数。これより多いときは、最後の1つを「ほか」にして、クレジットの画面へ
  // 札の中の並び（札の上端からの位置）：名前・紹介・特長 → 実績の行 → 制作者の専用の行 → 色ちがい・ことわり書き・リンク1つ
  const CX = 114, CW = 512, LINE_H = 32, NOTE_H = 18;
  function card(c) {
    const n = (c.traits || []).length, own = ownRow(c), foot = hasFoot(c) || (!own && credit(c).links.length > 0);
    const row = 90 + n * 26, y1 = row + 42 + 8, tail = own ? LINE_H + (credit(c).links.length > 1 ? NOTE_H : 0) + 6 : 0, y2 = y1 + tail;
    return { row, own: own ? y1 : -1, foot: foot ? y2 : -1, h: (foot ? y2 + LINE_H : own ? y2 - 6 : row + 42) + 10 };
  }
  const ROW = (c) => ({ x: CX, y: panelTop + card(c).row, w: CW, h: 42 });
  const ROW_HIT = (c) => { const r = ROW(c); return { x: 90, y: r.y - 48, w: 560, h: r.h + 48 }; }; // 押せる範囲は 88 以上（上の特長の行まで。すぐ下には、ほかの札がある）
  // メニューと説明の札を、縦に並べる（札をメニューに重ねない）。入りきらない行は、右の大きな ▲▼ で送る（押すと、選んでいる行が動く）
  const MENU_Y = 114, PANEL_END = 662, GAP = 12;
  let panelTop = 380;
  // 横持ちのスマホで、説明の札が移動スティックに掛かるときに、札を右へ寄せる量（立ち姿に届かない所まで）
  const panelDx = (c) => Math.min(240, Math.max(0, Math.round(padEdge(app, panelTop, panelTop + card(c).h) - 90)));
  function layout(n) {
    const room = PANEL_END - Math.max(...CHARACTERS.map((c) => card(c).h)) - GAP - MENU_Y; // メニューに使える高さ
    const lineH = Math.max(36, Math.min(46, Math.floor((room + 8) / n))), rows = Math.min(n, Math.max(3, Math.floor((room + 8) / lineH)));
    panelTop = MENU_Y + rows * lineH - 8 + GAP;
    return { lineH, maxRows: rows, w: rows < n ? 462 : 560 }; // ▲▼（88 と、すき間 10）を足すと、札の右端とそろう
  }
  // 色を1つ進める（元の色 → 色ちがい → … → 元の色）。解放した色が無ければ、何もしない。
  // 替えた色は、その場で覚える（「決定」を押さずに「戻る」で出ても残る。0.25.8）。選んでいるキャラは、替えない
  function cycle(c, dir) {
    const list = ['', ...openColors(c).map((col) => col.id)];
    if (list.length < 2) return false;
    const i = Math.max(0, list.indexOf(pick[c.id] || ''));
    pick[c.id] = list[(i + dir + list.length) % list.length];
    setColor(c, pick[c.id]);
    const col = picked(c);
    if (col) loadLook(c, col.key);
    app.audio.sfx('ui_move');
    return true;
  }
  function build() {
    curId = charById(save.data.char).id; // 記録のキャラ（絵がまだ無くても。currentChar だと、残念院さんに「えらんでいる」が付く）
    const items = CHARACTERS.map((c) => ({
      label: c.name,
      sub: `${c.id === curId ? 'えらんでいる　' : ''}レベル ${save.growOf(c.id).lv}`,
      c,
      onPick: () => decide(c),
    }));
    items.push({ label: 'もどる', onPick: back });
    menu = createMenu(app, items, { x: 90, y: MENU_Y, ...layout(items.length), nav: 'side', navMove: true, onCancel: back });
    menu.index = Math.max(0, CHARACTERS.findIndex((c) => c.id === curId));
  }
  return {
    quick: { chars: false }, // サブメニュー（難しさと音量だけ）
    // 横持ちのスマホで板を開いている間は、スティックと「決定」「戻る」を出さない（板に重なる。一覧・▲▼・「とじる」を、じかに押せる）
    touchHide: () => (open && !app.portrait ? 'cine' : ''),
    get board() { return open; }, get waiting() { return pend; }, // 検査用
    // p.char：クレジットの画面から戻ったとき。そのキャラの行に合わせる（戻り先は、前のまま）。p.feats：実績の板を開いた形で入る
    // p.back：サブメニューから来たとき。決めたあと・「もどる」で、その画面へ戻る
    enter(p) {
      if (!(p && p.char)) from = (p && p.back) || null;
      t = 0; note = ''; pend = null; linkBtns = []; colBtn = null; hot = '';
      open = !!(p && p.feats); k = open ? 1 : 0;
      for (const c of CHARACTERS) { const col = colorOf(c); pick[c.id] = col ? col.id : ''; }
      build();
      if (p && p.char) menu.index = Math.max(0, CHARACTERS.findIndex((c) => c.id === p.char));
      menu.scroll = Math.max(0, Math.min(menu.index - menu.maxRows + 1, menu.items.length - menu.maxRows)); // はじめの1コマから、選んでいる行が見えるように
      last = CHARACTERS[Math.min(menu.index, CHARACTERS.length - 1)];
      app.audio.bgm('title');
      queue.start(CHARACTERS, last);
    },
    // まだ読みはじめていない分は、捨てる（開いてすぐ閉じた人に、全員ぶんを落とさせない）
    // 選んでいるキャラの色を替えて出たら、その色の遊ぶための絵を、後ろで読みはじめる（そろう前に始めようとしたら、待ちの画面が待つ）
    exit() { pend = null; queue.stop(); ahead.stop(); if (!app.heavyReady) app.loadHeavy(); },
    update(dt) {
      t += dt; k = Math.max(0, Math.min(1, k + (open ? dt : -dt) / 0.12));
      watchDevice(app.input);
      const c = shown();
      if (pend) {
        if (menu.items[menu.index].c !== pend.c || picked(pend.c) !== pend.col) giveUp();
        else if (pend.state === 'ok') { commit(pend.c, pend.col); return; }
        else if (pend.state === 'bad') { giveUp(`${pend.c.name}の絵を読み込めなかった。通信を確かめて、もう一度えらんでください。`); app.audio.sfx('ui_cancel'); }
      } else {
        queue.look(c || null, dt);
        // 立ち姿が出たあとも とどまっていたら、決める前から少しずつ読んでおく
        const col = c && picked(c);
        ahead.look(c && lookReady(c) ? `${c.id}:${col ? col.id : ''}` : '', dt, () => aheadJobs(c, col));
      }
      if (c) {
        last = c;
        if (app.input.pressed('left')) cycle(c, -1);
        else if (app.input.pressed('right')) cycle(c, 1);
        const p = app.pointer;
        const px = panelDx(c), onRow = inside(p, ROW_HIT(c), px), onClose = open && inside(p, CLOSE_HIT);
        if (p.moved && !TOUCH_CAPABLE) hot = onRow ? 'row' : onClose ? 'close' : '';
        if (boardKey()) { setOpen(!open); return; }
        if (p.clicked && (onRow || onClose)) { p.clicked = false; setOpen(!open); return; }
        if (p.clicked && colBtn && inside(p, colBtn.hit, px) && cycle(c, 1)) p.clicked = false;
        // 制作者のページを、別のタブで開く（図鑑の相手役の札と同じ）。押せる範囲は、スマホの指に合わせて上下に広げてある
        const hit = p.clicked && linkBtns.find((b) => inside(p, b.hit, px));
        if (hit) {
          p.clicked = false; app.audio.sfx('ui_ok');
          if (!hit.url) { app.go('credits', { at: c.id, back: { scene: 'chars', params: { char: c.id, feats: open } } }); return; }
          const here = () => app.sceneName === 'chars' && last === c;
          openPage(hit.url, here).then((why) => { if (here() && why) note = why; });
        }
        // 板が開いている間に、選んでいない行を押したら、まず選ぶだけ（板の中身を見るため。もう一度押すと決定）
        if (open && p.clicked) {
          const pl = menu.place(), i = menu.items.findIndex((it, j) => it.c && j !== menu.index && j >= menu.scroll && j < menu.scroll + menu.maxRows && inside(p, pl.rect(j - menu.scroll)));
          if (i >= 0) { p.clicked = false; menu.index = i; app.audio.sfx('ui_move'); }
        }
      }
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'キャラクター');
      menu.draw(g);
      const c = shown();
      linkBtns = []; colBtn = null;
      if (c) {
        // 立ち姿（ゲームの中と同じ背丈の比で見せる）。色ちがいを見ているときは、その色。実績の板が開いている間は、板の頭に小さく出る
        const ready = lookReady(c);
        const col = picked(c), sk = col && lookReady(c, col.key) ? col.key : c.key;
        const fy = 660, zoom = 2.1;
        if (k < 1) {
          g.save(); g.globalAlpha = 1 - k;
          g.fillStyle = 'rgba(21,18,23,0.6)'; g.beginPath(); g.ellipse(960, fy + 4, 150, 16, 0, 0, Math.PI * 2); g.fill();
          if (ready) { const f = idleFrame(c, t); drawFrame(g, sk + f.sheet, f.frame, 960, fy, playerScale(f.sheet, c, f.frame) * zoom); }
          else { g.fillStyle = '#fff3c4'; g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.fillText('読み込み中…', 960, 420); }
          g.restore();
        }
        g.textAlign = 'left';
        // 紹介と特長（特長は characters.js の traits。性能の差を、言葉で見せる）。その下に、実績の行・制作者・色ちがい
        const at = card(c), top = panelTop, cx = CX + CW / 2;
        const line = (y, up, down) => ({ x: CX, y: top + y, w: CW, h: LINE_H, hit: { x: CX, y: top + y - up, w: CW, h: LINE_H + up + down } });
        g.save(); g.translate(panelDx(c), 0);
        g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(90, top, 560, at.h);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(90, top, 560, at.h);
        // 右上に、そのキャラの進み（話・達成率・金の印）
        g.textAlign = 'right'; g.font = `700 16px ${BODY}`; g.fillStyle = '#ffe9a8';
        const got = `話 ${storiesOf(c.id)}/${STAGES.length}　達成率 ${charCompletion(c.id).pct}%　金の印 ${sealCount(save.runOf(c.id))}/${SEAL_TOTAL}`, gw = Math.min(270, g.measureText(got).width);
        g.fillText(got, CX + CW, top + 37, gw); g.textAlign = 'left';
        g.fillStyle = '#ffd84a'; g.font = `800 28px ${DISP}`; tracking(g, 3); g.fillText(c.name, CX, top + 38, CW - gw - 14); tracking(g, 0);
        g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`; g.fillText(c.blurb, CX, top + 70, CW);
        g.font = `700 17px ${BODY}`;
        (c.traits || []).forEach((tr, i) => {
          const ty = top + 102 + i * 26;
          g.fillStyle = '#d4a72c'; g.fillRect(116, ty - 11, 8, 8);
          g.fillStyle = '#ffe9a8'; g.fillText(tr, 136, ty);
        });
        drawFeatsRow(g, ROW(c), c, { open, hot: hot === 'row', key: menuButton('ultimate') });
        const m = credit(c), cols = colorsOf(c);
        if (at.foot >= 0) {
          const b = line(at.foot, at.own >= 0 ? 2 : 6, 24), ty = b.y + 22;
          g.font = `700 17px ${BODY}`;
          if (cols.length && openColors(c).length) {
            // 色の行（左右のキーか、この行を押すと、色が替わる）
            colBtn = b;
            g.fillStyle = 'rgba(212,167,44,0.18)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill();
            g.strokeStyle = '#d4a72c'; g.lineWidth = 1.2; g.stroke();
            g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(`◀　カラー：${col ? `${col.label}（${col.name}）` : '1P'}　▶`, cx, ty); g.textAlign = 'left';
          } else if (cols.length) {
            g.fillStyle = 'rgba(255,243,196,0.9)'; g.fillText(`${cols[0].label}カラー：実績あと ${cols[0].need - featCount(c.id)} つで解放`, CX, ty, CW);
          } else if (c.notice) {
            // ことわり書き（非公式のファンメイドであることなど。キャラの書き方の notice）。色ちがいの無いキャラだけ、同じ場所に出す
            g.fillStyle = 'rgba(255,243,196,0.9)'; g.fillText(c.notice, CX, ty, CW);
          } else linkBtns.push({ ...b, label: `${m.links[0].label}を開く`, url: m.links[0].url });
        }
        if (at.own >= 0) {
          // 専用の行：左に活動名、右にリンク（多いときは「ほか」）
          const b = line(at.own, 6, at.foot >= 0 ? 2 : 24), n = Math.min(LINK_MAX, m.links.length), gap = 8, w = n === 1 ? 236 : 128, x0 = CX + CW - n * w - (n - 1) * gap;
          g.font = `700 17px ${BODY}`;
          if (m.names.length) { g.fillStyle = '#ffe9a8'; g.fillText(`制作：${m.names.join('・')}`, CX, b.y + 22, (n ? x0 - 12 : CX + CW) - CX); }
          for (let i = 0; i < n; i += 1) {
            const more = i === LINK_MAX - 1 && m.links.length > LINK_MAX, l = m.links[i], x = x0 + i * (w + gap);
            linkBtns.push({ ...b, x, w, hit: { ...b.hit, x, w }, label: more ? 'ほか' : l.label, url: more ? '' : l.url });
          }
          if (n > 1) { g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.9)'; g.textAlign = 'right'; g.fillText(EXT_NOTE, CX + CW, b.y + b.h + 15); g.textAlign = 'left'; }
        }
        for (const b of linkBtns) {
          g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(b.x, b.y, b.w, b.h);
          g.strokeStyle = c.color || '#d4a72c'; g.lineWidth = 1.5; g.strokeRect(b.x, b.y, b.w, b.h);
          // 外のページの印（せまい札は、四角だけ。下に EXT_NOTE）
          const mark = b.url ? extMark(g, b.x + b.w - 12, b.y + b.h / 2, { url: b.w > 400 ? b.url : '', word: b.w > 200, align: 'right' }) + 8 : 0;
          g.font = `700 17px ${BODY}`; g.fillStyle = '#fff'; g.fillText(b.label, b.x + 12, b.y + 22, b.w - 24 - mark);
        }
        g.restore();
        if (k > 0) drawFeatsBoard(g, c, { t, k, touch: TOUCH_CAPABLE && !app.portrait, hot: hot === 'close', key: menuButton('ultimate'), look: sk });
      }
      const wait = pend ? '絵を読み込み中… そろったら、このまま進みます' : ''; // 決めたあとの待ち。立ち姿の頭の上に出す（板が開いている間は、下の知らせの行）
      if (wait && !k) {
        g.font = `700 20px ${BODY}`; g.textAlign = 'center';
        const ww = g.measureText(wait).width + 44, x = TOUCH_CAPABLE ? Math.min(960, 1156 - ww / 2) : 960; // タッチでは、右上の全画面のボタンに掛けない
        g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(x - ww / 2, 112, ww, 44);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - ww / 2, 112, ww, 44);
        g.fillStyle = '#ffd84a'; g.fillText(wait, x, 141);
      }
      const nw = k > 0 ? BOARD.x - 104 : W - 180; // 板が開いている間は、下の字を板に掛けない
      g.fillStyle = '#9dffb0'; g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillText((k && wait) || note, 90, 708, nw);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.font = `700 15px ${BODY}`; g.fillText('レベル・技・強化と、話・ランク・金の印は、キャラごと。金貨と二段跳びは、全員で共通。', 90, 682, nw);
    },
  };
}
