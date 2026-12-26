// 制作者クレジットを、PV のしめの札や、告知・投稿の文に使える形で書き出す（2026-12-26 追加）。
// 使い方（apps/zannenin-action で）:
//   node tools/credits-export.mjs --char oto                      … PV 用（何も書かなければ --for pv）。文と JSON の両方
//   node tools/credits-export.mjs --char oto,erise --for post     … 投稿の文。--for は pv / post / ogp / credits / card / dex / work
//   node tools/credits-export.mjs --stage t1 ／ --story s4        … ステージ・小話の作者
//   node tools/credits-export.mjs --all --json                    … 全キャラ。JSON だけ（--text なら文だけ）
// 出るのは、制作者が「そこに出してよい」と返事をした項目だけ（src/credits.js の creditOf）。公式の決まりで要る明記は、いつも出る（消さない）。
// 出していない項目があるときは、数だけを知らせる（中身は書かない）。知らせは標準エラーに出るので、文や JSON には混ざらない。
import { pathToFileURL } from 'node:url';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { MAKERS, PLACES } = await import('../src/credits.js');
const { workCredit } = await import('../src/credits-list.js');
const { CHARACTERS } = await import('../src/characters.js');

// 1つの作品の、渡してよい中身
export function exportOne(role, id, place = 'pv') {
  if (!Object.hasOwn(PLACES, place)) throw new Error(`--for が、出してよい場所の名前でない：${place}（${Object.keys(PLACES).join(' / ')}）`);
  const c = workCredit(role, id, place);
  if (!c.work) throw new Error(`見つからない：${role} ${id}`);
  return { role: c.kind, work: c.work, names: c.names, links: c.links.map(({ label, url }) => ({ label, url })), must: c.note };
}
// 文。1行目は作品の名前（活動名があれば続けて）、つぎに明記、リンク
export function exportText(o) {
  return [`${o.work}${o.names.length ? `　${o.role === 'キャラクター' ? '制作' : o.role}：${o.names.join('・')}` : ''}`, ...(o.must ? [o.must] : []), ...o.links.map((l) => `${l.label}：${l.url}`)].join('\n');
}
// 持っているのに、この場所には出さない項目の数
export function heldCount(role, id, place) {
  const have = MAKERS.filter((m) => m.roles.some((r) => r.role === role && r.of.includes(id))).reduce((n, m) => n + (m.name.text ? 1 : 0) + m.links.length, 0);
  const c = workCredit(role, id, place);
  return have - c.names.length - c.links.length;
}

function main(argv) {
  const val = (k) => { const i = argv.indexOf(k); return i < 0 ? '' : argv[i + 1] || ''; }, place = val('--for') || 'pv';
  const list = argv.includes('--all') ? CHARACTERS.map((c) => ['character', c.id])
    : [['--char', 'character'], ['--stage', 'stage'], ['--story', 'story']].flatMap(([k, role]) => val(k).split(',').filter(Boolean).map((id) => [role, id]));
  if (!list.length) throw new Error('--char・--stage・--story・--all のどれかを付ける');
  const out = list.map(([role, id]) => exportOne(role, id, place));
  if (!argv.includes('--json')) console.log(out.map(exportText).join('\n\n'));
  if (!argv.includes('--text')) console.log(`${argv.includes('--json') ? '' : '\n'}${JSON.stringify({ for: place, credits: out }, null, 2)}`);
  list.forEach(([role, id], i) => {
    const n = heldCount(role, id, place), open = MAKERS.some((m) => m.consent.state === 'open' && m.roles.some((r) => r.role === role && r.of.includes(id)));
    if (n) console.error(`※ ${out[i].work}：「${PLACES[place]}」に出してよいと返事をもらっていない項目が ${n}つ（出していない）`);
    if (open) console.error(`※ ${out[i].work}：クレジットは、まだ決まっていない`);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); } }
