// 入力（キーボード・ゲームパッド・タッチ）を「動作の名前」にまとめる。
// 動作: left right up down jump attack shot dash special ultimate pause ok cancel

const KEYMAP = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyZ: 'jump', Space: 'jump', KeyK: 'jump',
  KeyX: 'attack', KeyJ: 'attack',
  KeyC: 'shot', KeyL: 'shot',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyU: 'dash',
  KeyV: 'special', KeyI: 'special',
  KeyB: 'ultimate', KeyO: 'ultimate', KeyQ: 'ultimate',
  Enter: 'pause', Escape: 'pause', KeyP: 'pause',
};
// メニュー用の別名（同じキーが2つの意味を持つ）
const MENU_OK = new Set(['Enter', 'KeyZ', 'Space', 'KeyX', 'KeyJ']);
const MENU_CANCEL = new Set(['Escape', 'Backspace', 'KeyC']);

const PAD_BUTTONS = { 0: 'jump', 2: 'attack', 1: 'shot', 3: 'special', 5: 'dash', 7: 'dash', 4: 'ultimate', 6: 'ultimate', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'shot', 'dash', 'special', 'ultimate', 'pause', 'ok', 'cancel'];

export const input = {
  now: {}, prev: {},
  _keys: new Set(), _latch: new Set(), _touch: new Set(), _touchLatch: new Set(), _pad: {},
  anyPressed: false,
  init() {
    for (const a of ACTIONS) { this.now[a] = false; this.prev[a] = false; }
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      if (KEYMAP[e.code] || MENU_OK.has(e.code) || MENU_CANCEL.has(e.code)) {
        if (!(e.ctrlKey || e.metaKey || e.altKey)) e.preventDefault();
      }
      this._keys.add(e.code);
      this._latch.add(e.code);
      this._any = true;
    });
    window.addEventListener('keyup', (e) => { this._keys.delete(e.code); });
    window.addEventListener('blur', () => { this._keys.clear(); this._touch.clear(); });
    // タッチ
    const touch = document.getElementById('touch');
    if (touch) {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      this._touchEl = touch; this._coarse = !!coarse;
      if (coarse) touch.hidden = false;
      for (const b of touch.querySelectorAll('button[data-act]')) {
        const act = b.dataset.act;
        const on = (e) => { e.preventDefault(); this._touch.add(act); this._touchLatch.add(act); b.classList.add('on'); this._any = true; };
        const off = (e) => { e.preventDefault(); this._touch.delete(act); b.classList.remove('on'); };
        b.addEventListener('pointerdown', on);
        b.addEventListener('pointerup', off);
        b.addEventListener('pointercancel', off);
        b.addEventListener('pointerleave', off);
      }
    }
    window.addEventListener('pointerdown', () => { this._any = true; });
  },
  // プレイ用のタッチボタンを出す・隠す（ステージエディタでは、編集の操作を奪わないよう隠す）。
  // タッチ端末でないときは、もともと出していないので何もしない。
  setTouchVisible(v) {
    const el = this._touchEl;
    if (!el || !this._coarse) return;
    el.hidden = !v;
    if (!v) {
      // 押したまま隠れると「離した」が届かないので、ここで全部離す
      this._touch.clear(); this._touchLatch.clear();
      for (const b of el.querySelectorAll('button.on')) b.classList.remove('on');
    }
  },
  // 論理1ステップごとに呼ぶ。
  step() {
    for (const a of ACTIONS) this.prev[a] = this.now[a];
    const n = {};
    for (const a of ACTIONS) n[a] = false;
    // 1フレームより短い押下も拾う
    const codes = new Set([...this._keys, ...this._latch]);
    this._latch.clear();
    for (const code of codes) {
      if (KEYMAP[code]) n[KEYMAP[code]] = true;
      if (MENU_OK.has(code)) n.ok = true;
      if (MENU_CANCEL.has(code)) n.cancel = true;
    }
    const touches = new Set([...this._touch, ...this._touchLatch]);
    this._touchLatch.clear();
    for (const a of touches) { n[a] = true; if (a === 'jump' || a === 'attack') n.ok = true; if (a === 'pause') n.cancel = true; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      for (const [i, a] of Object.entries(PAD_BUTTONS)) if (p.buttons[i] && p.buttons[i].pressed) { n[a] = true; this._any = true; }
      if (p.axes[0] < -0.4) n.left = true;
      if (p.axes[0] > 0.4) n.right = true;
      if (p.axes[1] < -0.55) n.up = true;
      if (p.axes[1] > 0.55) n.down = true;
      if (p.buttons[0] && p.buttons[0].pressed) n.ok = true;
      if (p.buttons[1] && p.buttons[1].pressed) n.cancel = true;
    }
    this.now = n;
    this.anyPressed = !!this._any;
    this._any = false;
  },
  down(a) { return !!this.now[a]; },
  // carry：当たりの「止め」の間に押されたボタン。止めが明けた最初のコマで「押した」として扱う（play.js が入れて、すぐ外す）
  carry: null,
  pressed(a) { return (!!this.now[a] && !this.prev[a]) || !!(this.carry && this.carry[a]); },
  released(a) { return !this.now[a] && !!this.prev[a]; },
  axisX() { return (this.now.right ? 1 : 0) - (this.now.left ? 1 : 0); },
  clear() { this._keys.clear(); this._touch.clear(); this._latch.clear(); this._touchLatch.clear(); },
};

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
