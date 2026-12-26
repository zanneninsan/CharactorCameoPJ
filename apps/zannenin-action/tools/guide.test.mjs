// 提供ガイドの入口のページ（guide/）と、公開用の md の写しの検査： node --test tools/guide.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SITE, RAW, absoluteLinks, buildPage, guideDocs, guideFiles, llmsText, missingChars, readGuide, slug } from './make-guide-page.mjs';

const root = new URL('../', import.meta.url), text = (rel) => fs.readFileSync(new URL(rel, root), 'utf8').replace(/\r\n/g, '\n');
const files = new Map(guideFiles().map((f) => [f.rel, f.data])), page = text('guide/index.html');

test('入口のページと索引が、原本の md とそろっている。ページの字が、ページ用の書体にある', () => {
  const g = readGuide();
  assert.ok(buildPage(page, g) === page, 'node tools/make-guide-page.mjs を実行する');
  assert.ok(llmsText(g) === text('guide/llms.txt'), 'node tools/make-guide-page.mjs を実行する');
  assert.deepEqual(missingChars(page), [], 'python tools/build-guide-fonts.py を実行する');
});
test('ページと索引と md の写しに出てくる、公開サイトの URL の先が、公開物にある', () => {
  const all = [page, text('guide/llms.txt'), ...guideDocs().map((d) => d.data)].join('\n');
  const rels = new Set([...all.matchAll(/https:\/\/zanneninsan\.github\.io\/CharactorCameoPJ\/zannenin\/action\/([\w./-]*)/g)].map((m) => m[1]));
  for (const must of ['guide/', 'guide/ogp.jpg', 'guide/llms.txt', 'docs/contributor-guide.md']) assert.ok(rels.has(must), must);
  for (const rel of rels) if (rel) assert.ok(files.has(rel.endsWith('/') ? `${rel}index.html` : rel), `公開物に無い：${rel}`);
  for (const [, rel] of page.matchAll(/(?:href|src)="((?!https?:|data:|#|\.\.\/")[^"]+)"/g)) assert.ok(files.has(`guide/${rel}`), `ページの読む物が無い：${rel}`);
});
test('絵の大きさは 1200×630。版の印が付いている', () => {
  const b = files.get('guide/ogp.jpg'); let i = 2;
  while (b[i + 1] < 0xc0 || b[i + 1] > 0xc3) i += 2 + b.readUInt16BE(i + 2);
  assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630]);
  assert.match(page, /property="og:image" content="[^"]+\/guide\/ogp\.jpg\?v=[0-9a-f]{8}"/);
});
test('md の写し：相対リンクを絶対の URL にする。囲みの中・外のリンク・ページ内のリンクは、そのまま', () => {
  for (const d of guideDocs()) assert.doesNotMatch(d.data.replace(/```[\s\S]*?```/g, ''), /\]\((?!https?:|#)[^)]+\)/, d.rel);
  const f = (s) => absoluteLinks(s, 'docs/contributor-guide.md', ['docs/stage-authoring-for-agents.md']);
  assert.equal(f('[a](stage-authoring-for-agents.md#x)'), `[a](${SITE}docs/stage-authoring-for-agents.md#x)`);
  assert.equal(f('[a](guests/oto.md)'), `[a](${RAW}apps/zannenin-action/docs/guests/oto.md)`);
  assert.equal(f('```\n[a](guests/oto.md)\n```\n[b](#c) [d](https://example.com/)'), '```\n[a](guests/oto.md)\n```\n[b](#c) [d](https://example.com/)');
  assert.throws(() => f('[a](no-such.md)'), /リンクの先が無い/);
});
test('見出しの飛び先の名前が、GitHub の付け方と同じ', () => {
  assert.equal(slug('4. 受け取ったあと、こちらがすること・しないこと'), '4-受け取ったあとこちらがすることしないこと');
  assert.equal(slug('6. AIエージェントへ'), '6-aiエージェントへ');
});
