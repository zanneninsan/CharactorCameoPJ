// クレジットを、役割ごとの一覧にする。クレジットの画面（src/credits-scene.js）と、外向けの書き出し（tools/credits-export.mjs）が使う。
// 出してよいかは src/credits.js の creditOf が決める。ここは、名前を付けて並べるだけ。
import { MAKERS, ROLES, creditOf } from './credits.js';
import { CHARACTERS, HIDDEN_CHARS } from './characters.js';
import { STAGES } from './levels.js';
import { TRICKS } from './trick-levels.js';

const SECTIONS = [['キャラクター', ['character']], ['ストーリー', ['story']], ['ステージ', ['stage']], ['音', ['music', 'voice']], ['制作', ['art', 'make']]];
const charOf = (id) => [...CHARACTERS, ...HIDDEN_CHARS].find((c) => c.id === id);
export function workName(role, id) {
  if (role === 'character') return charOf(id)?.name || '';
  if (role === 'stage' || role === 'story') return TRICKS.find((t) => t.id === id)?.name || STAGES.find((s) => s.id === id)?.make().name || '';
  return id;
}
// 1つの作品の分。note：公式の決まりで要る明記（キャラの定義の fanwork）。名前やリンクを出さない場所でも、必ず付く
export function workCredit(role, id, place) {
  return { role, kind: ROLES[role], id, work: workName(role, id), note: (role === 'character' && charOf(id)?.fanwork) || '', ...creditOf(role, id, place) };
}
const sameBy = (a, b) => a.role === b.role && a.role !== 'character' && JSON.stringify([a.names, a.links]) === JSON.stringify([b.names, b.links]);
function gather(out, r) {
  const same = out.find((x) => sameBy(x, r));
  if (same) { same.more = (same.more || 0) + 1; same.first ??= same.work; same.work = `${same.first} ほか${same.more}`; } else out.push(r);
  return out;
}
// 出す物のある作品だけを、役割ごとに並べる：[{ title, rows: [workCredit…] }]
//   同じ人が作った話・ステージが続くときは、1行にまとめる（「◯◯ ほか3」）
export function creditSections(place) {
  const order = CHARACTERS.map((c) => c.id), rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
  return SECTIONS.map(([title, roles]) => ({
    title,
    rows: roles.flatMap((role) => [...new Set(MAKERS.flatMap((m) => m.roles.filter((r) => r.role === role).flatMap((r) => r.of)))]
      .sort((a, b) => (role === 'character' ? rank(a) - rank(b) : 0)).map((id) => workCredit(role, id, place)))
      .filter((r) => r.names.length || r.links.length || r.note).reduce(gather, []),
  })).filter((s) => s.rows.length);
}
