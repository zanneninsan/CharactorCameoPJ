// 入力（キーボード・ゲームパッド・タッチ・マウス）を「動作の名前」にまとめる。
// 動作: left right up down jump attack shot dash special ultimate pause ok cancel

const KEYMAP = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyZ: 'jump', Space: 'jump', KeyK: 'jump',
  KeyX: 'attack', KeyJ: 'attack',
  KeyC: 'shot', KeyL: 'shot',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyU: 'dash',
  KeyV: 'special', KeyI: 'special', KeyE: 'special',
  KeyB: 'ultimate', KeyO: 'ultimate', KeyQ: 'ultimate',
  Enter: 'pause', Escape: 'pause', KeyP: 'pause',
};
// メニュー用の別名（同じキーが2つの意味を持つ）
const MENU_OK = new Set(['Enter', 'KeyZ', 'Space', 'KeyX', 'KeyJ']);
const MENU_CANCEL = new Set(['Escape', 'Backspace', 'KeyC']);

const PAD_BUTTONS = { 0: 'jump', 2: 'attack', 1: 'shot', 3: 'special', 5: 'dash', 7: 'dash', 4: 'ultimate', 6: 'ultimate', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

// 移動スティックの寸法（拡大前の px）。css/game.css の .stick と合わせる。
const STICK_R = 75;      // 見える土台の半径
const STICK_DEAD = 0.24; // 中心からこの割合までは「倒していない」
const STICK_TRAVEL = 52; // つまみが動く最大の距離

// マウス操作（PC）。ボタン → 動作。遊んでいる間だけ効く（play.js が setMouse で切り替える）。
const MOUSE_BTN = { 0: 'attack', 2: 'shot', 1: 'special' };
const MOUSE_ACTS = ['attack', 'shot', 'special'];
const MOUSE_REPEAT = 9; // 押しっぱなしの間、このコマ数ごとに「押し直した」ことにする（連打しなくても連撃・連射になる）

// 「マウス操作」の設定（PC だけ。タッチ端末では使わない）。ブラウザに覚えさせる。
const MOUSE_KEY = 'zannenin-action-mouse';
export const MOUSE_CAPABLE = typeof window !== 'undefined' && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let mouseOn = null; // 読んだ値を覚えておく（毎コマ読むので）
export const mouseOpt = {
  get on() {
    if (!MOUSE_CAPABLE) return false;
    if (mouseOn == null) { try { mouseOn = localStorage.getItem(MOUSE_KEY) === '1'; } catch { mouseOn = false; } }
    return mouseOn;
  },
  set on(v) { mouseOn = !!v; try { localStorage.setItem(MOUSE_KEY, v ? '1' : '0'); } catch { /* 保存できなくても動かす */ } },
};

const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'shot', 'dash', 'special', 'ultimate', 'pause', 'ok', 'cancel'];

export const input = {
  now: {}, prev: {},
  _keys: new Set(), _latch: new Set(), _touch: new Set(), _touchLatch: new Set(), _stick: new Set(), _pad: {},
  anyPressed: false,
  // マウス操作：_mouseOn 有効か、_mouseHeld 押しているボタンの動作、_mouseLatch 押した瞬間、_mouseT 押している長さ（コマ）、
  // mouseT 直前にマウスで出した動作からのコマ数（player.js が「マウスで出した攻撃・弾か」を見る）、
  // mouseAim カーソルの向き（play.js が毎コマ入れる。{ x: -1|0|1, y: -1|0|1（弾の8方向）, low: 腰より下か, side: -1|0|1（左右どちらにあるか。打撃の向き） }）
  _mouseOn: false, _mouseHeld: new Set(), _mouseLatch: new Set(), _mouseT: {}, mouseT: { attack: 999, shot: 999, special: 999 }, mouseAim: null,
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
    window.addEventListener('blur', () => { this._keys.clear(); this._touch.clear(); this._mouseHeld.clear(); if (this._stickRelease) this._stickRelease(); });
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
      const stick = touch.querySelector('.stick');
      if (stick) this._initStick(stick);
    }
    window.addEventListener('pointerdown', () => { this._any = true; });
    // マウス。pointerdown は2つ目のボタンでは来ないので、mousedown / mouseup を使う。
    const game = document.getElementById('game');
    if (game) {
      game.addEventListener('mousedown', (e) => {
        const a = MOUSE_BTN[e.button];
        if (!this._mouseOn || !a) return;
        e.preventDefault(); // 中ボタンの自動スクロールなどを止める
        this._mouseHeld.add(a); this._mouseLatch.add(a); this._mouseT[a] = 0;
      });
      window.addEventListener('mouseup', (e) => { const a = MOUSE_BTN[e.button]; if (a) this._mouseHeld.delete(a); });
      game.addEventListener('auxclick', (e) => { if (this._mouseOn) e.preventDefault(); });
    }
  },
  // マウス操作を有効にする・切る（切るときは、押したままのボタンも離したことにする）
  setMouse(on) {
    this._mouseOn = !!on;
    if (!on) { this._mouseHeld.clear(); this._mouseLatch.clear(); this.mouseAim = null; }
  },
  // 直前にマウスで出した動作か（押してから少しの間だけ真。攻撃の先行入力や「止め」の持ち越しをまたいで分かるように）
  byMouse(a) { return this._mouseOn && this.mouseT[a] <= 14; },
  // 移動スティック。指の向きを 8 方向（左右・上下・ななめ）に読み替えて left/right/up/down にする。
  // 倒した量は見ない（移動は全速だけなので）。向きは角度で決める：
  //   横から 30°以内＝左右だけ、30°〜約68°＝ななめ、それより立てる＝上下だけ。
  // 走っている最中に指が少し上下へずれても「上」「下」が入らないよう、左右の幅を広く取ってある。
  _initStick(el) {
    const knob = el.querySelector('.knob');
    let pid = null;
    const release = () => {
      if (pid != null && el.hasPointerCapture && el.hasPointerCapture(pid)) el.releasePointerCapture(pid);
      pid = null;
      this._stick = new Set();
      el.classList.remove('on');
      if (knob) knob.style.transform = '';
    };
    const aim = (e) => {
      const rect = el.getBoundingClientRect();
      const k = rect.width / (el.offsetWidth || rect.width || 1); // 画面上の拡大率（.pad の scale）
      const dx = (e.clientX - (rect.left + rect.width / 2)) / k, dy = (e.clientY - (rect.top + rect.height / 2)) / k; // 拡大前の px
      const m = Math.hypot(dx, dy);
      const held = new Set();
      if (m > STICK_R * STICK_DEAD) {
        const ux = dx / m, uy = dy / m;
        if (ux < -0.38) held.add('left');
        if (ux > 0.38) held.add('right');
        if (uy < -0.5) held.add('up');
        if (uy > 0.5) held.add('down');
      }
      // 1フレームより短い倒し込み（メニューで軽くはじく操作）も拾う
      for (const d of held) if (!this._stick.has(d)) this._touchLatch.add(d);
      this._stick = held;
      if (knob) {
        const c = m > STICK_TRAVEL ? STICK_TRAVEL / m : 1;
        knob.style.transform = `translate(${(dx * c).toFixed(1)}px, ${(dy * c).toFixed(1)}px)`;
      }
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid != null) return; // 2本目の指は見ない
      pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch { /* 取れなくても、土台の上にいる間は動く */ }
      el.classList.add('on');
      this._any = true;
      aim(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { e.preventDefault(); aim(e); } });
    const up = (e) => { if (e.pointerId === pid) { e.preventDefault(); release(); } };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    this._stickRelease = release;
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
      if (this._stickRelease) this._stickRelease();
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
    const touches = new Set([...this._touch, ...this._touchLatch, ...this._stick]);
    this._touchLatch.clear();
    for (const a of touches) { n[a] = true; if (a === 'jump' || a === 'attack') n.ok = true; if (a === 'pause') n.cancel = true; }
    // マウス
    for (const a of MOUSE_ACTS) {
      if (this.mouseT[a] < 999) this.mouseT[a] += 1;
      if (!this._mouseOn) continue;
      let on = this._mouseLatch.has(a);
      if (this._mouseHeld.has(a)) {
        const t = this._mouseT[a] = (this._mouseT[a] || 0) + 1;
        // 必殺は押し直さない（ゲージを続けて使ってしまわないように）
        on = on || (a === 'special' ? true : t % MOUSE_REPEAT < MOUSE_REPEAT - 2);
      }
      if (on) { n[a] = true; this.mouseT[a] = 0; }
    }
    this._mouseLatch.clear();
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
  clear() { this._keys.clear(); this._touch.clear(); this._latch.clear(); this._touchLatch.clear(); this._mouseHeld.clear(); this._mouseLatch.clear(); },
};

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
