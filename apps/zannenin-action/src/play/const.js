// 遊ぶ画面（play.js）と、そこから分けた部品（src/play/）の両方で使う数字。
// 部品は play.js を読まない（互いに読みこむ輪になる）ので、共通の数字はここに置く。1つのファイルだけで使う数字は、そのファイルに置く。
import { W, H, ZOOM, TILE } from '../level.js';

export const T = TILE;
// 世界は ZOOM 倍に拡大して映す。一度に見える範囲（世界の座標）は VW × VH。
export const Z = ZOOM, VW = W / Z, VH = H / Z;
export const ITEM_FRAME = { ramen: 0, drink: 1, tea: 2, tarako: 3, coin: 4, kiku: 5 };
// 墨の噴き出し口が噴く高さ（口の上から）
export const GEYSER_H = T * 3;
// スイッチの高さ（当たりの上端）。立ったまま撃った弾（足もとから124の高さ）が当たるよう、胸の高さまである。
export const SWITCH_H = 120;
// 話のはじめのひとこと（ボスが待つ話。prologue-lines.js の turns）：話が始まってから出すまでの秒（題の帯が消えるころ）と、出しておく秒
export const TURN_AT = 2.2, TURN_LEN = 4.4;
// 声の波（ライバルの必殺技）の高さ。ひと跳び（およそ160）で越えられる低さにしてある。
export const SONIC_H = 110;
// クリアのごほうびで金貨を吸い寄せる範囲と速さ（数字は仮）。margin：画面の外へ、画面の幅・高さの何割まで拾うか。
// wait：クリアしてから飛びはじめるまでの秒。v0・acc：飛ぶ速さ（世界の画素／秒）と、その増え方。画面の端からでも1秒ほどで届く。
export const CLEAR_SUCK = { margin: 0.25, wait: 0.3, v0: 520, acc: 2600 };
