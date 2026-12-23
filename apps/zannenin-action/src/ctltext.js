// 操作の案内に出す、キーやボタンの名前。いまの割り当てと、選んである操作の形（キーボード・マウス・タッチ）から作る。
// 立て札・ポーズ画面の案内（play.js）と、チュートリアル（tutorial.js）が使う。
import { keyOpt } from './keys.js';

// 案内に出すキーの名前（今の割り当ての、いちばん前の枠。src/keys.js）
export const K = (a) => keyOpt.first(a);
// 2つの向きを並べる（矢印どうしなら詰めて「←→」、それ以外は空けて「A D」）
export const pair = (a, b) => (/^[←→↑↓]$/.test(a) && /^[←→↑↓]$/.test(b) ? a + b : `${a} ${b}`);
// マウス操作のとき：はじめの割り当てのままなら、WASD まわり（左手）のキーを案内する。変えてあれば、割り当てたキー。
export const MOUSE_DEF = { left: 'A', right: 'D', up: 'W', down: 'S', jump: 'Space', dash: 'Shift', special: 'E', ultimate: 'Q', pause: 'Esc' };
export const MK = (a) => (keyOpt.isDefault(a) && MOUSE_DEF[a] ? MOUSE_DEF[a] : K(a));
