// canvas に描く縦並びのメニュー。キーボード・ゲームパッド・マウス・タッチで選べる。
import { DISP, BODY, tracking } from './fonts.js';

// items: [{ label, sub?, disabled?, onPick }]
// opt: { x, y, w, lineH=58, onCancel, cancelTo, font }
//   onCancel：「戻る」を押したときにすること。
//   cancelTo：「戻る」を押すと、まずその行（ラベルで指す）へカーソルを移し、もう一度押すと、その行を選ぶ
//            （結果・ゲームオーバーのように、押しまちがいで抜けたくない画面用）。
export function createMenu(app, items, opt = {}) {
  const m = {
    items, index: Math.max(0, items.findIndex((i) => !i.disabled)), t: 0,
    x: opt.x ?? 100, y: opt.y ?? 100, w: opt.w ?? 400, lineH: opt.lineH ?? 58, maxRows: opt.maxRows ?? 99, scroll: 0,
    update(input) {
      this.t += 1 / 60;
      const n = this.items.length;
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
      if (p.clicked && n > this.maxRows && p.x >= this.x && p.x <= this.x + this.w) {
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
          if (p.x >= this.x && p.x <= this.x + this.w && p.y >= y && p.y <= y + this.lineH - 6 && !this.items[i].disabled) {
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
      for (let i = this.scroll; i < Math.min(n, this.scroll + this.maxRows); i += 1) {
        const it = this.items[i];
        const y = this.y + (i - this.scroll) * this.lineH;
        const sel = i === this.index;
        g.globalAlpha = it.disabled ? 0.4 : 1;
        g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
        g.beginPath(); g.roundRect(this.x + (sel ? Math.sin(this.t * 6) * 3 : 0), y, this.w, this.lineH - 8, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
        g.fillStyle = sel ? '#151217' : '#fff3c4';
        g.font = opt.font || `800 ${Math.round(this.lineH * 0.46)}px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle';
        tracking(g, 1.5);
        // 選んでいる行の頭に、金の十字の印
        if (sel) { const cx = this.x + 20, cy = y + (this.lineH - 8) / 2; g.fillRect(cx - 2, cy - 11, 4, 22); g.fillRect(cx - 8, cy - 5, 16, 4); }
        g.fillText(it.label, this.x + (sel ? 40 : 24), y + (this.lineH - 8) / 2 + 1);
        tracking(g, 0);
        if (it.sub) {
          g.font = `700 15px ${BODY}`; g.textAlign = 'right';
          g.fillText(it.sub, this.x + this.w - 18, y + (this.lineH - 8) / 2 + 1);
        }
      }
      if (n > this.maxRows) {
        g.globalAlpha = 1; g.fillStyle = '#d4a72c'; g.font = `700 16px ${BODY}`; g.textAlign = 'center';
        if (this.scroll > 0) g.fillText('▲', this.x + this.w / 2, this.y - 10);
        if (this.scroll + this.maxRows < n) g.fillText('▼', this.x + this.w / 2, this.y + this.maxRows * this.lineH + 6);
      }
      g.restore();
    },
  };
  return m;
}
