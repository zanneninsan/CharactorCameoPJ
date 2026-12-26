// 昔の版のゲームが書いた、記録（localStorage の zanact.save.v1）の見本と、読めたかの見分け方。
// 見本の save は、その版の src/save.js を git から取り出して実際に動かし、書いた文字をそのまま置いた物。手で直さない。
// expect は、いまの版で読んだあとに残っていてほしい物：data＝記録の中の値（点でつないだ道）、lv＝キャラごとのレベル、
// skill＝いま選んでいるキャラが使える技の数（二段跳びは、だれか1人が覚えていれば全員が使える）、
// run＝キャラごとの [金の印の数, 終えた話の数]。分ける前（0.23.1 まで）の記録は、選んでいたキャラが受けとる。ほかのキャラは、金の印は0、終えた話は実績（feats[キャラ].st）に残っている数。
// 0.23.2〜0.23.5 の記録は、金貨がキャラごと・金の印が共通だった：data.coins は全員の合計、金の印は、引きつぎ先（分からなければ、選んでいたキャラ）が受けとる。
// data.told は分ける前の記録を、data.moved は 0.23.2〜0.23.5 の金の印を、受けとったキャラ（どちらかがあれば、ホームで1度だけ知らせの札が出る）。
// 記録の形を変えた版を出したら、その版で書いた見本を1つ足す（前の見本は消さない）。
// 使う所：tools/old-saves.test.mjs（PR の時点）、tools/site-smoke.mjs（公開先のゲームに、本当に読ませる）
import fs from 'node:fs';

export const SAVE_KEY = 'zanact.save.v1';
export const oldSaves = () => fs.readdirSync(new URL('.', import.meta.url)).filter((n) => n.endsWith('.json'))
  .map((n) => JSON.parse(fs.readFileSync(new URL(n, import.meta.url), 'utf8')))
  .sort((a, b) => a.v.localeCompare(b.v, 'en', { numeric: true }));

// 読んだ記録（src/save.js の save）が、expect と違う所を文で返す。違いが無ければ空。
// 公開先のページの中でも動かす（文字にして送る）ので、ほかの物に頼らない形にしておく。
export function saveGaps(save, expect) {
  const out = [];
  for (const [path, want] of Object.entries(expect.data)) {
    const got = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), save.data);
    if (got !== want) out.push(`${path} が ${JSON.stringify(got)}（はずは ${JSON.stringify(want)}）`);
  }
  for (const [id, want] of Object.entries(expect.skill || {})) if (save.skill(id) !== want) out.push(`技 ${id} が ${save.skill(id)}（はずは ${want}）`);
  for (const [id, want] of Object.entries(expect.run)) {
    const r = save.data.by[id], bits = (o) => Object.values(o).reduce((n, v) => n + (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1), 0), got = r ? [bits(r.seals), Object.keys(r.cleared).length] : [0, 0];
    if (String(got) !== String(want)) out.push(`${id} の金の印と終えた話の数が ${got.join('・')}（はずは ${want.join('・')}）`);
  }
  for (const [id, want] of Object.entries(expect.lv)) if (save.growOf(id).lv !== want) out.push(`${id} のレベルが ${save.growOf(id).lv}（はずは ${want}）`);
  return out;
}
