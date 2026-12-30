// Review coverage for one continuous action. This checks records, not the artwork.
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function frame(value) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n === Number.MAX_SAFE_INTEGER) throw Error(`コマ番号が不正です「${value}」`);
  return n;
}

// The two supported timesheets have single-line cells and numeric source indices.
function cells(line) {
  return line.split(',').map(c => {
    const s = c.trim();
    if (/^"[^"]*"$/.test(s)) return s.slice(1, -1).trim();
    if (s.includes('"')) throw Error('引用符内のカンマ・改行には未対応です。frame,center の2列で渡してください');
    return s;
  });
}

export function plan(csv, start, end, focus = []) {
  start = frame(start);
  end = frame(end);
  if (end < start) throw Error('開始と終了が逆です');
  const [header, ...lines] = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  const keys = cells(header);
  const [f, c] = keys.includes('hybrid_center_A') ? ['F_0based', 'hybrid_center_A'] : ['frame', 'center'];
  const fi = keys.indexOf(f), ci = keys.indexOf(c);
  if (fi < 0 || ci < 0 || new Set(keys).size !== keys.length) throw Error('コマ表の列を確認してください。必要な列は frame,center です');
  const runs = [], joins = [start], picked = new Map();
  let next = start;
  for (const line of lines) {
    if (!line.trim()) continue;
    const data = cells(line);
    if (data.length !== keys.length) throw Error('コマ表の列数が一致しません');
    const i = frame(data[fi]);
    if (i < start || i > end) continue;
    if (i !== next) throw Error(`F${next} を期待しましたが F${i} です。欠落・重複・順序を確認してください`);
    next++;
    const source = data[ci] === '' ? null : frame(data[ci]);
    picked.set(i, source);
    const center = source === null ? 'original' : 'replacement';
    if (runs.at(-1)?.center !== center) {
      if (i !== start) joins.push(i);
      runs.push({ from: i, to: i, center, subject: '', surroundings: '', reason: '' });
    }
    runs.at(-1).to = i;
  }
  if (next <= end) throw Error(`F${next} 以降がコマ表にありません`);
  const points = [...new Set(focus.map(frame))].map(i => {
    if (!picked.has(i)) throw Error(`指摘された F${i} は指定区間外です`);
    return { frame: i, source: picked.get(i), observation: '' };
  });
  // Review the biggest skip in each take and every reversal. A skip may be intentional.
  const jumps = [];
  for (const run of runs) {
    if (run.center !== 'replacement') continue;
    let largest = 1, peak;
    for (let at = run.from + 1; at <= run.to; at++) {
      const before = picked.get(at - 1), after = picked.get(at);
      if (after < before) jumps.push({ at, before, after, continuity: '' });
      if (after - before > largest) {
        largest = after - before;
        peak = { at, before, after, continuity: '' };
      }
    }
    if (peak) jumps.push(peak);
  }
  jumps.sort((a,b) => a.at - b.at);
  const option = () => ({ file: '', where: '', finding: '' });
  return {
    start, end, sheetHash: createHash('sha256').update(csv).digest('hex'),
    original: option(), continuous: option(), partial: option(), decision: '',
    runs, joins: [...joins, end + 1].map(at => ({ at, continuity: '' })),
    jumps, points, normalSpeed: '', frameReview: '', remaining: ''
  };
}

const filled = s => typeof s === 'string' && !!s.trim() &&
  !/^(?:未確認|未比較|未検証|未定|未記入|保留|不明|TODO|TBD|[-?？]+)$/i.test(s.trim());

export function check(expected, review, dir) {
  const issues = [];
  if (!review || ['start', 'end', 'sheetHash'].some(k => review[k] !== expected[k])) {
    return ['対象範囲かコマ表が変わっています。現行の表から記録を作り直してください'];
  }
  function required(obj, labels, title) {
    const missing = Object.entries(labels).filter(([key]) => !filled(obj?.[key])).map(([,label]) => label);
    if (missing.length) issues.push(`${title}　未記録　${missing.join('、')}`);
  }
  const sources = new Set();
  for (const [key, title] of [['original', '未編集の元動画'], ['continuous', '動作の冒頭からの案'], ['partial', '途中差し替え案']]) {
    const option = review[key];
    required(option, { file: '比較素材', where: '該当箇所', finding: '所見' }, title);
    if (filled(option?.file)) {
      const path = resolve(dir, option.file.trim());
      const s = statSync(path, { throwIfNoEntry: false });
      if (!s?.isFile() || !s.size) issues.push(`${title}　比較素材が見つからないか空です`);
      if (filled(option.where)) {
        const key = JSON.stringify([process.platform === 'win32' ? path.toLowerCase() : path, option.where.trim()]);
        if (sources.has(key)) issues.push(title + '　ほかの案と同じ資料の同じ箇所です');
        sources.add(key);
      }
    }
  }
  function cover(name, fixed, labels, title) {
    const rows = Array.isArray(review[name]) ? review[name] : [];
    if (rows.length !== expected[name].length) issues.push(`${name} の件数がコマ表または指摘一覧と一致しません`);
    expected[name].forEach((r,i) => {
      if (fixed.some(k => rows[i]?.[k] !== r[k])) issues.push(title(r) + '　範囲または採用素材が一致しません');
      else required(rows[i], labels, title(r));
    });
  }
  cover('runs', ['from','to','center'], {subject:'人物',surroundings:'外周',reason:'採用理由'},
    r => `F${r.from}〜${r.to}（${r.center === 'original' ? '元のまま' : '差し替え'}）`);
  cover('joins', ['at'], {continuity:'つながり'}, r => r.at === 0 ? '冒頭→F0' : `F${r.at-1}→F${r.at}`);
  cover('jumps', ['at','before','after'], {continuity:'変速のつながり'},
    r => `F${r.at-1}→F${r.at}（素材 ${r.before}→${r.after}）`);
  cover('points', ['frame','source'], {observation:'指摘箇所の再確認'}, r => `F${r.frame}`);
  required(review, {decision:'両案の比較と選定理由',normalSpeed:'等速',frameReview:'コマ送り',remaining:'残る課題'}, '総合');
  return issues;
}

function main([action, sheet, start, end, record, ...focus]) {
  if (!record || !['init','check'].includes(action)) throw Error('使い方　init|check コマ表.csv 開始F 終了F 記録.json [指摘F ...]');
  const expected = plan(readFileSync(sheet,'utf8'), start, end, focus);
  if (action === 'init') {
    writeFileSync(record, JSON.stringify(expected,null,2) + '\n', { flag: 'wx' });
    console.log(`${record} に${expected.runs.length}区間・${expected.joins.length}境界の記録欄を作成しました`);
    return;
  }
  const review = JSON.parse(readFileSync(record,'utf8').replace(/^\uFEFF/, ''));
  const issues = check(expected, review, dirname(record));
  if (issues.length) throw Error('比較未完了\n' + issues.join('\n'));
  console.log('比較記録の範囲と記入を確認しました。作画・動きの良否は目視で判断してください');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); }
  catch (err) { console.error(err.message); process.exitCode = 1; }
}
