// キャラクターの画面。文言はすべて仮。
import { assets, drawFrame } from '../assets.js';
import { DISP, BODY, tracking, outlined } from '../fonts.js';
import { extMark, EXT_NOTE } from '../ui.js';
import { save } from '../save.js';
import { sealCount, sealTotal, storyTotal, charCompletion, storiesOf } from '../records.js';
import { playerScale, idleFrame, lookReady, loadLook } from '../player-look.js';
import { CHARACTERS, setChar, charById, colorsOf, colorOpen, colorOf, setColor } from '../characters.js';
import { featCount } from '../feats.js';
import { CLOSE_HIT, drawFeatsRow, drawFeatsBoard, keyTag } from '../feats-board.js';
import { watchDevice, menuButton } from '../ctltext.js';
import { TOUCH_CAPABLE } from '../input.js';
import { createCharQueue, createAhead } from '../char-queue.js';
import { say, warmVoice } from '../voice.js';
import { hasPickEntry, warmEntry } from '../entry.js';
import { openPage } from '../share.js';
import { creditOf } from '../credits.js';
import { drawFaceTile, faceNote } from '../icons.js';
import { backdrop, heading, wrapText } from '../ui/screen.js';
import { BACK, COLS, OK, TILE, cardLayout, colorBox, moveTile, tileLayout, topFor } from '../char-tiles.js';

// キャラクターを選ぶ画面。決めるとホームへ戻る（サブメニューから来たときは、来た画面へ戻る。p.back = { scene, params }）。
// 並び（寸法と回りこみは src/char-tiles.js）：左の上に顔のタイルの格子、その下に説明の札（紹介・特長・実績の行・制作者・ことわり書き）、右に名前と立ち姿とカラーの行、左下に「もどる」。
// 操作：上下左右＝カーソル、決定＝そのキャラに決める、「ダッシュ」のボタン＝カラー、「奥義」のボタン＝実績の板。マウスは乗せて押す。指は、1度めで見て、2度めで決まる。
// 読む絵は2つに分ける（README「キャラクターの画面で読む絵」）：
//   見るための絵（待機の絵）…… この画面を開いたときに、カーソルの合っているキャラから、全員ぶんを読む（src/char-queue.js）
//   遊ぶための絵（動き・一枚絵・声）…… 決めたキャラの分だけ。読めるまで待つ1行を出し（decide）、読めたらそのまま進む
// 札の「実績 n / 12」の行を押すと、場面を替えずに、右側へ「実績の板」（src/feats-board.js）が開く。タイルは、そのまま動かせる（板の中身も替わる）。
//   開け閉め：実績の行・「とじる」・割り当てた「奥義」のボタン（この画面では、ほかに使わない）。「戻る」は、板が開いていれば、板を閉じるだけ
const DWELL = 0.1; // マウスを、この秒数だけ乗せたタイルにカーソルを合わせる（仮）。下の札や右のカラーの行へ行く途中で通ったタイルに、替わらないように
const TILE_NOTE = ['レベル・技・強化と、話・ランク・金の印は、キャラごと。', '金貨と二段跳びは、全員で共通。'];
export function createCharsScene(app) {
  let grid = null, t = 0, note = '', last = CHARACTERS[0], from = null;
  let open = false, k = 0, hot = ''; // 実績の板：開いているか、開きぐあい（0〜1）、マウスが乗っている所（'row'・'close'・'back'）
  const inside = (p, r) => !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const setOpen = (v) => { open = v; hot = ''; app.audio.sfx(v ? 'ui_ok' : 'ui_cancel'); };
  const back = () => { if (pend) giveUp(); else if (open) { open = false; hot = ''; } else leave(); };
  // 板のボタンと、カラーのボタン。割り当てを変えて、決定・戻る・上下左右と同じボタンになったときは、そちらを優先する（quickmenu.js と同じ）
  const spare = (a) => app.input.pressed(a) && !['left', 'right', 'up', 'down', 'ok', 'cancel'].some((b) => app.input.pressed(b));
  // 横持ちのスマホ：スティックと丸い「決定」「戻る」は出さず、画面の中の物をじかに押す（格子と札に重なるため）
  const direct = () => TOUCH_CAPABLE && !app.portrait;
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
  let linkBtns = [], colBtn = null; // いま札に出ている、ページを開く小さな札 [{ x, y, w, h, hit, label, url }] と、カラーの行
  // 制作者クレジット（src/credits.js。出してよい場所が card の物だけ）。実績の行の下の1行に、左に活動名、右にリンク。出す物が無いキャラは、行そのものが無い
  const credit = (c) => creditOf('character', c.id, 'card');
  const LINK_MAX = 3; // 札に並べるリンクの数。これより多いときは、最後の1つを「ほか」にして、クレジットの画面へ
  // 色を1つ進める（元の色 → 色ちがい → … → 元の色）。解放した色が無ければ、何もしない。
  // 替えた色は、その場で覚える（「決定」を押さずに「戻る」で出ても残る。0.25.8）。選んでいるキャラは、替えない
  function cycle(c) {
    const list = ['', ...openColors(c).map((col) => col.id)];
    if (list.length < 2) return false;
    const i = Math.max(0, list.indexOf(pick[c.id] || ''));
    pick[c.id] = list[(i + 1) % list.length];
    setColor(c, pick[c.id]);
    const col = picked(c);
    if (col) loadLook(c, col.key);
    app.audio.sfx('ui_move');
    return true;
  }
  // タイルの格子。行の代わりに置く物なので、createMenu と同じ名前（items・index・place・pick）で触れる。items のさいごは「もどる」
  function createGrid(items) {
    const n = items.length - 1;
    let top = 0, col = 0, over = -1, stay = 0; // top：いちばん上に見せる行、over・stay：マウスが乗っているタイルと、その秒数（合わせ終わったら、数えない）
    const lay = () => tileLayout(n, top);
    const m = {
      items, index: 0, scroll: 0, maxRows: items.length,
      get layout() { return lay(); },
      place: () => ({ rect: (i) => (i === n ? BACK : lay().rect(i)) }),
      // カーソルを合わせる。動いたら true
      to(i, c = i < n ? i % COLS : col, quiet = false) {
        const moved = i !== m.index;
        m.index = i; col = c; top = topFor(i, n, top); over = -1;
        if (moved && !quiet) app.audio.sfx('ui_move');
        return moved;
      },
      pick() { app.audio.sfx('ui_ok'); items[m.index].onPick(); },
      update(dt) {
        const { input, pointer: p } = app;
        top = topFor(m.index, n, top);
        const l = lay(), at = CHARACTERS.findIndex((_, i) => inside(p, l.rect(i)));
        if (p.clicked && inside(p, BACK.hit)) { p.clicked = false; app.audio.sfx('ui_ok'); back(); return; }
        if (p.clicked && at >= 0) {
          p.clicked = false;
          // 指では、まだ選んでいないタイルを押したら、まず見るだけ（もう一度押すと決定）。実績の板が開いている間は、マウスでも同じ（板の中身を見るため）
          if (m.to(at) && (TOUCH_CAPABLE || open)) return;
          m.pick(); return;
        }
        if (!TOUCH_CAPABLE) {
          if (at < 0) over = -1; else if (p.moved && over !== at) { over = at; stay = 0; }
          if (over >= 0 && over === at && (stay += dt) >= DWELL) { m.to(at); over = at; stay = -Infinity; }
        }
        for (const d of ['left', 'right', 'up', 'down']) if (input.pressed(d)) { const r = moveTile(m.index, d, n, col); m.to(r.i, r.col); }
        if (input.pressed('ok')) m.pick();
        else if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
      },
    };
    if (typeof window !== 'undefined') window.__menu = m; // 動作確認用（createMenu と同じ）
    return m;
  }
  function build() {
    curId = charById(save.data.char).id; // 記録のキャラ（絵がまだ無くても。currentChar だと、残念院さんに「えらび中」が付く）
    grid = createGrid([...CHARACTERS.map((c) => ({ label: c.name, c, mine: c.id === curId, onPick: () => decide(c) })), { label: 'もどる', onPick: back }]);
  }
  const startAt = (id) => { const i = Math.max(0, CHARACTERS.findIndex((c) => c.id === id)); grid.to(i, undefined, true); last = CHARACTERS[i]; };

  // ---- 描く ----
  const GOLD = '#d4a72c', BRIGHT = '#ffd84a', PALE = '#fff3c4', INK = '#151217';
  function drawTiles(g) {
    const l = grid.layout;
    g.save(); g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,243,196,0.22)'; g.lineWidth = 1.5;
    for (const r of l.empty) { g.beginPath(); g.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8); g.stroke(); }
    g.restore();
    const tile = (c, i) => {
      const r = l.rect(i), sel = i === grid.index;
      if (!r) return;
      g.save(); g.translate(r.x + TILE / 2, r.y + TILE / 2); if (sel) g.scale(1.07, 1.07); g.translate(-TILE / 2, -TILE / 2);
      if (sel) { g.shadowColor = BRIGHT; g.shadowBlur = 20 + Math.sin(t * 5) * 6; g.fillStyle = BRIGHT; g.beginPath(); g.roundRect(0, 0, TILE, TILE, 8); g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent'; }
      drawFaceTile(g, c.id, 0, 0, TILE);
      g.textBaseline = 'alphabetic';
      if (grid.items[i].mine) {
        g.fillStyle = 'rgba(212,167,44,0.96)'; g.beginPath(); g.roundRect(0, 0, 60, 21, [8, 0, 8, 0]); g.fill();
        g.font = `700 13px ${BODY}`; g.fillStyle = INK; g.textAlign = 'center'; g.fillText('えらび中', 30, 15, 54);
      }
      g.font = `900 16px ${BODY}`; g.textAlign = 'right'; outlined(g, `Lv ${save.growOf(c.id).lv}`, TILE - 7, TILE - 8, '#fff', 4);
      g.strokeStyle = sel ? BRIGHT : c.color || GOLD; g.lineWidth = sel ? 5 : 2.5; g.beginPath(); g.roundRect(0, 0, TILE, TILE, 8); g.stroke();
      g.restore();
    };
    // 大きくなる物は、となりの上に
    CHARACTERS.forEach((c, i) => { if (i !== grid.index) tile(c, i); });
    if (grid.index < CHARACTERS.length) tile(CHARACTERS[grid.index], grid.index);
    g.textAlign = 'left';
  }
  function drawCard(g, c) {
    const a = cardLayout(grid.layout.cardTop), { x, w, px, box } = a, right = x + w, m = credit(c);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(box.x, box.y, box.w, box.h);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.strokeRect(box.x, box.y, box.w, box.h);
    g.fillStyle = PALE; g.font = `700 ${px(17)}px ${BODY}`; g.fillText(c.blurb, x, a.blurb, w);
    // 特長（characters.js の traits。性能の差を、言葉で見せる）。右に、そのキャラの進み（話・達成率・金の印）
    const got = [`話 ${storiesOf(c.id)}/${storyTotal()}`, `達成率 ${charCompletion(c.id).pct}%`, `金の印 ${sealCount(save.runOf(c.id))}/${sealTotal()}`], gw = px(100);
    g.font = `700 ${px(15)}px ${BODY}`; g.fillStyle = '#ffe9a8'; g.textAlign = 'right'; got.forEach((s, i) => g.fillText(s, right, a.traits[i], gw)); g.textAlign = 'left';
    g.font = `700 ${px(16)}px ${BODY}`;
    (c.traits || []).slice(0, a.traits.length).forEach((tr, i) => {
      g.fillStyle = GOLD; g.fillRect(x + 2, a.traits[i] - px(10), 8, 8);
      g.fillStyle = '#ffe9a8'; g.fillText(tr, x + 20, a.traits[i], w - 20 - gw - 8);
    });
    drawFeatsRow(g, a.feats, c, { open, hot: hot === 'row', key: menuButton('ultimate') });
    // 制作者の行：左に活動名、右にリンク（多いときは「ほか」）。リンクが1つなら、横いっぱい（「もどる」の押せる範囲に掛かる高さのときだけ、右に寄せて短く）
    const b = a.links, wide = b.hit.y + b.hit.h <= BACK.hit.y ? w : 420, n = Math.min(LINK_MAX, m.links.length), gap = 8, lw = n === 1 ? (m.names.length ? 236 : wide) : 128, x0 = right - n * lw - (n - 1) * gap, ty = b.y + b.h / 2 + 6;
    g.font = `700 17px ${BODY}`;
    if (m.names.length) { g.fillStyle = '#ffe9a8'; g.fillText(`制作：${m.names.join('・')}`, x, ty, (n ? x0 - 12 : right) - x); }
    for (let i = 0; i < n; i += 1) {
      const more = i === LINK_MAX - 1 && m.links.length > LINK_MAX, l = m.links[i], lx = x0 + i * (lw + gap);
      linkBtns.push({ x: lx, y: b.y, w: lw, h: b.h, hit: { ...b.hit, x: lx, w: lw }, label: more ? 'ほか' : `${l.label}${n === 1 ? 'を開く' : ''}`, url: more ? '' : l.url });
    }
    for (const q of linkBtns) {
      g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(q.x, q.y, q.w, q.h);
      g.strokeStyle = c.color || GOLD; g.lineWidth = 1.5; g.strokeRect(q.x, q.y, q.w, q.h);
      // 外のページの印（せまい札は、四角だけ。下に EXT_NOTE）
      const mark = q.url ? extMark(g, q.x + q.w - 12, q.y + q.h / 2, { url: q.w > 400 ? q.url : '', word: q.w > 200, align: 'right', room: q.w > 400 ? q.w - 200 : undefined }) + 8 : 0;
      g.font = `700 17px ${BODY}`; g.fillStyle = '#fff'; g.fillText(q.label, q.x + 12, ty, q.w - 24 - mark);
    }
    // ことわり書き（非公式のファンメイドであることなど。キャラの書き方の notice）。制作者の行が空いていれば、そこに大きく。ふさがっていれば、その下に
    const ext = n > 1 ? 212 : 0, busy = n > 0 || m.names.length > 0;
    if (c.notice) { g.font = `700 ${busy ? 15 : px(17)}px ${BODY}`; g.fillStyle = PALE; g.fillText(c.notice, x, busy ? a.note : ty, w - (busy ? ext : 0)); }
    if (ext) { g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.9)'; g.textAlign = 'right'; g.fillText(EXT_NOTE, right, a.note, ext - 8); g.textAlign = 'left'; }
  }
  // 右：名前とレベル、立ち姿、カラーの行。実績の板が開いている間は出さない（板の頭に、名前と小さな立ち姿が出る）
  const CX = 975, NAME_X = 696;
  function drawStage(g, c, sk) {
    const fy = 640, zoom = 1.98, end = direct() ? 1156 : 1236; // 横持ちのスマホでは、右上に全画面のボタンが重なる
    g.save(); g.globalAlpha = 1 - k;
    g.fillStyle = 'rgba(21,18,23,0.6)'; g.beginPath(); g.ellipse(CX, fy + 4, 150, 14, 0, 0, Math.PI * 2); g.fill();
    // 立ち姿は、ゲームの中と同じ背丈の比で見せる。色ちがいを見ているときは、その色
    if (lookReady(c)) { const f = idleFrame(c, t); drawFrame(g, sk + f.sheet, f.frame, CX, fy, playerScale(f.sheet, c, f.frame) * zoom); }
    else { g.fillStyle = PALE; g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.fillText('読み込み中…', CX, 420); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.save(); g.transform(1, 0, -0.16, 1, 24, 0); g.font = `800 44px ${DISP}`; tracking(g, 3); g.lineJoin = 'round';
    const nw = end - NAME_X - 16; g.strokeStyle = INK; g.lineWidth = 9; g.strokeText(c.name, NAME_X, 152, nw); g.fillStyle = '#fff'; g.fillText(c.name, NAME_X, 152, nw); tracking(g, 0);
    g.fillStyle = c.color || GOLD; g.fillRect(NAME_X, 165, end - NAME_X - 16, 5); g.restore();
    g.font = `800 24px ${DISP}`; outlined(g, `レベル ${save.growOf(c.id).lv}`, NAME_X, 200, BRIGHT, 6);
    // カラーの行（ボタンか、この行を押すと、色が替わる）。解放した色が無ければ、あといくつかだけ
    const cols = colorsOf(c), col = picked(c), b = colorBox(direct()), mid = b.x + b.w / 2;
    if (cols.length) {
      const can = openColors(c).length > 0, key = can ? menuButton('dash') : '';
      g.textBaseline = 'middle';
      if (can) {
        if (!open) colBtn = b;
        g.fillStyle = 'rgba(58,44,16,0.92)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 8); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
      }
      g.textAlign = 'left'; const kw = key ? keyTag(g, b.x + b.w - 12, b.y + b.h / 2, key) + 16 : 0;
      g.textAlign = 'center'; g.font = `700 18px ${BODY}`; g.fillStyle = can ? BRIGHT : PALE;
      g.fillText(can ? `◀　カラー：${col ? `${col.label}（${col.name}）` : '1P'}　▶` : `${cols[0].label}カラー：実績あと ${cols[0].need - featCount(c.id)} つで解放`, mid - kw / 2, b.y + b.h / 2 + 1, b.w - 24 - kw);
    }
    g.restore();
  }
  function button(g, r, text, on) {
    g.save(); g.fillStyle = on ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 8); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
    g.font = `800 22px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = on ? INK : PALE; g.fillText(text, r.x + r.w / 2, r.y + r.h / 2 + 1); g.restore();
  }
  // 下の端：「もどる」と、知らせ（無ければ、ひとこと）、操作の1行。タイルに顔が並ぶので、公式の決まりで要る明記（fanwork）も、いつも出す（知らせが出ている間も、その下に残す）
  function drawFoot(g, c, news) {
    const x = BACK.x + BACK.w + 18, w = 656 - x, keys = ['ok', 'dash', 'ultimate', 'cancel'].map(menuButton), [ok, dash, ult, cancel] = keys;
    button(g, BACK, 'もどる', hot === 'back' || grid.index >= CHARACTERS.length);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 14px ${BODY}`;
    const must = [...new Set(CHARACTERS.map((q) => faceNote(q.id)).filter(Boolean))].join('　');
    if (news) {
      g.fillStyle = 'rgba(255,243,196,0.8)'; g.fillText(must, x, 690, w);
      g.fillStyle = '#9dffb0'; g.font = `700 16px ${BODY}`; wrapText(g, news, w).slice(0, 2).forEach((s, i) => g.fillText(s, x, 654 + i * 18, w));
    } else {
      g.fillStyle = 'rgba(255,243,196,0.8)'; g.fillText(TILE_NOTE[0], x, 660, w); g.fillText(`${TILE_NOTE[1]}${must ? `　${must}` : ''}`, x, 680, w);
    }
    const some = openColors(c).length > 0, say2 = (name, what) => (name ? `　${name} ${what}` : '');
    g.fillStyle = BRIGHT; g.font = `700 15px ${BODY}`;
    g.fillText(keys.some(Boolean) ? `↑↓←→ えらぶ${say2(ok, '決定')}${some ? say2(dash, 'カラー') : ''}${say2(ult, '実績')}${say2(cancel, '戻る')}` : '顔を押すと、見る。もう一度押すと、決定', x, 708, w);
  }
  return {
    quick: { chars: false }, // サブメニュー（難しさと音量だけ）
    // 横持ちのスマホでは、スティックと丸い「決定」「戻る」を出さない（格子・札・板に重なる。タイル・「もどる」・「決定」を、じかに押せる）
    touchHide: () => (app.portrait ? '' : 'cine'),
    get board() { return open; }, get waiting() { return pend; }, // 検査用
    // p.char：クレジットの画面から戻ったとき。そのキャラのタイルに合わせる（戻り先は、前のまま）。p.feats：実績の板を開いた形で入る
    // p.back：サブメニューから来たとき。決めたあと・「もどる」で、その画面へ戻る
    enter(p) {
      if (!(p && p.char)) from = (p && p.back) || null;
      t = 0; note = ''; pend = null; linkBtns = []; colBtn = null; hot = '';
      open = !!(p && p.feats); k = open ? 1 : 0;
      for (const c of CHARACTERS) { const col = colorOf(c); pick[c.id] = col ? col.id : ''; }
      build();
      startAt((p && p.char) || curId);
      app.audio.bgm('title');
      queue.start(CHARACTERS, last);
    },
    // まだ読みはじめていない分は、捨てる（開いてすぐ閉じた人に、全員ぶんを落とさせない）
    // 選んでいるキャラの色を替えて出たら、その色の遊ぶための絵を、後ろで読みはじめる（そろう前に始めようとしたら、待ちの画面が待つ）
    exit() { pend = null; queue.stop(); ahead.stop(); if (!app.heavyReady) app.loadHeavy(); },
    update(dt) {
      t += dt; k = Math.max(0, Math.min(1, k + (open ? dt : -dt) / 0.12));
      watchDevice(app.input);
      const c = last, p = app.pointer; // c：札に出すキャラ（「もどる」へ来ても、さいごのキャラのまま）
      if (pend) {
        if (grid.items[grid.index].c !== pend.c || picked(pend.c) !== pend.col) giveUp();
        else if (pend.state === 'ok') { commit(pend.c, pend.col); return; }
        else if (pend.state === 'bad') { giveUp(`${pend.c.name}の絵を読み込めなかった。通信を確かめて、もう一度えらんでください。`); app.audio.sfx('ui_cancel'); }
      } else {
        queue.look(c, dt);
        // 立ち姿が出たあとも とどまっていたら、決める前から少しずつ読んでおく
        const col = picked(c);
        ahead.look(lookReady(c) ? `${c.id}:${col ? col.id : ''}` : '', dt, () => aheadJobs(c, col));
      }
      const row = cardLayout(grid.layout.cardTop).feats.hit, onRow = inside(p, row), onClose = open && inside(p, CLOSE_HIT);
      if (p.moved && !TOUCH_CAPABLE) hot = onRow ? 'row' : onClose ? 'close' : inside(p, BACK.hit) ? 'back' : '';
      if (spare('ultimate') || (p.clicked && (onRow || onClose))) { p.clicked = false; setOpen(!open); return; }
      if (spare('dash')) cycle(c);
      if (p.clicked && colBtn && inside(p, colBtn.hit) && cycle(c)) p.clicked = false;
      if (p.clicked && direct() && !open && inside(p, OK.hit)) { p.clicked = false; grid.pick(); return; }
      // 制作者のページを、別のタブで開く（図鑑の相手役の札と同じ）。押せる範囲は、スマホの指に合わせて上下に広げてある
      const hit = p.clicked && linkBtns.find((b) => inside(p, b.hit));
      if (hit) {
        p.clicked = false; app.audio.sfx('ui_ok');
        if (!hit.url) { app.go('credits', { at: c.id, back: { scene: 'chars', params: { char: c.id, feats: open } } }); return; }
        const here = () => app.sceneName === 'chars' && last === c;
        openPage(hit.url, here).then((why) => { if (here() && why) note = why; });
      }
      grid.update(dt);
      last = grid.items[grid.index].c || last;
    },
    draw(g) {
      backdrop(g);
      heading(g, 'キャラクター');
      const c = last, col = picked(c), sk = col && lookReady(c, col.key) ? col.key : c.key;
      linkBtns = []; colBtn = null;
      if (k < 1) drawStage(g, c, sk);
      drawTiles(g); drawCard(g, c);
      const wait = pend ? '絵を読み込み中… そろったら、このまま進みます' : ''; // 決めたあとの待ち。立ち姿の頭の上に出す（板が開いている間は、下の知らせの行）
      drawFoot(g, c, (k && wait) || note);
      if (direct() && !open) button(g, OK, '決定', true);
      if (k > 0) drawFeatsBoard(g, c, { t, k, touch: direct(), hot: hot === 'close', key: menuButton('ultimate'), look: sk });
      if (wait && !k) {
        g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        const ww = g.measureText(wait).width + 44, y = 222;
        g.fillStyle = 'rgba(21,18,23,0.92)'; g.fillRect(CX - ww / 2, y, ww, 44);
        g.strokeStyle = GOLD; g.lineWidth = 2; g.strokeRect(CX - ww / 2, y, ww, 44);
        g.fillStyle = BRIGHT; g.fillText(wait, CX, y + 29); g.textAlign = 'left';
      }
    },
  };
}
