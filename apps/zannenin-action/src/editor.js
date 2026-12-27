// ステージエディタ画面。地図は canvas に描き、上の帯・左のパレット・各種の窓は app.ui に DOM で置く。
// 取り決め：createEditorScene(app) → { enter(params), exit(), update(dt), draw(g) }
import {
  W, H, ZOOM, TILE, LEVEL_LIMITS, TILE_DEFS, ENT_DEFS, THEMES,
  blankLevel, normalizeLevel, serializeLevel, tileAt, setTile,
  drawTile, drawSlopeAt, drawTileChar, drawEntIcon, drawBackground,
} from './level.js';
import { SLOPES, PART_ENTS, cleanProp } from './stage-parts.js';
import { drawMoverPath, moverOf } from './parts-draw.js';
import { assets } from './assets.js';
import {
  listUserLevels, loadUserLevel, saveUserLevel, deleteUserLevel,
  saveDraft, loadDraft, loadDraftMeta,
  encodeShare, decodeShare, shareUrl, downloadLevelFile, readLevelFile, storageAvailable, userStages, STAGE_MAX,
} from './userlevels.js';
import { openCheck } from './editor-check.js';

const BAR_H = 52;
const PAL_W = 200;
const MAP = { x: PAL_W, y: BAR_H, w: W - PAL_W, h: H - BAR_H }; // 地図が見える領域（画面座標）
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 1.5;
const UNDO_MAX = 100;
const ENT_MAX = LEVEL_LIMITS.maxEnts;
const entW = (e) => (e.t === 'mover' ? e.wid : ENT_DEFS[e.t].w); // 置いた物の幅（マス）。動く床は、設定で変わる
// 坂のペン：横へなぞると、坂がのびる。run：1つぶんのマス（ゆるい坂は2マスで1組）、up：右へ1つ進むと、何マス上がるか
const SLOPE_RUN = { J: { run: 'J', up: 1 }, L: { run: 'L', up: -1 }, 1: { run: '12', up: 1 }, 2: { run: '12', up: 1 }, 3: { run: '34', up: -1 }, 4: { run: '34', up: -1 } };
const TILE_GROUPS = [['タイル', undefined], ['坂（横へなぞると、のびる）', 'slope'], ['からくりの床', 'trick']];
const FULL = `ステージは${STAGE_MAX}本まで。「開く」の一覧で、どれかを消すと保存できます`;
const DRAFT_DELAY = 300;
const PAN_SPEED = 900; // 矢印キーでの移動（画面上の px/秒）

const TOOLS = [
  { id: 'pen', name: 'ペン', key: 'B', icon: '✎' },
  { id: 'erase', name: '消しゴム', key: 'E', icon: '⌫' },
  { id: 'rect', name: '四角', key: 'R', icon: '▭' },
  { id: 'fill', name: '塗りつぶし', key: 'G', icon: '▩' },
  { id: 'pick', name: 'スポイト', key: 'I', icon: '◎' },
  { id: 'select', name: '選択', key: 'V', icon: '⬚' },
];
const TOOL_BY_CODE = { KeyB: 'pen', KeyE: 'erase', KeyR: 'rect', KeyG: 'fill', KeyI: 'pick', KeyV: 'select' };
const ENT_GROUPS = [['system', 'しくみ'], ['gimmick', 'しかけ'], ['enemy', '敵'], ['item', 'アイテム']];
const PAN_CODES = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};

// 画面を作り直しても編集中の内容を保つ（テストプレイから戻るとき用）。
let session = null;

function newSession(level, savedId = null, dirty = false) {
  return {
    level, savedId, dirty,
    undo: [], redo: [],
    camX: 0, camY: 0, zoom: 1,
    tool: 'pen',
    brush: { kind: 'tile', ch: '#' }, // kind: 'tile'（ch）| 'ent'（t）
    tileCh: '#', // 四角・塗りつぶしに使うタイル
  };
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// 小さな DOM 作成の手伝い。
function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c != null) e.append(c);
  return e;
}

export function createEditorScene(app) {
  const canvas = app.canvas;
  let root = null; // app.ui に足す一番外の要素
  let ui = {}; // 帯・パレットなどの参照
  let modal = null;
  let mark = null; // 検査の窓で押した場所（少しの間、地図に印を出す）
  let listeners = [];
  let draftTimer = 0;
  let toastTimer = 0;
  let testTimer = 0;
  let pointers = new Map(); // pointerId → { x, y, type }
  let drag = null; // いまのドラッグ操作
  let pinch = null; // 2本指の移動・拡大
  let hover = null; // { x, y }（画面座標）。地図の上にいないときは null
  let keys = new Set();
  let spaceDown = false;
  let selected = null; // 選択中の配置物（level.ents の要素そのもの）
  let tryFromMode = false; // 「ここから試す」で場所を選んでいる
  let assetsWereReady = false;
  let savedCanvasStyle = null;
  let propsPre = null; // 立て札などの文章を編集し始めたときの状態
  const entIds = new WeakMap(); // 設定欄を作り直すかの判定用（配置物ごとの番号）
  let nextEntId = 1;

  const S = () => session;
  const L = () => session.level;

  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    listeners.push([target, type, fn, opts]);
  }
  function sfx(name) { try { app.audio && app.audio.sfx && app.audio.sfx(name); } catch { /* 音は鳴らなくてもよい */ } }

  // ---------------------------------------------------------------- 状態と履歴
  function snapshot() { return JSON.stringify(serializeLevel(L())); }
  function restore(str) { session.level = normalizeLevel(JSON.parse(str)); selected = null; }
  function pushUndo(pre) {
    session.undo.push(pre);
    if (session.undo.length > UNDO_MAX) session.undo.shift();
    session.redo = [];
  }
  // 変更の終わりに呼ぶ。pre と違っていれば「元に戻す」に積む。
  function commit(pre) {
    if (pre == null) return false;
    if (snapshot() === pre) return false;
    pushUndo(pre);
    markDirty();
    return true;
  }
  function markDirty() {
    session.dirty = true;
    scheduleDraft();
    syncBar();
  }
  function undo() {
    if (!session.undo.length) return;
    session.redo.push(snapshot());
    restore(session.undo.pop());
    afterHistory();
  }
  function redo() {
    if (!session.redo.length) return;
    session.undo.push(snapshot());
    restore(session.redo.pop());
    afterHistory();
  }
  function afterHistory() {
    drag = null;
    session.dirty = true;
    scheduleDraft();
    clampCam();
    syncBar();
    syncProps();
    sfx('ui_move');
  }

  function scheduleDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, DRAFT_DELAY);
  }
  function flushDraft() {
    clearTimeout(draftTimer);
    draftTimer = 0;
    if (!session) return;
    saveDraft(serializeLevel(L()), { savedId: session.savedId, dirty: session.dirty });
  }

  // 新しいステージを開いたとき（新規・開く・読み込み）。
  function replaceLevel(level, savedId, dirty) {
    const keep = session;
    session = newSession(normalizeLevel(level), savedId, dirty);
    if (keep) { session.tool = keep.tool; session.brush = keep.brush; session.tileCh = keep.tileCh; }
    selected = null;
    drag = null;
    resetCam();
    flushDraft();
    syncBar();
    syncProps();
    drawPaletteIcons();
  }

  // ---------------------------------------------------------------- カメラ
  function resetCam() {
    const lv = L();
    const z = clamp(Math.min(1, (MAP.h - 32) / (lv.h * TILE)), 0.5, ZOOM_MAX);
    session.zoom = z;
    session.camX = -(MAP.x + 16) / z;
    session.camY = lv.h * TILE - (H - 16) / z;
    clampCam();
  }
  function clampCam() {
    const s = S(), lv = L(), z = s.zoom;
    const m = TILE * 2;
    s.camX = clamp(s.camX, m - W / z, lv.w * TILE - m - MAP.x / z);
    s.camY = clamp(s.camY, m - H / z, lv.h * TILE - m - MAP.y / z);
  }
  function toWorld(sx, sy) { const s = S(); return { x: sx / s.zoom + s.camX, y: sy / s.zoom + s.camY }; }
  function cellAt(sx, sy) { const w = toWorld(sx, sy); return { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) }; }
  function zoomAt(sx, sy, z) {
    const s = S();
    const nz = clamp(z, ZOOM_MIN, ZOOM_MAX);
    const w = toWorld(sx, sy);
    s.zoom = nz;
    s.camX = w.x - sx / nz;
    s.camY = w.y - sy / nz;
    clampCam();
  }
  function inMap(p) { return p.x >= MAP.x && p.x < W && p.y >= MAP.y && p.y < H; }
  function inLevel(c) { return c.x >= 0 && c.y >= 0 && c.x < L().w && c.y < L().h; }

  // ---------------------------------------------------------------- 編集の操作
  function entCovers(e, cx, cy) {
    const d = ENT_DEFS[e.t];
    return cx >= e.x && cx < e.x + entW(e) && cy <= e.y && cy > e.y - d.h;
  }
  function topEntAt(c) {
    const ents = L().ents;
    for (let i = ents.length - 1; i >= 0; i -= 1) if (entCovers(ents[i], c.x, c.y)) return ents[i];
    return null;
  }
  // 置く位置（左下のタイル）。カーソルのマスが下の段の中央に来るようにする。
  function entSpot(t, c) {
    const d = ENT_DEFS[t], lv = L();
    return {
      x: clamp(c.x - Math.floor((d.w - 1) / 2), 0, Math.max(0, lv.w - d.w)),
      y: clamp(c.y, Math.min(d.h - 1, lv.h - 1), lv.h - 1),
    };
  }
  function placeEnt(t, c) {
    if (!inLevel(c)) return null;
    const d = ENT_DEFS[t], lv = L();
    const p = entSpot(t, c);
    if (lv.ents.some((e) => e.t === t && e.x === p.x && e.y === p.y)) return null;
    if (d.unique) lv.ents = lv.ents.filter((e) => e.t !== t);
    if (lv.ents.length >= ENT_MAX) { toast(`配置物は${ENT_MAX}個までです`); return null; }
    const o = { t, x: p.x, y: p.y };
    if (d.props) for (const [k, pd] of Object.entries(d.props)) o[k] = pd.default;
    lv.ents.push(o);
    return o;
  }
  function paintCell(c, ch) {
    if (!inLevel(c)) return;
    if (tileAt(L(), c.x, c.y) !== ch) setTile(L(), c.x, c.y, ch);
  }
  // 坂を、始めのマス a から、横へなぞった所 c まで置く。上っていく坂は、下の空きを地面で埋める（始めの高さまで）
  function paintSlope(a, c, ch) {
    const { run, up } = SLOPE_RUN[ch], n = run.length, k1 = Math.floor((c.x - a.x) / n);
    for (let k = Math.min(0, k1); k <= Math.max(0, k1); k += 1) {
      for (let i = 0; i < n; i += 1) {
        const x = a.x + k * n + i, y = a.y - k * up;
        paintCell({ x, y }, run[i]);
        for (let yy = y + 1; yy <= a.y; yy += 1) if (inLevel({ x, y: yy }) && tileAt(L(), x, yy) === '.') paintCell({ x, y: yy }, '#');
      }
    }
  }
  function eraseCell(c) {
    if (!inLevel(c)) return;
    const lv = L();
    const before = lv.ents.length;
    lv.ents = lv.ents.filter((e) => !entCovers(e, c.x, c.y));
    if (lv.ents.length !== before && selected && !lv.ents.includes(selected)) { selected = null; syncProps(); }
    paintCell(c, '.');
  }
  // a から b まで、マスを飛ばさずに fn を呼ぶ（速いドラッグでも線が切れないように）。
  function eachCellOnLine(a, b, fn) {
    let x0 = a.x, y0 = a.y;
    const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
    const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 2000; i += 1) {
      fn({ x: x0, y: y0 });
      if (x0 === b.x && y0 === b.y) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function fillRect(a, b, ch) {
    const lv = L();
    const x0 = clamp(Math.min(a.x, b.x), 0, lv.w - 1), x1 = clamp(Math.max(a.x, b.x), 0, lv.w - 1);
    const y0 = clamp(Math.min(a.y, b.y), 0, lv.h - 1), y1 = clamp(Math.max(a.y, b.y), 0, lv.h - 1);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) setTile(lv, x, y, ch);
  }
  function floodFill(c, ch) {
    if (!inLevel(c)) return;
    const lv = L();
    const target = lv.tiles[c.y][c.x];
    if (target === ch) return;
    const stack = [c.x, c.y];
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      if (x < 0 || y < 0 || x >= lv.w || y >= lv.h || lv.tiles[y][x] !== target) continue;
      lv.tiles[y][x] = ch;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }
  function pickAt(c) {
    const e = topEntAt(c);
    if (e) { setBrush({ kind: 'ent', t: e.t }); return; }
    if (!inLevel(c)) return;
    setBrush({ kind: 'tile', ch: L().tiles[c.y][c.x] });
  }
  function deleteSelected() {
    if (!selected) return;
    const pre = snapshot();
    L().ents = L().ents.filter((e) => e !== selected);
    selected = null;
    commit(pre);
    syncProps();
    sfx('ui_cancel');
  }

  // 大きさの変更。幅は右端、高さは上端を増減する。
  function resizeLevel(nw, nh) {
    const lv = L(), lim = LEVEL_LIMITS;
    nw = clamp(Math.round(Number(nw) || lv.w), lim.minW, lim.maxW);
    nh = clamp(Math.round(Number(nh) || lv.h), lim.minH, lim.maxH);
    if (nw * nh > lim.maxCells) {
      if (nh !== lv.h) nh = Math.max(lim.minH, Math.floor(lim.maxCells / nw)); else nw = Math.max(lim.minW, Math.floor(lim.maxCells / nh));
      toast(`広さは、幅×高さで ${lim.maxCells.toLocaleString()} マスまでです`, 2200, true);
    }
    if (nw === lv.w && nh === lv.h) { syncBar(); return; }
    const pre = snapshot();
    // 幅：右端を足す（地面は右へ続ける）か削る。
    if (nw !== lv.w) {
      for (const row of lv.tiles) {
        if (nw < row.length) row.length = nw;
        else { const last = row[row.length - 1] === '#' ? '#' : '.'; while (row.length < nw) row.push(last); }
      }
      lv.ents = lv.ents.filter((e) => e.x < nw);
      for (const e of lv.ents) { const d = ENT_DEFS[e.t]; if (e.x + d.w > nw) e.x = Math.max(0, nw - d.w); }
      lv.w = nw;
    }
    // 高さ：上端に空の行を足すか、上から削る。配置物は地面と一緒に動く。
    if (nh !== lv.h) {
      const dh = nh - lv.h;
      if (dh > 0) for (let i = 0; i < dh; i += 1) lv.tiles.unshift(new Array(lv.w).fill('.'));
      else lv.tiles.splice(0, -dh);
      for (const e of lv.ents) e.y += dh;
      lv.ents = lv.ents.filter((e) => e.y >= 0);
      lv.h = nh;
      session.camY += dh * TILE;
    }
    if (selected && !lv.ents.includes(selected)) selected = null;
    commit(pre);
    clampCam();
    syncProps();
  }

  function setTool(id, quiet) {
    if (!TOOLS.some((t) => t.id === id)) return;
    session.tool = id;
    tryFromMode = false;
    if (id !== 'select' && selected) { selected = null; syncProps(); }
    // 四角・塗りつぶしはタイルだけを扱う。
    if (id === 'rect' || id === 'fill') {
      if (SLOPES[session.tileCh]) session.tileCh = '#'; // 坂は、ペンでだけ置く
      if (session.brush.kind !== 'tile' || SLOPES[session.brush.ch]) session.brush = { kind: 'tile', ch: session.tileCh };
    }
    if (!quiet) sfx('ui_move');
    syncPalette();
  }
  function setBrush(b) {
    session.brush = b;
    if (b.kind === 'tile') session.tileCh = b.ch;
    if (b.kind === 'ent' || SLOPES[b.ch] || session.tool === 'pick' || session.tool === 'select' || session.tool === 'erase') setTool('pen', true);
    sfx('ui_move');
    syncPalette();
  }

  // ---------------------------------------------------------------- ポインタ
  function onPointerDown(e) {
    const p = app.toLogical(e);
    pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 捕まえられなくてもよい */ }
    if (modal) return;
    e.preventDefault();
    if (e.pointerType === 'touch' && pointers.size >= 2) {
      cancelDrag(true); // 1本目で描き始めていた分は取り消す
      startPinch();
      return;
    }
    if (pinch || (drag && drag.kind === 'none')) return;
    if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceDown)) {
      drag = { kind: 'pan', sx: p.x, sy: p.y, camX: session.camX, camY: session.camY };
      return;
    }
    if (e.button !== 0 || !inMap(p)) return;
    hover = p;
    startTool(p);
  }

  function startTool(p) {
    const c = cellAt(p.x, p.y);
    const s = S();
    if (tryFromMode) {
      tryFromMode = false;
      if (inLevel(c)) testPlay({ x: c.x, y: c.y });
      return;
    }
    switch (s.tool) {
      case 'pen':
        if (s.brush.kind === 'tile' && SLOPES[s.brush.ch]) { drag = { kind: 'slope', pre: snapshot(), a: c, last: c }; paintSlope(c, c, s.brush.ch); } else if (s.brush.kind === 'tile') { drag = { kind: 'paint', pre: snapshot(), last: c }; paintCell(c, s.brush.ch); }
        else {
          drag = { kind: 'place', pre: snapshot(), last: c };
          const o = placeEnt(s.brush.t, c);
          if (o && ENT_DEFS[o.t].props) { selected = o; syncProps(); }
        }
        break;
      case 'erase':
        drag = { kind: 'erase', pre: snapshot(), last: c };
        eraseCell(c);
        break;
      case 'rect':
        drag = { kind: 'rect', a: c, b: c };
        break;
      case 'fill': {
        const pre = snapshot();
        floodFill(c, s.tileCh);
        commit(pre);
        break;
      }
      case 'pick':
        pickAt(c);
        break;
      case 'select': {
        const hit = topEntAt(c);
        selected = hit;
        if (hit) drag = { kind: 'move', pre: snapshot(), ent: hit, ox: c.x - hit.x, oy: c.y - hit.y };
        syncProps();
        break;
      }
      default: break;
    }
  }

  function onPointerMove(e) {
    const p = app.toLogical(e);
    const pt = pointers.get(e.pointerId);
    if (pt) { pt.x = p.x; pt.y = p.y; }
    if (pinch) { updatePinch(); return; }
    hover = inMap(p) && !modal ? p : (drag ? p : null);
    if (!drag) return;
    const c = cellAt(p.x, p.y);
    switch (drag.kind) {
      case 'pan': {
        const z = session.zoom;
        session.camX = drag.camX - (p.x - drag.sx) / z;
        session.camY = drag.camY - (p.y - drag.sy) / z;
        clampCam();
        break;
      }
      case 'paint':
        eachCellOnLine(drag.last, c, (q) => paintCell(q, session.brush.ch));
        drag.last = c;
        break;
      case 'slope': // なぞり直せるように、始めの状態から描き直す
        if (c.x !== drag.last.x) { const q = drag; restore(q.pre); drag = q; paintSlope(q.a, c, session.brush.ch); drag.last = c; }
        break;
      case 'erase':
        eachCellOnLine(drag.last, c, eraseCell);
        drag.last = c;
        break;
      case 'place':
        if (c.x !== drag.last.x || c.y !== drag.last.y) {
          const t = session.brush.t, d = ENT_DEFS[t];
          if (d.unique) placeEnt(t, c); // 唯一の物は動かす
          else {
            // なぞったマスごとに置く。同じ種類と重なる所には置かない（大きい物は間隔があく）。
            eachCellOnLine(drag.last, c, (q) => {
              const p = entSpot(t, q);
              if (!L().ents.some((o) => o.t === t && Math.abs(o.x - p.x) < d.w && Math.abs(o.y - p.y) < d.h)) placeEnt(t, q);
            });
          }
          drag.last = c;
        }
        break;
      case 'rect':
        drag.b = c;
        break;
      case 'move': {
        const d = ENT_DEFS[drag.ent.t], lv = L();
        drag.ent.x = clamp(c.x - drag.ox, 0, Math.max(0, lv.w - entW(drag.ent)));
        drag.ent.y = clamp(c.y - drag.oy, Math.min(d.h - 1, lv.h - 1), lv.h - 1);
        syncProps();
        break;
      }
      default: break;
    }
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* なにもしない */ }
    if (pinch) {
      if (pointers.size < 2) { pinch = null; drag = pointers.size ? { kind: 'none' } : null; }
      return;
    }
    if (pointers.size === 0 || e.type === 'pointercancel') finishDrag();
    if (e.pointerType !== 'mouse') hover = null;
  }

  function finishDrag() {
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.kind === 'paint' || d.kind === 'slope' || d.kind === 'erase' || d.kind === 'place' || d.kind === 'move') commit(d.pre);
    else if (d.kind === 'rect') {
      const pre = snapshot();
      fillRect(d.a, d.b, session.tileCh);
      commit(pre);
    }
  }
  function cancelDrag(revert) {
    const d = drag;
    drag = null;
    if (revert && d && d.pre && snapshot() !== d.pre) { restore(d.pre); syncProps(); }
  }

  function startPinch() {
    const [a, b] = [...pointers.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: session.zoom, world: toWorld(mx, my) };
    hover = null;
  }
  function updatePinch() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return;
    const [a, b] = pts;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const z = clamp(pinch.z0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0), ZOOM_MIN, ZOOM_MAX);
    session.zoom = z;
    session.camX = pinch.world.x - mx / z;
    session.camY = pinch.world.y - my / z;
    clampCam();
  }

  function onWheel(e) {
    e.preventDefault();
    if (modal) return;
    const p = app.toLogical(e);
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoomAt(p.x, p.y, session.zoom * Math.exp(-dy * 0.0015));
  }

  // ---------------------------------------------------------------- キーボード
  function isTyping(t) {
    if (!t) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
  }
  function onKeyDown(e) {
    if (isTyping(e.target)) return;
    if (modal) { if (e.key === 'Escape') closeModal(); return; }
    const ctrl = e.ctrlKey || e.metaKey;
    const code = e.code;
    if (ctrl) {
      if (code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (code === 'KeyY') { e.preventDefault(); redo(); }
      else if (code === 'KeyS') { e.preventDefault(); save(); }
      return;
    }
    if (e.altKey) return;
    // ボタンにフォーカスがあるときの Enter・スペースはボタンに任せない（地図の操作にする）。
    if (code === 'Space') { e.preventDefault(); spaceDown = true; return; }
    if (PAN_CODES[code]) { e.preventDefault(); keys.add(code); return; }
    const digit = /^(Digit|Numpad)([1-6])$/.exec(code);
    if (digit) { setTool(TOOLS[Number(digit[2]) - 1].id); return; }
    if (TOOL_BY_CODE[code]) { setTool(TOOL_BY_CODE[code]); return; }
    if (code === 'KeyP' || e.key === 'Enter') { e.preventDefault(); testPlay(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
    if (e.key === 'Escape') {
      if (tryFromMode) { tryFromMode = false; syncBar(); }
      else if (drag && drag.kind === 'rect') drag = null;
      else if (selected) { selected = null; syncProps(); }
    }
  }
  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
    keys.delete(e.code);
  }
  function onBlur() { keys.clear(); spaceDown = false; }

  // ---------------------------------------------------------------- 上の帯の操作
  function save() {
    const id = saveUserLevel(serializeLevel(L()), session.savedId);
    if (!id) { sfx('ui_cancel'); toast(FULL, 3200, true); return; } // 編集中の内容は、下書きに残っている
    session.savedId = id;
    session.dirty = false;
    flushDraft();
    syncBar();
    sfx('ui_ok');
    toast(storageAvailable() ? '保存しました' : '保存しました（この端末では保存先が使えないため、ページを閉じると消えます）');
  }
  function confirmDiscard(msg) {
    if (!session.dirty) return true;
    return window.confirm(msg);
  }
  function newLevel() {
    if (!confirmDiscard('保存していない変更があります。破棄して新しく作りますか？')) return;
    replaceLevel(blankLevel(), null, false);
    sfx('ui_ok');
    toast('新しいステージ');
  }
  function goHome() {
    if (!confirmDiscard('保存していない変更があります。ホームへ戻りますか？\n（編集中の内容は下書きとして残ります）')) return;
    sfx('ui_cancel');
    flushDraft();
    app.go('home', { at: 'editor' });
  }
  function levelIssues() {
    const ents = L().ents;
    const out = [];
    if (!ents.some((e) => e.t === 'start')) out.push('スタートがありません（左端の地面の上から始まります）');
    if (!ents.some((e) => e.t === 'goal' || e.t.startsWith('boss'))) out.push(ents.some((e) => ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy') ? 'ゴールもボスもありません（敵を全部たおすとクリアになります）' : 'ゴールもボスも敵もありません（クリアできません）');
    return out;
  }
  // テストプレイ。注意があれば少しだけ見せてから始める（止めはしない）。
  function testPlay(startAt) {
    if (modal) return;
    if (testTimer) { clearTimeout(testTimer); testTimer = 0; launchPlay(startAt); return; }
    const issues = levelIssues();
    if (issues.length) {
      toast('注意：' + issues.join(' / '), 1600, true);
      testTimer = setTimeout(() => { testTimer = 0; launchPlay(startAt); }, 1100);
      return;
    }
    launchPlay(startAt);
  }
  function launchPlay(startAt) {
    flushDraft();
    sfx('ui_ok');
    app.go('play', {
      level: serializeLevel(L()),
      from: 'editor',
      startAt: startAt || undefined,
      onExit: () => app.go('editor', { resume: true }),
    });
  }

  // ---------------------------------------------------------------- DOM（帯・パレット・窓）
  function btn(label, title, fn, cls = '') {
    return el('button', {
      type: 'button', class: `ze-btn ${cls}`, title,
      onclick: (e) => { e.currentTarget.blur(); fn(e); },
    }, label);
  }

  function buildDom() {
    ensureCss();
    root = el('div', { class: 'ze-root' });

    // 上の帯
    const name = el('input', { class: 'ze-name', type: 'text', maxlength: '40', title: 'ステージ名' });
    let namePre = null;
    name.addEventListener('focus', () => { namePre = snapshot(); });
    name.addEventListener('input', () => { if (namePre == null) namePre = snapshot(); L().name = name.value.slice(0, 40); });
    name.addEventListener('change', () => { L().name = name.value.trim().slice(0, 40) || '名前のないステージ'; commit(namePre ?? snapshot()); namePre = null; syncBar(); });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') name.blur(); });

    const theme = el('select', { class: 'ze-select', title: '舞台' },
      Object.entries(THEMES).map(([id, t]) => el('option', { value: id, text: t.name })));
    theme.addEventListener('change', () => {
      const pre = snapshot();
      L().theme = theme.value;
      commit(pre);
      drawPaletteIcons();
      theme.blur();
    });

    const sizeBox = (label, key, title) => {
      const input = el('input', { class: 'ze-num', type: 'number', title });
      input.addEventListener('change', () => {
        const v = Number(input.value);
        if (key === 'w') resizeLevel(v, L().h); else resizeLevel(L().w, v);
        input.blur();
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
      const step = (d) => (ev) => {
        const n = (ev.shiftKey ? 10 : 1) * d;
        if (key === 'w') resizeLevel(L().w + n, L().h); else resizeLevel(L().w, L().h + n);
      };
      ui[key] = input;
      return el('div', { class: 'ze-size', title }, [
        el('span', { class: 'ze-size-label', text: label }),
        btn('−', `${title}を減らす（Shift で10ずつ）`, step(-1), 'ze-mini'),
        input,
        btn('＋', `${title}を増やす（Shift で10ずつ）`, step(1), 'ze-mini'),
      ]);
    };

    ui.name = name;
    ui.theme = theme;
    ui.undo = btn('↶', '元に戻す（Ctrl+Z）', undo, 'ze-icon');
    ui.redo = btn('↷', 'やり直す（Ctrl+Y）', redo, 'ze-icon');
    ui.test = btn('▶ テスト', 'テストプレイ（P / Enter）', () => testPlay(), 'ze-primary');
    ui.tryFrom = btn('ここから', 'ここから試す：押してから地図の場所をクリック', () => {
      tryFromMode = !tryFromMode;
      if (tryFromMode) toast('試したい場所を地図でクリック（Esc でやめる）');
      syncBar();
    });
    ui.save = btn('保存', '保存（Ctrl+S）', save);
    const bar = el('div', { class: 'ze-bar' }, [
      name, theme,
      sizeBox('幅', 'w', '幅（右端）'), sizeBox('高', 'h', '高さ（上端）'),
      ui.undo, ui.redo, ui.test, ui.tryFrom, ui.save,
      btn('開く', '保存したステージを開く', openOpenDialog),
      btn('新規', '新しいステージ', newLevel),
      btn('検査', '形の間違いと、ゴールまで行けるかを調べる', () => { sfx('ui_ok'); openCheck(checkHost, normalizeLevel(serializeLevel(L()))); }),
      btn('共有', '共有URL・ファイル', openShareDialog),
      btn('ホーム', 'ホームへ戻る', goHome, 'ze-quiet'),
    ]);

    // 左のパレット
    const pal = el('div', { class: 'ze-palette' });
    const toolGrid = el('div', { class: 'ze-tools' });
    ui.toolBtns = {};
    TOOLS.forEach((t, i) => {
      const b = btn([el('span', { class: 'ze-tool-icon', text: t.icon }), el('span', { text: t.name })],
        `${t.name}（${i + 1} / ${t.key}）`, () => setTool(t.id), 'ze-tool');
      ui.toolBtns[t.id] = b;
      toolGrid.append(b);
    });
    pal.append(toolGrid);

    ui.items = []; // { kind, key, btn, canvas }
    const section = (title, items) => {
      pal.append(el('div', { class: 'ze-sec', text: title }));
      const box = el('div', { class: 'ze-items' });
      for (const it of items) {
        const cv = el('canvas', { width: '64', height: '64', class: 'ze-item-cv' });
        const b = btn([cv, el('span', { class: 'ze-item-name', text: it.name })], it.name,
          () => setBrush(it.kind === 'tile' ? { kind: 'tile', ch: it.key } : { kind: 'ent', t: it.key }), 'ze-item');
        ui.items.push({ ...it, btn: b, canvas: cv });
        box.append(b);
      }
      pal.append(box);
    };
    // 坂は、組で置くので（SLOPE_RUN）、1組につき1つだけ並べる
    const SLOPE_NAMES = { J: '急な坂 ◢', L: '急な坂 ◣', 1: 'ゆるい坂 ◢（2マス）', 3: 'ゆるい坂 ◣（2マス）' };
    for (const [label, g] of TILE_GROUPS) section(label, TILE_DEFS.filter((t) => t.group === g && !(t.slope && !SLOPE_NAMES[t.ch])).map((t) => ({ kind: 'tile', key: t.ch, name: SLOPE_NAMES[t.ch] || t.name })));
    for (const [g, label] of ENT_GROUPS) {
      section(label, Object.entries(ENT_DEFS).filter(([, d]) => d.group === g && !d.hidden).map(([k, d]) => ({ kind: 'ent', key: k, name: d.name + (d.unique ? '（1つ）' : '') })));
    }
    pal.append(el('div', { class: 'ze-help', text: '右ドラッグ・スペース＋ドラッグ・矢印/WASD：移動　ホイール：拡大縮小　Delete：選んだ物を消す' }));

    // 選んだ配置物の設定欄
    ui.props = el('div', { class: 'ze-props', hidden: true });
    ui.toast = el('div', { class: 'ze-toast', hidden: true });

    root.append(bar, pal, ui.props, ui.toast);
    app.ui.append(root);
    drawPaletteIcons();
  }

  function ensureCss() {
    if (document.querySelector('link[data-ze-css]')) return;
    const href = new URL('../css/editor.css', import.meta.url).href;
    if ([...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href.split('?')[0] === href)) return; // 公開物では index.html 側に ?v=… が付く
    document.head.append(el('link', { rel: 'stylesheet', href, 'data-ze-css': '1' }));
  }

  function drawPaletteIcons() {
    if (!ui.items) return;
    const theme = L().theme;
    for (const it of ui.items) {
      const g = it.canvas.getContext('2d');
      g.clearRect(0, 0, 64, 64);
      if (it.kind === 'tile') {
        if (it.key === '.') {
          g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.setLineDash([6, 5]);
          g.strokeRect(8, 8, 48, 48); g.setLineDash([]);
          g.beginPath(); g.moveTo(18, 18); g.lineTo(46, 46); g.moveTo(46, 18); g.lineTo(18, 46); g.stroke();
        } else if (SLOPES[it.key]) {
          const { run } = SLOPE_RUN[it.key];
          g.save(); g.beginPath(); g.rect(0, 0, 64, 64); g.clip();
          if (run.length === 2) { g.translate(0, 16); g.scale(0.5, 0.5); }
          [...run].forEach((c, i) => drawTileChar(g, theme, c, i * 64, 0, true));
          g.restore();
        } else drawTileChar(g, theme, it.key, 0, 0, true);
      } else {
        const d = ENT_DEFS[it.key];
        const size = 54 / Math.max(d.w, d.h);
        try { drawEntIcon(g, it.key, 32, 60, size); } catch { /* 絵が描けなくても名前は出る */ }
      }
    }
  }

  function syncPalette() {
    if (!ui.toolBtns) return;
    for (const [id, b] of Object.entries(ui.toolBtns)) b.classList.toggle('ze-on', session.tool === id);
    const br = session.brush;
    for (const it of ui.items) {
      const on = it.kind === br.kind && (it.kind === 'tile' ? it.key === (SLOPES[br.ch] ? SLOPE_RUN[br.ch].run[0] : br.ch) : it.key === br.t);
      it.btn.classList.toggle('ze-on', on);
      // 四角・塗りつぶしで使うタイル（ペンの道具が配置物でも分かるように）
      it.btn.classList.toggle('ze-sub', it.kind === 'tile' && it.key === session.tileCh && !on);
    }
  }

  function syncBar() {
    if (!ui.name) return;
    const lv = L();
    if (document.activeElement !== ui.name) ui.name.value = lv.name;
    ui.theme.value = lv.theme;
    if (document.activeElement !== ui.w) ui.w.value = lv.w;
    if (document.activeElement !== ui.h) ui.h.value = lv.h;
    ui.w.min = LEVEL_LIMITS.minW; ui.w.max = LEVEL_LIMITS.maxW;
    ui.h.min = LEVEL_LIMITS.minH; ui.h.max = LEVEL_LIMITS.maxH;
    ui.undo.disabled = !session.undo.length;
    ui.redo.disabled = !session.redo.length;
    ui.save.textContent = session.dirty ? '保存●' : '保存';
    ui.save.classList.toggle('ze-dirty', session.dirty);
    ui.tryFrom.classList.toggle('ze-on', tryFromMode);
    syncPalette();
  }

  // 選んだ配置物の欄（名前・位置・props の編集・削除）
  function syncProps() {
    const box = ui.props;
    if (!box) return;
    if (!selected || !L().ents.includes(selected)) {
      if (selected) selected = null;
      box.hidden = true;
      box.replaceChildren();
      propsPre = null;
      return;
    }
    const d = ENT_DEFS[selected.t];
    if (!entIds.has(selected)) entIds.set(selected, nextEntId++);
    const sig = String(entIds.get(selected));
    const pos = `位置 ${selected.x}, ${selected.y}`;
    if (box.dataset.sig === sig && !box.hidden) { // 位置の表示だけ更新（入力中の欄を作り直さない）
      const p = box.querySelector('.ze-props-pos');
      if (p) p.textContent = pos;
      return;
    }
    box.dataset.sig = sig;
    box.hidden = false;
    const kids = [
      el('div', { class: 'ze-props-head' }, [el('b', { text: d.name }), el('span', { class: 'ze-props-pos', text: pos })]),
    ];
    if (d.note && PART_ENTS[selected.t]) kids.push(el('div', { class: 'ze-props-note', text: d.note }));
    if (d.props) {
      const target = selected, grid = el('div', { class: 'ze-props-grid' });
      // 値を変えて、「元に戻す」に積む
      const change = (k, pd, v) => { const pre = snapshot(); target[k] = cleanProp(pd, v); commit(pre); return target[k]; };
      for (const [k, pd] of Object.entries(d.props)) {
        const label = el('span', { class: 'ze-props-label', text: pd.label || k });
        if (pd.type === 'num') {
          const input = el('input', { class: 'ze-num', type: 'number', inputmode: 'decimal', min: pd.min, max: pd.max, step: pd.step });
          input.value = target[k];
          input.addEventListener('change', () => { input.value = change(k, pd, input.value); });
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
          const step = (n) => () => { input.value = change(k, pd, Number(target[k]) + n * pd.step); };
          grid.append(label, el('div', { class: 'ze-size' }, [btn('−', '減らす', step(-1), 'ze-mini'), input, btn('＋', '増やす', step(1), 'ze-mini')]));
        } else if (pd.type === 'pick') {
          const sel = el('select', { class: 'ze-select' }, pd.options.map(([v, name]) => el('option', { value: v, text: name })));
          sel.value = target[k];
          sel.addEventListener('change', () => { change(k, pd, sel.value); sel.blur(); });
          grid.append(label, sel);
        } else {
          const input = pd.type === 'text'
            ? el('textarea', { class: 'ze-text', maxlength: '200', rows: '3' })
            : el('input', { class: 'ze-text', type: 'text', maxlength: '200' });
          input.value = target[k] ?? pd.default ?? '';
          input.addEventListener('focus', () => { propsPre = snapshot(); });
          input.addEventListener('input', () => { if (propsPre == null) propsPre = snapshot(); target[k] = input.value.slice(0, 200); });
          input.addEventListener('change', () => { commit(propsPre); propsPre = null; });
          kids.push(label, input);
        }
      }
      if (grid.childNodes.length) kids.push(grid);
    }
    kids.push(el('div', { class: 'ze-row' }, [
      btn('削除', '選んだ物を消す（Delete）', deleteSelected, 'ze-danger'),
      btn('閉じる', '選ぶのをやめる', () => { selected = null; syncProps(); }),
    ]));
    box.replaceChildren(...kids);
  }

  function toast(msg, ms = 1800, warn = false) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.hidden = false;
    ui.toast.classList.toggle('ze-warn', warn);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (ui.toast) ui.toast.hidden = true; }, ms);
  }

  // ---- 窓（開く・共有） ----
  function openModal(title, body) {
    closeModal();
    const box = el('div', { class: 'ze-modal' }, [
      el('div', { class: 'ze-modal-head' }, [el('b', { text: title }), btn('✕', '閉じる（Esc）', () => { sfx('ui_cancel'); closeModal(); }, 'ze-icon')]),
      body,
    ]);
    modal = el('div', { class: 'ze-overlay', onpointerdown: (e) => { if (e.target === modal) { sfx('ui_cancel'); closeModal(); } } }, box);
    root.append(modal);
    drag = null;
    hover = null;
  }
  function closeModal() {
    if (modal) modal.remove();
    modal = null;
  }

  function openOpenDialog() {
    sfx('ui_ok');
    const list = el('div', { class: 'ze-list' }), count = el('p', { class: 'ze-note' });
    const render = () => {
      const items = listUserLevels();
      count.textContent = `${items.filter((it) => it.mine).length} / ${STAGE_MAX}本`;
      if (!items.length) { list.replaceChildren(el('p', { class: 'ze-empty', text: 'まだ保存したステージはありません。' })); return; }
      list.replaceChildren(...items.map((it) => {
        const date = new Date(it.updatedAt);
        const when = Number.isFinite(date.getTime()) ? `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '';
        const isCur = it.id === session.savedId;
        return el('div', { class: `ze-list-row${isCur ? ' ze-cur' : ''}` }, [
          el('div', { class: 'ze-list-main' }, [
            el('b', { text: it.name + (isCur ? '（編集中）' : '') }),
            el('span', { text: `${(THEMES[it.theme] || {}).name || it.theme}　${it.w}×${it.h}　${when}${it.away ? '　クラウドにはまだ無い' : ''}` }),
          ]),
          btn('開く', 'このステージを開く', () => {
            if (!confirmDiscard('保存していない変更があります。破棄して開きますか？')) return;
            const lv = loadUserLevel(it.id);
            if (!lv) { toast('読み込めませんでした', 1800, true); render(); return; }
            replaceLevel(lv, it.id, false);
            closeModal();
            sfx('ui_ok');
            toast(`「${L().name}」を開きました`);
          }, 'ze-primary'),
          btn('複製', 'コピーを作る', () => {
            const lv = loadUserLevel(it.id);
            if (!lv) return;
            lv.name = `${String(lv.name || '').slice(0, 34)}のコピー`;
            if (!saveUserLevel(lv)) { sfx('ui_cancel'); toast(FULL, 3200, true); return; }
            sfx('ui_ok');
            render();
          }),
          btn('削除', '保存したステージを消す', () => {
            if (!window.confirm(`「${it.name}」を削除します。元に戻せません。よろしいですか？`)) return;
            deleteUserLevel(it.id);
            if (session.savedId === it.id) { session.savedId = null; session.dirty = true; scheduleDraft(); syncBar(); }
            sfx('ui_cancel');
            render();
          }, 'ze-danger'),
        ]);
      }));
    };
    render();
    const note = storageAvailable() ? null : el('p', { class: 'ze-note', text: 'この端末では保存先（localStorage）が使えません。保存はページを閉じるまでの間だけ残ります。' });
    openModal('保存したステージ', el('div', { class: 'ze-modal-body' }, [note, count, list]));
  }

  function openShareDialog() {
    sfx('ui_ok');
    const urlBox = el('textarea', { class: 'ze-code', readonly: true, rows: '3', placeholder: '共有URLを作っています…' });
    const info = el('div', { class: 'ze-note' });
    const copyBtn = btn('共有URLをコピー', '共有URLをクリップボードへ', async () => {
      if (!urlBox.value) return;
      let ok = false;
      try { await navigator.clipboard.writeText(urlBox.value); ok = true; } catch { /* 下で別の方法を試す */ }
      if (!ok) { urlBox.focus(); urlBox.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
      toast(ok ? 'コピーしました' : 'コピーできませんでした。欄を選んで手でコピーしてください', 1800, !ok);
      if (ok) sfx('ui_ok');
    }, 'ze-primary');
    encodeShare(serializeLevel(L())).then((code) => {
      urlBox.value = shareUrl(code);
      info.textContent = `共有コード ${code.length.toLocaleString()} 文字${code.startsWith('j1.') ? '（このブラウザでは圧縮できないため長めです）' : ''}`;
    }).catch((err) => { info.textContent = `共有URLを作れませんでした：${err.message}`; });

    const fileInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      try { loadExternal(await readLevelFile(f), 'ファイルから読み込みました'); } catch (err) { toast(err.message || '読み込めませんでした', 2200, true); }
    });
    const codeIn = el('textarea', { class: 'ze-code', rows: '3', placeholder: '共有コード・共有URL・ステージのJSON（AIに作ってもらった文字）を貼り付け' });
    const loadCode = btn('貼り付けた文字を読み込む', '貼り付けた共有コードやJSONを読み込む', async () => {
      try { loadExternal(await decodeShare(codeIn.value), '貼り付けた文字から読み込みました'); } catch (err) { toast(err.message || '読み込めませんでした', 2200, true); }
    });

    // AIに渡す手引き。押したらすぐコピーできるように、窓を開いた時に読んでおく
    let guide = null;
    const guideReady = fetch('docs/stage-authoring-for-agents.md').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then((t) => { guide = t; }).catch(() => {});
    const copyGuide = btn('手引きをコピー', 'AIに渡す手引きをコピーする', async () => {
      if (!guide) await guideReady;
      if (!guide) { toast('手引きを読み込めませんでした', 1800, true); return; }
      try { await navigator.clipboard.writeText(guide); toast('手引きをコピーしました。AIに渡して、作ってほしいステージを伝えてください', 2600); sfx('ui_ok'); } catch { toast('コピーできませんでした。「手引きを保存」を使ってください', 2200, true); }
    });
    const saveGuide = el('a', { class: 'ze-btn', href: 'docs/stage-authoring-for-agents.md', download: 'zannenin-stage-guide.md', title: '手引きをファイルで保存する', text: '手引きを保存' });

    openModal('共有', el('div', { class: 'ze-modal-body' }, [
      el('div', { class: 'ze-sec', text: 'このステージを渡す' }),
      urlBox, info,
      el('div', { class: 'ze-row' }, [copyBtn, btn('JSONをコピー', 'AIや、文字の編集に渡せる形でコピーする', async () => {
        const text = JSON.stringify(serializeLevel(L()));
        let ok = false;
        try { await navigator.clipboard.writeText(text); ok = true; } catch { urlBox.value = text; urlBox.focus(); urlBox.select(); }
        toast(ok ? 'JSONをコピーしました' : '上の欄に出しました。選んでコピーしてください', 1800, !ok);
      }), btn('ファイルへ書き出す', '.zanstage.json として保存', () => { downloadLevelFile(serializeLevel(L())); sfx('ui_ok'); })]),
      el('div', { class: 'ze-sec', text: 'ステージを受け取る' }),
      codeIn,
      el('div', { class: 'ze-row' }, [loadCode, btn('ファイルから読み込む', '.zanstage.json を選ぶ', () => fileInput.click()), fileInput]),
      el('div', { class: 'ze-sec', text: 'AIに作ってもらう' }),
      el('div', { class: 'ze-note', text: 'この手引きをAIに渡して、作ってほしいステージを伝える。返ってきた文字を、上の欄に貼り付ける。' }),
      el('div', { class: 'ze-row' }, [copyGuide, saveGuide]),
    ]));
  }

  function loadExternal(raw, msg) {
    if (!confirmDiscard('保存していない変更があります。破棄して読み込みますか？')) return;
    replaceLevel(raw, null, true);
    closeModal();
    sfx('ui_ok');
    openCheck(checkHost, normalizeLevel(serializeLevel(L())), raw, `${msg}（まだ保存していません）`);
  }
  // 検査の窓（src/editor-check.js）が、この画面に頼む事
  const checkHost = {
    el, btn, toast, open: openModal,
    jump(x, y) { closeModal(); const s = S(); s.camX = (x + 0.5) * TILE - (MAP.x + W) / 2 / s.zoom; s.camY = (y + 0.5) * TILE - (MAP.y + H) / 2 / s.zoom; clampCam(); mark = { x, y, until: performance.now() + 2600 }; },
  };

  // ---------------------------------------------------------------- 描画
  function drawMap(g) {
    const s = S(), lv = L(), z = s.zoom, T = TILE;
    const levelPixW = lv.w * T, levelPixH = lv.h * T;
    g.setTransform(app.renderScale || 1, 0, 0, app.renderScale || 1, 0, 0);
    drawBackground(g, lv.theme, Math.max(0, s.camX + MAP.x / z), Math.max(0, s.camY), levelPixH);

    { const rs = app.renderScale || 1; g.setTransform(z * rs, 0, 0, z * rs, -s.camX * z * rs, -s.camY * z * rs); }
    const vx0 = s.camX + MAP.x / z, vy0 = s.camY + MAP.y / z;
    const vx1 = s.camX + W / z, vy1 = s.camY + H / z;
    // ステージの外を暗く
    g.fillStyle = 'rgba(0,0,0,0.5)';
    if (vx0 < 0) g.fillRect(vx0 - 1, vy0 - 1, -vx0 + 1, vy1 - vy0 + 2);
    if (vx1 > levelPixW) g.fillRect(levelPixW, vy0 - 1, vx1 - levelPixW + 1, vy1 - vy0 + 2);
    if (vy0 < 0) g.fillRect(Math.max(0, vx0), vy0 - 1, Math.min(levelPixW, vx1) - Math.max(0, vx0), -vy0 + 1);
    if (vy1 > levelPixH) g.fillRect(Math.max(0, vx0), levelPixH, Math.min(levelPixW, vx1) - Math.max(0, vx0), vy1 - levelPixH + 1);

    // タイル（見えている範囲だけ）
    const tx0 = Math.max(0, Math.floor(s.camX / T)), tx1 = Math.min(lv.w - 1, Math.floor(vx1 / T));
    const ty0 = Math.max(0, Math.floor(s.camY / T)), ty1 = Math.min(lv.h - 1, Math.floor(vy1 / T));
    for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) drawTile(g, lv, tx, ty, tx * T, ty * T);
    for (let ty = Math.max(0, ty0 - 1); ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) drawSlopeAt(g, lv, tx, ty, tx * T, ty * T);
    drawReach(g, lv, z);

    // 配置物
    for (const e of lv.ents) {
      const d = ENT_DEFS[e.t];
      const left = e.x * T, right = (e.x + entW(e)) * T, bottom = (e.y + 1) * T, top = bottom - d.h * T;
      if (right < s.camX - T * 2 || left > vx1 + T * 2 || bottom < s.camY - T * 2 || top > vy1 + T * 2) continue;
      drawEntIcon(g, e.t, (e.x + entW(e) / 2) * T, bottom, T, e);
      if (e.t === 'sign' && e.text) drawSignText(g, e.text, (e.x + 0.5) * T, top - 6, z);
      if (e === selected) {
        g.save();
        g.strokeStyle = '#fff3c4'; g.lineWidth = 3 / z; g.setLineDash([8 / z, 6 / z]);
        g.strokeRect(left + 1, top + 1, entW(e) * T - 2, d.h * T - 2);
        g.restore();
      }
    }

    // 検査の窓で押した場所
    if (mark && performance.now() < mark.until) {
      g.save(); g.strokeStyle = '#ff5a5a'; g.lineWidth = 5 / z; g.strokeRect(mark.x * T - 6, mark.y * T - 6, T + 12, T + 12); g.restore();
    }

    // 方眼
    g.save();
    g.lineWidth = 1 / z;
    const gx0 = Math.max(0, Math.floor(vx0 / T)), gx1 = Math.min(lv.w, Math.ceil(vx1 / T));
    const gy0 = Math.max(0, Math.floor(vy0 / T)), gy1 = Math.min(lv.h, Math.ceil(vy1 / T));
    const yTop = gy0 * T, yBot = gy1 * T, xL = gx0 * T, xR = gx1 * T;
    g.beginPath();
    for (let x = gx0; x <= gx1; x += 1) if (x % 10) { g.moveTo(x * T, yTop); g.lineTo(x * T, yBot); }
    for (let y = gy0; y <= gy1; y += 1) if ((lv.h - y) % 5) { g.moveTo(xL, y * T); g.lineTo(xR, y * T); }
    g.strokeStyle = z < 0.4 ? 'rgba(255,243,196,0.07)' : 'rgba(255,243,196,0.13)';
    g.stroke();
    g.beginPath();
    for (let x = gx0; x <= gx1; x += 1) if (!(x % 10)) { g.moveTo(x * T, yTop); g.lineTo(x * T, yBot); }
    for (let y = gy0; y <= gy1; y += 1) if (!((lv.h - y) % 5)) { g.moveTo(xL, y * T); g.lineTo(xR, y * T); }
    g.strokeStyle = 'rgba(212,167,44,0.32)';
    g.stroke();
    // ステージの縁
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2 / z;
    g.strokeRect(0, 0, levelPixW, levelPixH);
    g.restore();

    // 画面1つぶんの枠（カーソルのあたりを、ゲームのカメラと同じくステージ内に収めて表示）
    const focus = hover && !modal ? toWorld(hover.x, hover.y) : toWorld((MAP.x + W) / 2, (MAP.y + H) / 2);
    const VW = W / ZOOM, VH = H / ZOOM; // 遊ぶときに一度に見える範囲
    const fx = clamp(focus.x - VW / 2, 0, Math.max(0, levelPixW - VW));
    const fy = clamp(focus.y - VH / 2, Math.min(0, levelPixH - VH), Math.max(0, levelPixH - VH));
    g.save();
    g.strokeStyle = 'rgba(79,209,255,0.45)'; g.lineWidth = 2 / z; g.setLineDash([12 / z, 8 / z]);
    g.strokeRect(fx, fy, VW, VH);
    g.setLineDash([]);
    g.fillStyle = 'rgba(79,209,255,0.7)';
    g.font = `${Math.round(13 / z)}px sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('画面1つぶん', fx + 6 / z, fy + 4 / z);
    g.restore();

    drawCursor(g);
    g.setTransform(app.renderScale || 1, 0, 0, app.renderScale || 1, 0, 0);
  }

  // 置いた物が、どこまで動くか・届くか・どこへつながるか
  function drawReach(g, lv, z) {
    const T = TILE;
    for (const e of lv.ents) {
      if (e.t === 'mover') drawMoverPath(g, moverOf(e), 0.95, true);
      else if (e.t === 'lift' || e.t === 'liftv') {
        const n = clamp(parseInt(e.dist, 10) || 0, -12, 12);
        drawMoverPath(g, moverOf({ ...e, wid: 3, sec: 3, mode: 'swing', link: '', dx: e.t === 'lift' ? n : 0, dy: e.t === 'liftv' ? n : 0 }), 0.8, true);
      } else if (e.t === 'wind') {
        const up = e.dir === 'up', x = up ? e.x : e.dir === 'right' ? e.x : e.x + 1 - e.len, y = up ? e.y + 1 - e.len : e.y + 1 - e.wid;
        g.save(); g.fillStyle = 'rgba(191,233,255,0.16)'; g.strokeStyle = 'rgba(191,233,255,0.8)'; g.lineWidth = 2 / z; g.setLineDash([8 / z, 6 / z]);
        const w = (up ? e.wid : e.len) * T, h = (up ? e.len : e.wid) * T;
        g.fillRect(x * T, y * T, w, h); g.strokeRect(x * T, y * T, w, h);
        g.fillStyle = 'rgba(225,244,255,0.9)'; g.font = `${Math.round(30)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(up ? '↑' : e.dir === 'right' ? '→' : '←', x * T + w / 2, y * T + h / 2); g.restore();
      } else if (e.t === 'warp') {
        const to = lv.ents.find((q) => q !== e && q.t === 'warp' && q.id === e.id);
        if (to) { g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#b48cff'; g.lineWidth = 3; g.setLineDash([4, 14]); g.beginPath(); g.moveTo((e.x + 0.5) * T, (e.y - 0.2) * T); g.lineTo((to.x + 0.5) * T, (to.y - 0.2) * T); g.stroke(); g.restore(); }
      }
    }
  }

  function drawSignText(g, text, x, y, z) {
    g.save();
    const fs = Math.max(11, Math.round(12 / Math.max(z, 0.5)));
    g.font = `${fs}px sans-serif`;
    const t = text.length > 14 ? text.slice(0, 14) + '…' : text;
    const w = g.measureText(t).width + 10;
    g.fillStyle = 'rgba(21,18,23,0.85)';
    g.fillRect(x - w / 2, y - fs - 6, w, fs + 6);
    g.fillStyle = '#fff3c4'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText(t, x, y - 3);
    g.restore();
  }

  function drawCursor(g) {
    const s = S(), z = s.zoom, T = TILE;
    if (drag && drag.kind === 'rect') {
      const lv = L();
      const x0 = clamp(Math.min(drag.a.x, drag.b.x), 0, lv.w - 1), x1 = clamp(Math.max(drag.a.x, drag.b.x), 0, lv.w - 1);
      const y0 = clamp(Math.min(drag.a.y, drag.b.y), 0, lv.h - 1), y1 = clamp(Math.max(drag.a.y, drag.b.y), 0, lv.h - 1);
      g.save();
      g.globalAlpha = 0.55;
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
        if (s.tileCh === '.') { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x * T, y * T, T, T); } else drawTileChar(g, L().theme, s.tileCh, x * T, y * T, y === y0);
      }
      g.globalAlpha = 1;
      g.strokeStyle = '#fff3c4'; g.lineWidth = 2 / z;
      g.strokeRect(x0 * T, y0 * T, (x1 - x0 + 1) * T, (y1 - y0 + 1) * T);
      g.restore();
      return;
    }
    if (!hover || modal || pinch || (drag && drag.kind === 'pan')) return;
    const c = cellAt(hover.x, hover.y);
    if (!inLevel(c)) return;
    g.save();
    if (tryFromMode) {
      g.globalAlpha = 0.6;
      drawEntIcon(g, 'start', (c.x + 0.5) * T, (c.y + 1) * T, T);
      g.globalAlpha = 1;
      g.strokeStyle = '#4fd1ff'; g.lineWidth = 3 / z;
      g.strokeRect(c.x * T, (c.y - 1) * T, T, T * 2);
    } else if (s.tool === 'pen' && s.brush.kind === 'ent') {
      const d = ENT_DEFS[s.brush.t];
      const p = entSpot(s.brush.t, c);
      g.globalAlpha = 0.55;
      drawEntIcon(g, s.brush.t, (p.x + d.w / 2) * T, (p.y + 1) * T, T);
      g.globalAlpha = 1;
      g.strokeStyle = '#fff3c4'; g.lineWidth = 2 / z;
      g.strokeRect(p.x * T, (p.y + 1 - d.h) * T, d.w * T, d.h * T);
    } else if (s.tool === 'select') {
      const e = topEntAt(c);
      g.strokeStyle = e ? '#fff3c4' : 'rgba(255,243,196,0.4)'; g.lineWidth = 2 / z;
      if (e) { const d = ENT_DEFS[e.t]; g.strokeRect(e.x * T, (e.y + 1 - d.h) * T, entW(e) * T, d.h * T); } else g.strokeRect(c.x * T, c.y * T, T, T);
    } else {
      const runs = s.tool === 'pen' && SLOPE_RUN[s.brush.ch] ? SLOPE_RUN[s.brush.ch].run : s.brush.ch;
      if (s.tool === 'pen' && s.brush.ch !== '.') { g.globalAlpha = 0.5; [...runs].forEach((ch, i) => drawTileChar(g, L().theme, ch, (c.x + i) * T, c.y * T, true)); g.globalAlpha = 1; }
      const col = s.tool === 'erase' || (s.tool === 'pen' && s.brush.ch === '.') ? '#ff7a6a' : '#fff3c4';
      g.strokeStyle = col; g.lineWidth = 2 / z;
      g.strokeRect(c.x * T, c.y * T, T, T);
    }
    g.restore();
  }

  function drawHud(g) {
    const s = S();
    g.save();
    g.font = '14px sans-serif';
    g.textBaseline = 'bottom';
    const parts = [`${Math.round(s.zoom * 100)}%`];
    if (hover && !modal) {
      const c = cellAt(hover.x, hover.y);
      if (inLevel(c)) parts.unshift(`x ${c.x}  y ${c.y}`);
    }
    const info = parts.join('　');
    g.textAlign = 'right';
    const iw = g.measureText(info).width + 16;
    g.fillStyle = 'rgba(21,18,23,0.75)'; g.fillRect(W - iw - 8, H - 30, iw, 24);
    g.fillStyle = '#fff3c4'; g.fillText(info, W - 16, H - 11);

    const issues = levelIssues();
    if (issues.length) {
      g.textAlign = 'left';
      const msg = '⚠ ' + issues.join(' / ');
      const w = g.measureText(msg).width + 16;
      g.fillStyle = 'rgba(60,30,8,0.85)'; g.fillRect(MAP.x + 8, H - 30, w, 24);
      g.fillStyle = '#ffd27a'; g.fillText(msg, MAP.x + 16, H - 11);
    }
    if (tryFromMode) {
      g.textAlign = 'center';
      const msg = '試したい場所をクリック（Esc でやめる）';
      const w = g.measureText(msg).width + 24;
      g.fillStyle = 'rgba(8,40,60,0.85)'; g.fillRect((MAP.x + W) / 2 - w / 2, MAP.y + 10, w, 26);
      g.fillStyle = '#bfefff'; g.fillText(msg, (MAP.x + W) / 2, MAP.y + 31);
    }
    g.restore();
  }

  // ---------------------------------------------------------------- 画面の出入り
  async function startFromParams(params) {
    if (params.level) { replaceLevel(params.level, null, true); return; }
    if (params.shareCode) {
      try { replaceLevel(await decodeShare(params.shareCode), null, true); toast('共有コードから読み込みました（まだ保存していません）'); } catch (err) { toast(err.message || '共有コードを読めませんでした', 2400, true); }
    }
  }

  return {
    enter(params = {}) {
      const resume = !!params.resume;
      if (!resume || !session) {
        const draft = loadDraft();
        if (draft) {
          const meta = loadDraftMeta();
          session = newSession(normalizeLevel(draft), meta.savedId || null, !!meta.dirty);
        } else session = newSession(normalizeLevel(blankLevel()), null, false);
        resetCam();
      }
      // 保存したままの物を開くとき、別の端末で直されていたら新しいほうを、消されていたら「まだ保存していない」物として出す
      if (session.savedId && !session.dirty) {
        const now = loadUserLevel(session.savedId), text = (l) => JSON.stringify(serializeLevel(l));
        if (!now) { session.savedId = null; session.dirty = true; } else { const lv = normalizeLevel(now); if (text(lv) !== text(L())) { session = newSession(lv, session.savedId, false); resetCam(); } }
      }
      userStages.open = true; flushDraft();
      selected = null; drag = null; pinch = null; hover = null; tryFromMode = false;
      pointers = new Map(); keys = new Set(); spaceDown = false;
      assetsWereReady = !!assets.ready;
      buildDom();
      syncBar();
      syncProps();
      savedCanvasStyle = { touchAction: canvas.style.touchAction, cursor: canvas.style.cursor };
      canvas.style.touchAction = 'none';
      canvas.style.cursor = 'crosshair';
      on(canvas, 'pointerdown', onPointerDown);
      on(canvas, 'pointermove', onPointerMove);
      on(canvas, 'pointerup', onPointerUp);
      on(canvas, 'pointercancel', onPointerUp);
      on(canvas, 'pointerleave', () => { if (!drag) hover = null; });
      on(canvas, 'wheel', onWheel, { passive: false });
      on(canvas, 'contextmenu', (e) => e.preventDefault());
      on(window, 'keydown', onKeyDown);
      on(window, 'keyup', onKeyUp);
      on(window, 'blur', onBlur);
      try { app.audio && app.audio.bgm && app.audio.bgm('editor'); } catch { /* 音は無くてもよい */ }
      if (!resume) startFromParams(params);
      if (!storageAvailable()) toast('この端末では保存先が使えません。保存はページを閉じるまでの間だけ残ります', 3000, true);
    },

    exit() {
      flushDraft(); userStages.open = false;
      clearTimeout(toastTimer); clearTimeout(testTimer); testTimer = 0;
      for (const [t, type, fn, opts] of listeners) t.removeEventListener(type, fn, opts);
      listeners = [];
      closeModal();
      if (root) root.remove();
      root = null;
      ui = {};
      if (savedCanvasStyle) { canvas.style.touchAction = savedCanvasStyle.touchAction; canvas.style.cursor = savedCanvasStyle.cursor; }
      drag = null; pinch = null; hover = null; pointers.clear(); keys.clear();
    },

    update(dt) {
      if (!session) return;
      if (keys.size && !modal) {
        let dx = 0, dy = 0;
        for (const k of keys) { const v = PAN_CODES[k]; if (v) { dx += v[0]; dy += v[1]; } }
        const sp = (PAN_SPEED * Math.min(dt, 0.1)) / session.zoom;
        session.camX += dx * sp; session.camY += dy * sp;
        clampCam();
      }
      if (!assetsWereReady && assets.ready) { assetsWereReady = true; drawPaletteIcons(); }
      canvas.style.cursor = drag && drag.kind === 'pan' ? 'grabbing' : spaceDown ? 'grab' : 'crosshair';
    },

    draw(g) {
      if (!session) return;
      g.save();
      drawMap(g);
      drawHud(g);
      g.restore();
    },
  };
}
