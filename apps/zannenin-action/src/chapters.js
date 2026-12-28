// ものがたりの章。章の並び・いくつ中いくつを数えるか・開く条件・つぎの話を、ここ1か所で決める。
// 話えらび・ホーム・達成率・称号の画面は、話の数を STAGES からじかに数えず、ここの関数を使う。点検は tools/chapters.test.mjs と tools/chapter-play.mjs
import { STAGES } from './levels.js';
import { CHAPTER2 } from './chapter2.js';
import { whole } from './save.js';

export const CHAPTERS = [
  { id: 1, name: '第一章', stages: STAGES },
  { id: 2, name: '第二章', stages: CHAPTER2 },
];
// 全部の章の話（「話 n／N」、金の印、達成率の分母）
export const ALL_STAGES = CHAPTERS.flatMap((c) => c.stages);
export const chapterOf = (id) => CHAPTERS.find((c) => c.stages.some((s) => s.id === id)) || null;
// 開いていない章の行に出す文
export const LOCKED_NOTE = '第一章を終えると開く';
// その章で遊べるか。第二章は、だれか1人が第一章の最後の話を終えると開く。いちど第二章を終えた記録があれば、閉じない（キャラを替えても同じ）
export function chapterOpen(c, d) {
  if (c.id === 1) return true;
  const all = whole(d);
  return !!all.cleared[STAGES[STAGES.length - 1].id] || c.stages.some((s) => all.cleared[s.id]);
}
// つぎに遊ぶ話（いま選んでいるキャラで、まだ終えていない、最初の話）。開いている章の話を全部終えていれば null
export function nextStory(d) {
  for (const c of CHAPTERS) {
    if (!chapterOpen(c, d)) continue;
    const s = c.stages.find((x) => !d.cleared[x.id]);
    if (s) return s;
  }
  return null;
}
// 結果の画面の「つぎの話へ」：同じ章の、つぎの話。章の最後の話のあとでは null
export function nextInChapter(id) {
  const c = chapterOf(id);
  return (c && c.stages[c.stages.findIndex((s) => s.id === id) + 1]) || null;
}
// 話えらびを開いたときの章：つぎの話のある章。全部終えていれば、開いている最後の章
export const currentChapter = (d) => { const s = nextStory(d); return s ? chapterOf(s.id) : CHAPTERS.filter((c) => chapterOpen(c, d)).at(-1); };
export const doneIn = (c, d) => c.stages.filter((s) => d.cleared[s.id]).length;
