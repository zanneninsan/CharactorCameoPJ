// 遊んでいる途中のエラーの集め口（README「遊んでいる途中のエラー」。2026-12-30 追加）。
// ゲームのほかのファイルを読まない（どのファイルからも使えて、本体がこわれていても動くように）。知らせの画面は trouble-card.js、報告に入れる項目は trouble-facts.js。
//   note(所, e)       害の無い物（音が鳴らせない・ファイルを読めない など）。覚えるだけで、知らせない
//   loop(所, e, 静か)  毎コマの処理（進める・描く・入力）で起きた物。続いたら知らせる。静か：遊んでいる最中でない（メニュー・ポーズ）
//   stop(所, e)       画面を開けなかった。1回で知らせる（その画面は途中までしか出来ていないので、待っても直らない）
//   listen(window)    上のどれも通らずに、ページまで上がってきた物（キー・指・待つ処理）
// 知らせるかどうかの線（数字は仮）。1回きりの物では、知らせない
export const LIMIT = {
  frames: 20, span: 3000, // 毎コマの処理：エラーの出たコマが、続けて20コマ、または3秒の間に20コマ
  menu: 3, menuSpan: 15000, gap: 200, // メニュー・ポーズ：0.2秒より間をあけて、15秒の間に3回（押すたびに落ちて、先へ進めないとき）
  event: 5, // キーや指を受ける所：15秒の間に5回
  mute: 180000, // 「このまま 続ける」を選んだあと、知らせない時間
};
const KEEP = 12, SHOW = 5; // 覚えておく種類の数、報告に入れる数

// ---- 文の掃除：個人が分かる物が、エラーの文にまぎれこまないように ----
// JSON の読みこみのエラーは、読んだ中身（自作ステージの名前など）を文に引用する。アドレスの # から後ろは、共有したステージの中身。
export function clean(v, hide = [], max = 160) {
  let s = String(v ?? '');
  for (const h of hide) if (h && h.length > 1) s = s.split(h).join('…');
  s = s.replace(/[^\s"'<>()@]+@[^\s"'<>()@]+\.[^\s"'<>()@]+/g, '…')           // メールアドレス
    .replace(/(?:https?|blob|file|data|chrome-extension|moz-extension|safari-web-extension):[^\s"'<>)]*/gi, (u) => (/^https?:/i.test(u) && (/\/((?:src|assets|css)[^?#]*)/.exec(u) || [])[1]) || '…')
    .replace(/[A-Za-z]:\\[^\s"'<>]*|\/(?:Users|home)\/[^\s"'<>]*/g, '…');         // 端末の中のファイルの場所
  const json = /JSON/i.test(s);
  s = s.replace(/"([^"]*)"|'([^']*)'|“([^”]*)”|「([^」]*)」/g, (m, a, b, c, d) => { const t = a ?? b ?? c ?? d; return !json && /^[\w$.[\]() -]{0,40}$/.test(t) ? m : `${m[0]}…${m.at(-1)}`; });
  if (json) s = s.replace(/"[\s\S]*"/, '"…"').replace(/(token|identifier) [^\s,]+/gi, '$1 …');
  s = s.replace(/(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{20,}|[A-Za-z0-9_-]{28,}/g, '…').replace(/\s+/g, ' ').trim();          // 番号・共有コードのような、長い文字の並び
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
// 起きた場所：呼び出しの順に、ゲームのファイルの名前と行だけを抜く（どのブラウザの書き方でも）
export function places(stack, n = 4) {
  const out = [];
  for (const line of String(stack || '').split('\n')) {
    const at = /\/src[^/\s]*\/([\w./-]+\.js)(?:\?[^:\s)]*)?:(\d+)/.exec(line);
    if (!at) continue;
    const fn = (/^\s*at (?:async )?(?:new )?([\w$.]+) \(/.exec(line) || /^([\w$.]+)@/.exec(line) || [])[1];
    out.push(`${at[1]}:${at[2]}${fn ? `(${fn})` : ''}`);
    if (out.length >= n) break;
  }
  return out;
}

const list = [];         // 種類ごと { where, text, at, n, first, last }。新しい物が後ろ
let total = 0, frame = 0, badFrame = -1, streak = 0, bad = [], menus = [], menuAt = -1e9, events = [], muted = -1e9;
let stopped = new WeakSet(); // stop で知らせた物。同じ物が外側の受け口へ上がってきても、2度数えない
const trail = [];        // 開いた画面の順（新しい物が後ろ）
const recent = (a, t, span) => { while (a.length && t - a[0] > span) a.shift(); return a.length; };
const isObj = (e) => (typeof e === 'object' && e !== null) || typeof e === 'function';
const secret = () => { try { return trouble.hide(); } catch { return []; } };

export const trouble = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  facts: () => [],       // 報告に入れる項目 [[名前, 見出し, () => 値], …]（trouble-facts.js）
  hide: () => [],        // エラーの文にまぎれていたら消す言葉（プレイヤー名・自作ステージの名前）。報告には入れない
  onRaise: null,         // 知らせるときに呼ぶ（main.js が、画面を出す）
  sender: null,          // 報告を自動で送る先 (報告) => void。いまは無く、どこへも送らない（README「自動で送らない理由」）
  get total() { return total; },
  get list() { return list; },

  note(where, e) {
    total += 1;
    const t = trouble.now(), name = isObj(e) && e.name ? `${e.name}: ` : '', raw = isObj(e) && 'message' in e ? `${name}${e.message}` : (isObj(e) ? '（Error でない物）' : String(e));
    const at = places(isObj(e) ? e.stack : ''), text = clean(raw, secret()), key = `${where}|${text.replace(/\d+/g, '#')}|${at[0] || ''}`;
    let it = list.find((x) => x.key === key);
    if (it) list.splice(list.indexOf(it), 1); else it = { key, where, text, at, n: 0, first: t, last: t };
    it.n += 1; it.last = t; list.push(it);
    // あふれたら、いちばん前から。ただし、つづいている物を、1回きりの物が押し出さないように、回数の少ない物から捨てる
    if (list.length > KEEP) list.splice(list.indexOf(list.slice(0, -1).reduce((a, b) => (b.n < a.n ? b : a))), 1);
    return it;
  },
  // 1コマのはじめに呼ぶ（「続けて」を数えるため）
  tick() { frame += 1; },
  loop(where, e, calm = false) {
    if (isObj(e) && stopped.has(e)) return;
    trouble.note(where, e);
    if (frame === badFrame) return; // 1コマに何度起きても、1回
    const t = trouble.now();
    streak = frame === badFrame + 1 ? streak + 1 : 1; badFrame = frame;
    bad.push(t);
    if (streak >= LIMIT.frames || recent(bad, t, LIMIT.span) >= LIMIT.frames) { trouble.raise('loop'); return; }
    if (calm) { if (t - menuAt > LIMIT.gap) menus.push(t); menuAt = t; if (recent(menus, t, LIMIT.menuSpan) >= LIMIT.menu) trouble.raise('menu'); }
  },
  stop(where, e) {
    if (isObj(e)) { if (stopped.has(e)) return; stopped.add(e); }
    trouble.note(where, e); trouble.raise('stop');
  },
  listen(win) {
    win.addEventListener('error', (ev) => {
      const e = ev.error, at = `${ev.filename || ''}\n${(e && e.stack) || ''}`;
      if (!/\/src[^/\s]*\/[\w./-]+\.js/.test(at) || (isObj(e) && stopped.has(e))) return; // ブラウザの拡張機能など、ゲームの外の物
      trouble.note('キー・指など', e || ev.message);
      const t = trouble.now(); events.push(t);
      if (recent(events, t, LIMIT.menuSpan) >= LIMIT.event) trouble.raise('event');
    });
    win.addEventListener('unhandledrejection', (ev) => { const e = ev.reason; if (!(isObj(e) && stopped.has(e))) trouble.note('待っている処理', e); });
  },
  raise(why) {
    if (why !== 'stop' && trouble.now() - muted < LIMIT.mute) return;
    trouble.calm();
    if (trouble.fakes !== Infinity) trouble.fakes = 0;
    if (trouble.sender) { try { trouble.sender(trouble.report(why)); } catch { /* 送れなくても、知らせは出す */ } }
    if (trouble.onRaise) trouble.onRaise(why);
  },
  // 数え直す（知らせたとき・立て直したとき）。覚えた物は消さない
  calm() { streak = 0; badFrame = -1; bad = []; menus = []; menuAt = -1e9; events = []; },
  mute() { trouble.calm(); trouble.fakes = 0; muted = trouble.now(); },
  visit(name) { trail.push(name); if (trail.length > 6) trail.shift(); },

  // 報告用の情報。ここ1か所で組み立てる（画面のコピーも、デバッグの画面も、あとで自動で送るときも、同じ物を使う）
  report(why = '') {
    const t = trouble.now(), items = {}, labels = {};
    let rows = [];
    try { rows = trouble.facts(); } catch { /* 項目が作れなくても、エラーの文は出す */ }
    for (const [key, label, fn] of rows) {
      let v = '';
      try { v = clean(fn(), [], 120); } catch { v = '（読めない）'; }
      if (v !== '') { items[key] = v; labels[key] = label; }
    }
    return { at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), up: Math.round(t / 1000), why, items, labels, trail: [...trail], total,
      errors: list.slice(-SHOW).reverse().map((x) => ({ where: x.where, text: x.text, at: [...x.at], n: x.n, ago: Math.round((t - x.last) / 1000) })) };
  },
  // わざとエラーを起こす（デバッグと検査。fakes：あと何回。Infinity は、知らせたあとも続ける）。main.js が、1コマ進めるたびに呼ぶ
  fakes: 0,
  fake() { if (trouble.fakes > 0) { trouble.fakes -= 1; throw new Error('わざと起こしたエラー'); } },
  // 検査用：はじめの状態へ戻す
  reset() { trouble.fakes = 0; list.length = 0; trail.length = 0; total = 0; frame = 0; muted = -1e9; stopped = new WeakSet(); trouble.calm(); },
};

// 報告の文（コピーする物）
export function reportText(r) {
  return ['【残念院さんアクション エラーの報告】', `時刻：${r.at}（開いてから ${r.up}秒）`,
    ...Object.entries(r.items).map(([k, v]) => `${r.labels[k] || k}：${v}`),
    ...(r.trail.length ? [`画面の順：${r.trail.join('→')}`] : []),
    `エラー：${r.total}回${r.errors.length ? '（新しい順）' : ''}`,
    ...r.errors.map((e, i) => `${i + 1}. [${e.where}] ${e.text}（${e.n}回・${e.ago}秒前）${e.at.length ? `\n   ${e.at.join(' < ')}` : ''}`)].join('\n');
}
