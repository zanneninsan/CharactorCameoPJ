// 残念院さんのボイスの台詞と演出（ゲームの中だけの仮。公式設定・公式の配役ではない）。
// 2026-12-22 ユーザー指定：ElevenLabs の登録済みの残念院さんの声・最新のモデル（eleven_v4）で作る。台詞と演出は、いったん任された。
// 演じ方は content/acting/zannenin.md（上品な言葉遣いのまま芝居がかった高揚。追い詰められると声がしぼむ落差）に沿う。
// この作品の基準は Lv4（高い。声が弾む）。落とす所は、被弾・ピンチ・やられ・ゲームオーバー（Lv1〜2）。
//
// id：ファイル名（assets/audio/voice/<id>.mp3）と、ゲームで呼ぶ名前。
// line：台詞（人が読む用）。
// tts：ElevenLabs v4 へそのまま渡す文。タグは英語で、色を付けたい言葉の直前に置く。
//      読みが揺れる語はかなに開く。「……」と読点は約0.4〜1.0秒の無音になるので、溜めが要る所だけに使う（docs/elevenlabs-tts.md）。
//      並びにすると、テイクごとに別の書き方を試す（読みの保険）。
// lv：テンションの目安（1 静か 〜 5 最大）。when：鳴らす場面。
export const VOICE_LINES = [
  // 攻撃の掛け声（連撃の1〜3段目。続けて鳴りすぎないよう、ゲームの側で間をあける）
  { id: 'atk1', line: 'はっ！', tts: ['[short sharp shout] はっ！', '[short sharp shout] はっ！', '[shouting] はあっ！', '[shouting] ハッ！'], lv: 3, when: '打撃の掛け声' },
  { id: 'atk2', line: 'えいっ！', tts: '[short sharp shout] えいっ！', lv: 3, when: '打撃の掛け声' },
  { id: 'atk3', line: 'やあっ！', tts: '[short sharp shout] やあっ！', lv: 4, when: '打撃の掛け声' },
  { id: 'heavy', line: '喝！', tts: ['[shouting] [dramatically] 喝！', '[shouting] [dramatically] かぁつ！', '[shouting] [dramatically] かつ！', '[shouting] [dramatically] カツ！'], lv: 5, when: '連撃のしめ（「喝」の字が出る所）' },
  // 必殺技（カットインの技名を言う）
  { id: 'beam', line: '満足波！', tts: ['[shouting] [dramatically] 満足波！', '[shouting] [dramatically] マンゾクハ！'], lv: 5, when: '必殺技1（満足波）' },
  { id: 'pillar', line: '昇天十字！', tts: '[shouting] [dramatically] 昇天十字！', lv: 5, when: '必殺技2（昇天十字）' },
  { id: 'tea', line: 'お茶の時間ですわ。', tts: '[warmly] [relaxed] お茶の時間ですわ。', lv: 2, when: 'お茶の時間（回復）' },
  { id: 'ultimate', line: '奥義！　大満足！！', tts: '[shouting] [excited] [dramatically] 奥義！大満足！！', lv: 5, when: '超必殺（大満足）' },
  // 連撃の数の節目（画面に出る「いいね」「すてき」「尊い」「満足」「大満足」に合わせる）
  { id: 'combo5', line: 'いいですわね！', tts: '[happy] いいですわね！', lv: 3, when: '連撃 5' },
  { id: 'combo10', line: 'すてきですわ！', tts: '[happy] [excited] すてきですわ！', lv: 4, when: '連撃 10' },
  { id: 'combo20', line: '尊いですわ！', tts: '[excited] とうといですわ！', lv: 4, when: '連撃 20' },
  { id: 'combo30', line: '満足ですわ！', tts: '[excited] [dramatically] 満足ですわ！', lv: 4, when: '連撃 30' },
  { id: 'combo50', line: 'これぞ大満足ですわ！', tts: '[shouting] [excited] [dramatically] これぞ大満足ですわ！', lv: 5, when: '連撃 50' },
  // 被弾（ここで落とす。上品な言葉は保ったまま、素の反応）
  { id: 'hurt1', line: 'きゃっ！', tts: '[surprised] [gasps] きゃっ！', lv: 3, when: '被弾' },
  { id: 'hurt2', line: 'くっ……！', tts: '[pained] くっ……！', lv: 2, when: '被弾' },
  { id: 'hurt3', line: 'いたっ！', tts: '[surprised] [pained] いたっ！', lv: 3, when: '被弾' },
  { id: 'pinch', line: 'ま、まだですわ……', tts: '[trembling voice] [softly] ま、まだですわ……', lv: 1, when: '体力が残り少なくなったとき（1回）' },
  { id: 'down', line: '残念、ですわ……', tts: '[tired] [trembling voice] [softly] 残念、ですわ……', lv: 1, when: 'やられたとき（残機が減る）' },
  { id: 'over', line: '残念。', tts: '[tired] [softly] [deep voice] 残念。', lv: 1, when: 'ゲームオーバーの見出し（素の声）' },
  { id: 'retry', line: 'もう一度ですわ！', tts: '[confident] もう一度ですわ！', lv: 3, when: 'やられたあとの再開' },
  // 始まり・ボス・クリア
  { id: 'start1', line: 'まいりますわ！', tts: '[confident] [dramatically] まいりますわ！', lv: 4, when: '話の始まり' },
  { id: 'start2', line: 'ごきげんよう。まいりますわよ！', tts: '[confident] [happy] ごきげんよう。まいりますわよ！', lv: 4, when: '話の始まり' },
  { id: 'boss', line: 'お相手いたしますわ。', tts: '[confident] [mischievously] お相手いたしますわ。', lv: 3, when: 'ボスが出たとき' },
  { id: 'bosskill', line: '滅！', tts: ['[shouting] [dramatically] 滅！', '[shouting] [dramatically] メツ！'], lv: 5, when: 'ボスを倒したとき' },
  { id: 'clear', line: 'ふふっ、これにて満足ですわ。', tts: '[happy] [warmly] ふふっ、これにて満足ですわ。', lv: 3, when: 'ゴールした瞬間' },
  { id: 'result', line: '満足。', tts: '[softly] [warmly] 満足。', lv: 2, when: '結果画面の見出し' },
  // 拾いもの（好物は公式設定：ラーメン、アイスティー。たらこは使用武器）
  { id: 'ramen', line: 'ラーメンですわ！', tts: '[excited] [happy] ラーメンですわ！', lv: 4, when: 'ラーメンを拾った' },
  { id: 'icetea', line: 'アイスティーですわ！', tts: '[happy] [excited] アイスティーですわ！', lv: 4, when: 'アイスティーを拾った' },
  { id: 'tarako', line: 'たらこですわ！', tts: '[excited] たらこですわ！', lv: 4, when: 'たらこを拾った' },
  { id: 'levelup', line: '力がみなぎりますわ！', tts: '[excited] [confident] 力がみなぎりますわ！', lv: 4, when: 'レベルが上がった' },
  // メニュー
  { id: 'select', line: 'わたくしがまいりますわ。', tts: '[confident] [warmly] わたくしがまいりますわ。', lv: 3, when: 'キャラを選ぶ画面で決めたとき' },
  { id: 'buy', line: 'ありがたく、授かりますわ。', tts: '[warmly] [happy] ありがたく、授かりますわ。', lv: 3, when: '布教所で技を授かったとき' },
  // 魔法少女の衣装のときだけ（技名と、連撃 20 の字が違う。ほかの台詞は共通）
  { id: 'm_beam', line: 'まじかる満足波！', tts: ['[shouting] [excited] まじかる満足波！', '[shouting] [excited] まじかるマンゾクハ！'], lv: 5, when: '魔法少女：必殺技1' },
  { id: 'm_pillar', line: 'きらめき昇天！', tts: '[shouting] [dramatically] きらめき昇天！', lv: 5, when: '魔法少女：必殺技2' },
  { id: 'm_tea', line: 'まじかるティータイムですわ。', tts: '[warmly] [happy] まじかるティータイムですわ。', lv: 3, when: '魔法少女：お茶の時間' },
  { id: 'm_ultimate', line: 'まじかる大満足！！', tts: '[shouting] [excited] [dramatically] まじかる大満足！！', lv: 5, when: '魔法少女：超必殺' },
  { id: 'm_combo20', line: 'きらきらですわ！', tts: '[excited] [happy] きらきらですわ！', lv: 4, when: '魔法少女：連撃 20' },
];
export const VOICE_MODEL = 'eleven_v4';
