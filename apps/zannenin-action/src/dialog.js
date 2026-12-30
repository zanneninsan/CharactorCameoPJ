// 文字を入れてもらう札（ゲームの中の入力欄）と、指が離れるのを待つ仕組み。
//
// ゲームの画面では、ブラウザのダイアログ（confirm / alert / prompt）を使わない（README「ブラウザのダイアログを使わない」）。
//   ・ダイアログが出ると、ブラウザが全画面を解く
//   ・指やマウスのボタンを押している途中（押した次のコマ）に開くと、「離した」がページへ届かない。
//     スマホでは、そのあとのタッチがおかしくなる（2026-12-23 の報告：布教所の「記録を消す」で全画面が解け、
//     そのあと画面のどこを触っても同じ確認が出つづけた）
// はい／いいえの確認は、ゲームの中のメニューで作る（布教所の「記録を消す」が手本）。
// 文字を打ってもらう所（プレイヤー名・共有コード）は、下の askText を通す（2026-12-27、0.25.4。前はブラウザの prompt だった）。
// 日本語の変換が要るので、入力欄は本物の HTML。見た目は css/game.css の #ask。
import { input } from './input.js';
import { viewSize } from './zoom.js';

const down = new Set();     // 押されているポインター（指・マウス）
const keys = new Set();     // 押されているキー
let card = null;            // いま出ている札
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
  window.addEventListener('blur', () => { down.clear(); keys.clear(); flush(); });
  // キーは、札が出ている間、ここで受けきる（ゲームの側の受け口へ渡さない）
  window.addEventListener('keydown', (e) => { keys.add(e.code); if (card) card.key(e); }, true);
  window.addEventListener('keyup', (e) => { keys.delete(e.code); if (card) card.stale.delete(e.code); }, true);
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
// 札が出ているか（main.js が、操作UIの自動かくしを止めるのに使う）
export const asking = () => !!card;
// 値を返さずに閉じる（やめたのと同じ）。画面が変わるときに、main.js の app.go が呼ぶ
export const dismissAsk = () => { if (card) card.finish(null); };
export const askCard = () => card; // 動作確認用
export const heldKeys = () => keys; // いま押しているキー（エラーの知らせ trouble-card.js も、しまうときに使う）

// 文字を入れてもらう。入れた文字（やめたら null）を返す。
//   title 見出し／value はじめの文字／notes 注意の文（1つ1行）／hint 空のときの扱いなど、うすい字の1行
//   max 文字数の上限（表示だけ。0 なら数えない）／count 数え方
//   check(文字) だめなら、わけの1行を返す：閉じずに、赤い字で出して直してもらう。よければ ''
//   still 開く直前に確かめる条件（待っている間に画面が変わっていたら、開かずに null を返す）
// 開いている間・待っている間に、もう一度呼ばれたら null を返す（札を重ねない）。
export async function askText(title, { value = '', notes = [], hint = '', max = 0, count = (t) => [...t].length, check = null, still = null } = {}) {
  if (open) return null;
  open = true;
  try {
    await whenReleased();
    if (still && !still()) return null;
    return await new Promise((resolve) => { card = makeCard({ title, value, notes, hint, max, count, check }, resolve); });
  } finally { open = false; }
}

function el(tag, cls, text = '') { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

function makeCard(o, resolve) {
  const root = el('div'), view = el('div', 'ask-view'), form = el('form', 'ask-card'), field = el('input', 'ask-field');
  const head = el('div', 'ask-head'), title = el('h2', '', o.title), num = el('span', 'ask-num'), err = el('p', 'ask-err'), text = el('div', 'ask-notes');
  const no = el('button', 'ask-no', 'やめる'), ok = el('button', 'ask-ok', '決定');
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches), vv = window.visualViewport;
  root.id = 'ask'; title.id = 'ask-title'; err.id = 'ask-err';
  for (const [k, v] of Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ask-title' })) form.setAttribute(k, v);
  err.setAttribute('role', 'alert');
  for (const [k, v] of Object.entries({ type: 'text', name: 'ask', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-labelledby': 'ask-title', 'aria-describedby': 'ask-err' })) field.setAttribute(k, v);
  no.type = 'button'; ok.type = 'submit'; form.noValidate = true;
  field.value = o.value;
  for (const n of o.notes) text.appendChild(el('p', '', n));
  if (o.hint) text.appendChild(el('p', 'ask-hint', o.hint));
  head.appendChild(title); head.appendChild(num);
  for (const e of [head, text, field, err, no, ok]) form.appendChild(e);
  view.appendChild(form); root.appendChild(view);

  let mixing = false, done = false; // mixing：日本語の変換の途中
  const say = (t) => { err.textContent = t; field.setAttribute('aria-invalid', t ? 'true' : 'false'); };
  const tally = () => { if (!o.max || mixing) return; const n = o.count(field.value); num.textContent = `${n}/${o.max}`; num.classList.toggle('over', n > o.max); };
  // 見えている範囲（ソフトキーボードを除いた所）の上のほうへ置く
  const place = () => {
    const { vw, vh } = viewSize(), s = vv ? vv.scale || 1 : 1, big = s > 1.01, h = vv ? Math.min(vh, vv.height * (big ? s : 1)) : vh;
    view.style.top = `${vv && !big ? vv.offsetTop : 0}px`; view.style.height = `${h}px`;
    view.style.fontSize = `${16 * Math.max(1, Math.min(2.2, vw / 1280, vh / 720))}px`;
    view.style.paddingTop = coarse || h < 600 ? '' : `${Math.round(h * 0.2)}px`;
    root.classList.toggle('low', h < 420 && vw >= 480); // 背の低い画面：入力欄とボタンを1行に
  };
  const finish = (r) => {
    if (done) return;
    done = true; card = null;
    field.blur(); // 先に外す：ソフトキーボードがしまわれ、zoom.js が「打ち終わった」と分かる
    root.remove();
    window.removeEventListener('resize', place);
    if (vv) for (const ev of ['resize', 'scroll']) vv.removeEventListener(ev, place);
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0); // キーボードのために、ブラウザがページをずらしたぶん
    input.hold(false, keys);
    resolve(r);
  };
  const decide = () => {
    if (done) return;
    if (mixing) { field.blur(); mixing = false; tally(); } // ボタンで決めたとき：変換の途中の字は、そのまま決まりにする
    const bad = o.check ? o.check(field.value) : '';
    if (!bad) { finish(field.value); return; }
    say(bad); field.focus({ preventScroll: true });
  };
  const self = {
    root, field, form, ok, no, finish, decide,
    get error() { return err.textContent; }, get num() { return num.textContent; },
    stale: new Set(keys), // 開いたときに、もう押していたキー。離すまでは、文字にも決定にもしない
    key(e) {
      e.stopPropagation();
      if (mixing || e.isComposing || e.keyCode === 229) return; // 変換の途中の Enter・Esc は、変換の物
      if (e.repeat && (self.stale.has(e.code) || e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); return; }
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      else if (e.key === 'Enter' && document.activeElement !== no) { e.preventDefault(); decide(); }
      else if (e.key === 'Tab') { // 札の中だけを回る
        e.preventDefault();
        const list = [field, no, ok], i = list.indexOf(document.activeElement);
        list[(i + (e.shiftKey ? 2 + (i < 0) : 1)) % 3].focus({ preventScroll: true });
      }
    },
  };
  field.addEventListener('compositionstart', () => { mixing = true; });
  field.addEventListener('compositionend', () => { mixing = false; tally(); });
  field.addEventListener('input', () => { say(''); tally(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); decide(); }); // 「決定」と、ソフトキーボードの完了
  no.addEventListener('click', () => finish(null));
  // 入力欄のほかを押しても、入力欄から外れない（ソフトキーボードをしまわない）。札の外を押しても、閉じない
  root.addEventListener('mousedown', (e) => { if (e.target !== field) e.preventDefault(); });
  root.addEventListener('contextmenu', (e) => { if (e.target !== field) e.preventDefault(); });

  input.hold(true, keys);
  tally(); place();
  document.body.appendChild(root);
  window.addEventListener('resize', place);
  if (vv) for (const ev of ['resize', 'scroll']) vv.addEventListener(ev, place);
  field.focus({ preventScroll: true });
  if (coarse) field.setSelectionRange(o.value.length, o.value.length); else field.select();
  return self;
}
