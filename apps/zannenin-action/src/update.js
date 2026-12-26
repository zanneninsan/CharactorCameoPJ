// 更新のお知らせ。公開先に新しい版が出ていたら、題名とホームの画面にボタンを出す。押すと、新しい版へ読み直す。
//
// 仕組み（README「更新のお知らせ」）：
//   公開用に組むとき（tools/make-site.mjs）に、公開物の中身から決まる目印（build）を作り、
//   index.html と version.json に入れる。動いているページの目印と、公開先の version.json の目印が違えば「新しい版がある」。
//   開いた直後の確認と読み直しは、index.html の頭の小さなスクリプトがする（window.__za。モジュールが読めないときにも動くように）。
//   ここは、開いたまま遊んでいる間の確認と、ボタン。プレイ中・エディタには割りこまない（題名とホームでだけ出す）。
//   手元（公開用に組んでいないもの）では目印が空なので、何もしない。
import { VERSION } from './version.js';

const Z = (typeof window !== 'undefined' && window.__za) || null;
const MIN_GAP = 3 * 60 * 1000;  // 確かめる間隔の下限
const EVERY = 15 * 60 * 1000;   // 開きっぱなしのときに確かめる間隔

// 開いた直後の確認を待つ（長くても ms ミリ秒）。古ければ、この間に読み直しが始まる。
export async function bootCheck(ms = 1500) {
  if (Z && Z.boot) await Promise.race([Z.boot, new Promise((r) => setTimeout(r, ms))]);
}

// 読みこみが済んで、ゲームが始まる。これ以降は、だまって読み直さない（ボタンで知らせる）。
export function gameStarted() { if (Z) Z.ready = true; }

export function initUpdate(app) {
  const off = { sync() {}, check() {} };
  if (!Z || !Z.build) return off;
  let last = Date.now(), busy = false, el = null, msg = null, go = null, note = '';

  const ask = async () => { try { return await Z.fetch(); } catch { return null; } };

  function build() {
    el = document.createElement('button');
    el.type = 'button'; el.className = 'za-update'; el.tabIndex = -1; // キーボードの決定キーで押されないように、フォーカスは受けない
    msg = document.createElement('span'); msg.className = 'za-update-msg';
    go = document.createElement('span'); go.className = 'za-update-go';
    el.append(msg, go);
    el.addEventListener('click', async () => {
      if (el.disabled) return;
      el.disabled = true; note = ''; go.textContent = '確認中…';
      const j = await ask(); // 通信できないまま読み直すと、ページが開けなくなるので先に確かめる
      if (!j) { el.disabled = false; note = 'いまは通信できません'; sync(); return; }
      if (j.build === Z.build) { Z.latest = null; el.disabled = false; sync(); return; } // 取り下げられていた
      Z.latest = j; go.textContent = '更新中…';
      Z.apply(j);
    });
    app.ui.append(el);
  }

  // いまの画面に合わせて、出す・かくす
  function sync() {
    const show = !!Z.latest && (app.sceneName === 'title' || (app.sceneName === 'home' && !app.scene.busy));
    if (show && !el) build();
    if (!el) return;
    el.hidden = !show;
    el.classList.toggle('home', app.sceneName === 'home'); // ホームでは、キャラの足もとへ（css/game.css）
    if (!show || el.disabled) return;
    const v = typeof Z.latest.v === 'string' && /^\d+\.\d+\.\d+$/.test(Z.latest.v) && Z.latest.v !== VERSION ? `（${Z.latest.v}）` : '';
    msg.textContent = note || (Z.stuck ? `新しい版${v}が まだ届きません` : `新しい版${v}があります`);
    go.textContent = Z.stuck ? 'もう一度' : '更新する';
  }

  async function check(force = false) {
    if (busy || Z.latest || document.visibilityState === 'hidden') return;
    if (!force && Date.now() - last < MIN_GAP) return;
    busy = true; last = Date.now();
    const j = await ask();
    if (j && j.build !== Z.build) Z.latest = j;
    busy = false; sync();
  }

  window.addEventListener('za-update', sync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(true); }); // 「戻る」で前の状態のまま出てきたとき
  window.addEventListener('online', () => check());
  setInterval(() => check(), EVERY);
  return { sync, check };
}
