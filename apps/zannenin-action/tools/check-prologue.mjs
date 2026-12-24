// 物語の導入と、話の変わり目のひとこと（src/prologue-lines.js）の点検。
// 使い方：node tools/check-prologue.mjs
// 見る所：コマの数・長さ、1行の字数（スマホの右下のボタンに掛からない長さ）、絵のファイルがあるか、話のIDがあるか。
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { STORY, TURNS, panelsOf, turnLine, panelTime } = await import('../src/prologue-lines.js');
const { CHARACTERS } = await import('../src/characters.js');
const { STAGES } = await import('../src/levels.js');

const MAX = 22; // 1行の字数（全角）
const root = fileURLToPath(new URL('..', import.meta.url));
const bad = []; let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };

const ids = CHARACTERS.map((c) => c.id);
for (const id of Object.keys(STORY)) {
  ok(`${id}：キャラクターのIDにある`, id === 'common' || ids.includes(id));
  const { panels, turns } = STORY[id];
  const total = panels.reduce((s, p) => s + panelTime(p), 0);
  ok(`${id}：4〜6コマ（いま ${panels.length}）`, panels.length >= 4 && panels.length <= 6);
  ok(`${id}：合わせて20〜40秒（いま ${total.toFixed(1)}）`, total >= 20 && total <= 40);
  panels.forEach((p, n) => {
    const at = `${id} の ${n + 1}コマめ`;
    ok(`${at}：view が分かる`, ['street', 'paper', 'still'].includes(p.view));
    ok(`${at}：1〜2行`, Array.isArray(p.text) && p.text.length >= 1 && p.text.length <= 2);
    for (const s of p.text) ok(`${at}：「${s}」が ${MAX}字まで（いま ${s.length}）`, s.length > 0 && s.length <= MAX);
    ok(`${at}：as がキャラクターのIDにある`, !p.as || ids.includes(p.as));
    if (p.view !== 'still') return;
    const who = p.as || id;
    for (const c of CHARACTERS.filter((x) => (who === 'common' ? !STORY[x.id] : x.id === who))) {
      ok(`${at}：絵 assets/ui/${c.key}${p.img}.jpg がある`, existsSync(`${root}/assets/ui/${c.key}${p.img}.jpg`));
    }
  });
  for (const s of TURNS) ok(`${id}：${s} のひとことが 1〜${MAX}字`, turns && turns[s] && turns[s].length <= MAX);
  for (const s of Object.keys(turns)) ok(`${id}：${s} は、ひとことを出す話`, TURNS.includes(s));
}
for (const s of TURNS) ok(`${s} という話がある`, STAGES.some((x) => x.id === s));
ok('文の無いキャラは、既定の文で出る', panelsOf('だれでもない') === STORY.common.panels && turnLine('だれでもない', TURNS[0]) === STORY.common.turns[TURNS[0]]);
ok('物の名前に当たるIDでも、既定の文で出る', panelsOf('constructor') === STORY.common.panels);
ok('ひとことを出さない話では、出ない', turnLine('zannenin', 's1') === '' && turnLine('zannenin', undefined) === '');

if (bad.length) {
  console.error(`物語の導入：${count} 項目のうち ${bad.length} 項目が合わない`);
  for (const b of bad) console.error(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`物語の導入：${count} 項目、すべて合う`);
for (const id of Object.keys(STORY)) console.log(`  ${id}　${STORY[id].panels.reduce((s, p) => s + panelTime(p), 0).toFixed(1)}秒`);
