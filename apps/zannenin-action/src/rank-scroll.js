// ランキングとプロフィールの一覧の、縦の送り（なぞる・ホイール・キー）。2026-12-27 追加。
//   box()：一覧の枠、full()：中身の高さ、tap(p)：なぞらずに離したとき（p は画面の位置）
import { H } from './level.js';

export const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
export function createScroll(app, { box, full, tap = () => {} }) {
  let y = 0, to = 0, drag = null;
  const max = () => Math.max(0, full() - box().h), clamp = (v) => Math.max(0, Math.min(max(), v));
  const wheel = (e) => { e.preventDefault(); const r = app.canvas.getBoundingClientRect(); to = clamp(to + e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? box().h : H / Math.max(1, r.height))); };
  const down = (e) => { const p = app.toLogical(e); if (!e.button && inside(p, box())) drag = { id: e.pointerId, y: p.y, s: to, far: 0 }; };
  const move = (e) => { if (!drag || e.pointerId !== drag.id) return; const d = app.toLogical(e).y - drag.y; drag.far = Math.max(drag.far, Math.abs(d)); if (drag.far > 10) { to = clamp(drag.s - d); y = to; } };
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; const q = drag; drag = null; if (e.type === 'pointerup' && q.far <= 10) { const p = app.toLogical(e); if (inside(p, box())) tap(p); } };
  return {
    get y() { return y; }, get max() { return max(); },
    on() { const c = app.canvas; c.addEventListener('wheel', wheel, { passive: false }); c.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); },
    off() { const c = app.canvas; c.removeEventListener('wheel', wheel); c.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); drag = null; },
    top() { y = 0; to = 0; drag = null; },
    // d だけ送る。もう送れなければ false
    by(d) { const n = clamp(to + d); if (n === to) return false; to = n; return true; },
    // a〜b（中身の中の高さ）が見えるように
    show(a, b) { if (a < to) to = clamp(a); if (b > to + box().h) to = clamp(b - box().h); },
    update(dt) { to = clamp(to); if (!drag) y += (to - y) * Math.min(1, dt * 16); if (Math.abs(to - y) < 0.3) y = to; },
    // 右の細い棒
    bar(g) {
      const b = box(), m = max();
      if (m <= 0) return;
      const h = (b.h * b.h) / full();
      g.fillStyle = 'rgba(255,243,196,0.14)'; g.fillRect(b.x + b.w + 6, b.y, 6, b.h); g.fillStyle = '#d4a72c'; g.fillRect(b.x + b.w + 6, b.y + (b.h - h) * (y / m), 6, h);
    },
  };
}
