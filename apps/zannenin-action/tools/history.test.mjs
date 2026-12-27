// 更新履歴の点検：文の調子の見分け方（tools/notes-style.mjs）と、50件ずつの送り（tools/history-play.mjs）。ブラウザなしで動く。
// 使い方：node --test tools/history.test.mjs　　いまの全部の行が決まりどおりかは tools/check-version.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { politeParts, noteFaults } from './notes-style.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('更新履歴の文：ですますを見つける', () => {
  for (const s of ['お代を見直しました。もう授かった技は、そのまま', '上げるほど高くなります', 'もう授かった技は、そのままです', 'まだ使えません', '前は出ませんでした', '設定で選んでください', '足しました（あとから見られる）', '足した（あとから見られます）', '直しましたが、まだ残る', '「全部授かる」を外しました'])
    assert.equal(politeParts(s).length, 1, s);
  assert.equal(politeParts('見直しました。高くなります。そのままです').length, 3);
});
test('更新履歴の文：常体・かぎかっこの中・「覚ます」の仲間は、見のがす', () => {
  for (const s of ['自分の写真を配る「フリー素材です」', '「すてきですわ」と言う', '「「はい」と言います」と出る', '『終わりました』が出る', '敵が目を覚ます', '体を冷ます', '目をさます', '用を済ます', 'ダッシュですり抜ける', '必殺技「グレイノーツ」を響かせてみよう！', 'お代を見直した', 'しゃがみ'])
    assert.deepEqual(politeParts(s), [], s);
  assert.equal(noteFaults('お代を見直した。').length, 1); assert.deepEqual(noteFaults('お代を見直した。技は、そのまま'), []);
});
for (const more of [[], ['--touch']]) test(`更新履歴の画面：50件ずつの送り${more.length ? '（タッチ）' : ''}`, async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/history-play.mjs', ...more], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.equal(out.match(/^ok /gm).length, 7);
});
