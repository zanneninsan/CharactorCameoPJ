// エラーの知らせの画面（README「遊んでいる途中のエラー」）。ブラウザのダイアログは使わない。文は仮。
// 場面の描く処理がこわれていても出せるように、キャンバスには描かず、いちばん手前に重ねる HTML にする（見た目は css/game.css の #trouble）。
// 出ている間、main.js は場面を進めも描きもしない。ここの step だけを毎コマ呼ぶ。
//   キー：ここで受けきる（割り当てた「決定」と矢印）。パッド：step で読む。指・マウス：ボタンをじかに押す
import { input } from './input.js';
import { heldKeys, dismissAsk } from './dialog.js';
import { viewSize } from './zoom.js';
import { reportText } from './trouble.js';

const DEAF = 700; // 出た直後の一押しは受けない（ミリ秒）：攻撃や決定を連打している手で、読む前に選んでしまわないように
export const CONTACT = 'X の @Vtuber7144'; // 送り先。プライバシーポリシー（privacy.html）の問い合わせ先と同じ物

let card = null;
export const troubleCard = () => card;

function el(tag, cls, text = '') { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

// o：{ title, notes: [文], report: 報告（trouble.report）, show: はじめから報告の文を見せる, buttons: [{ id, label, go }], cancel: 戻るで押すボタンの id（無ければ、戻るは効かない）, sfx: (名前) }
// go は、しまってから呼ぶ。「コピーする」は、いつも終わりに付く（しまわない）
export function openTroubleCard(o) {
  if (card) return card;
  try { dismissAsk(); } catch { /* 札が無い */ }
  const root = el('div'), view = el('div', 'ask-view'), box = el('div', 'ask-card'), title = el('h2', '', o.title), notes = el('div', 'ask-notes'), text = el('textarea', 'tr-text'), say = el('p', 'tr-say'), row = el('div', 'tr-btns');
  root.id = 'trouble'; title.id = 'trouble-title'; notes.id = 'trouble-notes';
  for (const [k, v] of Object.entries({ role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'trouble-title', 'aria-describedby': 'trouble-notes' })) box.setAttribute(k, v);
  say.setAttribute('role', 'status');
  text.readOnly = true; text.hidden = !o.show; text.value = reportText(o.report); text.setAttribute('aria-label', '報告用の情報');
  for (const n of o.notes) notes.appendChild(el('p', '', n));
  const list = [...o.buttons, { id: 'copy', label: 'コピーする', stay: true, go: copy }].map((b) => {
    const e = el('button', `tr-${b.id}`, b.label); e.type = 'button'; e.addEventListener('click', () => press(b)); row.appendChild(e);
    return { ...b, el: e };
  });
  for (const e of [title, notes, text, say, row]) box.appendChild(e);
  view.appendChild(box); root.appendChild(view);

  const born = performance.now(), stale = new Set(heldKeys());
  let at = 0, pads = input.padMenu();
  const sfx = (n) => { try { o.sfx?.(n); } catch { /* 音は鳴らなくてもよい */ } };
  const focus = (i) => { at = (i + list.length) % list.length; list[at].el.focus({ preventScroll: true }); list[at].el.scrollIntoView?.({ block: 'nearest' }); };
  const place = () => {
    const { vw, vh } = viewSize();
    view.style.fontSize = `${16 * Math.max(1, Math.min(2.2, vw / 1280, vh / 720))}px`;
    root.classList.toggle('low', vh < 420 && vw >= 480);
  };
  function press(b) {
    if (performance.now() - born < DEAF || !card) return;
    sfx('ui_ok');
    if (!b.stay) self.close();
    b.go();
  }
  function act(a) {
    if (a === 'left' || a === 'up') { focus(at - 1); sfx('ui_move'); } else if (a === 'right' || a === 'down') { focus(at + 1); sfx('ui_move'); } else if (a === 'ok') press(list[at]);
    else if (a === 'cancel') { const b = list.find((x) => x.id === o.cancel); if (b) press(b); }
  }
  // 押した流れの中で呼ぶ（ブラウザは、押した直後でないとコピーを許さないことがある）。だめなら、選べる文を出す
  async function copy() {
    let ok = false;
    try { await navigator.clipboard.writeText(text.value); ok = true; } catch { /* 下で、別のやり方を試す */ }
    if (card !== self) return;
    if (!ok) {
      const was = text.hidden; text.hidden = false; text.focus({ preventScroll: true }); text.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      if (ok) { text.hidden = was; focus(at); }
    }
    say.textContent = ok ? 'コピーしました。' : 'コピーできませんでした。上の文を選んで、コピーしてください。';
    say.classList.toggle('bad', !ok);
    if (!ok) text.scrollIntoView?.({ block: 'nearest' });
  }
  const onKey = (e) => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return; // ブラウザの操作（コピー・読みこみ直し）は止めない
    if (e.code === 'Tab') { e.preventDefault(); focus(at + (e.shiftKey ? -1 : 1)); return; }
    let acts = input.menuActsOf(e.code);
    if (!acts.length && e.code === 'Space') acts = ['ok'];
    if (document.activeElement === text && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) return; // 文を送る
    e.preventDefault();
    if (stale.has(e.code)) { if (e.repeat) return; stale.delete(e.code); }
    if (e.repeat && !/^Arrow/.test(e.code)) return;
    if (acts[0]) act(acts[0]);
  };
  const onUp = (e) => { stale.delete(e.code); if (e.code === 'Space' && e.target?.tagName === 'BUTTON') e.preventDefault(); }; // ボタンは、Space を離したときにも押されるブラウザがある
  const self = {
    id: o.id || '', root, title: o.title, report: o.report, buttons: list,
    get say() { return say.textContent; }, get text() { return text; }, get at() { return list[at].id; },
    // パッド。押しっぱなしで出た物は、離して押し直すまで数えない
    step() {
      const now = input.padMenu(), fresh = [...now].filter((a) => !pads.has(a)); pads = now;
      for (const a of ['ok', 'cancel', 'up', 'down', 'left', 'right']) if (fresh.includes(a)) { act(a); break; }
    },
    close() {
      if (card !== self) return;
      card = null; root.remove();
      window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onUp, true); window.removeEventListener('resize', place);
      input.hold(false, heldKeys()); // 押しっぱなしのキー・ボタンを、つぎの画面へ持ちこさない
    },
  };
  card = self;
  input.hold(true, heldKeys()); // スティックとボタンも見えなくなる
  place(); document.body.appendChild(root);
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onUp, true); window.addEventListener('resize', place);
  root.addEventListener('contextmenu', (e) => { if (e.target !== text) e.preventDefault(); });
  focus(0);
  return self;
}
