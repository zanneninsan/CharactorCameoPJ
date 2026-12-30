// 入力（キーボード・ゲームパッド・タッチ・マウス）を「動作の名前」にまとめる。
// 動作: left right up down jump attack shot dash special ultimate pause ok cancel
import { keyOpt, KEY_ACTIONS, MENU_FIXED, bindable } from './keys.js';
import { padOpt, PAD_ACTIONS, PAD_MOVE } from './pad.js';

// キー → 動作。割り当て（src/keys.js。設定の「キーの割り当て」で変えられる）から作る。1つのキーが、遊びの動作とメニューの動作の両方を持つことがある。
// これとは別に、Esc はいつでもポーズと「戻る」、Enter はいつでも「決定」。メニューの間は、矢印キーもいつでも上下左右（step）。
let mapRev = -1, keyMap = new Map();
function codeMap() {
  if (mapRev === keyOpt.rev) return keyMap;
  mapRev = keyOpt.rev; keyMap = new Map();
  for (const a of KEY_ACTIONS) for (const c of keyOpt.get(a.id)) {
    if (!c) continue;
    if (!keyMap.has(c)) keyMap.set(c, []);
    keyMap.get(c).push(a.id);
  }
  return keyMap;
}

// ゲームパッドのボタン → 動作。割り当て（src/pad.js。設定の「パッドの割り当て」で変えられる）から作る。移動（十字キーと左スティック）は固定。
let padRev = -1, padMap = new Map();
function padButtons() {
  if (padRev === padOpt.rev) return padMap;
  padRev = padOpt.rev; padMap = new Map();
  for (const [i, a] of Object.entries(PAD_MOVE)) padMap.set(Number(i), [a]);
  for (const a of PAD_ACTIONS) for (const b of padOpt.get(a.id)) {
    if (b == null) continue;
    if (!padMap.has(b)) padMap.set(b, []);
    padMap.get(b).push(a.id);
  }
  return padMap;
}

// 移動スティックの寸法（拡大前の px）。css/game.css の .stick と合わせる。
const STICK_R = 75;      // 見える土台の半径
const STICK_DEAD = 0.24; // 中心からこの割合までは「倒していない」
const STICK_TRAVEL = 52; // つまみが動く最大の距離

// マウス操作（PC）。ボタン → 動作。遊んでいる間だけ効く（play.js が setMouse で切り替える）。
const MOUSE_BTN = { 0: 'attack', 2: 'shot', 1: 'special' };
const MOUSE_ACTS = ['attack', 'shot', 'special'];
const MOUSE_REPEAT = 9; // 押しっぱなしの間、このコマ数ごとに「押し直した」ことにする（連打しなくても連撃・連射になる）

// 「マウス操作」の設定（PC だけ。タッチ端末では使わない）。ブラウザに覚えさせる。
//   off  使わない
//   aim  カーソルのある側へ攻撃し、カーソルの向きへ弾を撃つ
//   keys ボタンはマウスで押すが、向きはキー（移動のキー）で決める（2026-12-22 追加）
const MOUSE_KEY = 'zannenin-action-mouse';
const MOUSE_MODES = ['off', 'aim', 'keys'];
export const MOUSE_CAPABLE = typeof window !== 'undefined' && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let mouseMode = null; // 読んだ値を覚えておく（毎コマ読むので）
export const mouseOpt = {
  get mode() {
    if (!MOUSE_CAPABLE) return 'off';
    if (mouseMode == null) { let v = null; try { v = localStorage.getItem(MOUSE_KEY); } catch { v = null; } mouseMode = v === '1' ? 'aim' : (v === '2' ? 'keys' : 'off'); }
    return mouseMode;
  },
  set mode(v) {
    mouseMode = MOUSE_MODES.includes(v) ? v : 'off';
    try { localStorage.setItem(MOUSE_KEY, String(MOUSE_MODES.indexOf(mouseMode))); } catch { /* 保存できなくても動かす */ }
    input.forget();
  },
  get on() { return this.mode !== 'off'; },
  set on(v) { this.mode = v ? 'aim' : 'off'; },
  get aim() { return this.mode === 'aim'; },
  // 次の設定へ（なし → カーソルの向き → 向きはキー → なし）
  next() { this.mode = MOUSE_MODES[(MOUSE_MODES.indexOf(this.mode) + 1) % MOUSE_MODES.length]; },
  get label() { return { off: 'キーボード', aim: 'マウス（カーソルの向き）', keys: 'マウス（向きはキー）' }[this.mode]; },
};

// タッチ操作の設定（タッチ端末だけ）。ブラウザに覚えさせる。2026-12-22 追加。
//   move：stick 移動スティック／dpad 十字キー／combo スティックの先（上下左右の4か所）に十字のボタンが付いた形（2026-12-23 追加）
//   btns：full 動作のボタン6つ（よくばり）
//         lite 4つ（ほどほど。跳・攻・技・避。攻は押しつづけると弾、技は押しつづけると奥義。2026-12-23 追加）
//         compact 3つ（ひかえめ。跳・攻・技。lite と同じ押し方で、ダッシュは同じ向きへ2回）
const TOUCH_KEY = 'zannenin-action-touch';
const TOUCH_MOVES = ['stick', 'dpad', 'combo'];
const TOUCH_BTNS = ['full', 'lite', 'compact'];
export const TOUCH_CAPABLE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
let touchSet = null;
function touchLoad() {
  if (touchSet) return touchSet;
  touchSet = { move: 'stick', btns: 'full' };
  try {
    const raw = JSON.parse(localStorage.getItem(TOUCH_KEY) || 'null');
    if (raw && TOUCH_MOVES.includes(raw.move)) touchSet.move = raw.move;
    if (raw && TOUCH_BTNS.includes(raw.btns)) touchSet.btns = raw.btns;
  } catch { /* 読めなければ、はじめの設定 */ }
  return touchSet;
}
function touchStore() { try { localStorage.setItem(TOUCH_KEY, JSON.stringify(touchSet)); } catch { /* 保存できなくても動かす */ } input.forget(); input._applyTouch(); }
export const touchOpt = {
  get move() { return touchLoad().move; },
  set move(v) { touchLoad().move = TOUCH_MOVES.includes(v) ? v : 'stick'; touchStore(); },
  get btns() { return touchLoad().btns; },
  set btns(v) { touchLoad().btns = TOUCH_BTNS.includes(v) ? v : 'full'; touchStore(); },
  // 次の設定へ（設定の画面で、押すたびに回す）
  nextMove() { this.move = TOUCH_MOVES[(TOUCH_MOVES.indexOf(this.move) + 1) % TOUCH_MOVES.length]; },
  nextBtns() { this.btns = TOUCH_BTNS[(TOUCH_BTNS.indexOf(this.btns) + 1) % TOUCH_BTNS.length]; },
  // few：ボタンを減らした配置か（4つ・3つ。攻と技の押し方が変わる）。compact：3つの配置か（ダッシュが、同じ向きへ2回になる）
  get few() { return touchLoad().btns !== 'full'; },
  get compact() { return touchLoad().btns === 'compact'; },
  get moveName() { return { stick: 'スティック', dpad: '十字キー', combo: 'スティック＋十字' }[this.move]; },
  get btnsName() { return { full: 'よくばり（6つ）', lite: 'ほどほど（4つ）', compact: 'ひかえめ（3つ）' }[this.btns]; },
};
// ボタンを減らした配置の、時間の決まり（コマ＝1/60秒）
const HOLD_SHOT = 14;   // 「攻」をこれより長く押すと、弾に変わる
const SHOT_REPEAT = 9;  // 押しつづけている間、このコマ数ごとに弾を撃ち直す
const HOLD_ULT = 24;    // 「技」をこれだけ押しつづけると、奥義（ゲージが満タンのときだけ）
const FLICK_MS = 320;   // 同じ向きへ、この時間のうちに2回入れると、ダッシュ

const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'shot', 'dash', 'special', 'ultimate', 'pause', 'ok', 'cancel'];
const MENU_ACTS = new Set(['left', 'right', 'up', 'down', 'ok', 'cancel']); // メニューで使う動作

// タッチの操作部品の消し方（setTouchHide）
const TOUCH_HIDES = ['pad', 'cine', 'all', 'veil'];
export const input = {
  now: {}, prev: {},
  // _stale：押したまま忘れたキー（forget）。いちど離して押し直すまで、入力にしない
  _keys: new Set(), _stale: new Set(), _latch: new Set(), _touch: new Set(), _touchLatch: new Set(), _stick: new Set(), _pad: {},
  anyPressed: false,
  // マウス操作：_mouseOn 有効か、_mouseHeld 押しているボタンの動作、_mouseLatch 押した瞬間、_mouseT 押している長さ（コマ）、
  // mouseT 直前にマウスで出した動作からのコマ数（player.js が「マウスで出した攻撃・弾か」を見る）、
  // mouseAim カーソルの向き（play.js が毎コマ入れる。{ x: -1|0|1, y: -1|0|1（弾の8方向）, low: 腰より下か, side: -1|0|1（左右どちらにあるか。打撃の向き） }）
  _mouseOn: false, _mouseHeld: new Set(), _mouseLatch: new Set(), _mouseT: {}, mouseT: { attack: 999, shot: 999, special: 999 }, mouseAim: null,
  // 場面：menu（メニュー。ポーズ中も）／play（遊んでいる最中）。main.js が毎ステップ入れる。
  // メニューでは、矢印キーがいつでも効き、右クリックが「戻る」になり、タッチのボタンが「決定・戻る」だけになる。
  _ctx: 'menu', _menuLatch: new Set(),
  // ボタン3つの配置：_cAtk「攻」を押している長さ、_cSp「技」を押している長さ（0 は押していない）、_cSpFired もう出したか、ultReady 奥義を出せるか（play.js が入れる）
  _cAtk: 0, _cSp: 0, _cSpFired: false, ultReady: false,
  // 同じ向きへ2回でダッシュ：_flickDir 前に入れた向き、_flickAt その時刻、_flickCur いま入っている向き、_flickNeutral その後いちど離したか
  _flickDir: 0, _flickAt: 0, _flickCur: 0, _flickNeutral: true,
  _capture: null,
  // ゲームパッド：_padPrev 前のコマに押していたボタン、_padCapture 割り当ての画面が次のボタンを待っているか、
  // _padMute 割り当てに使ったボタン・押したまま忘れたボタン（forget）を離すまで、パッドのボタンを読まない、padHeld いま押しているボタン（割り当ての画面に出す）
  _padPrev: new Set(), _padCapture: null, _padMute: false, padHeld: [],
  init() {
    for (const a of ACTIONS) { this.now[a] = false; this.prev[a] = false; }
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      // キーの割り当ての画面：次に押したキーを、そのまま渡す（ゲームの入力にはしない）
      if (this._capture) {
        // ブラウザの操作（F5・F12、Ctrl との組み合わせなど）は止めない。割り当てられるキーと、この画面で使う Esc・Delete・Tab だけ止める
        if ((bindable(e.code) && !(e.ctrlKey || e.metaKey || e.altKey)) || e.code === 'Escape' || e.code === 'Delete' || e.code === 'Tab') e.preventDefault();
        if (e.repeat) return;
        const cb = this._capture; this._capture = null;
        cb(e.code, e.key);
        return;
      }
      if (codeMap().has(e.code) || MENU_FIXED[e.code]) {
        if (!(e.ctrlKey || e.metaKey || e.altKey)) e.preventDefault();
      }
      if (this._stale.has(e.code)) { if (e.repeat) return; this._stale.delete(e.code); } // 押しっぱなしのキーは、連打（repeat）として何度も届く
      this._keys.add(e.code);
      this._latch.add(e.code);
      this._any = true;
    });
    window.addEventListener('keyup', (e) => { this._keys.delete(e.code); this._stale.delete(e.code); });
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
      touch.classList.toggle('menu', this._ctx === 'menu');
      this._applyTouch();
    }
    window.addEventListener('pointerdown', () => { this._any = true; });
    // マウス。pointerdown は2つ目のボタンでは来ないので、mousedown / mouseup を使う。
    const game = document.getElementById('game');
    if (game) {
      game.addEventListener('mousedown', (e) => {
        // メニューでは、右クリックが「戻る」
        if (e.button === 2 && this._ctx === 'menu' && !this._mouseOn) { this._menuLatch.add('cancel'); return; }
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
  // 場面を入れる（menu / play）。変わったら、タッチのボタンを入れ替える。
  setContext(ctx) {
    if (ctx === this._ctx) return;
    this._ctx = ctx;
    this._menuLatch.clear();
    this._cAtk = 0; this._cSp = 0; this._cSpFired = false;
    const el = this._touchEl;
    if (!el) return;
    el.classList.toggle('menu', ctx === 'menu');
    el.classList.remove('charging');
    // 押したままのボタンが隠れると「離した」が届かないので、ここで離す（スティックはそのまま）
    this._touch.clear(); this._touchLatch.clear();
    for (const b of el.querySelectorAll('button.on')) b.classList.remove('on');
  },
  // タッチの設定（十字キー・ボタンの数）を、画面のボタンへ反映する
  _applyTouch() {
    const el = this._touchEl;
    if (!el) return;
    el.classList.toggle('dpad', touchOpt.move === 'dpad');
    el.classList.toggle('combo', touchOpt.move === 'combo');
    el.classList.toggle('few', touchOpt.few);
    el.classList.toggle('lite', touchOpt.btns === 'lite');
    el.classList.toggle('compact', touchOpt.compact);
    const sp = el.querySelector('.b-sp');
    if (sp) sp.textContent = touchOpt.few ? '技' : '必';
  },
  // いま押している物を、ぜんぶ離したことにする。押しつづけても、いちど離して押し直すまで、入力にしない。
  // 操作の形（mouseOpt・touchOpt）を替えたときに呼ぶ：前の形で押していた物が、替えたあとの形で別の動作にならないように（遊んでいる最中・ポーズ中のどちらで替えても）。
  forget() {
    for (const c of this._keys) this._stale.add(c);
    if (this._padPrev.size) this._padMute = true;
    this.clear();
    this._cSpFired = false; this._flickDir = 0;
    if (this._stickRelease) this._stickRelease();
    const el = this._touchEl;
    if (!el) return;
    el.classList.remove('charging');
    for (const b of el.querySelectorAll('button.on')) b.classList.remove('on');
  },
  // 奥義を出せるか（ゲージが満タンか）。ボタンを減らした配置で、「技」の押し方を決めるのに使う。play.js が毎コマ入れる。
  setUltReady(v) {
    v = !!v;
    if (v === this.ultReady) return;
    this.ultReady = v;
    if (this._touchEl) this._touchEl.classList.toggle('ult', v);
  },
  // 文字を打つ札（src/dialog.js）が出ている間：キー・パッド・タッチ・マウスのどれも、動作にしない。
  // 出すときとしまうときに、押している物を忘れる。keys：いま押しているキー（札が受けていて、こちらへは届いていない物も）
  _hold: false,
  hold(on, keys = []) {
    this.forget();
    for (const c of keys) this._stale.add(c);
    this._hold = !!on;
    // 見えなくするだけで、場所は残す（場面ごとの消し方 setTouchHide は、そのまま。よけて並ぶメニューが、後ろで動かないように）
    if (this._touchEl) this._touchEl.classList.toggle('held', this._hold);
  },
  // キーの割り当ての画面用：次に押されたキーを cb(code, key) へ渡す。null で取りやめ。
  captureKey(cb) { this._capture = cb || null; },
  get capturing() { return !!this._capture; },
  // パッドの割り当ての画面用：次に押されたボタンの番号を cb(番号) へ渡す。null で取りやめ。
  // 待っている間と、そのボタンを離すまでは、パッドのボタンを動作にしない（割り当てに使った押下で、メニューが動かないように）。
  capturePad(cb) { this._padCapture = cb || null; },
  // このキーは、ポーズか（デバッグのコマ送りが使う）
  isPauseKey(code) { return code === 'Escape' || !!codeMap().get(code)?.includes('pause'); },
  // このキーが、メニューで何の動作か（メニューの間に、いつも効くキーが先。エラーの知らせ trouble-card.js が、自分で受けるときに使う）
  menuActsOf(code) { return code === 'Escape' ? ['cancel'] : MENU_FIXED[code] ? [MENU_FIXED[code]] : (codeMap().get(code) || []).filter((a) => MENU_ACTS.has(a)); },
  // いまパッドで入っている、メニューの動作（同じ。hold の間も読める）
  padMenu() {
    const out = new Set(), map = padButtons();
    for (const p of (navigator.getGamepads ? navigator.getGamepads() : [])) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { if (b && b.pressed) for (const a of map.get(i) || []) if (MENU_ACTS.has(a)) out.add(a); });
      if (p.axes[0] < -0.4) out.add('left');
      if (p.axes[0] > 0.4) out.add('right');
      if (p.axes[1] < -0.55) out.add('up');
      if (p.axes[1] > 0.55) out.add('down');
    }
    return out;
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
      el.dataset.dir = '';
      if (knob) knob.style.transform = '';
      this._flickCur = 0; this._flickNeutral = true;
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
      el.dataset.dir = [...held].join(' '); // 十字キーの、押している腕を光らせる（css/game.css）
      // ボタン3つの配置：左右の同じ向きへ、いちど離してからすばやくもう1回入れると、ダッシュ
      const hx = held.has('left') ? -1 : (held.has('right') ? 1 : 0);
      if (hx && hx !== this._flickCur) {
        const t = performance.now();
        if (touchOpt.compact && this._ctx === 'play' && this._flickNeutral && hx === this._flickDir && t - this._flickAt < FLICK_MS) { this._touchLatch.add('dash'); this._flickAt = 0; }
        else { this._flickDir = hx; this._flickAt = t; }
        this._flickNeutral = false;
      }
      this._flickCur = hx;
      if (!held.size) this._flickNeutral = true;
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
  // タッチの操作部品を、場面に合わせて消す（2026-12-25 ユーザー指定「シーンによってはスティックやボタンを消す仕様にしたい」）。
  // 場面（scene）が touchHide() で「いまの消し方」を返すと、main.js が毎コマここへ渡す。見た目は css/game.css の #touch.hide-*。
  //   ''     ……… 消さない
  //   'pad'  ……… 移動スティックだけ消す（スティックを使わない画面。「決定」「戻る」は残す）
  //   'cine' ……… スティックと動作のボタンを消す。ポーズと全画面のボタンは残す（操作を受けない長い演出。タッチだけの端末で、ポーズへ入る道を消さない）
  //   'all'  ……… ポーズのボタンも消す（ポーズも受けない演出）。全画面のボタンは残す
  //   'veil' ……… 見た目だけ消す。指は受けつづける（短い全画面の絵。押しっぱなしのスティックを切らないため）
  setTouchHide(mode) {
    mode = TOUCH_HIDES.includes(mode) ? mode : '';
    const el = this._touchEl;
    if (!el || !this._coarse || (this._hide || '') === mode) return;
    this._hide = mode;
    for (const m of TOUCH_HIDES) el.classList.toggle(`hide-${m}`, m === mode);
    if (!mode || mode === 'veil') return;
    // 指を受けなくなる物は、押したまま隠れると「離した」が届かないので、ここで離す
    if (this._stickRelease) this._stickRelease();
    if (mode === 'pad') return;
    this._touch.clear(); this._touchLatch.clear();
    for (const b of el.querySelectorAll('button.on')) b.classList.remove('on');
  },
  get touchHide() { return this._hide || ''; },
  // ボタンを減らした配置（4つ・3つ）の読み替え。touches（このコマに入っている動作）を書きかえる。
  //   攻：押してすぐ打撃。押しつづけると、弾を撃ちつづける。
  //   技：ゲージが満タンでなければ、押してすぐ必殺技。満タンのときは、短く押して離すと必殺技、押しつづけると奥義。
  _compactStep(touches) {
    if (this._touch.has('attack')) {
      this._cAtk += 1;
      if (this._cAtk > HOLD_SHOT) { touches.delete('attack'); if ((this._cAtk - HOLD_SHOT - 1) % SHOT_REPEAT < SHOT_REPEAT - 2) touches.add('shot'); }
    } else this._cAtk = 0;
    const held = this._touch.has('special'), tapped = this._touchLatch.has('special');
    touches.delete('special');
    if (!this._cSp) {
      if (tapped) {
        this._cSp = 1; this._cSpFired = false;
        if (!this.ultReady) { touches.add('special'); this._cSpFired = true; }
      }
    } else if (held) {
      this._cSp += 1;
      if (!this._cSpFired && this._cSp >= HOLD_ULT) { touches.add('ultimate'); this._cSpFired = true; }
    } else {
      if (!this._cSpFired) touches.add('special');
      this._cSp = 0;
    }
    if (this._touchEl) this._touchEl.classList.toggle('charging', this._cSp > 0 && !this._cSpFired);
  },
  // 止まっている間（デバッグのコマ送り）に、描画のたびに呼ぶ。step を呼ばない間に離した動作を覚え、
  // 押し直しを、つぎの step で「押した」と数えられるようにする。いま押しているパッドのボタンを返す。
  _let: new Set(),
  rest() {
    const on = new Set([...this._touch, ...this._stick, ...this._mouseHeld]), held = new Set(), map = codeMap(), pmap = padButtons();
    for (const code of this._keys) {
      for (const a of map.get(code) || []) on.add(a);
      if (code === 'Escape') { on.add('pause'); on.add('cancel'); }
      if (code === 'Enter') on.add('ok');
    }
    for (const p of (navigator.getGamepads ? navigator.getGamepads() : [])) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { if (b && b.pressed) { held.add(i); for (const a of pmap.get(i) || []) on.add(a); } });
      if (p.axes[0] < -0.4) on.add('left');
      if (p.axes[0] > 0.4) on.add('right');
      if (p.axes[1] < -0.55) on.add('up');
      if (p.axes[1] > 0.55) on.add('down');
    }
    for (const a of ACTIONS) if (this.now[a] && !on.has(a)) this._let.add(a);
    return held;
  },
  // 論理1ステップごとに呼ぶ。
  step() {
    for (const a of ACTIONS) this.prev[a] = this.now[a];
    const n = {};
    for (const a of ACTIONS) n[a] = false;
    if (this._hold) {
      this.clear(); this._padPrev = new Set();
      // 押しているパッドのボタンは覚えておく（しまうときに、離すまで効かないようにするため）
      for (const p of (navigator.getGamepads ? navigator.getGamepads() : [])) if (p) p.buttons.forEach((b, i) => { if (b && b.pressed) this._padPrev.add(i); });
      this.now = n; this.confirm = false; this._cfPrev = false; this.anyPressed = false; this._any = false;
      return;
    }
    // 1フレームより短い押下も拾う
    const codes = new Set([...this._keys, ...this._latch]);
    this._latch.clear();
    const map = codeMap();
    const menu = this._ctx === 'menu';
    // 「決定」をこのコマに押したか（Enter か、ポーズに割り当てたパッドのボタン）。チュートリアルの「これで はじめる」「修了式へ」に使う。
    let cf = codes.has('Enter') || codes.has('NumpadEnter');
    for (const code of codes) {
      // メニューの間、いつでも効くキー（矢印・Enter・Esc）は、決まった意味だけにする。
      // 割り当てで別のメニューの動作を持たせてあっても、そちらは出さない（Enter を「戻る」に、↑ を「下」に割り当てても、メニューが動かなくならないように）。
      const fixed = menu ? MENU_FIXED[code] : null;
      const acts = map.get(code);
      if (acts) for (const a of acts) if (!fixed || !MENU_ACTS.has(a)) n[a] = true;
      // いつでも効くキー：Esc はポーズと「戻る」、Enter は「決定」。メニューの間は、矢印キーも上下左右
      if (code === 'Escape') { n.pause = true; n.cancel = true; }
      if (code === 'Enter') n.ok = true;
      if (menu && MENU_FIXED[code]) n[MENU_FIXED[code]] = true;
    }
    for (const a of this._menuLatch) if (menu) n[a] = true;
    this._menuLatch.clear();
    const touches = new Set([...this._touch, ...this._touchLatch, ...this._stick]);
    if (touchOpt.few && !menu) this._compactStep(touches);
    this.compactShotHeld = touchOpt.few && !menu && this._cAtk > HOLD_SHOT;
    this._touchLatch.clear();
    for (const a of touches) n[a] = true;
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
    // 弾のボタンを、マウスで本当に押しているか（上の「押し直し」では切れない。エリセのため撃ちが見る）
    this.mouseShotHeld = this._mouseOn && !menu && this._mouseHeld.has('shot');
    // ゲームパッド（つないである全部を、1つとして読む）
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const held = new Set();
    for (const p of pads) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { if (b && b.pressed) held.add(i); });
      if (p.axes[0] < -0.4) n.left = true;
      if (p.axes[0] > 0.4) n.right = true;
      if (p.axes[1] < -0.55) n.up = true;
      if (p.axes[1] > 0.55) n.down = true;
    }
    if (held.size) this._any = true;
    if (this._padCapture) {
      // 割り当ての画面が待っている：このコマで新しく押されたボタンを1つ渡す
      for (const i of held) {
        if (this._padPrev.has(i)) continue;
        const cb = this._padCapture; this._padCapture = null; this._padMute = true;
        cb(i);
        break;
      }
    } else if (this._padMute) {
      if (!held.size) this._padMute = false;
    } else {
      const pmap = padButtons();
      for (const i of held) { const acts = pmap.get(i); if (acts) for (const a of acts) { n[a] = true; if (a === 'pause') cf = true; } }
    }
    this.confirm = cf && !this._cfPrev; this._cfPrev = cf;
    if (this._let.size) { for (const a of this._let) if (n[a]) this.prev[a] = false; this._let.clear(); }
    this._padPrev = held;
    this.padHeld = [...held];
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
  clear() { this.mouseShotHeld = this.compactShotHeld = false; this._keys.clear(); this._touch.clear(); this._latch.clear(); this._touchLatch.clear(); this._mouseHeld.clear(); this._mouseLatch.clear(); this._menuLatch.clear(); this._cAtk = 0; this._cSp = 0; },
};

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
