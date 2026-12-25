// 話の前に流す小話と、話のはじめのひとこと（src/prologue-lines.js・src/prologue.js）の点検。
// 使い方：node tools/check-prologue.mjs
// 見る所：コマの数・長さ、1行の字数（スマホの右下のボタンに掛からない長さ）、絵のファイルがあるか、話のIDがあるか、
//         うーぱ・残念院さんの行に声があって、その台詞（tools/voice-lines.mjs）が画面の文と同じか、余った声が無いか、
//         その話を始めるたびに、小話 → 話 の順に進むか。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { STORY, TALES, TURNS, SPEAKERS, VOICE_HEAD, panelsOf, turnLine, turnVoice, panelTime, hasTale } = await import('../src/prologue-lines.js');
const { startStory } = await import('../src/prologue.js');
const { CHARACTERS, hiddenChar } = await import('../src/characters.js');
const { STAGES } = await import('../src/levels.js');
const { save } = await import('../src/save.js');
const { VOICE_LINES } = await import('./voice-lines.mjs');
save.data.doctor = true; // 1度だけ出る博士は、もう見たことにする（博士の出方は dopa.test.mjs が見る）

const MAX = 22; // 1行の字数（全角）
const root = fileURLToPath(new URL('..', import.meta.url));
const bad = []; let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };

// 声：画面の文と、録った台詞が同じか。音声は、一覧（manifest.json）に載っていて、ファイルがあるか
const audio = JSON.parse(readFileSync(`${root}/assets/audio/manifest.json`, 'utf8')).voice, used = new Set();
const voiced = (at, name, text) => {
  if (!name) return;
  used.add(name);
  const l = VOICE_LINES.find((x) => x.id === name);
  ok(`${at}：声 ${name} の台詞が、画面の文と同じ（声「${l ? l.line : '無い'}」）`, !!l && l.line === text);
  ok(`${at}：声 ${name} の音声がある`, !!audio[name] && existsSync(`${root}/${audio[name]}`));
};

const ids = CHARACTERS.map((c) => c.id), stage = (s) => STAGES.some((x) => x.id === s);
for (const [s, tale] of Object.entries(TALES)) {
  ok(`${s} という話がある`, stage(s));
  const { head, rows, sign } = tale.notice;
  ok(`${s}：張り紙は、見出し・2〜3行・名前がそろっている`, !!head && !!sign && rows.length >= 2 && rows.length <= 3 && rows.every((r) => r && r.length <= 11));
  for (const e of tale.foes || []) ok(`${s}：敵の絵 ${e.sheet} がある`, existsSync(`${root}/assets/sprites/${e.sheet}.png`));
  ok(`${s}：既定の文がある`, !!STORY.common.tales[s]);
}
for (const s of TURNS) {
  ok(`${s} という話がある`, stage(s));
  ok(`${s}：小話を流す話には、ひとことを出さない`, !hasTale(s));
  ok(`${s}：既定のひとことがある`, !!STORY.common.turns[s]);
}

for (const id of Object.keys(STORY)) {
  ok(`${id}：キャラクターのIDにある`, id === 'common' || ids.includes(id));
  const { tales = {}, turns = {} } = STORY[id];
  for (const s of Object.keys(tales)) {
    ok(`${id}：${s} は、小話を流す話`, hasTale(s));
    if (!hasTale(s)) continue;
    const panels = panelsOf(id, s), [lo, hi] = s === 's1' ? [4, 7] : [3, 6], mine = panels.filter((p) => !p.by).length;
    const total = panels.reduce((n, p) => n + panelTime(p), 0);
    ok(`${id} ${s}：${lo}〜${hi}コマ（いま ${panels.length}）`, panels.length >= lo && panels.length <= hi);
    ok(`${id} ${s}：自分で話すコマ（${mine}）が、絵の割り当て（${TALES[s].panels.length}）と同じ数`, mine === TALES[s].panels.length);
    ok(`${id} ${s}：合わせて12〜40秒（いま ${total.toFixed(1)}）`, total >= 12 && total <= 40);
    panels.forEach((p, n) => {
      const at = `${id} ${s} の ${n + 1}コマめ`;
      ok(`${at}：view が分かる`, (p.by ? ['meet', 'drain', 'den', 'still'] : ['place', 'paper', 'still']).includes(p.view));
      ok(`${at}：by が、話す人（SPEAKERS）にある`, !p.by || (!!SPEAKERS[p.by] && hiddenChar(p.by)?.id === p.by));
      ok(`${at}：残念院さんが、自分と話していない`, !(p.by === 'zannenin' && ['zannenin', 'mahou', 'common'].includes(id)));
      voiced(at, p.voice, p.text.join(''));
      ok(`${at}：1〜2行`, Array.isArray(p.text) && p.text.length >= 1 && p.text.length <= 2);
      for (const t of p.text || []) ok(`${at}：「${t}」が ${MAX}字まで（いま ${t.length}）`, t.length > 0 && t.length <= MAX);
      ok(`${at}：as がキャラクターのIDにある`, !p.as || ids.includes(p.as));
      if (p.view !== 'still') return;
      if (p.by) { ok(`${at}：絵 ${p.by} ${p.img}.jpg がある`, existsSync(`${root}/assets/ui/${hiddenChar(p.by).key}${p.img}.jpg`)); return; }
      // common の絵は、その話の文を自分で持たないキャラが使う
      const who = p.as || id;
      for (const c of CHARACTERS.filter((x) => (who === 'common' ? !STORY[x.id]?.tales?.[s] : x.id === who))) {
        ok(`${at}：絵 assets/ui/${c.key}${p.img}.jpg がある`, existsSync(`${root}/assets/ui/${c.key}${p.img}.jpg`));
      }
    });
  }
  for (const s of Object.keys(turns)) {
    ok(`${id}：${s} は、ひとことを出す話`, TURNS.includes(s));
    ok(`${id}：${s} のひとことが 1〜${MAX}字（いま ${turns[s].length}）`, turns[s].length > 0 && turns[s].length <= MAX);
    voiced(`${id} ${s} のひとこと`, turnVoice(id, s), turns[s]);
  }
}
for (const l of VOICE_LINES) if (l.id.startsWith(VOICE_HEAD)) ok(`声 ${l.id} が、どこかで使われている`, used.has(l.id));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const id of ['だれでもない', 'constructor']) {
  ok(`文の無いキャラ（${id}）は、既定の文で出る`, same(panelsOf(id, 's1'), panelsOf('common', 's1')) && turnLine(id, TURNS[0]) === STORY.common.turns[TURNS[0]]);
}
ok('小話の無い話では、出ない', panelsOf('zannenin', 's2').length === 0 && panelsOf('zannenin', 'constructor').length === 0 && !hasTale(undefined));
ok('ひとことを出さない話では、出ない', turnLine('zannenin', 's1') === '' && turnLine('zannenin', undefined) === '');

// 話の始まり方：小話のある話は、何度でも 小話 → 話。無い話と、ものがたりでない遊びは、そのまま話へ
const walk = (stageId, from) => {
  const log = [];
  const go = (name, p) => { log.push(name === 'prologue' ? `${name}:${p.stageId}` : name); if (name !== 'play') p.onExit(); };
  startStory({ go }, stageId, { from, stageId });
  return log.join('>');
};
for (const s of STAGES) for (const n of [1, 2]) ok(`${s.id}：${n}回めの始まり方`, walk(s.id, 'story') === (hasTale(s.id) ? `prologue:${s.id}>play` : 'play'));
ok('ものがたりでない遊びでは、流れない', walk('s1', 'editor') === 'play' && walk(undefined, undefined) === 'play');

if (bad.length) {
  console.error(`話の前の小話：${count} 項目のうち ${bad.length} 項目が合わない`);
  for (const b of bad) console.error(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`話の前の小話：${count} 項目、すべて合う`);
for (const id of Object.keys(STORY)) {
  console.log(`  ${id}　${Object.keys(STORY[id].tales).map((s) => `${s} ${panelsOf(id, s).reduce((n, p) => n + panelTime(p), 0).toFixed(0)}秒`).join('　')}`);
}
