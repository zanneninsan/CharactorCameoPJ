// 図鑑（海のいきものと、相手役）の画面。文言はすべて仮。
import { assets, drawFrame } from '../assets.js';
import { DISP, BODY, NUM } from '../fonts.js';
import { createMenu, padFit, HEAD_DODGE, extMark } from '../ui.js';
import { save } from '../save.js';
import { MEDALS, medalCount, DEX, DEX_NOTE, dexCount, dexStagesOf } from '../records.js';
import { CHAPTERS, chapterOpen } from '../chapters.js';
import { openPage } from '../share.js';
import { RIVALS, rivalStage, metCount, rivalArt, rivalLink } from '../dex-rivals.js';
import { backdrop, heading, wrapText } from '../ui/screen.js';

// 図鑑。倒したことのある敵は絵と名前と数、まだの敵は影だけ出す。
const shadeCache = new Map();
function dexFigure(g, e, cx, by, maxW, maxH, known) {
  const s = assets.sheet(e.sheet);
  if (!s) return;
  const bb = s.bbox[e.frame] || { x: 0, y: 0, w: s.cw, h: s.ch };
  const sc = Math.min(maxW / bb.w, maxH / bb.h) * (e.boss || e.big ? 1 : 0.8);
  // 絵の見えている部分の下の辺のまん中を、(cx, by) に合わせる
  const px = (x0) => x0 + (s.ax - (bb.x + bb.w / 2)) * sc, py = (y0) => y0 + (s.ay - (bb.y + bb.h)) * sc;
  if (known) { drawFrame(g, e.sheet, e.frame, px(cx), py(by), sc); return; }
  const key = `${e.id}:${maxW}x${maxH}`;
  let cv = shadeCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = Math.ceil(maxW) + 8; cv.height = Math.ceil(maxH) + 8;
    const c = cv.getContext('2d');
    drawFrame(c, e.sheet, e.frame, px(cv.width / 2), py(cv.height - 4), sc);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#0c0a10'; c.fillRect(0, 0, cv.width, cv.height);
    shadeCache.set(key, cv);
  }
  g.drawImage(cv, cx - cv.width / 2, by - cv.height + 4);
}
// 話の番号の並びを短く書く。3つ以上つづく所は「1〜6」にまとめる（例：1〜6・9・10・13）。
function runs(nums) {
  const out = [];
  for (let i = 0; i < nums.length; i += 1) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j += 1;
    if (j - i >= 2) { out.push(`${nums[i]}〜${nums[j]}`); i = j; } else out.push(String(nums[i]));
  }
  return out.join('・');
}
// 図鑑の相手役の絵。四角（x, y, w, h）いっぱいに、顔のまん中（face）を中心に切り取って出す。
// まだ会っていない相手は、だれの物でもない人影だけ（輪郭でも、だれかわからないように。絵も読みこまない）。
function rivalFigure(g, r, x, y, w, h, known) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const im = known && assets.img(rivalArt(r).name);
  if (im) {
    const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
    const sx = Math.max(0, Math.min(im.width - sw, im.width * r.face - sw / 2));
    g.drawImage(im, sx, (im.height - sh) / 2, sw, sh, x, y, w, h);
  } else {
    g.fillStyle = known ? 'rgba(212,167,44,0.12)' : '#2a2430'; g.fillRect(x, y, w, h);
    const cx = x + w / 2;
    g.fillStyle = '#0c0a10';
    g.beginPath(); g.arc(cx, y + h * 0.42, h * 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx, y + h * 1.06, h * 0.4, h * 0.42, 0, 0, Math.PI * 2); g.fill();
    if (!known) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(h * 0.3)}px ${DISP}`; g.fillStyle = 'rgba(255,243,196,0.5)'; g.fillText('？', cx, y + h * 0.43); g.textBaseline = 'alphabetic'; }
  }
  g.restore();
}
// 図鑑。左にますの一覧（海のいきもの。その下の段に、大きめの札で相手役）、右に選んだ敵の詳しい表示。
// 矢印（WASD）でますを選ぶ。いきものの下の段から下で相手役へ、さらに下で、右下のメニューへ移る（メニューのいちばん上からさらに上で、ますへ戻る）。
export function createDexScene(app) {
  let menu = null, sel = 0, onMenu = false;
  const COLS = 7, CW = 122, CH = 126, X0 = 52, Y0 = 112, ROWS = Math.ceil(DEX.length / COLS), N = DEX.length;
  // 相手役の段：左に見出し（幅 TAG）、その右に札を並べる。sel は、いきものの続きの番号（N から）
  const RN = RIVALS.length, RY = Y0 + ROWS * CH + 2, RH = 108, TAG = 44, RX = X0 + TAG + 4, RW = (X0 + COLS * CW - RX) / RN;
  let note = '', noteT = 0, seq = 0;
  const PX = 922, PY = 112, PW = 306, PH = 498;
  const MX = 960, MY = 634, MW = 260, MLH = 42;
  const PIC = { x: PX, y: PY, w: PW, h: 172 }, LINK = { x: PX + 9, y: PY + 172 - 53, w: 196, h: 46 }; // 札は左下（右上は、スマホの全画面のボタンが重なる）
  const HIT = { x: PX, y: PY + 56, w: 212, h: 116 }; // 札を押せる範囲（スマホの横持ちで、実寸 44px 以上）
  const back = () => app.go('home', { at: 'dex' });
  const linkOf = (i) => { const r = RIVALS[i - N]; return (r && rivalStage(r.id, save.data) > 0 && rivalLink(r)) || null; };
  // キャラクターページを、別のタブで開く
  const openLink = () => {
    const at = seq;
    app.audio.sfx('ui_ok');
    openPage(linkOf(sel).url, () => at === seq).then((why) => { if (at === seq && why) { note = why; noteT = 5; } });
  };
  const toMenu = () => { onMenu = true; menu.index = 0; app.audio.sfx('ui_move'); };
  const toGrid = () => { onMenu = false; menu.index = -1; app.audio.sfx('ui_move'); };
  return {
    enter() {
      menu = createMenu(app, [{ label: '称号を見る', sub: `${medalCount()}/${MEDALS.length}`, onPick: () => app.go('medals') }, { label: 'もどる', onPick: back }], { x: MX, y: MY, w: MW, lineH: MLH, onCancel: back, fit: () => padFit(app, 100, 56), dodge: HEAD_DODGE });
      sel = Math.min(sel, N + RN - 1); onMenu = false; menu.index = -1; note = ''; noteT = 0; seq += 1;
      for (const r of RIVALS) if (rivalStage(r.id, save.data) > 0) { const a = rivalArt(r); assets.loadLazy(a.name, a.url); } // 会った相手の絵だけ読む
      app.audio.bgm('title');
    },
    exit() { seq += 1; },
    // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）
    update(dt) { if (noteT > 0) noteT -= dt; padFit(app, 100, 56).point(() => this.step()); },
    step() {
      const input = app.input, p = app.pointer;
      // マウス・タッチ：ますに乗せる（押す）と、その敵を選ぶ。メニューに乗せると、メニューへ移る。
      if (p.moved || p.clicked) {
        const cx = Math.floor((p.x - X0) / CW), cy = Math.floor((p.y - Y0) / CH), rx = Math.floor((p.x - RX) / RW);
        const i = rx >= 0 && rx < RN && p.y >= RY && p.y <= RY + RH && p.x - RX - rx * RW <= RW - 8 ? N + rx
          : cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && cy * COLS + cx < N && p.x - X0 - cx * CW <= CW - 8 && p.y - Y0 - cy * CH <= CH - 8 ? cy * COLS + cx : -1;
        if (p.clicked && linkOf(sel) && p.x >= HIT.x && p.x <= HIT.x + HIT.w && p.y >= HIT.y && p.y <= HIT.y + HIT.h) { p.clicked = false; openLink(); return; }
        if (i >= 0) {
          if (onMenu || sel !== i) { sel = i; onMenu = false; menu.index = -1; app.audio.sfx('ui_move'); }
          p.clicked = false;
        } else if (!onMenu && menu.over()) { onMenu = true; menu.index = 0; }
      }
      if (onMenu) {
        if (input.pressed('up') && menu.index === 0) { toGrid(); return; }
        if (input.pressed('down') && menu.index === menu.items.length - 1) return; // いちばん下で止める（上へ回りこまない）
        menu.update(input);
        return;
      }
      const to = (n) => { if (n !== sel) { sel = n; app.audio.sfx('ui_move'); } };
      if (sel >= N) {
        const r = sel - N;
        if (input.pressed('left') && r > 0) to(sel - 1);
        else if (input.pressed('right') && r < RN - 1) to(sel + 1);
        else if (input.pressed('up')) to(Math.min(N - 1, (ROWS - 1) * COLS + Math.floor(((r + 0.5) / RN) * COLS))); // すぐ上のますへ
        else if (input.pressed('down')) toMenu();
        else if (input.pressed('ok') && linkOf(sel)) openLink();
      } else {
        if (input.pressed('left') && sel % COLS > 0) to(sel - 1);
        if (input.pressed('right') && sel % COLS < COLS - 1 && sel + 1 < N) to(sel + 1);
        if (input.pressed('up') && sel >= COLS) to(sel - COLS);
        if (input.pressed('down')) to(sel + COLS < N ? sel + COLS : N + Math.min(RN - 1, Math.floor((((sel % COLS) + 0.5) / COLS) * RN)));
      }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      backdrop(g);
      heading(g, '図鑑', `${dexCount()} / ${DEX.length}`);
      g.save(); padFit(app, 100, 56).apply(g);
      DEX.forEach((e, i) => {
        const x = X0 + (i % COLS) * CW, y = Y0 + Math.floor(i / COLS) * CH, w = CW - 8, h = CH - 8, known = (save.data.dex[e.id] || 0) > 0, on = !onMenu && i === sel;
        g.fillStyle = on ? 'rgba(212,167,44,0.32)' : (known ? 'rgba(212,167,44,0.14)' : 'rgba(21,18,23,0.6)'); g.fillRect(x, y, w, h);
        g.strokeStyle = on ? '#ffd84a' : (known ? 'rgba(212,167,44,0.7)' : 'rgba(255,243,196,0.18)'); g.lineWidth = on ? 3 : 1.5; g.strokeRect(x, y, w, h);
        dexFigure(g, e, x + w / 2, y + 88, 100, 76, known);
        g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.font = `800 15px ${DISP}`; g.fillStyle = known ? '#ffd84a' : 'rgba(255,243,196,0.5)'; g.fillText(known ? e.name : '？？？', x + w / 2, y + 109, w - 8);
      });
      this.rivals(g);
      // 右：選んだ敵の詳しい表示
      if (sel >= N) this.rival(g, RIVALS[sel - N]); else this.foe(g, DEX[sel]);
      g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'left';
      g.fillText('倒した敵が載る（修行場・自作ステージでも）。相手役は、会うと載り、勝つと説明がふえる。', 56, 652, 850);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.font = `700 14px ${BODY}`;
      g.fillText('矢印でえらぶ。いちばん下の段から、さらに下で「称号を見る」へ。', 56, 678);
      menu.draw(g);
      g.restore();
    },
    // 相手役の段
    rivals(g) {
      g.fillStyle = 'rgba(212,167,44,0.2)'; g.fillRect(X0, RY, TAG - 4, RH);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#ffd84a'; g.font = `800 19px ${DISP}`;
      [...'相手役'].forEach((ch, i) => g.fillText(ch, X0 + (TAG - 4) / 2, RY + 26 + i * 22));
      g.font = `700 14px ${NUM}`; g.fillStyle = '#fff3c4'; g.fillText(`${metCount(save.data)}/${RN}`, X0 + (TAG - 4) / 2, RY + 97);
      RIVALS.forEach((r, i) => {
        const x = RX + i * RW, w = RW - 8, st = rivalStage(r.id, save.data), on = !onMenu && sel === N + i, pw = Math.min(114, w * 0.44), tx = x + pw + 10, tw = w - pw - 18; // 絵の幅は、人数がふえたら縮む
        g.fillStyle = on ? 'rgba(212,167,44,0.32)' : (st ? 'rgba(212,167,44,0.14)' : 'rgba(21,18,23,0.6)'); g.fillRect(x, RY, w, RH);
        rivalFigure(g, r, x, RY, pw, RH, st > 0);
        g.strokeStyle = on ? '#ffd84a' : (st ? r.color : 'rgba(255,243,196,0.18)'); g.lineWidth = on ? 3 : 1.5; g.strokeRect(x, RY, w, RH);
        g.textAlign = 'left';
        g.font = `800 20px ${DISP}`; g.fillStyle = st ? '#ffd84a' : 'rgba(255,243,196,0.5)'; g.fillText(st ? r.name : '？？？', tx, RY + 48, tw);
        g.font = `700 15px ${BODY}`; g.fillStyle = st ? '#fff3c4' : 'rgba(255,243,196,0.5)'; g.fillText(['まだ会っていない', '会った', '勝った'][st], tx, RY + 74, tw);
      });
    },
    // 右の札：文（並びなら、1つずつ行を替える）を、見出しつきで上から順に置く道具
    blocks(g, y) {
      return (label, text) => {
        g.textAlign = 'left';
        g.font = `800 14px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText(label, PX + 20, y);
        g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4';
        for (const ln of [text].flat().flatMap((s) => wrapText(g, s, PW - 40))) { y += 22; g.fillText(ln, PX + 20, y); }
        y += 30;
        return y;
      };
    },
    panel(g) {
      g.fillStyle = 'rgba(21,18,23,0.78)'; g.fillRect(PX, PY, PW, PH);
      g.strokeStyle = 'rgba(212,167,44,0.7)'; g.lineWidth = 1.5; g.strokeRect(PX, PY, PW, PH);
    },
    // 右の札：相手役
    rival(g, r) {
      const st = rivalStage(r.id, save.data), cx = PX + PW / 2;
      this.panel(g);
      rivalFigure(g, r, PIC.x + 1, PIC.y + 1, PIC.w - 2, PIC.h, st > 0);
      if (linkOf(sel)) {
        g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(LINK.x, LINK.y, LINK.w, LINK.h); g.strokeStyle = r.color; g.lineWidth = 1.5; g.strokeRect(LINK.x, LINK.y, LINK.w, LINK.h);
        g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 15px ${BODY}`; g.fillStyle = '#fff'; g.fillText(`${linkOf(sel).label}を開く`, LINK.x + 10, LINK.y + 15, LINK.w - 20);
        extMark(g, LINK.x + 10, LINK.y + 33, { url: linkOf(sel).url, size: 14, room: LINK.w - 16 });
      }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `800 25px ${DISP}`; g.fillStyle = st ? '#ffd84a' : 'rgba(255,243,196,0.6)'; g.fillText(st ? r.name : '？？？', cx, PY + 206, PW - 24);
      g.font = `700 15px ${BODY}`; g.fillStyle = st ? '#fff3c4' : 'rgba(255,243,196,0.55)';
      g.fillText(st > 1 ? `勝った数 ${save.data.dex[r.id]}` : st ? '会った（まだ勝っていない）' : 'まだ会っていない', cx, PY + 230);
      g.fillStyle = 'rgba(212,167,44,0.5)'; g.fillRect(PX + 18, PY + 244, PW - 36, 1);
      const block = this.blocks(g, PY + 270);
      let y = block(st ? '会える所' : '手がかり', st ? r.where : r.hint);
      if (st) y = block('どんな相手', r.act);
      if (st > 1) { y = block('対処', r.tip); g.textAlign = 'center'; g.font = `800 16px ${DISP}`; g.fillStyle = r.color; g.fillText(r.word, cx, PY + 482, PW - 24); }
      else { g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.55)'; g.fillText(st ? '勝つと、対処が載る。' : '会うと、名前と絵が載る。', PX + 20, y); }
      if (noteT > 0) { g.textAlign = 'center'; g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(21,18,23,0.92)'; g.fillRect(PX + 1, PY + 176, PW - 2, 34); g.fillStyle = '#ffd84a'; g.fillText(note, cx, PY + 198, PW - 20); }
    },
    // 右の札：海のいきもの
    foe(g, e) {
      const n = save.data.dex[e.id] || 0, known = n > 0, cx = PX + PW / 2;
      this.panel(g);
      dexFigure(g, e, cx, PY + 178, 262, 156, known);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `800 25px ${DISP}`; g.fillStyle = known ? '#ffd84a' : 'rgba(255,243,196,0.6)'; g.fillText(known ? e.name : '？？？', cx, PY + 218, PW - 24);
      g.font = `700 15px ${BODY}`; g.fillStyle = known ? '#fff3c4' : 'rgba(255,243,196,0.55)'; g.fillText(known ? `倒した数 ${n}` : 'まだ倒していない', cx, PY + 242);
      g.fillStyle = 'rgba(212,167,44,0.5)'; g.fillRect(PX + 18, PY + 256, PW - 36, 1);
      // 出る話は、まだ倒していない敵でも見せる（さがす手がかり）
      const st = CHAPTERS.filter((c) => chapterOpen(c, save.data)).map((c) => [c, dexStagesOf(e.id, c.stages)]).filter(([, l]) => l.length);
      const block = this.blocks(g, PY + 276);
      const y = block('出る話', st.length ? st.map(([c, l]) => `${c.name} 第${runs(l)}話`) : 'ものがたりには出ない');
      const note = DEX_NOTE[e.id];
      if (known && note) { block('動き', note[0]); block('対処', note[1]); }
      else if (!known) { g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.55)'; g.fillText('倒すと、動きと対処が載る。', PX + 20, y); }
    },
  };
}
