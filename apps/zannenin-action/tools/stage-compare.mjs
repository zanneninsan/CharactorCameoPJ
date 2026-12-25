// 坂と高低差（src/relief.js）を付ける前と後の、全体図のもとになるデータを書き出す（絵にするのは tools/stage-compare.py）。
// 使い方（apps/zannenin-action で）：node tools/stage-compare.mjs [話のid,…] > <ファイル>
globalThis.window ??= globalThis; globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { STAGES } = await import('../src/levels.js'), { sealSpots } = await import('../src/seals.js'), { ENT_DEFS, THEMES } = await import('../src/level.js');
const ids = (process.argv[2] || '').split(',').filter(Boolean);
const pack = (l) => ({ w: l.w, h: l.h, tiles: l.tiles, ents: l.ents.map((e) => ({ t: e.t, x: e.x, y: e.y, g: ENT_DEFS[e.t].group, w: ENT_DEFS[e.t].w || 1, h: ENT_DEFS[e.t].h || 1, dist: Number(e.dist) || 0 })), seals: sealSpots({ ...l, tiles: l.tiles.map((r) => [...r]) }).map((s) => [s.x / 64, s.y / 64]) });
process.stdout.write(JSON.stringify(STAGES.filter((s) => !ids.length || ids.includes(s.id)).map((s) => { const a = s.flat(); return { id: s.id, name: a.name, theme: a.theme, themeName: THEMES[a.theme].name, before: pack(a), after: pack(s.make()) }; })));
