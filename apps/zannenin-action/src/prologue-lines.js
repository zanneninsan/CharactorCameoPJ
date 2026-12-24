// 物語の導入（src/prologue.js）と、話の変わり目のひとこと（src/play.js）の文。2026-12-25 追加。
// ここの文は、すべて「ゲームの中だけの仮」。キャラクターの設定（content/characters/ など）には足さない。
// 満足教の教義・組織も、ここでは作らない。
//
// 筋は全キャラ共通：行きつけのラーメン屋が、ぬるぬるのせいで休み → 苦手でも、片づけて具にしてしまえばいい → 出発。
//
// 【キャラを足すとき】STORY に、キャラのID（characters.js の id）で1件足す。無ければ common が出る（足さなくても動く）。
//   panels：4〜6コマ、合わせて30秒ほど。コマの長さは、字の数から決まる（panelTime）。
//     view：'street'（店の前へ歩いてくる）・'paper'（張り紙）・'still'（一枚絵。img に assets/ui/<key> の名前）
//     text：1〜2行。1行は全角22字まで（スマホの右下のボタンに掛からない長さ。tools/check-prologue.mjs が見る）
//     as  ：そのコマだけ、別のキャラの絵で出す（変身する前など）。省くと、選んでいるキャラ
//     flash：入るときに白く光らせる（変身）。card：スタンプカードを出す
//     side：一枚絵を小さめにして右へ寄せる（顔に寄った絵で、手もとが字に隠れるとき）
//   turns：話の変わり目のひとこと。TURNS の話のIDごとに1行、全角22字まで

// 張り紙の字（全キャラ共通）
export const NOTICE = { head: 'お知らせ', rows: ['ぬるぬる発生のため、', 'しばらく休みます'], sign: '店主' };
export const SHOP = 'らーめん';

// ひとことを出す話：ものがたりの舞台が、大きく変わる所（下北沢へ戻る・港・水族館・帰り道）
export const TURNS = ['s4', 's10', 's13', 's16'];

export const STORY = {
  common: {
    panels: [
      { view: 'street', text: ['今日は、ここのラーメンって決めてた。'] },
      { view: 'paper', text: ['……お休み？', 'ぬるぬるが、出たんだって。'] },
      { view: 'still', img: 'cutin-defeat', text: ['ぬるぬるは、ちょっと苦手。', 'でも、このまま帰るのは、もっとさみしい。'] },
      { view: 'still', img: 'cutin-tea', side: true, text: ['だったら、片づけてしまおう。', 'ついでに、ラーメンの具にしてしまえばいい。'] },
      { view: 'still', img: 'cutin-ultimate', text: ['よし、行こう。', 'まずは、この通りから。'] },
    ],
    turns: {
      s4: 'お店は、まだ休み。もう少し行ってみよう。',
      s10: '港まで来た。いい出汁がとれそう。',
      s13: '水族館で「おいしそう」は、言わないでおこう。',
      s16: 'あとは帰るだけ。おなか、空いたな。',
    },
  },
  zannenin: {
    panels: [
      { view: 'street', text: ['今夜は、ラーメンですわ。', '食後には、アイスティーを。'] },
      { view: 'paper', text: ['……あら。お休みですのね。', 'ぬるぬるが、出たのですって。'] },
      { view: 'still', img: 'cutin-defeat', text: ['ぬるぬるしたものは、苦手ですの。', '見るのも、さわるのも。'] },
      { view: 'still', img: 'cutin-tea', side: true, text: ['けれど、食べるぶんには好物ですわ。', '片づけて、具にしてしまえばよいのです。'] },
      { view: 'still', img: 'cutin-ultimate', text: ['では、まいりましょう。', 'おなかの空いているうちに。'] },
    ],
    turns: {
      s4: 'お店は、まだお休み。……まいりましょう。',
      s10: '海のものは、スープによく合いますの。',
      s13: '見るだけなら、平気ですわ。……たぶん。',
      s16: '帰るころには、のれんが出ていますように。',
    },
  },
  // 変身する前（はじめの4コマ）は、いつもの残念院さんの絵で出す
  mahou: {
    panels: [
      { view: 'street', as: 'zannenin', text: ['ひと仕事おえたら、ラーメン。', 'そう決めておりますの。'] },
      { view: 'paper', as: 'zannenin', text: ['……ぬるぬる、ですって。', 'よりによって、このお店で。'] },
      { view: 'still', as: 'zannenin', img: 'cutin-defeat', text: ['片づけて、具にしてしまえば済むこと。', 'けれど、さわるのだけは、ごめんですわ。'] },
      { view: 'still', as: 'zannenin', img: 'cutin-special', side: true, text: ['……さわらずに済めば、よいのですね。', '離れた所から、こう、えいっと。'] },
      { view: 'still', img: 'cutin-ultimate', flash: true, text: ['変身ですわ。この杖でしたら、離れたまま。', '指一本ふれずに、片づきますの。'] },
    ],
    turns: {
      s4: 'まだお休みですのね。杖を、もうひと振り。',
      s10: '潮の香り……。スープの支度は、上々ですわ。',
      s13: '水槽ごしなら、さわらずに済みましたのに。',
      s16: '指一本ふれずに、とは、いきませんでしたわ。',
    },
  },
  erise: {
    panels: [
      { view: 'street', text: ['ライブの打ち上げは、ここのラーメン。', 'ずっと前から、そう決めてるんだ。'] },
      { view: 'paper', text: ['……えっ、お休み？', '今日いちばんの楽しみだったのに。'] },
      { view: 'still', img: 'cutin-defeat', text: ['ぬるぬるかあ……。ちょっと苦手。', 'でも、打ち上げなしは、もっといや。'] },
      { view: 'still', img: 'cutin-tea', side: true, text: ['じゃあ、片づけちゃえばいいよね。', 'ぜーんぶ、ラーメンの具だよ？'] },
      { view: 'still', img: 'cutin-ultimate', text: ['アンコールの前に、まず開店してもらわなきゃ。', 'ふふっ。一曲目、いくよ！'] },
    ],
    turns: {
      s4: 'まだ閉まってる……。じゃ、もう一曲だね。',
      s10: '港のステージかあ。海鮮ラーメンも、いいよね。',
      s13: '夜の水族館って、ライブ会場みたいだよ？',
      s16: '打ち上げまで、あと少し。声、残しとかなきゃ。',
    },
  },
  hanabi: {
    panels: [
      { view: 'street', card: true, text: ['このスタンプカード、あと一個で満タン！', '替え玉一杯、無料になるんだ。'] },
      { view: 'paper', text: ['……お休み？', 'えっ、あと一個なのに！？'] },
      { view: 'still', img: 'cutin-defeat', text: ['ぬるぬるかあ。さわるのは、苦手だなあ。', 'でも、スタンプは押してもらいたい。'] },
      { view: 'still', img: 'cutin-tea', side: true, text: ['待って。困ってるお店に、倒せる相手。', '……これ、クエストだよね？'] },
      { view: 'still', img: 'cutin-ultimate', text: ['受注！　倒したぶんは、具にしてもらおう。', '報酬は、替え玉一杯だからね！'] },
    ],
    turns: {
      s4: 'まだ休みかあ。クエスト、続行だね！',
      s10: '新エリア、港！　具も、海鮮になりそう。',
      s13: '閉館後の水族館。隠しステージみたいだね！',
      s16: 'あとは帰り道。スタンプカード、よし！',
    },
  },
  nike: {
    panels: [
      { view: 'street', text: ['ラーメンの調査に来ました。', '下調べは、ばっちりです。'] },
      { view: 'paper', text: ['……お休み、でしょうか。', 'ぬるぬるが発生、とのことです。'] },
      { view: 'still', img: 'cutin-defeat', text: ['近づいて、確かめてみました。', '結果：私が、爆発しました。'] },
      { view: 'still', img: 'cutin-tea', side: true, text: ['原因は、まだわかりません。', 'おいもを食べて、もう一度ためします。'] },
      { view: 'still', img: 'cutin-ultimate', text: ['片づけたぬるぬるは、具になります。', '失敗は、ぜんぶ記録しておきますね。'] },
    ],
    turns: {
      s4: 'まだお休みです。……もう一度、ためしますね。',
      s10: '港に着きました。落ちないように……あっ。',
      s13: '水族館です。息つぎは、調べてきました。',
      s16: '帰り道です。たぶん、こちらが西です。',
    },
  },
};

const own = (id) => (Object.prototype.hasOwnProperty.call(STORY, id) ? STORY[id] : null);
// そのキャラの導入（無ければ common）
export const panelsOf = (id) => (own(id) || STORY.common).panels;
// そのキャラの、変わり目のひとこと（その話に無ければ ''。キャラの文に無い話は common）
export function turnLine(id, stageId) {
  if (!TURNS.includes(stageId)) return '';
  const s = own(id);
  return (s && s.turns && s.turns[stageId]) || STORY.common.turns[stageId] || '';
}
// 1コマを出しておく秒数（放っておいたとき）。字が多いほど長い。
export const panelTime = (p) => 2.6 + p.text.join('').length * 0.1;
