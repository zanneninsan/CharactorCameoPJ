// 更新履歴の文（src/version.js の notes）の調子の決まり。tools/check-version.mjs が全部の行にかけ、tools/history.test.mjs が、この決まりの見分け方そのものを見る。
// 決まり（2026-12-28 ユーザーの指摘「文言がそのときどきで変わる」）：常体で書く（「〜した」「〜できる」「〜が出る」）。文末に「。」を付けない。
// かぎかっこの中（技の名前・画面の文・台詞の引用）は見ない。

// 「覚ます」「冷ます」「済ます」「悩ます」のような、常体のままで「ます」で終わる動詞は、ですますに数えない
const POLITE = /(?:です|でした|でしょう|(?<![覚冷済励悩澄騙増さすだやら]|はげ)(?:ます|ました|ません|ましょう)|ください)(?:か|ね|よ|よね|が|けど|けれど|ので|から|し)?$/;

// ですますで終わっている所を、全部返す（無ければ空）。文の途中の切れ目（。、（）など）でも見る
export function politeParts(note) {
  let s = String(note), was;
  do { was = s; s = s.replace(/「[^「」]*」|『[^『』]*』/g, '＊'); } while (s !== was); // かぎかっこの中に、かぎかっこがあってもよいように、内側から消す
  return s.split(/[。、！？!?（）()：:…\s]+/).filter((p) => POLITE.test(p));
}

// 1行の、だめな所（無ければ空）
export function noteFaults(note) {
  const out = politeParts(note).map((p) => `ですますになっている「…${p.slice(-14)}」（常体で書く）`);
  if (/。\s*$/.test(note)) out.push('文末に「。」がある（付けない）');
  return out;
}
