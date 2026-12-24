// 残念院さんのボイスの台詞と演出（ゲームの中だけの仮。公式設定・公式の配役ではない）。
// 2026-12-22 ユーザー指定：ElevenLabs の登録済みの残念院さんの声・最新のモデル（eleven_v4）で作る。台詞と演出は、いったん任された。
// 演じ方は、キャラクター共通の演技設定（上品な言葉遣いのまま芝居がかった高揚。追い詰められると声がしぼむ落差）に沿う。
// この作品の基準は Lv4（高い。声が弾む）。落とす所は、被弾・ピンチ・やられ・ゲームオーバー（Lv1〜2）。
//
// id：ファイル名（assets/audio/voice/<id>.mp3）と、ゲームで呼ぶ名前。
// line：台詞（人が読む用）。
// tts：ElevenLabs v4 へそのまま渡す文。タグは英語で、色を付けたい言葉の直前に置く。
//      読みが揺れる語はかなに開く。「……」と読点は約0.4〜1.0秒の無音になるので、溜めが要る所だけに使う（README「残念院さんの声」）。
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
  // うーぱ（第一章のラスボス。2026-12-25 追加）。語尾は「うぱ」、クールでちょっぴり毒舌（ユーザー指定）。台詞と演出は仮。
  // 声は残念院さんとは別（README「うーぱの声」）。テンションは低めで、上げるのは大技・大波・連撃30だけ。b_ は、ボスとして出るときだけの台詞
  { id: 'upa_atk1', line: 'それっ。', tts: ['[short sharp shout] それっ！', '[deadpan] それっ。', '[flatly] それっ！', '[confident] それっ！'], lv: 2, when: 'うーぱ：打撃の掛け声' },
  { id: 'upa_atk2', line: 'えいっ。', tts: ['[deadpan] えいっ。', '[deadpan] えいっ。', '[short sharp shout] エイッ！', '[short sharp shout] えいっ！'], lv: 2, when: 'うーぱ：打撃の掛け声' },
  { id: 'upa_atk3', line: 'じゃまうぱ。', tts: '[flatly] じゃまうぱ。', lv: 2, when: 'うーぱ：打撃の掛け声' },
  { id: 'upa_heavy', line: 'どいてうぱ！', tts: '[annoyed] どいてうぱ！', lv: 3, when: 'うーぱ：連撃のしめ' },
  { id: 'upa_beam', line: 'ちょっと本気うぱ。', tts: '[confident] [coldly] ちょっと本気うぱ。', lv: 3, when: 'うーぱ：必殺技1（カットインの題）。ボス：段階2へ' },
  { id: 'upa_pillar', line: 'うちの子たち、出番うぱ。', tts: '[confident] うちの子たち出番うぱ。', lv: 3, when: 'うーぱ：必殺技2（うちの子たち）。ボス：はじめて子を呼ぶとき' },
  { id: 'upa_tea', line: '再生うぱ。', tts: '[calm] さいせいうぱ。', lv: 2, when: 'うーぱ：必殺技3（再生）。ボス：再生' },
  { id: 'upa_ultimate', line: 'もう、しらないうぱ。おおぬるなみ！！', tts: '[coldly] もうしらないうぱ。[shouting] おおぬるなみ！！', lv: 5, when: 'うーぱ：超必殺（おおぬるなみ）。ボス：大技のため' },
  { id: 'upa_combo5', line: 'その調子うぱ。', tts: '[flatly] その調子うぱ。', lv: 2, when: 'うーぱ：連撃 5' },
  { id: 'upa_combo10', line: 'いい調子うぱ。', tts: '[calm] いい調子うぱ。', lv: 2, when: 'うーぱ：連撃 10' },
  { id: 'upa_combo20', line: 'すごいうぱ。', tts: '[impressed] すごいうぱ。', lv: 3, when: 'うーぱ：連撃 20' },
  { id: 'upa_combo30', line: 'やばいうぱ！', tts: '[excited] やばいうぱ！', lv: 4, when: 'うーぱ：連撃 30' },
  { id: 'upa_combo50', line: '神うぱ。わたしが。', tts: '[confident] [deadpan] かみうぱ。わたしが。', lv: 4, when: 'うーぱ：連撃 50' },
  { id: 'upa_hurt1', line: 'うぱっ！？', tts: ['[surprised] うぱっ！？', '[surprised] うぱっ！？', '[surprised] ウパッ！？', '[gasps] うぱっ！'], lv: 3, when: 'うーぱ：被弾（自機・ボス）' },
  { id: 'upa_hurt2', line: 'いたいうぱ。', tts: '[annoyed] いたいうぱ。', lv: 2, when: 'うーぱ：被弾（自機・ボス）' },
  { id: 'upa_hurt3', line: 'やめるうぱ。', tts: '[annoyed] やめるうぱ。', lv: 2, when: 'うーぱ：被弾（自機・ボス）' },
  { id: 'upa_pinch', line: 'まだ、平気うぱ……', tts: ['[tired] [softly] まだへいきうぱ……', '[tired] [softly] まだへいきうぱ……', '[tired] まだ、へいき、ウパ……', '[tired] まだ平気ウパ……'], lv: 1, when: 'うーぱ：体力が残り少なくなったとき' },
  { id: 'upa_down', line: 'もう、むりうぱ……', tts: '[tired] [softly] もうむりうぱ……', lv: 1, when: 'うーぱ：やられたとき（残機が減る）' },
  { id: 'upa_over', line: 'もう1回うぱ。', tts: ['[tired] [flatly] もういっかいうぱ。', '[tired] [flatly] もういっかいうぱ。', '[flatly] もういっかいウパ。', '[flatly] もう一回うぱ。'], lv: 1, when: 'うーぱ：ゲームオーバーの見出し' },
  { id: 'upa_retry', line: 'やり直しうぱ。', tts: '[flatly] やり直しうぱ。', lv: 2, when: 'うーぱ：やられたあとの再開' },
  { id: 'upa_start1', line: 'さっさと行くうぱ。', tts: '[flatly] さっさと行くうぱ。', lv: 2, when: 'うーぱ：話の始まり' },
  { id: 'upa_start2', line: 'めんどうだけど、行くうぱ。', tts: '[sighs] めんどうだけど行くうぱ。', lv: 2, when: 'うーぱ：話の始まり' },
  { id: 'upa_boss', line: '弱そうな相手うぱ。', tts: '[sarcastic] よわそうな相手うぱ。', lv: 3, when: 'うーぱ：ボスが出たとき' },
  { id: 'upa_bosskill', line: 'はい、おしまいうぱ。', tts: '[flatly] はい、おしまいうぱ。', lv: 3, when: 'うーぱ：ボスを倒したとき' },
  { id: 'upa_clear', line: 'まあまあ、楽しかったうぱ。', tts: '[calm] [warmly] まあまあ楽しかったうぱ。', lv: 2, when: 'うーぱ：ゴールした瞬間' },
  { id: 'upa_result', line: 'おわりうぱ。', tts: '[calm] おわりうぱ。', lv: 2, when: 'うーぱ：結果画面の見出し' },
  { id: 'upa_ramen', line: 'ラーメンは、わたしのうぱ。', tts: '[happy] ラーメンはわたしのうぱ。', lv: 3, when: 'うーぱ：ラーメンを拾った' },
  { id: 'upa_icetea', line: '冷えてるうぱ。', tts: ['[calm] 冷えてるうぱ。', '[calm] 冷えてるうぱ。', '[calm] ひえてるウパ。', '[flatly] 冷えてる、ウパ。'], lv: 2, when: 'うーぱ：アイスティーを拾った' },
  { id: 'upa_tarako', line: '粒が多いうぱ。', tts: '[deadpan] つぶが多いうぱ。', lv: 2, when: 'うーぱ：たらこを拾った' },
  { id: 'upa_levelup', line: 'また、強くなったうぱ。', tts: '[confident] また強くなったうぱ。', lv: 3, when: 'うーぱ：レベルが上がった' },
  { id: 'upa_select', line: 'しかたないうぱ。行ってやるうぱ。', tts: '[sighs] しかたないうぱ。行ってやるうぱ。', lv: 2, when: 'うーぱ：キャラを選ぶ画面で決めたとき' },
  { id: 'upa_buy', line: 'もらっておくうぱ。', tts: '[calm] もらっておくうぱ。', lv: 2, when: 'うーぱ：布教所で技を授かったとき' },
  { id: 'upa_b_intro', line: 'うちの子の敵は、わたしの敵うぱ。', tts: '[coldly] [confident] うちの子の敵はわたしの敵うぱ。', lv: 3, when: 'うーぱ：ボス：戦いの始まり' },
  { id: 'upa_b_sweep', line: '下うぱ。', tts: '[coldly] したうぱ。', lv: 2, when: 'うーぱ：ボス：なぎ払い（跳ぶ合図）' },
  { id: 'upa_b_bubble', line: 'あわうぱ。', tts: '[flatly] あわうぱ。', lv: 2, when: 'うーぱ：ボス：泡' },
  { id: 'upa_b_water', line: '水、かけるうぱ。', tts: '[flatly] みずかけるうぱ。', lv: 2, when: 'うーぱ：ボス：水の弾' },
  { id: 'upa_b_dive', line: 'もぐるうぱ。', tts: '[flatly] もぐるうぱ。', lv: 2, when: 'うーぱ：ボス：もぐる' },
  { id: 'upa_b_kids', line: 'おいでうぱ。', tts: '[calm] おいでうぱ。', lv: 2, when: 'うーぱ：ボス：うちの子たち（2回目から）' },
  { id: 'upa_b_slick', line: 'すべるうぱ。', tts: '[sarcastic] すべるうぱ。', lv: 3, when: 'うーぱ：ボス：床をぬるぬるに' },
  { id: 'upa_b_tide', line: '大波うぱ！', tts: ['[shouting] おおなみうぱ！', '[shouting] おおなみうぱ！', '[loudly] おおなみウパ！', '[confident] おおなみうぱ！'], lv: 4, when: 'うーぱ：ボス：大波' },
  { id: 'upa_b_angry', line: 'もう、おこったうぱ。', tts: '[angry] もうおこったうぱ。', lv: 4, when: 'うーぱ：ボス：段階3へ' },
  { id: 'upa_b_stop', line: 'ずるいうぱ……', tts: '[annoyed] ずるいうぱ……', lv: 2, when: 'うーぱ：ボス：再生・大技を止められた' },
  { id: 'upa_b_dizzy', line: '目が、まわるうぱ……', tts: ['[dizzy] [tired] めがまわるうぱ……', '[dizzy] [tired] めがまわるうぱ……', '[tired] めがまわるウパ……', '[weakly] 目がまわるうぱ……'], lv: 1, when: 'うーぱ：ボス：目を回した' },
  { id: 'upa_b_win', line: 'もう、おしまいうぱ？', tts: '[sarcastic] もうおしまいうぱ？', lv: 2, when: 'うーぱ：ボス：相手が倒れた' },
  { id: 'upa_b_down', line: '……うぱぁ。', tts: '[exhausted] [sighs] うぱぁ……', lv: 1, when: 'うーぱ：ボス：負けた' },
];
export const VOICE_MODEL = 'eleven_v4';
