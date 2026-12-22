// キーの割り当て（キーコンフィグ）。2026-12-22 追加。
// 動作ごとに、キーを KEY_SLOTS 個まで持てる。ブラウザに覚えさせる（記録の引っこしには入れない。端末ごとのものなので）。
// キーは KeyboardEvent.code（キーの場所）で覚える。見せる名前は、割り当てたときの字（e.key）を一緒に覚える
// （記号のキーは、キーボードの配列によって刻印が違うため）。
//
// 決まり：
// - Esc は割り当てられない。いつでも、遊んでいる間はポーズ、メニューでは「戻る」（割り当てを壊しても、出られるように）。
// - メニューでは、矢印キーとEnterがいつでも効く（上下左右と決定）。
// - 同じ場面で使う動作どうしは、同じキーを持てない（あとから割り当てた方が勝ち、前の動作からは外れる）。
//   遊びの動作（移動・ジャンプ…ポーズ）と、メニューの動作（上下左右・決定・戻る）は、場面が別なので同じキーを持てる。

const STORE = 'zannenin-action-keys';
export const KEY_SLOTS = 3;

// name：設定の画面に出す名前。group：play（遊び）／menu（メニュー）／both（どちらでも使う）
export const KEY_ACTIONS = [
  { id: 'left', name: '左へ', group: 'both' },
  { id: 'right', name: '右へ', group: 'both' },
  { id: 'up', name: '上', group: 'both' },
  { id: 'down', name: '下（しゃがみ）', group: 'both' },
  { id: 'jump', name: 'ジャンプ', group: 'play' },
  { id: 'attack', name: '攻撃', group: 'play' },
  { id: 'shot', name: '念（弾）', group: 'play' },
  { id: 'dash', name: 'ダッシュ', group: 'play' },
  { id: 'special', name: '必殺技', group: 'play' },
  { id: 'ultimate', name: '奥義', group: 'play' },
  { id: 'pause', name: 'ポーズ', group: 'play' },
  { id: 'ok', name: '決定（メニュー）', group: 'menu' },
  { id: 'cancel', name: '戻る（メニュー）', group: 'menu' },
];
const GROUP = Object.fromEntries(KEY_ACTIONS.map((a) => [a.id, a.group]));

export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA', null], right: ['ArrowRight', 'KeyD', null], up: ['ArrowUp', 'KeyW', null], down: ['ArrowDown', 'KeyS', null],
  jump: ['KeyZ', 'Space', 'KeyK'], attack: ['KeyX', 'KeyJ', null], shot: ['KeyC', 'KeyL', null],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyU'], special: ['KeyV', 'KeyI', 'KeyE'], ultimate: ['KeyB', 'KeyO', 'KeyQ'],
  pause: ['Enter', 'KeyP', null],
  // メニュー：決定はジャンプのキー、戻るは攻撃のキー（それぞれ Enter と Esc は、いつでも効く）
  ok: ['KeyZ', 'Space', 'KeyK'], cancel: ['KeyX', 'Backspace', 'KeyJ'],
};
// メニューでいつでも効くキー
export const MENU_FIXED = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', Escape: 'cancel' };
// 遊んでいる間、いつでも効くキー
export const PLAY_FIXED = { Escape: 'pause' };

// 割り当てられないキー（Esc は固定。Ctrl・Alt・Win/Command は、ブラウザのショートカットとぶつかる。ファンクションキーなどはブラウザの操作）
const BLOCKED = /^(Escape|Control(Left|Right)|Alt(Left|Right)|Meta(Left|Right)|OS(Left|Right)|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Tab|F\d{1,2}|Delete|)$/;
export const bindable = (code) => typeof code === 'string' && !BLOCKED.test(code);

const NAMES = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Escape: 'Esc', Backspace: 'BS',
  ShiftLeft: 'Shift', ShiftRight: '右Shift', Insert: 'Ins', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
  NumpadEnter: 'テンキーEnter', NumpadAdd: 'テンキー+', NumpadSubtract: 'テンキー-', NumpadMultiply: 'テンキー*', NumpadDivide: 'テンキー/', NumpadDecimal: 'テンキー.',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
  IntlYen: '¥', IntlRo: '_', Convert: '変換', NonConvert: '無変換', KanaMode: 'かな',
};

const clone = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.slice()]));
let keys = null, labels = {}, rev = 0; // rev：割り当てが変わるたびに増える（入力の側が、逆引きの表を作り直す合図）

function load() {
  keys = clone(DEFAULT_KEYS); labels = {};
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { raw = null; }
  if (!raw || typeof raw !== 'object' || !raw.keys || typeof raw.keys !== 'object') return;
  for (const a of KEY_ACTIONS) {
    const v = raw.keys[a.id];
    if (!Array.isArray(v)) continue;
    keys[a.id] = Array.from({ length: KEY_SLOTS }, (_, i) => (bindable(v[i]) ? v[i] : null));
  }
  // 保存されていた割り当てに、同じ場面で同じキーが2つあったら、後ろの方を空ける（手で書きかえた記録などへの備え）
  const seen = [];
  for (const a of KEY_ACTIONS) {
    keys[a.id].forEach((c, i) => {
      if (!c) return;
      if (seen.some((s) => s.code === c && (s.id === a.id || clash(s.id, a.id)))) keys[a.id][i] = null;
      else seen.push({ code: c, id: a.id });
    });
  }
  if (raw.labels && typeof raw.labels === 'object') {
    for (const [c, l] of Object.entries(raw.labels)) if (typeof l === 'string' && l.length >= 1 && l.length <= 8) labels[c] = l;
  }
}
function store() {
  rev += 1;
  try {
    if (keyOpt.isDefault()) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ v: 1, keys, labels }));
  } catch { /* 保存できなくても、この回は動かす */ }
}
// 同じ場面で使う動作か（同じキーを持てない組み合わせ）
const clash = (a, b) => a !== b && (GROUP[a] === 'both' || GROUP[b] === 'both' || GROUP[a] === GROUP[b]);

export const keyOpt = {
  get rev() { if (!keys) load(); return rev; },
  // 動作に割り当ててあるキー（空きは null）
  get(action) { if (!keys) load(); return keys[action] || []; },
  // 割り当てる。ほかの動作（同じ場面のもの）が同じキーを持っていたら、そこから外す。外した動作の名前を返す。
  set(action, slot, code, key) {
    if (!keys) load();
    if (!keys[action] || slot < 0 || slot >= KEY_SLOTS || !bindable(code)) return null;
    const freed = [];
    for (const a of KEY_ACTIONS) {
      const list = keys[a.id];
      for (let i = 0; i < KEY_SLOTS; i += 1) {
        if (list[i] !== code || (a.id === action && i === slot)) continue;
        if (a.id === action || clash(a.id, action)) { list[i] = null; if (a.id !== action) freed.push(a.name); }
      }
    }
    keys[action][slot] = code;
    // 記号のキーは、押したときの字を名前にする（配列によって刻印が違うため）
    if (typeof key === 'string' && key.length === 1 && key !== ' ' && !/^(Key|Digit|Numpad)/.test(code)) labels[code] = key.toUpperCase();
    store();
    return freed;
  },
  clear(action, slot) { if (!keys) load(); if (keys[action] && keys[action][slot] != null) { keys[action][slot] = null; store(); } },
  reset() { keys = clone(DEFAULT_KEYS); labels = {}; store(); },
  isDefault(action) {
    if (!keys) load();
    const same = (a) => DEFAULT_KEYS[a].every((c, i) => c === keys[a][i]);
    return action ? same(action) : KEY_ACTIONS.every((a) => same(a.id));
  },
  // キーの見せる名前
  label(code) {
    if (!code) return '';
    if (!keys) load();
    if (labels[code]) return labels[code]; // 記号のキー：割り当てたときに押した字（配列によって刻印が違うため、表より先）
    if (NAMES[code]) return NAMES[code];
    let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
    m = /^Digit(\d)$/.exec(code); if (m) return m[1];
    m = /^Numpad(\d)$/.exec(code); if (m) return `テンキー${m[1]}`;
    return code;
  },
  // 動作の、案内に出すキーの名前（いちばん前の枠。1つも無ければ「なし」）
  first(action) { const c = this.get(action).find((x) => x); return c ? this.label(c) : 'なし'; },
};
