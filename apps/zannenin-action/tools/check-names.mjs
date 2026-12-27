// 読みこみ忘れの点検：src/ の中に、宣言も読みこみも無い名前が使われていないか。
// 使い方（apps/zannenin-action で）:
//   node tools/check-names.mjs            宣言の無い名前があれば、場所を出して、終わりの番号が 1
//   node tools/check-names.mjs --unused   読みこんだのに使っていない名前も出す（知らせるだけ。ファイルを分けたあとの、消し忘れを探す用）
// 関数をほかのファイルへ移すと、読みこみの行を1つ忘れても、その行を通るまで落ちない。めったに通らない行（珍しい弾の絵など）は、動かす検査でも残る。
// 構文の解析は、Node の中に入っている物（acorn）を借りる。Node の版を上げて読めなくなったら、下の ACORN の場所を直す。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ACORN = 'internal/deps/acorn/acorn/dist/acorn', FLAG = '--expose-internals';
const SRC = fileURLToPath(new URL('../src', import.meta.url));

// ブラウザが持っている名前のうち、Node には無い物。新しい物を使って「宣言が無い」と出たら、ここへ足す
const BROWSER = 'window document location navigator history screen localStorage sessionStorage indexedDB innerWidth innerHeight devicePixelRatio matchMedia visualViewport '
  + 'requestAnimationFrame cancelAnimationFrame getComputedStyle addEventListener removeEventListener alert confirm prompt '
  + 'Image Audio AudioContext Path2D OffscreenCanvas FontFace FileReader DOMParser KeyboardEvent HTMLElement HTMLMediaElement HTMLCanvasElement HTMLImageElement Element Node ClipboardItem';
const GLOBAL = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER.split(' '), 'arguments']);

const kids = (n) => Object.keys(n).filter((k) => k !== 'loc').flatMap((k) => n[k]).filter((c) => c && typeof c.type === 'string');
// 受けとる形（{ a, b: [c] = 1, ...d }）の中で、宣言される名前
function names(p, out) {
  if (!p) return;
  if (p.type === 'Identifier') out.add(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => names(q.value || q.argument, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((q) => names(q, out));
  else if (p.type === 'AssignmentPattern') names(p.left, out);
  else if (p.type === 'RestElement') names(p.argument, out);
}
// 文の並びの、いちばん外側で宣言される名前
function declared(list) {
  const out = new Set();
  for (const s of list) {
    const n = /^Export(Named|Default)Declaration$/.test(s.type) && s.declaration ? s.declaration : s;
    if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => names(d.id, out));
    else if (/^(Function|Class)Declaration$/.test(n.type) && n.id) out.add(n.id.name);
    else if (n.type === 'ImportDeclaration') n.specifiers.forEach((x) => out.add(x.local.name));
  }
  return out;
}

// code の中の、宣言の無い名前 [{ name, line }] と、使っていない読みこみ
export function scan(acorn, code) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const missing = [], used = new Set(), top = declared(ast.body);
  const all = (list, sc) => list.forEach((c) => walk(c, sc));
  function walk(n, sc) {
    if (!n) return;
    switch (n.type) {
      case 'Identifier': {
        const at = sc.findLast((s) => s.has(n.name));
        if (at === top) used.add(n.name); else if (!at && !GLOBAL.has(n.name)) missing.push({ name: n.name, line: n.loc.start.line });
        return;
      }
      case 'MemberExpression': walk(n.object, sc); if (n.computed) walk(n.property, sc); return;
      case 'Property': case 'MethodDefinition': case 'PropertyDefinition': if (n.computed) walk(n.key, sc); walk(n.value, sc); return;
      case 'ImportDeclaration': case 'ExportAllDeclaration': case 'MetaProperty': case 'BreakStatement': case 'ContinueStatement': return;
      case 'ExportNamedDeclaration': if (n.declaration) walk(n.declaration, sc); else if (!n.source) n.specifiers.forEach((x) => walk(x.local, sc)); return;
      case 'LabeledStatement': walk(n.body, sc); return;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
        const own = new Set(n.id ? [n.id.name] : []); n.params.forEach((p) => names(p, own));
        all([...n.params, n.body], [...sc, own]); return;
      }
      case 'ClassExpression': all([n.superClass, n.body], [...sc, new Set(n.id ? [n.id.name] : [])]); return;
      case 'CatchClause': { const own = new Set(); names(n.param, own); walk(n.body, [...sc, own]); return; }
      case 'Program': all(n.body, [...sc, top]); return;
      case 'BlockStatement': case 'StaticBlock': all(n.body, [...sc, declared(n.body)]); return;
      case 'SwitchStatement': walk(n.discriminant, sc); all(n.cases, [...sc, declared(n.cases.flatMap((c) => c.consequent))]); return;
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': all(kids(n), [...sc, declared([n.init || n.left].filter(Boolean))]); return;
      default: all(kids(n), sc);
    }
  }
  walk(ast, []);
  const unused = ast.body.filter((n) => n.type === 'ImportDeclaration').flatMap((n) => n.specifiers.filter((x) => !used.has(x.local.name)).map((x) => ({ name: x.local.name, line: x.loc.start.line })));
  return { missing, unused };
}

function main() {
  let acorn;
  try { acorn = createRequire(import.meta.url)(ACORN); } catch (e) { console.log(`× この Node（${process.version}）では、構文の解析を借りられない：${e.message}\n  tools/check-names.mjs の ACORN の場所を直す`); process.exit(1); }
  // 道具そのものが働いているか：見つける例と、見つけてはいけない例
  const bad = scan(acorn, 'import { b } from "./b.js"; function f({ x = zz }) { return x + b; } { const q = 1; } q; f.w = { k: 1 };').missing.map((m) => m.name).join();
  const good = scan(acorn, 'import a, { b as c } from "./b.js"; const [d, { e: f = a, ...g }] = c; for (const h of d) { try { f(h, g); } catch (i) { i.zz = { zz: 1 }; } } class J { zz() { return arguments[0]; } } export { J };').missing.length;
  if (bad !== 'zz,q' || good) { console.log(`× 点検の道具がこわれている（見つけた：${bad}／うその数：${good}）`); process.exit(1); }

  const files = fs.readdirSync(SRC, { recursive: true }).filter((n) => n.endsWith('.js')).sort();
  let n = 0;
  for (const f of files) {
    const r = scan(acorn, fs.readFileSync(path.join(SRC, f), 'utf8')), at = `src/${f.replaceAll(path.sep, '/')}`;
    for (const m of r.missing) { n += 1; console.log(`× ${at}:${m.line}　${m.name}（宣言も読みこみも無い）`); }
    if (process.argv.includes('--unused')) for (const m of r.unused) console.log(`・${at}:${m.line}　${m.name}（読みこんだが、使っていない）`);
  }
  console.log(`${n ? '×' : '○'} ${files.length}ファイル　宣言の無い名前 ${n}件`);
  process.exit(n ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.execArgv.includes(FLAG)) main();
  else process.exit(spawnSync(process.execPath, [FLAG, ...process.argv.slice(1)], { stdio: 'inherit' }).status ?? 1);
}
