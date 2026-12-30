import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { plan, check } from './check-video-repair-review.mjs';

const csv = ['frame,center', ...Array.from({ length: 48 }, (_, i) => {
  const f = i + 268;
  const source = f < 276 || f === 287 || f === 288 || f >= 312 ? '' :
    f <= 277 ? 12 : f <= 279 ? 42 : f - 230;
  return [f, source].join(',');
})].join('\n');
const template = plan(csv, 268, 315, [279, 293]);
const issues = review => check(template, review, '.').join('\n');

test('kept lead, original interruption, tail and all transitions stay visible', () => {
  assert.deepEqual(template.runs.map(r => [r.from, r.to, r.center]), [
    [268,275,'original'], [276,286,'replacement'], [287,288,'original'],
    [289,311,'replacement'], [312,315,'original']
  ]);
  assert.deepEqual(template.joins.map(r => r.at), [268,276,287,289,312,316]);
  assert.deepEqual(template.jumps, [{ at: 278, before: 12, after: 42, continuity: '' }]);
  assert.equal(template.points[0].source, 42);
});

test('legacy sheet uses actual center, including source frame zero, not unused take', () => {
  const t = plan('\uFEFFF_0based,take_A_0based,hybrid_center_A\r\n278,41,0\r\n279,42,\r\n', 278,279,[278,279]);
  assert.deepEqual(t.points.map(r => r.source), [0,null]);
  assert.match(check(t,t,'.').join('\n'), /F279　未記録　指摘箇所/);
});

test('skipped or reversed frames, a duplicate, malformed columns or an out-of-range point fail', () => {
  for (const data of ['269,', '268,', '268,\n268,', '269,\n268,', '268,\n269', '268,\n269,x']) {
    assert.throws(() => plan('frame,center\n' + data, 268,269));
  }
  assert.throws(() => plan(csv,268,315,[267]));
  const t = plan('frame,center\n0,4\n1,4\n2,1\n3,7', 0,3);
  assert.deepEqual(t.jumps.map(j => j.at), [2,3]);
});

function complete() {
  const r = structuredClone(template);
  // Stand-in for one three-column comparison. Only presence is checked.
  for (const [key, where] of [['original','left'], ['continuous','middle'], ['partial','right']]) {
    r[key] = { file: fileURLToPath(import.meta.url), where, finding: 'fixture observation' };
  }
  for (const run of r.runs) Object.assign(run,{subject:'pose',surroundings:'shadow',reason:'transition'});
  for (const join of [...r.joins,...r.jumps]) join.continuity = 'matches';
  for (const point of r.points) point.observation = 'checked';
  return Object.assign(r,{decision:'partial',normalSpeed:'timing',frameReview:'pose',remaining:'none'});
}

test('a complete record passes, but outer action cannot stand in for the subject or a second option', () => {
  const r = complete();
  assert.equal(issues(r), '');
  r.runs[0].subject = '未確認';
  r.continuous = {};
  r.points[0].observation = '';
  r.jumps[0].continuity = '';
  const result = issues(r);
  for (const pattern of [/F268〜275.*人物/, /冒頭から/, /F279　未記録/, /F277→F278.*12→42/]) assert.match(result, pattern);
});

test('a stale record, missing transition, removed point or wrong source cannot pass', () => {
  const r = complete();
  assert.match(check(plan(csv.replace('279,42','279,43'),268,315,[279,293]),r,'.').join(''), /コマ表が変わ/);
  r.points[0].source = null;
  r.points.pop();
  r.joins.splice(2,1);
  assert.match(issues(r), /F279.*一致しません/);
  assert.match(issues(r), /F293.*一致しません/);
  assert.match(issues(r), /F286→F287.*一致しません/);
});

test('two names for the same evidence or a missing file cannot pass', () => {
  const r = complete();
  r.partial = r.continuous;
  assert.match(issues(r), /同じ資料/);
  r.original.file += '.not-present';
  assert.match(issues(r), /見つからない/);
});
