// ゲームパッドのボタンの割り当て。2026-12-23 追加。作りは src/keys.js（キーの割り当て）と同じ。
// 動作ごとに、ボタンを PAD_SLOTS 個まで持てる。ブラウザに覚えさせる（記録の引っこしには入れない。端末ごとのものなので）。
// ボタンは Gamepad.buttons の番号で覚える。名前は「標準の並び」（Xbox の刻印）で出す。並びの違うパッドでは、押して割り当て直せばよい。
//
// 決まり：
// - 移動は変えられない（十字キー＝12〜15番と、左スティック）。
// - 同じ場面で使う動作どうしは、同じボタンを持てない（あとから割り当てた方が勝ち、前の動作からは外れる）。
//   遊びの動作（ジャンプ…ポーズ）と、メニューの動作（決定・戻る）は、場面が別なので同じボタンを持てる。
// - 「決定」のボタンは、1つは残す（パッドだけで遊んでいる人が、メニューを動かせなくならないように）。

const STORE = 'zannenin-action-pad';
export const PAD_SLOTS = 2;

export const PAD_ACTIONS = [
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
const GROUP = Object.fromEntries(PAD_ACTIONS.map((a) => [a.id, a.group]));

// はじめの割り当て（2026-12-22 までの、変えられなかったころの並びと同じ）
export const DEFAULT_PAD = {
  jump: [0, null], attack: [2, null], shot: [1, null], dash: [5, 7], special: [3, null], ultimate: [4, 6], pause: [9, null],
  ok: [0, null], cancel: [1, null],
};
// 移動に固定のボタン（十字キー）
export const PAD_MOVE = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const PAD_MAX = 32;
export const padBindable = (i) => Number.isInteger(i) && i >= 0 && i < PAD_MAX && !(i in PAD_MOVE);

const NAMES = ['A（下）', 'B（右）', 'X（左）', 'Y（上）', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '十字 上', '十字 下', '十字 左', '十字 右', 'Home'];

const clone = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.slice()]));
let pad = null, rev = 0; // rev：割り当てが変わるたびに増える（入力の側が、逆引きの表を作り直す合図）
// 同じ場面で使う動作か（同じボタンを持てない組み合わせ）
const clash = (a, b) => a !== b && GROUP[a] === GROUP[b];

function load() {
  pad = clone(DEFAULT_PAD);
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { raw = null; }
  if (!raw || typeof raw !== 'object' || !raw.pad || typeof raw.pad !== 'object') return;
  for (const a of PAD_ACTIONS) {
    const v = raw.pad[a.id];
    if (!Array.isArray(v)) continue;
    pad[a.id] = Array.from({ length: PAD_SLOTS }, (_, i) => (padBindable(v[i]) ? v[i] : null));
  }
  // 保存されていた割り当てに、同じ場面で同じボタンが2つあったら、後ろの方を空ける（手で書きかえた記録などへの備え）
  const seen = [];
  for (const a of PAD_ACTIONS) {
    pad[a.id].forEach((b, i) => {
      if (b == null) return;
      if (seen.some((s) => s.btn === b && (s.id === a.id || clash(s.id, a.id)))) pad[a.id][i] = null;
      else seen.push({ btn: b, id: a.id });
    });
  }
  // 「決定」が空なら、はじめのボタンへ戻す
  if (pad.ok.every((b) => b == null)) {
    pad.ok = DEFAULT_PAD.ok.slice();
    for (let i = 0; i < PAD_SLOTS; i += 1) if (pad.cancel[i] != null && pad.ok.includes(pad.cancel[i])) pad.cancel[i] = null;
  }
}
function store() {
  rev += 1;
  try {
    if (padOpt.isDefault()) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ v: 1, pad }));
  } catch { /* 保存できなくても、この回は動かす */ }
}

export const padOpt = {
  get rev() { if (!pad) load(); return rev; },
  // 動作に割り当ててあるボタン（空きは null）
  get(action) { if (!pad) load(); return pad[action] || []; },
  // 割り当てる。ほかの動作（同じ場面のもの）が同じボタンを持っていたら、そこから外す。
  // 返す値：{ done, freed }。done が false のときは、何も変えていない（「決定」のボタンが無くなる割り当て）。freed は、外した動作の名前。
  set(action, slot, btn) {
    if (!pad) load();
    if (!pad[action] || slot < 0 || slot >= PAD_SLOTS || !padBindable(btn)) return { done: false, freed: [] };
    const next = clone(pad), freed = [];
    for (const a of PAD_ACTIONS) {
      const list = next[a.id];
      for (let i = 0; i < PAD_SLOTS; i += 1) {
        if (list[i] !== btn || (a.id === action && i === slot)) continue;
        if (a.id === action || clash(a.id, action)) { list[i] = null; if (a.id !== action) freed.push(a.name); }
      }
    }
    next[action][slot] = btn;
    if (next.ok.every((b) => b == null)) return { done: false, freed: [] };
    pad = next;
    store();
    return { done: true, freed };
  },
  // 枠を空にする。「決定」の最後の1つは空にできない（false を返す）。
  clear(action, slot) {
    if (!pad) load();
    if (!pad[action] || pad[action][slot] == null) return true;
    if (action === 'ok' && pad.ok.filter((b) => b != null).length <= 1) return false;
    pad[action][slot] = null; store();
    return true;
  },
  reset() { pad = clone(DEFAULT_PAD); store(); },
  isDefault(action) {
    if (!pad) load();
    const same = (a) => DEFAULT_PAD[a].every((b, i) => b === pad[a][i]);
    return action ? same(action) : PAD_ACTIONS.every((a) => same(a.id));
  },
  // ボタンの見せる名前
  label(btn) { return btn == null ? '' : (NAMES[btn] || `ボタン${btn}`); },
};
