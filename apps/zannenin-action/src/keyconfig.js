// キーの割り当て（キーコンフィグ）の画面。設定 → 操作の設定 → キーの割り当て。2026-12-22 追加。文言は仮。
// 動作ごとに枠が KEY_SLOTS 個。枠を選んで決定 → 割り当てるキーを押す。決まりは src/keys.js の頭。
import { H } from './level.js';
import { BODY, DISP, tracking } from './fonts.js';
import { backdrop, heading } from './menus.js';
import { keyOpt, KEY_ACTIONS, KEY_SLOTS, bindable } from './keys.js';

export function createKeysScene(app) {
  const X0 = 90, SX = 350, SW = 168, SG = 12, Y0 = 122, RH = 36; // 行の左端、枠の左端・幅・すき間、1行目の上端、行の高さ
  const ROWS = KEY_ACTIONS.length;
  const FOOT = ['はじめの割り当てに戻す', 'もどる']; // いちばん下の行（横に2つ）
  let row = 0, col = 0, wait = false, note = '', t = 0, armed = false;
  const slotRect = (r, c) => ({ x: SX + c * (SW + SG), y: Y0 + r * RH, w: SW, h: RH - 6 });
  const footRect = (i) => ({ x: X0 + i * 340, y: Y0 + ROWS * RH + 16, w: 320, h: 46 });
  const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
  const back = () => { app.input.captureKey(null); wait = false; app.go('title', { open: 'controls' }); };

  // 次に押されたキーを、選んでいる枠へ割り当てる
  function listen() {
    const a = KEY_ACTIONS[row], slot = col;
    wait = true; armed = false;
    note = `「${a.name}」に割り当てるキーを押す。（Esc：やめる　Delete：この枠を空にする）`;
    app.audio.sfx('ui_ok');
    app.input.captureKey((code, key) => {
      wait = false;
      if (code === 'Escape') { note = 'やめた。'; app.audio.sfx('ui_cancel'); return; }
      if (code === 'Delete') { keyOpt.clear(a.id, slot); note = `「${a.name}」の枠を空にした。`; app.audio.sfx('ui_move'); return; }
      if (!bindable(code)) { note = 'そのキーは割り当てられない（Ctrl・Alt・Tab・ファンクションキーなど）。'; app.audio.sfx('ui_cancel'); return; }
      const freed = keyOpt.set(a.id, slot, code, key) || [];
      note = `「${a.name}」に ${keyOpt.label(code)} を割り当てた。${freed.length ? `（${freed.join('・')} からは外した）` : ''}`;
      app.audio.sfx('ui_ok');
    });
  }
  function pickFoot(i) {
    if (i === 1) { app.audio.sfx('ui_ok'); back(); return; }
    // 戻すのは、2回押してから（押しまちがいで消えないように）
    if (!armed) { armed = true; note = 'もう一度選ぶと、すべての割り当てをはじめの形に戻す。'; app.audio.sfx('ui_move'); return; }
    keyOpt.reset(); armed = false; note = 'はじめの割り当てに戻した。'; app.audio.sfx('ui_ok');
  }

  return {
    enter() { row = 0; col = 0; wait = false; armed = false; t = 0; note = '枠を選んで決定すると、割り当てるキーを聞く。'; app.audio.bgm('title'); },
    exit() { app.input.captureKey(null); wait = false; },
    update() {
      t += 1 / 60;
      const input = app.input, p = app.pointer;
      if (wait) {
        // キーを待っている間：画面を押すと、やめる
        if (p.clicked) { p.clicked = false; input.captureKey(null); wait = false; note = 'やめた。'; app.audio.sfx('ui_cancel'); }
        return;
      }
      const move = (r, c) => { if (r !== row || c !== col) { row = r; col = c; armed = false; app.audio.sfx('ui_move'); } };
      if (p.moved || p.clicked) {
        for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < KEY_SLOTS; c += 1) {
          if (!inside(p, slotRect(r, c))) continue;
          move(r, c);
          if (p.clicked) { p.clicked = false; listen(); return; }
        }
        for (let i = 0; i < FOOT.length; i += 1) {
          if (!inside(p, footRect(i))) continue;
          if (row !== ROWS || col !== i) { row = ROWS; col = i; app.audio.sfx('ui_move'); }
          if (p.clicked) { p.clicked = false; pickFoot(i); return; }
        }
      }
      const cols = () => (row === ROWS ? FOOT.length : KEY_SLOTS);
      if (input.pressed('down')) { move((row + 1) % (ROWS + 1), col); col = Math.min(col, cols() - 1); }
      if (input.pressed('up')) { move((row + ROWS) % (ROWS + 1), col); col = Math.min(col, cols() - 1); }
      if (input.pressed('right')) move(row, (col + 1) % cols());
      if (input.pressed('left')) move(row, (col + cols() - 1) % cols());
      if (input.pressed('ok')) { if (row < ROWS) listen(); else pickFoot(col); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      backdrop(g, t);
      heading(g, 'キーの割り当て', 'キーボード');
      g.save();
      g.textBaseline = 'middle';
      for (let r = 0; r < ROWS; r += 1) {
        const a = KEY_ACTIONS[r], y = Y0 + r * RH, cy = y + (RH - 6) / 2 + 1;
        // 行の地（選んでいる行は少し明るく）
        g.fillStyle = r === row ? 'rgba(212,167,44,0.22)' : 'rgba(21,18,23,0.6)';
        g.beginPath(); g.roundRect(X0, y, SX - X0 - 10, RH - 6, 6); g.fill();
        g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillStyle = '#fff3c4';
        g.fillText(a.name, X0 + 16, cy);
        const list = keyOpt.get(a.id);
        for (let c = 0; c < KEY_SLOTS; c += 1) {
          const q = slotRect(r, c), sel = r === row && c === col;
          g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
          g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
          g.strokeStyle = '#d4a72c'; g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
          g.textAlign = 'center';
          if (sel && wait) {
            g.font = `700 16px ${BODY}`; g.fillStyle = Math.sin(t * 9) > 0 ? '#151217' : 'rgba(21,18,23,0.45)';
            g.fillText('キーを押す…', q.x + q.w / 2, cy);
          } else {
            const name = list[c] ? keyOpt.label(list[c]) : '—';
            g.font = `900 17px ${BODY}`; g.fillStyle = sel ? '#151217' : (list[c] ? '#ffd84a' : 'rgba(255,243,196,0.35)');
            g.fillText(name, q.x + q.w / 2, cy);
          }
        }
      }
      // 下の行（はじめに戻す・もどる）
      for (let i = 0; i < FOOT.length; i += 1) {
        const q = footRect(i), sel = row === ROWS && col === i;
        g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
        g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
        g.font = `800 22px ${DISP}`; g.textAlign = 'center'; g.fillStyle = sel ? '#151217' : '#fff3c4';
        tracking(g, 1.5); g.fillText(FOOT[i], q.x + q.w / 2, q.y + q.h / 2 + 1); tracking(g, 0);
      }
      // 右の説明
      const NX = SX + KEY_SLOTS * (SW + SG) + 16;
      g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.82)';
      const lines = [
        'Esc は変えられない。',
        'いつでも、ポーズと「戻る」。',
        '',
        'メニューでは、矢印キーと',
        'Enter が、いつでも効く。',
        '',
        '同じ場面で使う動作は、',
        '同じキーを持てない。',
        'あとから入れた方が勝ち、',
        '前の動作からは外れる。',
        '',
        '遊びの動作とメニューの',
        '動作は、同じキーを持てる。',
        '',
        'ゲームパッドとマウスの',
        'ボタンは、変えられない。',
      ];
      lines.forEach((s, i) => g.fillText(s, NX, Y0 + 14 + i * 24));
      // いちばん下：今の状態
      g.font = `700 18px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'left';
      g.fillText(note, X0, H - 34);
      g.restore();
    },
  };
}
