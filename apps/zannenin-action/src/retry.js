// 読めなかったファイルを、間をあけて数回やり直す（README「読み込みの失敗」）。絵・JSON・音の読み込みが使う。
// やり直しは、毎回ちがう目印（r=…）を付けたアドレスで読む（ブラウザや配信の途中に残った「失敗」を、もう一度受け取らないように）。
import { trouble } from './trouble.js';
export const WAITS = [500, 1500, 4000]; // やり直すまでに空けるミリ秒。数が、やり直す回数
export const QUICK = [400, 1200];       // 題名の前に読む物・音（待たせすぎないように、早めにあきらめる）
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let mark = Date.now(); // 開くたびに変わる数から（1から始めると、前に開いたときの失敗の控えに、また当たる）

// once(url)：1回読んで、読めた物を返す（読めなければ、空を返すか投げる）。全部だめなら null
export async function retry(once, url, waits = WAITS) {
  for (let i = 0; ; i += 1) {
    let got = null;
    try { got = await once(i ? `${url}${url.includes('?') ? '&' : '?'}r=${mark += 1}` : url); } catch { /* 通信の失敗・こわれた中身：やり直す */ }
    if (got) return got;
    if (i >= waits.length) { trouble.note('ファイル', `読めない ${url.split('?')[0]}`); return null; }
    await sleep(waits[i] * (0.8 + Math.random() * 0.4)); // 混み合っているときに、いっせいに読み直さないように、少しずらす
  }
}
export const fetchJson = (url, waits, opt) => retry(async (u) => { const r = await fetch(u, opt); return r.ok ? r.json() : null; }, url, waits);
