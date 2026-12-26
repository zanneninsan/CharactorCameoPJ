// ホームの「お知らせ」の印：更新履歴を、いまの版まで見たか。2026-12-26 追加。
// 見た版は、端末ごとに持つ（記録の引っこしでは動かさない。チュートリアルの目印＝src/tutorial-flag.js と同じ考え方）。
// 更新履歴の画面（src/historyscene.js）を開いたら、見たことにする。はじめて遊ぶ人には、印を出さない（いまの版が、その人の1つめなので）。
import { VERSION } from './version.js';
import { tutorialFlag } from './tutorial-flag.js';

const KEY = 'zanact.news.v1';
let mem = ''; // 保存できないブラウザでも、その回のうちは覚えている
const read = () => { try { return localStorage.getItem(KEY) || mem; } catch { return mem; } };

export const news = {
  get unread() {
    const v = read();
    return v ? v !== VERSION : tutorialFlag.done;
  },
  // ホームに来たとき：操作のおけいこがまだの人（はじめての人）は、いまの版を見たことにする（おけいこのあとに、印が出ないように）
  greet() { if (!tutorialFlag.done) this.see(); },
  see() { mem = VERSION; try { localStorage.setItem(KEY, VERSION); } catch { /* 覚えているだけ */ } },
};
