// canvas に描く縦並びのメニュー。キーボード・ゲームパッド・マウス・タッチで選べる。
import { DISP, BODY, tracking } from './fonts.js';
import { W, H } from './level.js';

// 横持ちのスマホでは、移動スティックがゲーム画面の左下に重なる（app.padZone＝ゲーム画面の座標の円。重ねていないときは null）。
// padEdge：高さ y0〜y1 の帯が、スティックをよけるために空けておく左端の x（スティックに掛からない帯は 0）。
//   hit=false：見えている輪をよける（読むだけの文・枠）。
//   hit=true ：指を受ける円をよける（押せる物。見えている輪より広く、そこを押すとスティックが先に受ける）。
// 操作の側（スティックの位置・大きさ）は変えず、画面の側がよける。メニューの行は createMenu が自分でよける。
// 行でない文や枠を左下に置く画面は、これで左端を決める。
const PAD_GAP = 14, PAD_GAP_HIT = 6;
export function padEdge(app, y0, y1, hit = false) {
  const z = app.padZone;
  if (!z) return 0;
  const dy = y0 > z.y ? y0 - z.y : (y1 < z.y ? z.y - y1 : 0), R = hit ? z.hit + PAD_GAP_HIT : z.r + PAD_GAP;
  return dy >= R ? 0 : Math.max(0, z.x + Math.sqrt(R * R - dy * dy));
}

// 一覧の画面（称号・図鑑・実績・更新履歴）は、左の端まで使っていて行を寄せる先が無いので、見出しより下の全体を少し縮める：
// 右上（W, top）を止めて縮め、左下に移動スティックの場所を空ける。left は、その画面の中身の左端。重ならないときは、何もしない。
//   apply(g)：描く前に掛ける（g.save / g.restore は呼ぶ側）
//   map(p)：画面の上の位置 → 縮める前の配置での位置（指・マウスを、縮める前の配置で当てる）
//   point(fn)：fn の間だけ、app.pointer を縮める前の配置での位置に読み替える
export function padFit(app, top, left) {
  const edge = padEdge(app, top, H, true);
  const s = edge > left ? Math.max(0.78, (W - edge) / (W - left)) : 1;
  const map = (p) => (s < 1 ? { x: W - (W - p.x) / s, y: top + (p.y - top) / s } : { x: p.x, y: p.y });
  return {
    s, map,
    apply(g) { if (s < 1) { g.translate(W, top); g.scale(s, s); g.translate(-W, -top); } },
    point(fn) {
      if (s >= 1) return fn();
      const p = app.pointer, ox = p.x, oy = p.y, q = map(p);
      p.x = q.x; p.y = q.y;
      try { return fn(); } finally { p.x = ox; p.y = oy; }
    },
  };
}

// items: [{ label, sub?, disabled?, onPick }]
// opt: { x, y, w, lineH=58, onCancel, cancelTo, font }
//   onCancel：「戻る」を押したときにすること。
//   cancelTo：「戻る」を押すと、まずその行（ラベルで指す）へカーソルを移し、もう一度押すと、その行を選ぶ
//            （結果・ゲームオーバーのように、押しまちがいで抜けたくない画面用）。
export function createMenu(app, items, opt = {}) {
  const m = {
    items, index: Math.max(0, items.findIndex((i) => !i.disabled)), t: 0,
    x: opt.x ?? 100, y: opt.y ?? 100, w: opt.w ?? 400, lineH: opt.lineH ?? 58, maxRows: opt.maxRows ?? 99, scroll: 0,
    // スティックに重なる行があるときに、メニューを右へよける。行の頭は、そろったまま。
    // まず右端を動かさずに幅を詰め（幅の4割まで）、それでも足りないぶんは、メニューごと右へずらす（opt.slide まで。既定 100）。
    // 返すのは、よけた後の左端と幅、よけた量（0 なら、よけていない）。
    place() {
      if (!app.padZone) return { mx: this.x, mw: this.w, dx: 0 };
      let need = 0;
      const rows = Math.min(this.items.length, this.maxRows);
      for (let i = 0; i < rows; i += 1) { const y = this.y + i * this.lineH; need = Math.max(need, padEdge(app, y, y + this.lineH - 8, true) - this.x); }
      need = Math.round(Math.max(0, need));
      const squeeze = Math.min(need, Math.round(this.w - Math.max(200, this.w * 0.6)));
      const dx = squeeze + Math.min(need - squeeze, opt.slide ?? 100);
      return { mx: this.x + dx, mw: this.w - squeeze, dx };
    },
    update(input) {
      this.t += 1 / 60;
      const n = this.items.length;
      const { mx, mw } = this.place();
      if (!n) { if (input.pressed('cancel') && opt.onCancel) opt.onCancel(); return; }
      const move = (d) => {
        for (let k = 0; k < n; k += 1) { this.index = (this.index + d + n) % n; if (!this.items[this.index].disabled) break; }
        app.audio.sfx('ui_move');
      };
      if (input.pressed('down')) move(1);
      if (input.pressed('up')) move(-1);
      if (this.index < this.scroll) this.scroll = this.index;
      if (this.index >= this.scroll + this.maxRows) this.scroll = this.index - this.maxRows + 1;
      // マウス
      const p = app.pointer;
      // 行が画面に入りきらないとき：上下の ▲▼ を押すと1行ずつ送る（マウス・タッチ用）
      if (p.clicked && n > this.maxRows && p.x >= mx && p.x <= mx + mw) {
        const bottom = this.y + this.maxRows * this.lineH;
        const d = p.y >= this.y - 34 && p.y < this.y - 2 && this.scroll > 0 ? -1 : (p.y > bottom - 8 && p.y <= bottom + 26 && this.scroll + this.maxRows < n ? 1 : 0);
        if (d) {
          p.clicked = false;
          this.scroll += d;
          this.index = Math.max(this.scroll, Math.min(this.scroll + this.maxRows - 1, this.index));
          app.audio.sfx('ui_move');
          return;
        }
      }
      if (p.moved || p.clicked) {
        for (let i = this.scroll; i < Math.min(n, this.scroll + this.maxRows); i += 1) {
          const y = this.y + (i - this.scroll) * this.lineH;
          if (p.x >= mx && p.x <= mx + mw && p.y >= y && p.y <= y + this.lineH - 6 && !this.items[i].disabled) {
            if (this.index !== i) { this.index = i; app.audio.sfx('ui_move'); }
            if (p.clicked) { p.clicked = false; this.pick(); return; }
          }
        }
      }
      if (input.pressed('ok')) { this.pick(); return; }
      if (input.pressed('cancel')) {
        if (opt.onCancel) { app.audio.sfx('ui_cancel'); opt.onCancel(); return; }
        const to = opt.cancelTo ? this.items.findIndex((i) => i.label === opt.cancelTo && !i.disabled) : -1;
        if (to >= 0) { if (this.index !== to) { this.index = to; app.audio.sfx('ui_move'); } else this.pick(); }
      }
    },
    pick() {
      const it = this.items[this.index];
      if (!it || it.disabled) { app.audio.sfx('ui_cancel'); return; }
      app.audio.sfx('ui_ok');
      if (it.onPick) it.onPick(it);
    },
    draw(g) {
      g.save();
      const n = this.items.length;
      const { mx, mw, dx } = this.place();
      for (let i = this.scroll; i < Math.min(n, this.scroll + this.maxRows); i += 1) {
        const it = this.items[i];
        const y = this.y + (i - this.scroll) * this.lineH;
        const sel = i === this.index;
        g.globalAlpha = it.disabled ? 0.4 : 1;
        g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
        g.beginPath(); g.roundRect(mx + (sel ? Math.sin(this.t * 6) * 3 : 0), y, mw, this.lineH - 8, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
        g.fillStyle = sel ? '#151217' : '#fff3c4';
        g.font = opt.font || `800 ${Math.round(this.lineH * 0.46)}px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle';
        tracking(g, 1.5);
        // 選んでいる行の頭に、金の十字の印
        if (sel) { const cx = mx + 20, cy = y + (this.lineH - 8) / 2; g.fillRect(cx - 2, cy - 11, 4, 22); g.fillRect(cx - 8, cy - 5, 16, 4); }
        const lx = mx + (sel ? 40 : 24), cy = y + (this.lineH - 8) / 2 + 1;
        // 幅を詰めた行では、見出しと右の小さい字が重ならないようにする：見出しを横に少し縮め、2割より縮むなら小さい字を出さない
        let sub = it.sub, fit;
        if (dx > 0) {
          const lw = g.measureText(it.label).width, full = mw - (lx - mx) - 18;
          let room = full;
          if (sub) {
            const lf = g.font; g.font = `700 15px ${BODY}`; tracking(g, 0);
            room = full - g.measureText(sub).width - 16;
            g.font = lf; tracking(g, 1.5);
            if (room < lw * 0.8) { sub = ''; room = full; }
          }
          if (lw > room) fit = Math.max(40, room);
        }
        if (fit) g.fillText(it.label, lx, cy, fit); else g.fillText(it.label, lx, cy);
        tracking(g, 0);
        if (sub) {
          g.font = `700 15px ${BODY}`; g.textAlign = 'right';
          g.fillText(sub, mx + mw - 18, cy);
        }
      }
      if (n > this.maxRows) {
        g.globalAlpha = 1; g.fillStyle = '#d4a72c'; g.font = `700 16px ${BODY}`; g.textAlign = 'center';
        if (this.scroll > 0) g.fillText('▲', mx + mw / 2, this.y - 10);
        if (this.scroll + this.maxRows < n) g.fillText('▼', mx + mw / 2, this.y + this.maxRows * this.lineH + 6);
      }
      g.restore();
    },
  };
  return m;
}
