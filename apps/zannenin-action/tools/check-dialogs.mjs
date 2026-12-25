// ブラウザのダイアログ（confirm / alert / prompt）を、ゲームの画面で直接呼んでいないかの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-dialogs.mjs
//
// 理由（README「ブラウザのダイアログを使わない」）：ダイアログが出ると全画面が解ける。指を押している途中で開くと
// 「離した」が届かず、スマホではそのあとのタッチがおかしくなる（2026-12-23 の報告：布教所の「記録を消す」）。
//
// 見るもの：src/ の js（下のフォルダも）の、コメントでない行にある呼び出し
//   window.confirm( / globalThis.alert( / self.prompt( のような、頭つきの呼び出し
//   頭なしの confirm( / alert( / prompt(（そのファイルが同じ名前の関数・変数を自分で持っているときは数えない）
// 許しているもの（ALLOW。数が増えたら落ちる。増やすなら、ここを直して理由を README に書く）：
//   src/dialog.js …… prompt 1か所（文字の貼り付け。指が離れてから開く askText）
//   src/editor.js …… confirm 2か所（ステージエディタ。画面のボタンの click＝指を離したあとに開く。全画面は解ける）
// 見ないもの：文字列を組み立てて呼ぶ形（window['con' + 'firm']）、index.html・tools/ の中、実際の端末での動き。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = ['confirm', 'alert', 'prompt'];
const ALLOW = { 'src/dialog.js': { prompt: 1 }, 'src/editor.js': { confirm: 2 } };

// 1つのファイルの中身から、呼び出しを拾う。返り値：[{ line, name, text }]
export function findDialogs(src) {
  const own = new Set(NAMES.filter((n) => new RegExp(`(?:function\\s+${n}\\s*\\(|(?:const|let|var)\\s+${n}\\b|import\\s*\\{[^}]*\\b${n}\\b[^}]*\\})`).test(src)));
  const hits = [];
  src.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
    for (const n of NAMES) {
      const pre = new RegExp(`(?<![\\w$.])(?:window|globalThis|self)\\s*\\.\\s*${n}\\s*\\(`);
      const bare = new RegExp(`(?<![\\w$.])${n}\\s*\\(`);
      const def = new RegExp(`^(?:async\\s+)?${n}\\s*\\([^)]*\\)\\s*\\{`);   // オブジェクトの中のメソッドの定義
      if (pre.test(raw) || (!own.has(n) && bare.test(raw) && !def.test(t))) hits.push({ line: i + 1, name: n, text: t.slice(0, 100) });
    }
  });
  return hits;
}

// 道具が見落とさないことの確かめ（拾うべき形・拾ってはいけない形）
const SELF = [
  ["if (!window.confirm('消しますか？')) return;", 1],
  ['const r = window.prompt(text, value);', 1],
  ["alert('だめ');", 1],
  ['  globalThis . alert (x)', 1],
  ["// window.confirm('x') は使わない", 0],
  ['if (input.confirm && tut.confirm()) return;', 0],
  ['function confirm() {}\nconfirm();', 0],
  ['const o = {\n  confirm() { return 1; },\n};', 0],
  ['this.confirm = cf && !this._cfPrev;', 0],
];
const bad = [];
for (const [code, want] of SELF) {
  const got = findDialogs(code).length;
  if (got !== want) bad.push(`道具の確かめに失敗：${JSON.stringify(code)} で ${got} 件（${want} 件のはず）`);
}

const dir = path.join(root, 'src');
let files = 0, allowed = 0;
for (const f of fs.readdirSync(dir, { recursive: true }).map((x) => x.replaceAll('\\', '/')).filter((x) => x.endsWith('.js')).sort()) {
  const rel = `src/${f}`;
  files += 1;
  const hits = findDialogs(fs.readFileSync(path.join(dir, f), 'utf8'));
  const cap = { ...(ALLOW[rel] || {}) };
  const count = {};
  for (const h of hits) {
    count[h.name] = (count[h.name] || 0) + 1;
    if (count[h.name] > (cap[h.name] || 0)) bad.push(`${rel}:${h.line} ブラウザの ${h.name} を呼んでいる：${h.text}`);
    else allowed += 1;
  }
  // 許した数より減っていたら、一覧が古い（直した所を ALLOW からも外す）
  for (const n of Object.keys(cap)) if ((count[n] || 0) < cap[n]) bad.push(`${rel} の ${n} は ${count[n] || 0} か所（ALLOW は ${cap[n]}）。tools/check-dialogs.mjs の ALLOW を合わせる`);
}
for (const rel of Object.keys(ALLOW)) if (!fs.existsSync(path.join(root, rel))) bad.push(`${rel} が無い（ALLOW を直す）`);

if (bad.length) {
  console.error('ブラウザのダイアログの点検：NG');
  for (const b of bad) console.error(`  - ${b}`);
  console.error('  はい／いいえの確認は、ゲームの中のメニューで作る（src/menus.js の askReset が手本）。文字の貼り付けは src/dialog.js の askText を通す。');
  process.exit(1);
}
console.log(`ブラウザのダイアログの点検：OK（${files} ファイル。許している呼び出し ${allowed} か所＝dialog.js の prompt 1、editor.js の confirm 2）`);
