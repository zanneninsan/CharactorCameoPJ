// スマホのブラウザの「画面の拡大」への備え（README「画面の拡大を防ぐ・戻す」）。2026-12-27 追加、0.25.2。
// ゲームの上は touch-action: none（css/game.css）なので、いちど拡大されると、縮めるしぐさも効かず、遊ぶ人には戻せない。
//   1. 起きないようにする：iOS の Safari は、viewport の maximum-scale・user-scalable を見ない。CSS で止めきれなかったぶんを、しぐさの出来事でも止める
//   2. それでも拡大されたら：(a) viewport の指定を書き直して、1倍へ戻させる　(b) 戻らなければ、見えている範囲へ、画面ぜんぶを縮めて合わせる
// タッチ端末だけ。PC は、拡大も縮小も自分でできるので、触らない。文字を打っている間も、触らない（終わってから合わせる）。
const WAIT = 150;   // 指を離して、拡大の動きが落ち着くまで待つ時間（ミリ秒）
const NUDGE = 250;  // (a) が効いたかを見るまでの時間
const NEAR = 0.01;  // これより小さい拡大は、1倍とみなす

const now = { s: 1, x: 0, y: 0 }; // いま (b) で合わせている、拡大の倍率と、見えている範囲の左上

const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
const zoomed = () => (window.visualViewport?.scale || 1) > 1 + NEAR;

// 画面の大きさ（拡大していないときの px）。拡大されている間の innerWidth は、見えている範囲の大きさになるブラウザがある
export function viewSize() {
  const el = document.documentElement;
  return zoomed() && el.clientWidth ? { vw: el.clientWidth, vh: el.clientHeight } : { vw: window.innerWidth, vh: window.innerHeight };
}
// 部品の置き場所を、(b) で縮める前の px で返す。測った値を、そのまま left・top などに書く所で使う
export function rectOf(el) {
  const r = el.getBoundingClientRect();
  if (now.s === 1) return r;
  const X = (v) => (v - now.x) * now.s, Y = (v) => (v - now.y) * now.s;
  return { left: X(r.left), right: X(r.right), top: Y(r.top), bottom: Y(r.bottom), width: r.width * now.s, height: r.height * now.s };
}

export function initZoom() {
  if (!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) return;
  // 1. しぐさを止める。gesture〜 は Safari だけにある出来事。touchmove は、指が2本以上のときだけ（1本は、一覧の送りに要る）。押す・離すには触らない
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });

  // 2. 拡大されたら戻す
  const vv = window.visualViewport, meta = document.querySelector('meta[name="viewport"]');
  if (!vv) return;
  const body = document.body, base = meta ? meta.content : '';
  let timer = 0, nudged = false;
  const place = (s, x, y) => {
    if (now.s === s && now.x === x && now.y === y) return;
    Object.assign(now, { s, x, y });
    // body に付けると、中の position: fixed の部品も、まとめて縮む
    body.style.transformOrigin = s === 1 ? '' : '0 0';
    body.style.transform = s === 1 ? '' : `translate(${x}px, ${y}px) scale(${1 / s})`;
    window.dispatchEvent(new Event('resize')); // 置き場所を測り直す
  };
  const settle = () => {
    timer = 0;
    if (!zoomed()) { nudged = false; place(1, 0, 0); return; }
    if (typing()) return;
    if (!nudged && meta) {
      // (a) 倍率の上限を書き直すと、Safari は、いまの倍率を上限（1）へ収め直す
      nudged = true;
      meta.content = base.replace(/maximum-scale=[\d.]+/, 'maximum-scale=1.001');
      requestAnimationFrame(() => { meta.content = base; });
      later(NUDGE);
      return;
    }
    place(vv.scale, vv.offsetLeft, vv.offsetTop);
  };
  const later = (ms = WAIT) => { clearTimeout(timer); timer = setTimeout(settle, ms); };
  vv.addEventListener('resize', () => later());
  vv.addEventListener('scroll', () => { if (zoomed() || now.s !== 1) later(); });
  document.addEventListener('focusout', () => later());
  later(); // 読み込みの間に拡大されていた・前の拡大のまま開いた
}
