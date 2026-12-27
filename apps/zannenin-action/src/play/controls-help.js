import { W } from '../level.js';
import { assets } from '../assets.js';
import { BODY } from '../fonts.js';
import { currentChar } from '../characters.js';
import { mouseOpt, touchOpt } from '../input.js';
import { keyOpt } from '../keys.js';
import { uiIdle } from '../idle.js';
import { K, pair, MK } from '../ctltext.js';

// 操作説明（PC のポーズ画面で使う。タッチ操作では呼ばない）。キーは「キーの形」で見せる。(x, y) は1行目の左端・行の中央。
// タッチ端末では、キーの代わりに画面のボタンの字（丸い形）で見せる。
export const TOUCH_UI = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
// 案内に出すキーの名前（K・pair・MOUSE_DEF・MK）は、src/ctltext.js（チュートリアルの手引きと共通）。
const SIGN_ACT = { Shift: 'dash', Z: 'jump', X: 'attack', C: 'shot', V: 'special', B: 'ultimate' };
// 物語ステージの立て札に書いたキー名を、画面のボタンの字に読み替える（自作ステージの文は変えない）。
// ボタンを減らした配置（4つ・3つ）では、弾・奥義の出し方が違う。3つでは、ダッシュの出し方も違う。
export function touchSignText(s) {
  const c = touchOpt.compact, f = touchOpt.few, pad = touchOpt.move === 'dpad' ? '十字キー' : 'スティック';
  const T = { Shift: c ? '同じ向きへ2回' : '「避」', Z: '「跳」', X: '「攻」', C: f ? '「攻」長押し' : '「弾」', V: f ? '「技」' : '「必」', B: f ? '「技」長押し' : '「超」' };
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => T[m]).replace(/←→/g, pad).replace(/↑/g, `${pad}上`).replace(/↓/g, `${pad}下`);
}
// キーボード：割り当てを変えてあれば、立て札のキー名を、割り当てたキーに読み替える。
export function keySignText(s) {
  if (keyOpt.isDefault()) return s;
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => K(SIGN_ACT[m])).replace(/←→/g, pair(K('left'), K('right'))).replace(/↑/g, K('up')).replace(/↓/g, K('down'));
}
// マウス操作のとき：キー名を、マウスのボタンと WASD まわりのキーに読み替える。
export function mouseSignText(s) {
  const M = { Shift: MK('dash'), Z: MK('jump'), X: '左クリック', C: '右クリック', V: MK('special'), B: MK('ultimate') };
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => M[m]).replace(/←→/g, `${MK('left')} ${MK('right')}`).replace(/↑/g, MK('up')).replace(/↓/g, MK('down'));
}
// opt（題名の画面が、横持ちのスマホで渡す）：{ left, right }＝使ってよい左右の端。入らなければ、その間に収まるまで縮める。
export function drawControls(g, x, y, opt) {
  // しばらく操作が無いと、案内は消える（スクリーンショット用。src/idle.js）
  if (uiIdle.alpha <= 0) return;
  g.save();
  g.globalAlpha *= uiIdle.alpha;
  const MOUSE_UI = mouseOpt.on;
  const padName = touchOpt.move === 'dpad' ? '十字キー' : 'スティック';
  const items = TOUCH_UI
    ? (touchOpt.few
      ? [['移動', [padName]], ['しゃがみ', ['真下']], ['ジャンプ', ['跳']], ['攻撃', ['攻']], ['弾', ['攻 長押し']], ['ダッシュ', [touchOpt.compact ? '同じ向きへ2回' : '避']], ['必殺', ['技']], ['奥義', ['技 長押し']], ['ポーズ', ['Ⅱ']]]
      : [['移動', [padName]], ['しゃがみ', ['真下']], ['ジャンプ', ['跳']], ['攻撃', ['攻']], ['弾', ['弾']], ['ダッシュ', ['避']], ['必殺', ['必']], ['奥義', ['超']], ['ポーズ', ['Ⅱ']]])
    : MOUSE_UI ? [['移動', [MK('left'), MK('right')]], ['しゃがみ', [MK('down')]], ['ジャンプ', [MK('jump')]], ['攻撃', ['左クリック']], ['弾', ['右クリック']], ['ダッシュ', [MK('dash')]], ['必殺', [MK('special')]], ['奥義', [MK('ultimate')]], ['ポーズ', [MK('pause')]], ['戻る', ['右クリック']]]
    : [['移動', [K('left'), K('right')]], ['しゃがみ', [K('down')]], ['ジャンプ', [K('jump')]], ['攻撃', [K('attack')]], ['弾', [K('shot')]], ['ダッシュ', [K('dash')]], ['必殺', [K('special')]], ['奥義', [K('ultimate')]], ['ポーズ', [K('pause')]], ['決定', [K('ok')]], ['戻る', [K('cancel')]]];
  // 1行目の幅を先に測り、右へはみ出すときは左へ寄せる。それでも入らなければ（長い名前のキーを割り当てたとき）、全体を縮める。
  let total = -16;
  for (const [label, keys] of items) {
    g.font = `700 16px ${BODY}`; total += g.measureText(label).width + 8;
    g.font = `900 14px ${BODY}`; for (const k of keys) total += Math.max(28, g.measureText(k).width + 16) + 4;
    total += 16;
  }
  const left = opt ? opt.left : 20, right = opt ? opt.right : W - 20;
  const fit = Math.min(1, Math.max(0.4, (right - left) / total));
  x = Math.max(left, Math.min(x, right - total * fit));
  const tipW = opt ? Math.max(40, (right - x) / fit) : undefined; // 下の2行の文が入る幅（縮めたあとの座標で）
  if (fit < 1) { g.translate(x, y); g.scale(fit, fit); g.translate(-x, -y); }
  let cx = x;
  g.textBaseline = 'middle';
  for (const [label, keys] of items) {
    g.font = `700 16px ${BODY}`; g.textAlign = 'left'; g.fillStyle = '#fff3c4';
    g.fillText(label, cx, y + 1); cx += g.measureText(label).width + 8;
    for (const k of keys) {
      g.font = `900 14px ${BODY}`;
      const kw = Math.max(28, g.measureText(k).width + 16);
      g.fillStyle = '#241d14'; g.beginPath(); g.roundRect(cx, y - 14, kw, 28, TOUCH_UI ? 14 : 6); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
      if (!TOUCH_UI) { g.fillStyle = 'rgba(212,167,44,0.35)'; g.fillRect(cx + 3, y + 10, kw - 6, 2); }
      g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(k, cx + kw / 2, y);
      cx += kw + 4;
    }
    cx += 16;
  }
  g.font = `700 14px ${BODY}`; g.textAlign = 'left'; g.fillStyle = 'rgba(255,243,196,0.72)';
  // 1行目：最初から出せる動作。2行目：布教所で覚える技。
  const A = K('attack'), U = K('up'), D = K('down'), LR = pair(K('left'), K('right')), SP = K('special');
  const mU = MK('up'), mD = MK('down'), mLR = `${MK('left')} ${MK('right')}`, mSP = MK('special');
  g.fillText(TOUCH_UI
    ? (touchOpt.few
      ? '攻 連打で連撃、押しつづけると弾　／　ななめ上＋攻 突き上げ　／　空中でななめ下＋攻 飛び蹴り　／　技は、ゲージが満タンのとき押しつづけると奥義'
      : '攻 連打で連撃　／　ななめ上＋攻 突き上げ　／　空中でななめ下＋攻 飛び蹴り　／　弾は上下・ななめにも撃てる、しゃがむと低く出る')
    : MOUSE_UI ? (mouseOpt.aim
      ? `攻撃と弾はカーソルの側へ出る。押しっぱなしで連撃・連射　／　弾はカーソルの向きへ飛ぶ　／　${mU}＋${mLR}＋左クリック 突き上げ　／　空中で ${mD}＋${mLR}＋左クリック 飛び蹴り`
      : `攻撃と弾は、向いている側へ出る（向きは移動のキー）。押しっぱなしで連撃・連射　／　${mU}＋${mLR}＋左クリック 突き上げ　／　空中で ${mD}＋${mLR}＋左クリック 飛び蹴り`)
    : `${A} 連打で連撃　／　${U}＋${LR}＋${A} 突き上げ　／　空中で ${D}＋${LR}＋${A} 飛び蹴り　／　${K('shot')} の弾は ${pair(U, D)} でその向きへ、しゃがむと低く出る　／　ゲームパッドでも遊べる`, x, y + 34, tipW);
  // 技の呼び名はキャラごと（呼び名を持たないキャラは、共通の言い方）
  const C = currentChar(assets);
  const nm = (id, base) => (C.skillNames && C.skillNames[id]) || base;
  const up = nm('launcher', '打ち上げ'), dn = nm('dive', '急降下'), pl = C.cutin.pillar.title, te = C.cutin.tea.title;
  const tSp = touchOpt.few ? '技' : '必';
  g.fillText(TOUCH_UI
    ? `覚えた技：真上＋攻 ${up}・空中で真下＋攻 ${dn}・上＋${tSp} ${pl}・下＋${tSp} ${te}`
    : MOUSE_UI ? `覚えた技：${mU}＋左クリック ${up}・空中で ${mD}＋左クリック ${dn}（${mLR} は入れない）・${mU}＋${mSP} ${pl}・${mD}＋${mSP} ${te}　／　必殺は中クリックでも出せる`
    : `覚えた技：${U}＋${A} ${up}・空中で ${D}＋${A} ${dn}（左右は入れない）・${U}＋${SP} ${pl}・${D}＋${SP} ${te}`, x, y + 56, tipW);
  g.restore();
}
