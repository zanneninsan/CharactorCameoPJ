// 割り当ての画面。設定 → 操作の設定 →「キーの割り当て」（キーボード。2026-12-22 追加）と「パッドの割り当て」（ゲームパッド。2026-12-23 追加）。文言は仮。
// 動作ごとに枠が並ぶ。枠を選んで決定 → 割り当てるキー（ボタン）を押す。決まりは src/keys.js と src/pad.js の頭。
// 2つの画面は同じ作り（bindScene）で、何を割り当てるか（spec）だけが違う。
import { H } from './level.js';
import { BODY, DISP, tracking } from './fonts.js';
import { backdrop, heading } from './ui/screen.js';
import { padFit } from './ui.js';
import { keyOpt, KEY_ACTIONS, KEY_SLOTS, bindable } from './keys.js';
import { padOpt, PAD_ACTIONS, PAD_SLOTS, padBindable } from './pad.js';

// spec：
//   title・sub      見出し
//   actions・slots  動作の一覧（{ id, name }）と、動作ごとの枠の数
//   sw              枠の幅
//   get(id)         その動作の枠の中身（空きは null）　　label(v) 見せる名前
//   start           入ったときの下の1行　　waiting 枠の中に出す「待っている」の字
//   ask(a)          待ちはじめたときの下の1行
//   listen(a, slot, done)  次の入力を待つ。決まったら done(下の1行, 効果音の名前)
//   stop()          待つのをやめる
//   reset()         はじめの割り当てに戻す
//   help()          右の説明（行の配列）
//   at              もどったとき、操作の設定で合わせる行の名前
function bindScene(app, spec) {
  const X0 = 90, SX = 350, SW = spec.sw, SG = 12, Y0 = 122, RH = 36; // 行の左端、枠の左端・幅・すき間、1行目の上端、行の高さ
  const ACTS = spec.actions, SLOTS = spec.slots, ROWS = ACTS.length;
  const FOOT = ['はじめの割り当てに戻す', 'もどる']; // いちばん下の行（横に2つ）
  let row = 0, col = 0, wait = false, note = '', t = 0, armed = false;
  const slotRect = (r, c) => ({ x: SX + c * (SW + SG), y: Y0 + r * RH, w: SW, h: RH - 6 });
  const footRect = (i) => ({ x: X0 + i * 340, y: Y0 + ROWS * RH + 16, w: 320, h: 46 });
  const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
  const back = () => { spec.stop(); wait = false; app.go('home', { open: 'controls', at: spec.at }); };

  // 次に押されたキー（ボタン）を、選んでいる枠へ割り当てる
  function listen() {
    const a = ACTS[row];
    wait = true; armed = false;
    note = spec.ask(a);
    app.audio.sfx('ui_ok');
    spec.listen(a, col, (text, sfx) => { wait = false; note = text; app.audio.sfx(sfx); });
  }
  function pickFoot(i) {
    if (i === 1) { app.audio.sfx('ui_ok'); back(); return; }
    // 戻すのは、2回押してから（押しまちがいで消えないように）
    if (!armed) { armed = true; note = 'もう一度選ぶと、すべての割り当てをはじめの形に戻す。'; app.audio.sfx('ui_move'); return; }
    spec.reset(); armed = false; note = 'はじめの割り当てに戻した。'; app.audio.sfx('ui_ok');
  }

  return {
    enter() { row = 0; col = 0; wait = false; armed = false; t = 0; note = spec.start; app.audio.bgm('title'); },
    exit() { spec.stop(); wait = false; },
    // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）。指の位置も、その配置で当てる
    update() { padFit(app, 100, X0).point(() => this.step()); },
    step() {
      t += 1 / 60;
      const input = app.input, p = app.pointer;
      if (wait) {
        // 待っている間：画面を押すと、やめる
        if (p.clicked) { p.clicked = false; spec.stop(); wait = false; note = 'やめた。'; app.audio.sfx('ui_cancel'); }
        return;
      }
      const move = (r, c) => { if (r !== row || c !== col) { row = r; col = c; armed = false; app.audio.sfx('ui_move'); } };
      if (p.moved || p.clicked) {
        for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < SLOTS; c += 1) {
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
      const cols = () => (row === ROWS ? FOOT.length : SLOTS);
      if (input.pressed('down')) { move((row + 1) % (ROWS + 1), col); col = Math.min(col, cols() - 1); }
      if (input.pressed('up')) { move((row + ROWS) % (ROWS + 1), col); col = Math.min(col, cols() - 1); }
      if (input.pressed('right')) move(row, (col + 1) % cols());
      if (input.pressed('left')) move(row, (col + cols() - 1) % cols());
      if (input.pressed('ok')) { if (row < ROWS) listen(); else pickFoot(col); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      backdrop(g, t);
      heading(g, spec.title, spec.sub);
      g.save(); padFit(app, 100, X0).apply(g);
      g.textBaseline = 'middle';
      for (let r = 0; r < ROWS; r += 1) {
        const a = ACTS[r], y = Y0 + r * RH, cy = y + (RH - 6) / 2 + 1;
        // 行の地（選んでいる行は少し明るく）
        g.fillStyle = r === row ? 'rgba(212,167,44,0.22)' : 'rgba(21,18,23,0.6)';
        g.beginPath(); g.roundRect(X0, y, SX - X0 - 10, RH - 6, 6); g.fill();
        g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillStyle = '#fff3c4';
        g.fillText(a.name, X0 + 16, cy);
        const list = spec.get(a.id);
        for (let c = 0; c < SLOTS; c += 1) {
          const q = slotRect(r, c), sel = r === row && c === col;
          g.fillStyle = sel ? 'rgba(212,167,44,0.95)' : 'rgba(21,18,23,0.82)';
          g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 6); g.fill();
          g.strokeStyle = '#d4a72c'; g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
          g.textAlign = 'center';
          if (sel && wait) {
            g.font = `700 16px ${BODY}`; g.fillStyle = Math.sin(t * 9) > 0 ? '#151217' : 'rgba(21,18,23,0.45)';
            g.fillText(spec.waiting, q.x + q.w / 2, cy);
          } else {
            const has = list[c] != null;
            g.font = `900 17px ${BODY}`; g.fillStyle = sel ? '#151217' : (has ? '#ffd84a' : 'rgba(255,243,196,0.35)');
            g.fillText(has ? spec.label(list[c]) : '—', q.x + q.w / 2, cy);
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
      const NX = SX + SLOTS * (SW + SG) + 16;
      g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.82)';
      spec.help().forEach((s, i) => g.fillText(s, NX, Y0 + 14 + i * 24));
      // いちばん下：今の状態
      g.font = `700 18px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'left';
      g.fillText(note, X0, H - 34);
      g.restore();
    },
  };
}

// キーボード
export function createKeysScene(app) {
  const HELP = [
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
    'ゲームパッドのボタンは、',
    '「パッドの割り当て」で。',
  ];
  return bindScene(app, {
    title: 'キーの割り当て', sub: 'キーボード', at: 'キーの割り当て',
    actions: KEY_ACTIONS, slots: KEY_SLOTS, sw: 168,
    get: (id) => keyOpt.get(id), label: (c) => keyOpt.label(c),
    start: '枠を選んで決定すると、割り当てるキーを聞く。', waiting: 'キーを押す…',
    ask: (a) => `「${a.name}」に割り当てるキーを押す。（Esc：やめる　Delete：この枠を空にする）`,
    listen(a, slot, done) {
      app.input.captureKey((code, key) => {
        if (code === 'Escape') { done('やめた。', 'ui_cancel'); return; }
        if (code === 'Delete') { keyOpt.clear(a.id, slot); done(`「${a.name}」の枠を空にした。`, 'ui_move'); return; }
        if (!bindable(code)) { done('そのキーは割り当てられない（Ctrl・Alt・Tab・ファンクションキーなど）。', 'ui_cancel'); return; }
        const freed = keyOpt.set(a.id, slot, code, key) || [];
        done(`「${a.name}」に ${keyOpt.label(code)} を割り当てた。${freed.length ? `（${freed.join('・')} からは外した）` : ''}`, 'ui_ok');
      });
    },
    stop() { app.input.captureKey(null); },
    reset() { keyOpt.reset(); },
    help: () => HELP,
  });
}

// ゲームパッド
export function createPadScene(app) {
  const input = app.input;
  const stop = () => { input.captureKey(null); input.capturePad(null); };
  // つないであるパッドの名前（ブラウザは、パッドのボタンを1つ押すまで、つないであることを教えない）
  const padName = () => {
    const pads = (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : [];
    for (const p of pads) if (p) return String(p.id || 'ゲームパッド').replace(/\s*\(.*$/, '').slice(0, 20);
    return '';
  };
  return bindScene(app, {
    title: 'パッドの割り当て', sub: 'ゲームパッド', at: 'パッドの割り当て',
    actions: PAD_ACTIONS, slots: PAD_SLOTS, sw: 190,
    get: (id) => padOpt.get(id), label: (b) => padOpt.label(b),
    start: '枠を選んで決定すると、割り当てるボタンを聞く。', waiting: 'ボタンを押す…',
    ask: (a) => `「${a.name}」に割り当てるパッドのボタンを押す。（キーボードの Esc：やめる　Delete：この枠を空にする）`,
    listen(a, slot, done) {
      const end = (text, sfx) => { stop(); done(text, sfx); };
      // 待っている間のキーボード：Esc でやめる、Delete で空にする。ほかのキーは聞き流して、待ちつづける
      const key = () => input.captureKey((code) => {
        if (code === 'Escape') { end('やめた。', 'ui_cancel'); return; }
        if (code === 'Delete') {
          if (padOpt.clear(a.id, slot)) end(`「${a.name}」の枠を空にした。`, 'ui_move');
          else end('「決定」のボタンは、1つは残す。', 'ui_cancel');
          return;
        }
        key();
      });
      key();
      input.capturePad((btn) => {
        if (!padBindable(btn)) { end('十字キーは移動に固定で、割り当てられない。', 'ui_cancel'); return; }
        const r = padOpt.set(a.id, slot, btn);
        if (!r.done) { end('そのボタンは「決定」の最後の1つ。先に「決定」へ別のボタンを入れる。', 'ui_cancel'); return; }
        end(`「${a.name}」に ${padOpt.label(btn)} を割り当てた。${r.freed.length ? `（${r.freed.join('・')} からは外した）` : ''}`, 'ui_ok');
      });
    },
    stop,
    reset() { padOpt.reset(); },
    help() {
      const name = padName();
      const held = input.padHeld.map((b) => padOpt.label(b)).join('・');
      return [
        ...(name ? ['つないであるパッド：', name] : ['パッドが見つからない。', 'パッドのボタンを1つ押すと、', 'ブラウザが気づく。']),
        '',
        `押しているボタン：${held || 'なし'}`,
        '',
        '移動（十字キーと左スティック）は、変えられない。',
        '',
        '同じ場面で使う動作は、同じボタンを持てない。',
        'あとから入れた方が勝ち、前の動作からは外れる。',
        '遊びの動作とメニューの動作は、同じボタンを持てる。',
        '',
        '「決定」のボタンは、1つは残す。',
        '',
        'ボタンの名前は、標準の並び（Xbox の刻印）。',
        '並びの違うパッドでは、名前と刻印が合わない。',
      ];
    },
  });
}
