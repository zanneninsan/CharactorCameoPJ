// チュートリアル（操作のおけいこ）を済ませたかの目印。2026-12-23 追加。
//
// 決まり：
// - 目印は端末ごと（ブラウザごと）に持つ。記録（save.js）とは別の置き場なので、クラウドの記録の受け取り・記録を消す、では動かない。
//   操作のしかたは端末で違う（PCのキー、スマホのボタン）ので、PCで済ませた人も、スマホで開けばスマホの操作でもう一度出る。
// - 目印が立つのは、最後までやったとき（clear）と、とばしたとき（skip）だけ。立てるのは、次の画面へ進む前。
// - いちど立った目印は、消えない（もう一度遊んでも、途中でやめても、そのまま）。消すのは、デバッグのメニューだけ（clear）。
// - 保存できないブラウザ（プライベートモードなど）でも、その回のうちは二度出さない（覚えておく）。
// - 目印が読めない・こわれているときは、「まだ」として扱う（もう一度出るだけで、遊べなくはならない）。
const KEY = 'zanact.tutorial.v1';

let mem = null; // 済みと分かったあとは、ここに覚える（{ how }）。「まだ」のうちは、毎回読み直す（別のタブで済ませたとき、こちらも済みになるように）

function read() {
  if (mem) return mem;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && raw.done === true) mem = { how: raw.how === 'skip' ? 'skip' : 'clear' };
  } catch { /* 読めない・こわれている：まだ、として扱う */ }
  return mem;
}

export const tutorialFlag = {
  // 済ませたか（最後までやった・とばした、のどちらでも）
  get done() { return !!read(); },
  // 済ませ方：'clear'（最後までやった）／'skip'（とばした）／''（まだ）
  get how() { const m = read(); return m ? m.how : ''; },
  // 済みにする。いちど clear になったら、あとから skip では書きかえない。
  mark(how = 'clear') {
    const cur = read();
    const next = { how: (cur && cur.how === 'clear') || how !== 'skip' ? 'clear' : 'skip' };
    mem = next;
    try { localStorage.setItem(KEY, JSON.stringify({ done: true, how: next.how })); } catch { /* 保存できなくても、この回のうちは覚えている */ }
  },
  // 「まだ」に戻す（デバッグのメニューから。src/debug-menu.js）
  clear() { mem = null; try { localStorage.removeItem(KEY); } catch { /* 置き場が使えなければ、覚えている分だけ忘れる */ } },
  // 確かめ用（tools/check-tutorial.mjs）：覚えている値を忘れて、置き場から読み直す
  _forget() { mem = null; },
};

// 済ませていない人が、ホームから先へ進もうとしたとき、先にチュートリアルへ回すか。
// 画面の切り替え（main.js の go）が、ここを1か所で通す（ホームからのどの入口でも、共有されたステージを開いたときでも、同じ）。
// 題名とホームの画面（設定もホームの中）と、キー・パッドの割り当ての画面は、そのまま通す（先に設定を直せるように）。
// 更新履歴・クレジット（設定から開く、読むだけの画面）と、アカウント（別の端末の続きから始める人が、先にログインできるように）、プロフィールとランキング（見るだけの画面）も通す。設定から開く画面を足したら、ここへ足す。
const OPEN = new Set(['title', 'home', 'keys', 'pad', 'history', 'credits', 'account', 'profile', 'rank']);
export function tutorialDue(sceneName, params) {
  if (tutorialFlag.done) return false;
  if (OPEN.has(sceneName)) return false;
  if (sceneName === 'play' && params && params.from === 'tutorial') return false; // チュートリアルそのもの
  return true;
}
