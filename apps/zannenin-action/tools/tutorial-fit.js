// チュートリアルの札が、いまの画面の大きさで重ならずに収まるかを、全部の段で確かめる（ブラウザで読み込む。確かめ用）。
// 使い方：チュートリアルを開いた状態で  await import('/tools/tutorial-fit.js')  →  await tutFit()
// 返すもの：段ごとの { id, lv（0＝そのまま、1＝詰めた .tight、2＝補足を隠した .min）, bad（重なり・はみ出しの一覧。空なら合格） }
// 見ているもの（縦持ち・横持ち・PC 共通）：手引きの札と切り替えの札が重ならない／札の中のボタン（決定・スキップ）が画面の中にあり、
// 切り替えの札・タッチのボタンの下に隠れない／縦持ちは、手引きの札がスティックとボタンに重ならない。
const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const rect = (el) => el.getBoundingClientRect();
const shown = (el) => { const q = rect(el); return q.width > 0 && q.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };

export function fitNow() {
  const root = document.getElementById('tut'), bad = [];
  if (!root) return { lv: -1, bad: ['チュートリアルが開いていない'] };
  const card = root.querySelector('.tut-card'), sw = root.querySelector('.tut-switch');
  const touch = document.getElementById('touch');
  const c = rect(card), s = rect(sw), vw = window.innerWidth, vh = window.innerHeight;
  if (hit(c, s)) bad.push('手引きの札と切り替えの札が重なる');
  if (s.bottom > vh + 0.5 || s.top < 0 || s.left < 0 || s.right > vw + 0.5) bad.push('切り替えの札が画面の外');
  if (c.left < 0 || c.right > vw + 0.5 || c.bottom > vh + 0.5) bad.push('手引きの札が画面の外');
  const ctrls = touch && !touch.hidden
    ? [...touch.querySelectorAll('.btns button, .b-pause, .b-fs')].filter(shown).map((b) => ({ r: rect(b), n: b.className }))
    : [];
  const stick = touch && !touch.hidden ? touch.querySelector('.stick') : null;
  if (stick && shown(stick)) {
    const q = rect(stick), k = q.width * 0.12; // 見える土台は、箱より内側
    ctrls.push({ r: { left: q.left + k, right: q.right - k, top: q.top + k, bottom: q.bottom - k }, n: 'stick' });
  }
  for (const b of card.querySelectorAll('button')) {
    if (!shown(b)) continue;
    const q = rect(b), name = (b.textContent || '').trim().slice(0, 8);
    if (q.top < 0 || q.bottom > vh + 0.5 || q.left < 0 || q.right > vw + 0.5) bad.push(`「${name}」が画面の外`);
    if (hit(q, s)) bad.push(`「${name}」が切り替えの札の下`);
    for (const k of ctrls) if (hit(q, k.r)) bad.push(`「${name}」が ${k.n} と重なる`);
  }
  if (root.classList.contains('portrait')) {
    for (const k of ctrls) {
      if (/b-pause|b-fs/.test(k.n)) continue; // 題の行の右は、この2つのために空けてある
      if (hit(c, k.r)) bad.push(`手引きの札が ${k.n} と重なる`);
      if (hit(s, k.r)) bad.push(`切り替えの札が ${k.n} と重なる`);
    }
  }
  const lv = root.classList.contains('min') ? 2 : root.classList.contains('tight') ? 1 : 0;
  const over = Math.max(0, Math.round(rect(window.__app.canvas).bottom - c.top)); // 縦持ちで、札がゲーム画面へ はみ出した量
  return { lv, over: root.classList.contains('portrait') ? over : 0, bad };
}

const raf = () => new Promise((ok) => { let done = false; const f = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(f); setTimeout(f, 120); });

// 全部の段を順に開いて確かめる。schemes：確かめるボタンの数（タッチのとき）。終わったら、最初の段へ戻す。
window.tutFit = async function tutFit() {
  const tut = window.__app.scene.world.tutorial, out = [];
  const ids = ['pick', 'stand', 'move', 'jump', 'crouch', 'dash', 'attack', 'air', 'dup', 'akick', 'sweep', 'slide', 'shot', 'aim', 'stand2', 'special', 'ultimate', 'pause', 'free'];
  for (const id of ids) {
    tut.goto(id);
    await raf();
    tut.layout(); // 置き直しは次の描画の前に走る。隠れたタブでは描画が止まるので、ここで直に呼ぶ
    out.push({ id, ...fitNow() });
  }
  tut.goto('pick');
  await raf();
  tut.layout();
  return { size: `${window.innerWidth}x${window.innerHeight}`, cls: document.getElementById('tut').className, ng: out.filter((o) => o.bad.length), lv: out.map((o) => `${o.id}:${o.lv}${o.over ? `(+${o.over})` : ''}`).join(' ') };
};
window.tutFitNow = fitNow;
