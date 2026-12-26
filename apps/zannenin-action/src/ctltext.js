// 操作の案内に出す、キーやボタンの名前。いまの割り当てと、選んである操作の形（キーボード・マウス・タッチ）から作る。
// 立て札・ポーズ画面の案内（play.js）と、チュートリアル（tutorial.js）が使う。
import { keyOpt } from './keys.js';
import { padOpt } from './pad.js';
import { TOUCH_CAPABLE } from './input.js';

// 案内に出すキーの名前（今の割り当ての、いちばん前の枠。src/keys.js）
export const K = (a) => keyOpt.first(a);
// 2つの向きを並べる（矢印どうしなら詰めて「←→」、それ以外は空けて「A D」）
export const pair = (a, b) => (/^[←→↑↓]$/.test(a) && /^[←→↑↓]$/.test(b) ? a + b : `${a} ${b}`);
// マウス操作のとき：はじめの割り当てのままなら、WASD まわり（左手）のキーを案内する。変えてあれば、割り当てたキー。
export const MOUSE_DEF = { left: 'A', right: 'D', up: 'W', down: 'S', jump: 'Space', dash: 'Shift', special: 'E', ultimate: 'Q', pause: 'Esc' };
export const MK = (a) => (keyOpt.isDefault(a) && MOUSE_DEF[a] ? MOUSE_DEF[a] : K(a));
// メニューの画面のすみに出す、早道のボタンの名前。いちばん後に触った物（キーボードかパッド）に合わせる。
// タッチの端末では、キーかパッドを触るまで出さない（''）。割り当てが空のときも ''
let dev = '';
export function actHint(input, a) {
  if (input.padHeld && input.padHeld.length) dev = 'pad'; else if (input._keys && input._keys.size) dev = 'key';
  if (dev === 'pad') { const b = padOpt.get(a).find((x) => x != null); return b == null ? '' : padOpt.label(b).replace(/（.*$/, ''); }
  return dev === 'key' || !TOUCH_CAPABLE ? (keyOpt.get(a).some((x) => x) ? K(a) : '') : '';
}

// メニューの画面に出す、ボタンの名前。さいごに触った物（パッド・キーボード・画面）に合わせる：パッドならパッドのボタン、キーボードならキー、指なら ''（じかに押すので、名前は要らない）。
// 使う画面が、毎コマ watchDevice(app.input) を呼ぶ（tutorial.js の案内と同じ見分け方）。割り当てが無いときも ''
let device = TOUCH_CAPABLE ? 'touch' : 'key';
export function watchDevice(input) {
  if (input.padHeld.length) device = 'pad';
  else if (input._keys.size) device = 'key';
  else if (TOUCH_CAPABLE && (input._touch.size || input._stick.size)) device = 'touch';
}
export function menuButton(action) {
  if (device === 'touch') return '';
  if (device === 'pad') { const b = padOpt.get(action).find((x) => x != null); return b == null ? '' : padOpt.label(b); }
  const k = K(action); return k === 'なし' ? '' : k;
}
