// canvas に描く縦並びのメニュー。キーボード・ゲームパッド・マウス・タッチで選べる。
import { DISP, BODY, tracking } from './fonts.js';
import { W, H } from './level.js';
import { mouseOpt, MOUSE_CAPABLE, touchOpt, TOUCH_CAPABLE } from './input.js';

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

// メニューの間は、右下に「決定」「戻る」の丸いボタンが出る（app.btnZone＝ゲーム画面の座標の円の並び。重ねていないときは null）。
// こちらも、操作の側（ボタンの位置・大きさ）は変えず、画面の側がよける。
//   btnEdge：高さ y0〜y1 の帯が、ボタンをよけるために空けておく右端の x（ボタンに掛からない帯は W）。
//   btnTop ：幅 x0〜x1 の物が、ボタンをよけるために空けておく下端の y（ボタンに掛からない物は H）。
// 右下に置くメニューは、createMenu の dodge で見出しの帯へ移す（HEAD_DODGE）。
const BTN_GAP = 10;
export function btnEdge(app, y0, y1) {
  let edge = W;
  for (const z of app.btnZone || []) {
    const dy = y0 > z.y ? y0 - z.y : (y1 < z.y ? z.y - y1 : 0), R = z.r + BTN_GAP;
    if (dy < R) edge = Math.min(edge, z.x - Math.sqrt(R * R - dy * dy));
  }
  return edge;
}
export function btnTop(app, x0, x1) {
  let top = H;
  for (const z of app.btnZone || []) {
    const dx = x0 > z.x ? x0 - z.x : (x1 < z.x ? z.x - x1 : 0), R = z.r + BTN_GAP;
    if (dx < R) top = Math.min(top, z.y - Math.sqrt(R * R - dx * dx));
  }
  return top;
}
// 見出しの帯（題の右、右上の数の左）の、メニューの移し先。一覧の画面（称号・図鑑・更新履歴）の右下のメニューが使う。
export const HEAD_DODGE = { right: 892, y: 30, w: 240, lineH: 50, gap: 12 };

// 一覧の画面（称号・図鑑・更新履歴）は、左の端まで使っていて行を寄せる先が無いので、見出しより下の全体を少し縮める：
// 右上（W, top）を止めて縮め、左下に移動スティックの場所を空ける。left は、その画面の中身の左端。重ならないときは、何もしない。
//   apply(g)：描く前に掛ける（g.save / g.restore は呼ぶ側）
//   map(p)：画面の上の位置 → 縮める前の配置での位置（指・マウスを、縮める前の配置で当てる）
//   point(fn)：fn の間だけ、app.pointer を縮める前の配置での位置に読み替える
//   unmap(p)・undo(g)・screen(fn)：上の3つの逆（縮めた配置の中から、画面の上の位置へ戻す。見出しの帯へ移したメニューが使う）
export function padFit(app, top, left) {
  const edge = padEdge(app, top, H, true);
  const s = edge > left ? Math.max(0.78, (W - edge) / (W - left)) : 1;
  const map = (p) => (s < 1 ? { x: W - (W - p.x) / s, y: top + (p.y - top) / s } : { x: p.x, y: p.y });
  const unmap = (p) => (s < 1 ? { x: W - (W - p.x) * s, y: top + (p.y - top) * s } : { x: p.x, y: p.y });
  const swap = (to, fn) => {
    if (s >= 1) return fn();
    const p = app.pointer, ox = p.x, oy = p.y, q = to(p);
    p.x = q.x; p.y = q.y;
    try { return fn(); } finally { p.x = ox; p.y = oy; }
  };
  return {
    s, map, unmap,
    apply(g) { if (s < 1) { g.translate(W, top); g.scale(s, s); g.translate(-W, -top); } },
    undo(g) { if (s < 1) { g.translate(W, top); g.scale(1 / s, 1 / s); g.translate(-W, -top); } },
    point(fn) { return swap(map, fn); },
    screen(fn) { return swap(unmap, fn); },
  };
}

// 外のページを開く札・行に付ける印（2026-12-27、0.22.8。ユーザー指定：「外部ページなのはちゃんと画面に表示しておきたい」）。
// 右上へ出る矢印つきの四角（線で描く）と「外部サイト」、幅があれば行き先（zanneninsan.github.io など）。外のページを開く所は、どこでもこれを使う。
//   (x, y)：左端（align:'right' なら右端）と、縦のまん中。url を渡すと、room に入るときだけ行き先も出す。word:false なら四角だけ（すぐ近くに EXT_NOTE を出す）
//   draw:false なら、描かずに幅だけを測る。返り値は幅
export const EXT_NOTE = '外部サイトが、別のタブで開きます';
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
export function extMark(g, x, y, { url = '', align = 'left', size = 14, color = '#fff3c4', word = true, room = Infinity, draw = true } = {}) {
  g.save();
  g.font = `700 ${size}px ${BODY}`; tracking(g, 0); g.textBaseline = 'middle'; g.textAlign = 'left';
  const text = word ? '外部サイト' : '', host = hostOf(url), tw = text ? g.measureText(text).width + 5 : 0, hw = host ? g.measureText(host).width + 8 : 0;
  const far = hw > 0 && size + tw + hw <= room, w = size + tw + (far ? hw : 0);
  if (draw) {
    const x0 = align === 'right' ? x - w : x, s = size, top = y - s / 2;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(1.5, s * 0.12); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x0 + s * 0.42, top + s * 0.16); g.lineTo(x0 + s * 0.06, top + s * 0.16); g.lineTo(x0 + s * 0.06, top + s * 0.94); g.lineTo(x0 + s * 0.84, top + s * 0.94); g.lineTo(x0 + s * 0.84, top + s * 0.58); g.stroke();
    g.beginPath(); g.moveTo(x0 + s * 0.42, top + s * 0.58); g.lineTo(x0 + s * 0.96, top + s * 0.04); g.moveTo(x0 + s * 0.62, top + s * 0.04); g.lineTo(x0 + s * 0.96, top + s * 0.04); g.lineTo(x0 + s * 0.96, top + s * 0.38); g.stroke();
    if (text) g.fillText(text, x0 + s + 5, y + 1);
    if (far) g.fillText(host, x0 + s + tw + 8, y + 1);
  }
  g.restore();
  return w;
}

// items: [{ label, sub?, ext?, disabled?, onPick, slider?, head? }]
//   ext：その行が開く、外のページの URL。右の小さい字の下に、外のページの印（extMark）を付ける
//   head：一覧の中の見出しの行（選べない。disabled も付ける）。すぐ下の行を選んでいる間は、見出しも見えるように送る。
//   slider：{ get, set, step=0.1, toggle, on }。0〜1 の値を、行の中の棒で決める（音量）。左右で step ずつ、棒を押す・なぞるとその位置へ（0.05 きざみ）。
//           決定（と、行の見出しを押す）は step ずつ上げ、いちばん上の次は 0 に戻る。見出し（label）は短く（3字まで）。
//           toggle：決定で「消す／戻す」（0 と、消す前の値を行き来する。消す前の値が無ければ on。音量の行はこちら）。
// opt: { x, y, w, lineH=58, onCancel, cancelTo, font, slide, fit, dodge, maxRows, nav, navMove }
//   maxRows：いちどに見せる行の数。入りきらないときは、送りの ▲▼ が出る（押すと1行ずつ）。
//   shortAll：せまい画面で、短い字（subShort）に替える行が1つでもあれば、全部の行を短い字にする。
//   nav：送りの ▲▼ の形。'bands'＝行の上と下に、行と同じ幅の大きな帯（上下に NAV+6 ずつ空けて置く）。'side'＝行の右に、縦に2つ（幅 NAV+10 を空けて置く）。
//        どちらも、押せる範囲は NAV 以上（スマホの横持ち 640×360 で、実寸 44px 以上）。書かなければ、行のすぐ上下の小さな印（隙間の無い画面用）。
//   navMove：▲▼ を、送る代わりに、選んでいる行を1つ動かす物にする（上下のキーと同じ。端では止まる）。スティックを消す画面で、指だけで選べるように。
//   onCancel：「戻る」を押したときにすること。
//   cancelTo：「戻る」を押すと、まずその行（ラベルで指す）へカーソルを移し、もう一度押すと、その行を選ぶ
//            （結果・ゲームオーバーのように、押しまちがいで抜けたくない画面用）。
//   dodge：{ right, y, w, lineH, gap }。行が右下の「決定」「戻る」（app.btnZone）に掛かるときの移し先。行を横に並べ、右端を right にそろえる。
//          画面の上の位置で書く（縮めない）。行が入りきらない（maxRows より多い）メニューには使わない。
//   fit：() => padFit(…)。このメニューを、縮めた配置（padFit の point・apply）の中で update・draw する画面が渡す。
//        掛かるかどうかを画面の上の位置で確かめ、移した先では縮めを戻して置く。
const SLIDE_N = 20; // 棒のきざみの数（0.05 きざみ）
export const NAV = 88; // 送りの ▲▼ の、押せる範囲の大きさ（ゲーム画面の座標。1280 の幅を 640px に縮めて 44px）
const NAV_SEEN = 66; // 'bands' の、見えている帯の高さ（押せる範囲は、行と反対の側へ、これより広い）
export function createMenu(app, items, opt = {}) {
  const m = {
    items, index: Math.max(0, items.findIndex((i) => !i.disabled)), t: 0,
    x: opt.x ?? 100, y: opt.y ?? 100, w: opt.w ?? 400, lineH: opt.lineH ?? 58, maxRows: opt.maxRows ?? 99, scroll: 0,
    drag: -1, // 棒をなぞっている行（items の番号。なぞっていなければ -1）
    // 右下の「決定」「戻る」に、行が掛かっているか（画面の上の位置で確かめる）
    dodging() {
      if (!opt.dodge || !app.btnZone) return false;
      const rows = Math.min(this.items.length, this.maxRows);
      let a = { x: this.x, y: this.y }, b = { x: this.x + this.w, y: this.y + rows * this.lineH - 8 };
      if (opt.fit) { const f = opt.fit(); a = f.unmap(a); b = f.unmap(b); }
      return b.x > btnEdge(app, a.y, b.y);
    },
    // 行の置き場所。返すのは、行の枠 rect(見えている中での番目)、行の高さ lineH、よけ方（alt：見出しの帯へ移した。dx：右へよけた量）。
    // スティックに重なる行があるときは、メニューを右へよける。行の頭は、そろったまま。
    // まず右端を動かさずに幅を詰め（幅の4割まで）、それでも足りないぶんは、メニューごと右へずらす（opt.slide まで。既定 100）。
    place() {
      if (this.dodging()) {
        const d = opt.dodge, n = Math.min(this.items.length, this.maxRows), gap = d.gap ?? 12, lineH = d.lineH ?? this.lineH;
        return { alt: true, dx: 0, lineH, rect: (i) => ({ x: d.right - (n - i) * d.w - (n - 1 - i) * gap, y: d.y, w: d.w, h: lineH - 8 }) };
      }
      let dx = 0, squeeze = 0;
      if (app.padZone) {
        let need = 0;
        const rows = Math.min(this.items.length, this.maxRows);
        for (let i = 0; i < rows; i += 1) { const y = this.y + i * this.lineH; need = Math.max(need, padEdge(app, y, y + this.lineH - 8, true) - this.x); }
        need = Math.round(Math.max(0, need));
        squeeze = Math.min(need, Math.round(this.w - Math.max(200, this.w * 0.6)));
        dx = squeeze + Math.min(need - squeeze, opt.slide ?? 100);
      }
      const mx = this.x + dx, mw = this.w - squeeze;
      return { alt: false, dx, lineH: this.lineH, mx, mw, rect: (i) => ({ x: mx, y: this.y + i * this.lineH, w: mw, h: this.lineH - 8 }) };
    },
    // その向きの、つぎに選べる行の番号（無ければ -1。端で回りこまない）
    step(d) { for (let i = this.index + d; i >= 0 && i < this.items.length; i += d) if (!this.items[i].disabled) return i; return -1; },
    // 送りの ▲▼。hit：押せる範囲、seen：見えている枠（小さな印のときは null）、on：その向きに、まだ行があるか。行が入りきるときは空
    navs(pl) {
      const n = this.items.length;
      if (pl.alt || n <= this.maxRows) return [];
      const top = this.y, bot = this.y + this.maxRows * this.lineH - 8;
      const up = opt.navMove ? this.step(-1) >= 0 : this.scroll > 0, down = opt.navMove ? this.step(1) >= 0 : this.scroll + this.maxRows < n;
      if (opt.nav === 'side') {
        const x = pl.mx + pl.mw + 10, h = (bot - top - 8) / 2, a = { x, y: top, w: NAV, h }, b = { x, y: bot - h, w: NAV, h };
        return [{ d: -1, hit: a, seen: a, on: up }, { d: 1, hit: b, seen: b, on: down }];
      }
      const box = (y, h) => ({ x: pl.mx, y, w: pl.mw, h });
      if (opt.nav === 'bands') {
        return [{ d: -1, hit: box(top - 6 - NAV, NAV), seen: box(top - 6 - NAV_SEEN, NAV_SEEN), on: up }, { d: 1, hit: box(bot + 6, NAV), seen: box(bot + 6, NAV_SEEN), on: down }];
      }
      return [{ d: -1, hit: box(top - 34, 32), seen: null, on: up }, { d: 1, hit: box(bot + 2, 32), seen: null, on: down }];
    },
    // 指・マウスが、行のどれかに乗っているか（行を移していても、いまの置き場所で確かめる。padFit の point の中から呼んでよい）
    over() {
      const pl = this.place();
      const test = () => {
        const p = app.pointer;
        for (let i = this.scroll; i < Math.min(this.items.length, this.scroll + this.maxRows); i += 1) {
          const r = pl.rect(i - this.scroll);
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h + 2) return true;
        }
        return false;
      };
      return pl.alt && opt.fit ? opt.fit().screen(test) : test();
    },
    // 棒の左右の端（行の枠から決める。描くのと押すのとで同じ）
    bar(r) { return { x0: r.x + Math.min(128, r.w * 0.36), x1: r.x + r.w - 76 }; },
    slide(it, v) {
      const cur = it.slider.get();
      v = Math.max(0, Math.min(1, Math.round(v * SLIDE_N) / SLIDE_N));
      if (Math.abs(v - cur) < 1e-6) return false;
      it.slider.set(v);
      return true;
    },
    // マウス・指。何かしたら true（その回は、キーを見ない）
    pointerStep(pl) {
      const p = app.pointer, n = this.items.length;
      // 棒をなぞっている間：指の位置へ動かす（行の外へ出ても、離すまで続ける）
      if (this.drag >= 0) {
        const it = this.items[this.drag];
        if (!p.down || !it || !it.slider || pl.alt) { this.drag = -1; return false; }
        const b = this.bar(pl.rect(this.drag - this.scroll));
        if (this.slide(it, (p.x - b.x0) / Math.max(1, b.x1 - b.x0))) app.audio.sfx('ui_move');
        return true;
      }
      // 行が画面に入りきらないとき：上下の ▲▼ を押すと1行ずつ送る（マウス・タッチ用）
      if (p.clicked) {
        const v = this.navs(pl).find(({ hit: r, on }) => on && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
        if (v) {
          p.clicked = false;
          if (opt.navMove) {
            this.index = this.step(v.d);
            this.scroll = Math.max(this.index - this.maxRows + 1, Math.min(this.scroll, this.index));
            app.audio.sfx('ui_move');
            return true;
          }
          this.scroll += v.d;
          this.index = Math.max(this.scroll, Math.min(this.scroll + this.maxRows - 1, this.index));
          if (this.items[this.index].head) this.index += this.index === this.scroll ? 1 : -1; // 見出しには止まらない
          app.audio.sfx('ui_move');
          return true;
        }
      }
      if (p.moved || p.clicked) {
        for (let i = this.scroll; i < Math.min(n, this.scroll + this.maxRows); i += 1) {
          const r = pl.rect(i - this.scroll), it = this.items[i];
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h + 2 && !it.disabled) {
            if (this.index !== i) { this.index = i; app.audio.sfx('ui_move'); }
            if (p.clicked) {
              p.clicked = false;
              // 棒を押したら、その位置へ。そのまま、なぞれる（見出しと右の数は、ふつうの行と同じ「決定」）
              const b = it.slider ? this.bar(r) : null;
              if (b && p.x >= b.x0 - 14 && p.x <= b.x1 + 14) {
                this.drag = i;
                this.slide(it, (p.x - b.x0) / Math.max(1, b.x1 - b.x0));
                app.audio.sfx('ui_move');
                return true;
              }
              this.pick();
              return true;
            }
          }
        }
      }
      return false;
    },
    update(input) {
      this.t += 1 / 60;
      const n = this.items.length;
      const pl = this.place();
      if (!n) { if (input.pressed('cancel') && opt.onCancel) opt.onCancel(); return; }
      const move = (d) => {
        for (let k = 0; k < n; k += 1) { this.index = (this.index + d + n) % n; if (!this.items[this.index].disabled) break; }
        app.audio.sfx('ui_move');
      };
      if (input.pressed('down')) move(1);
      if (input.pressed('up')) move(-1);
      if (this.index >= 0 && this.index < this.scroll) this.scroll = this.index; // 番号が -1（カーソルがメニューの外）のとき、送りの位置まで -1 にしない（無い行を描いて、メニューごと消える）
      // キーで動かしたとき：すぐ上が見出しなら、見出しも見せる（毎回やると、▲▼ で送った分を引き戻してしまう）
      if ((input.pressed('up') || input.pressed('down')) && this.index === this.scroll && this.index > 0 && this.items[this.index - 1].head) this.scroll -= 1;
      if (this.index >= this.scroll + this.maxRows) this.scroll = this.index - this.maxRows + 1;
      // マウス・指（見出しの帯へ移している間は、縮めた配置でなく、画面の上の位置で当てる）
      if (pl.alt && opt.fit ? opt.fit().screen(() => this.pointerStep(pl)) : this.pointerStep(pl)) return;
      // 棒の行：左右で動かす
      const cur = this.items[this.index];
      if (cur && cur.slider && !cur.disabled) {
        const d = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
        if (d && this.slide(cur, cur.slider.get() + d * (cur.slider.step ?? 0.1))) app.audio.sfx('ui_move');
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
      if (it.slider) {
        // 決定で step ずつ上げる。いちばん上の次は 0。音は、変えたあとの大きさで鳴らす
        // toggle の行は、消す／戻す（消す前の値を、行に覚えておく）
        const v = it.slider.get();
        if (it.slider.toggle) {
          if (v > 1e-6) { it.slider.last = v; this.slide(it, 0); } else this.slide(it, it.slider.last || it.slider.on || 0.8);
        } else this.slide(it, v > 1 - 1e-6 ? 0 : v + (it.slider.step ?? 0.1));
        app.audio.sfx('ui_ok');
        return;
      }
      app.audio.sfx('ui_ok');
      if (it.onPick) it.onPick(it);
    },
    draw(g) {
      g.save();
      const n = this.items.length;
      const pl = this.place(), dx = pl.dx;
      if (pl.alt && opt.fit) opt.fit().undo(g);
      // opt.shortAll：右の小さい字を短い字（subShort）に替える行が1つでもあれば、全部の行を短い字にそろえる（画面の外の行も見るので、送っても替わらない）
      const short = opt.shortAll && (dx > 0 || pl.alt) && this.items.some((it) => {
        if (!it.sub || !it.subShort) return false;
        g.font = opt.font || `800 ${Math.round(pl.lineH * 0.46)}px ${DISP}`; tracking(g, 1.5); const lw = g.measureText(it.label).width;
        g.font = `700 15px ${BODY}`; tracking(g, 0); return pl.rect(0).w - 40 - 18 - g.measureText(it.sub).width - 16 < lw * 0.8; // 40：選んでいる行の、字の始まり
      });
      for (let i = this.scroll; i < Math.min(n, this.scroll + this.maxRows); i += 1) {
        const it = this.items[i];
        const { x: mx, y, w: mw, h } = pl.rect(i - this.scroll);
        const sel = i === this.index;
        if (it.head) {
          g.globalAlpha = 1; g.font = `800 ${Math.round(pl.lineH * 0.4)}px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle'; tracking(g, 4);
          const lw = g.measureText(it.label).width, by = y + h - 16;
          g.fillStyle = '#ffd84a'; g.fillText(it.label, mx + 4, by); tracking(g, 0);
          g.fillStyle = 'rgba(212,167,44,0.6)'; g.fillRect(mx + lw + 18, by, Math.max(0, mw - lw - 18), 2);
          continue;
        }
        g.globalAlpha = it.disabled ? 0.4 : 1;
        g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
        g.beginPath(); g.roundRect(mx + (sel ? Math.sin(this.t * 6) * 3 : 0), y, mw, h, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
        g.fillStyle = sel ? '#151217' : '#fff3c4';
        g.font = opt.font || `800 ${Math.round(pl.lineH * 0.46)}px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle';
        tracking(g, 1.5);
        // 選んでいる行の頭に、金の十字の印
        if (sel) { const cx = mx + 20, cy = y + h / 2; g.fillRect(cx - 2, cy - 11, 4, 22); g.fillRect(cx - 8, cy - 5, 16, 4); }
        const lx = mx + (sel ? 40 : 24), cy = y + h / 2 + 1;
        // 幅を詰めた行・横に並べた行では、見出しと右の小さい字が重ならないようにする：見出しを横に少し縮め、2割より縮むなら、短い字（subShort。あれば）に替える。それでも縮むなら、小さい字を出さない
        let sub = it.sub, fit;
        // 外のページの印：行き先は、見出しに掛からないときだけ。高い行では、右の小さい字の下に。低い行では、小さい字の代わりに
        const two = it.ext && h >= 44, ink = sel ? '#151217' : '#fff3c4';
        let extW = 0, extRoom = 0;
        if (it.ext) {
          if (!two) sub = '';
          const lw = g.measureText(it.label).width, full = mw - (lx - mx) - 18;
          extRoom = full - lw - 16; extW = extMark(g, 0, 0, { url: it.ext, room: extRoom, draw: false });
          if (lw > full - extW - 16) fit = Math.max(40, full - extW - 16);
        }
        if (dx > 0 || pl.alt) {
          const lw = g.measureText(it.label).width, full = mw - (lx - mx) - 18;
          let room = full;
          if (sub) {
            const lf = g.font; g.font = `700 15px ${BODY}`; tracking(g, 0);
            room = full - g.measureText(sub).width - 16;
            if ((short || room < lw * 0.8) && it.subShort) { sub = it.subShort; room = full - g.measureText(sub).width - 16; }
            g.font = lf; tracking(g, 1.5);
            if (room < lw * 0.8) { sub = ''; room = full; }
          }
          if (it.ext) room = Math.min(room, full - extW - 16);
          if (lw > room) fit = Math.max(40, room);
        }
        // 棒の行：見出しが棒の左端に掛からないようにする
        if (it.slider) { const room = this.bar({ x: mx, y, w: mw, h }).x0 - lx - 18; if (g.measureText(it.label).width > room) fit = Math.max(30, Math.min(fit || room, room)); }
        if (fit) g.fillText(it.label, lx, cy, fit); else g.fillText(it.label, lx, cy);
        tracking(g, 0);
        if (it.slider) {
          // 棒：左から値のところまで塗り、つまみを置く。右に百分率。選んでいる行は、左右の端に小さな矢じり
          const b = this.bar({ x: mx, y, w: mw, h }), v = Math.max(0, Math.min(1, it.slider.get())), kx = b.x0 + (b.x1 - b.x0) * v, by = y + h / 2;
          const th = Math.max(4, Math.min(8, h * 0.22)), kr = Math.max(6, Math.min(11, h * 0.32));
          g.fillStyle = sel ? 'rgba(21,18,23,0.3)' : 'rgba(255,243,196,0.22)';
          g.beginPath(); g.roundRect(b.x0, by - th / 2, b.x1 - b.x0, th, th / 2); g.fill();
          g.fillStyle = sel ? '#151217' : '#d4a72c';
          if (kx > b.x0) { g.beginPath(); g.roundRect(b.x0, by - th / 2, kx - b.x0, th, th / 2); g.fill(); }
          g.beginPath(); g.arc(kx, by, kr, 0, Math.PI * 2); g.fill();
          g.fillStyle = sel ? '#ffd84a' : '#151217';
          g.beginPath(); g.arc(kx, by, kr * 0.42, 0, Math.PI * 2); g.fill();
          g.fillStyle = sel ? '#151217' : '#fff3c4';
          if (sel) {
            g.beginPath(); g.moveTo(b.x0 - 14, by); g.lineTo(b.x0 - 7, by - 5); g.lineTo(b.x0 - 7, by + 5); g.closePath(); g.fill();
            g.beginPath(); g.moveTo(b.x1 + 14, by); g.lineTo(b.x1 + 7, by - 5); g.lineTo(b.x1 + 7, by + 5); g.closePath(); g.fill();
          }
          g.font = `700 15px ${BODY}`; g.textAlign = 'right';
          g.fillText(`${Math.round(v * 100)}%`, mx + mw - 14, cy);
        } else if (sub) {
          g.font = `700 15px ${BODY}`; g.textAlign = 'right';
          g.fillText(sub, mx + mw - 18, two ? cy - 10 : cy);
        }
        if (it.ext) extMark(g, mx + mw - 18, two && sub ? cy + 11 : cy - 1, { url: it.ext, align: 'right', room: extRoom, color: ink });
      }
      // 送りの ▲▼。端では、その向きを薄くする（小さな印のときは、いままでどおり出さない）
      for (const { d, hit, seen, on } of this.navs(pl)) {
        if (!seen && !on) continue;
        const r = seen || hit, cx = r.x + r.w / 2, cy = seen ? r.y + r.h / 2 : (d < 0 ? this.y - 10 : hit.y + 12), a = seen ? 26 : 8, b = seen ? 15 : 6;
        g.globalAlpha = on ? 1 : 0.3;
        if (seen) {
          g.fillStyle = 'rgba(21,18,23,0.82)'; g.strokeStyle = '#d4a72c'; g.lineWidth = 2;
          g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 6); g.fill(); g.stroke();
        }
        g.fillStyle = seen ? '#ffd84a' : '#d4a72c';
        g.beginPath(); g.moveTo(cx, cy + d * b); g.lineTo(cx - a, cy - d * b); g.lineTo(cx + a, cy - d * b); g.closePath(); g.fill();
      }
      g.restore();
    },
  };
  if (typeof window !== 'undefined') window.__menu = m; // 動作確認用：いちばん新しく作ったメニュー（tools/debug-play.mjs）
  return m;
}

// 音量の行（全体・BGM・効果音・ボイス）。設定とポーズの「音量」の中身。棒で決め、決定で消す／戻す。
//   onVoice：ボイスの大きさを変えたあとに呼ぶ（声をためしに鳴らす）。
export function volumeItems(app, onVoice) {
  let said = 0; // ためしの声は、0.5 秒に1回まで（棒をなぞっている間、鳴らし直しつづけない）
  const row = (label, kind, on) => ({ label, slider: {
    get: () => app.audio.getVolume(kind),
    set: (v) => {
      app.audio.setVolume(kind, v);
      if (kind !== 'voice') return;
      if (v <= 0) { app.audio.stopVoice(); return; }
      const now = Date.now();
      if (onVoice && now - said > 500) { said = now; onVoice(); }
    },
    step: 0.1, toggle: true, on,
  } });
  return [row('全体', 'master', 0.8), row('BGM', 'bgm', 0.6), row('効果音', 'sfx', 0.8), row('ボイス', 'voice', 0.8)];
}
// 操作の形の行。設定の「操作の設定」とポーズで、同じ物を使う（押すたびに次へ）。PC はマウス操作の1行、タッチ端末は移動とボタンの数の2行。
// 押しっぱなしの物は、替えた瞬間に忘れる（src/input.js の forget）。
export function controlItems() {
  const row = (label, next) => ({ label: label(), onPick: (it) => { next(); it.label = label(); } });
  return [
    ...(MOUSE_CAPABLE ? [row(() => `操作：${mouseOpt.label}`, () => mouseOpt.next())] : []),
    ...(TOUCH_CAPABLE ? [
      row(() => `移動：${touchOpt.moveName}`, () => touchOpt.nextMove()),
      row(() => `ボタン：${touchOpt.btnsName}`, () => touchOpt.nextBtns()),
    ] : []),
  ];
}
// 音量のまとめ（設定の「音量」の行の右に出す字）
export const volumeNote = (app) => `全体 ${Math.round(app.audio.getVolume('master') * 100)}%`;
