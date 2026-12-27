// ブラウザの入力の窓（window.prompt）を開く、ただ1つの入口。
//
// ゲームの画面では、ブラウザのダイアログ（confirm / alert / prompt）を直接呼ばない（README「ブラウザのダイアログを使わない」）。
//   ・ダイアログが出ると、ブラウザが全画面を解く
//   ・指やマウスのボタンを押している途中（押した次のコマ）に開くと、「離した」がページへ届かない。
//     スマホでは、そのあとのタッチがおかしくなる（2026-12-23 の報告：布教所の「記録を消す」で全画面が解け、
//     そのあと画面のどこを触っても同じ確認が出つづけた）
// はい／いいえの確認は、ゲームの中のメニューで作る（布教所の「記録を消す」が手本）。
// 文字を入れてもらう所（共有コード・プレイヤー名）だけは、ブラウザの窓が要るので、この askText を通す：
// 指とマウスのボタンがすべて離れてから開く。全画面が解けるのは避けられない。

const down = new Set();     // 押されているポインター（指・マウス）
let waiting = [];           // 離れるのを待っている呼び出し
const WAIT_MAX = 3000;      // 「離した」が届かないまま待ちつづけないための上限（ミリ秒）
const SETTLE = 60;          // 離したあと、同じタッチの残りの合図（mouseup・click など）が済むのを待つ（ミリ秒）

function flush() { const q = waiting; waiting = []; for (const f of q) f(); }

if (typeof window !== 'undefined' && window.addEventListener) {
  const cap = { capture: true, passive: true };
  window.addEventListener('pointerdown', (e) => { down.add(e.pointerId); }, cap);
  const up = (e) => { down.delete(e.pointerId); if (!down.size) flush(); };
  window.addEventListener('pointerup', up, cap);
  window.addEventListener('pointercancel', up, cap);
  window.addEventListener('blur', () => { down.clear(); flush(); });
}

// 指とマウスのボタンがすべて離れるまで待つ
export function whenReleased() {
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (done) return; done = true; setTimeout(resolve, SETTLE); };
    if (!down.size) { go(); return; }
    waiting.push(go);
    setTimeout(() => { if (!done) { down.clear(); go(); } }, WAIT_MAX);
  });
}

let open = false;
// 文字を入れてもらう。入れた文字（やめたら null）を返す。
// still：開く直前に確かめる条件（待っている間に画面が変わっていたら、開かずに null を返す）。
// 開いている間・待っている間に、もう一度呼ばれたら null を返す（窓を重ねない）。
// 閉じたあと、押したままになったキー・ボタンを忘れさせる（blur と同じ扱い。input.js が受ける）。
export async function askText(text, value = '', still = null) {
  if (open) return null;
  open = true;
  try {
    await whenReleased();
    if (still && !still()) return null;
    let r = null;
    try { r = window.prompt(text, value); } catch { r = null; }
    window.dispatchEvent(new Event('blur'));
    return r;
  } finally { open = false; }
}
