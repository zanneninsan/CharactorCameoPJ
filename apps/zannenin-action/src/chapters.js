// ものがたりの章。章の並び・第二章を出すか・いくつ中いくつを数えるか・つぎの話を、ここ1か所で決める。
// 話えらび・ホーム・達成率・称号の画面は、話の数を STAGES からじかに数えず、ここの関数を使う。
//
// 第二章は、9話がそろうまで伏せてある（SHOW = false）。伏せている間は、名前も、数も、入口も出ない。遊べるのは、デバッグの「行き先」からだけ（記録は残らない）。
// 表に出すときは、SHOW を true にする。伏せもれは tools/chapters.test.mjs と tools/chapter-play.mjs が見る。
import { STAGES } from './levels.js';
import { CHAPTER2 } from './chapter2.js';
import { whole } from './save.js';

const SHOW = false;
let shown = SHOW;
export const chapter2Shown = () => shown;
export const showChapter2 = (v) => { shown = !!v; }; // 検査と、出したときの画面を見るため（ゲームからは呼ばない）

export const CHAPTERS = [
  { id: 1, name: '第一章', stages: STAGES },
  { id: 2, name: '第二章', stages: CHAPTER2 },
];
// 画面に出してよい章
export const chapters = () => (shown ? CHAPTERS : CHAPTERS.slice(0, 1));
// 数に入れる話（「話 n／N」、金の印、達成率の分母）
export const counted = () => chapters().flatMap((c) => c.stages);
export const chapterOf = (id) => CHAPTERS.find((c) => c.stages.some((s) => s.id === id)) || null;
// その章で遊べるか。第二章は、だれか1人が第一章の最後の話を終えると開く。いちど第二章を終えた記録があれば、閉じない（キャラを替えても同じ）
export function chapterOpen(c, d) {
  if (c.id === 1) return true;
  if (!shown) return false;
  const all = whole(d);
  return !!all.cleared[STAGES[STAGES.length - 1].id] || c.stages.some((s) => all.cleared[s.id]);
}
// つぎに遊ぶ話（いま選んでいるキャラで、まだ終えていない、最初の話）。開いている章の話を全部終えていれば null
export function nextStory(d) {
  for (const c of chapters()) {
    if (!chapterOpen(c, d)) continue;
    const s = c.stages.find((x) => !d.cleared[x.id]);
    if (s) return s;
  }
  return null;
}
// 結果の画面の「つぎの話へ」：同じ章の、つぎの話。章の最後の話のあとと、伏せている章の話では null
// （伏せている間に案内すると、デバッグの記録しない回から、記録する回へ入ってしまう）
export function nextInChapter(id) {
  const c = chapters().find((x) => x.stages.some((s) => s.id === id));
  return (c && c.stages[c.stages.findIndex((s) => s.id === id) + 1]) || null;
}
// ホームのカードなどに、数を出す章：つぎの話のある章。全部終えていれば、開いている最後の章
export const currentChapter = (d) => { const s = nextStory(d); return s ? chapterOf(s.id) : chapters().filter((c) => chapterOpen(c, d)).at(-1); };
export const doneIn = (c, d) => c.stages.filter((s) => d.cleared[s.id]).length;
