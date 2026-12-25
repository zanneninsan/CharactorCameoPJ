// 自作ステージの保存（localStorage）と共有（共有コード・URL・ファイル）。
// localStorage が使えない環境（プライベートモード、容量切れなど）でも落ちないよう、
// 読み書きの失敗はメモリ上の控えで受け止める（その場合、ページを閉じると消える）。
import { expandDraw } from './stage-draw.js';

const KEY_LEVELS = 'zanact.userLevels';
const KEY_DRAFT = 'zanact.editorDraft';
const SHARE_MAX_CHARS = 400000; // 共有コードの長さの上限（壊れた・悪意ある入力への備え）
const FILE_MAX_BYTES = 5 * 1024 * 1024;
const OPEN_MAX_BYTES = 4 * 1024 * 1024; // 圧縮をほどいたあとの大きさの上限（短い文字が、とても大きなデータにふくらむのを防ぐ）

// ---- localStorage の安全な読み書き ----
const memory = new Map(); // localStorage が使えないときの控え
const unsaved = new Set(); // 最後の書き込み・削除が localStorage に届かなかったキー（控えのほうが新しい）
let storageOk = true;

function readRaw(key) {
  // 書き込みに失敗したあとは、localStorage に残っている古い値でなく、控えの新しい値を返す。
  if (unsaved.has(key)) return memory.has(key) ? memory.get(key) : null;
  try {
    const v = window.localStorage.getItem(key);
    if (v != null) return v;
  } catch { storageOk = false; }
  return memory.has(key) ? memory.get(key) : null;
}
function writeRaw(key, value) {
  memory.set(key, value);
  try { window.localStorage.setItem(key, value); unsaved.delete(key); return true; } catch { storageOk = false; unsaved.add(key); return false; }
}
function removeRaw(key) {
  memory.delete(key);
  try { window.localStorage.removeItem(key); unsaved.delete(key); } catch { storageOk = false; unsaved.add(key); }
}
// 直近の読み書きで localStorage が使えたか（エディタが注意を出すため）。
export function storageAvailable() { return storageOk; }

// ---- 保存済みステージ ----
// 'zanact.userLevels' は { version: 1, levels: { [id]: { id, name, theme, w, h, updatedAt, level } } } の1つのJSON。
function readStore() {
  const s = readRaw(KEY_LEVELS);
  if (s) {
    try {
      const o = JSON.parse(s);
      if (o && typeof o === 'object' && o.levels && typeof o.levels === 'object') return o;
    } catch { /* 壊れていたら空として扱う */ }
  }
  return { version: 1, levels: {} };
}
function writeStore(store) { return writeRaw(KEY_LEVELS, JSON.stringify(store)); }

// 編集中の形（tiles が配列の配列）が来ても、保存用の形（文字列の配列）へそろえる。
function toSerialized(level) {
  const src = level && typeof level === 'object' ? level : {};
  const tiles = Array.isArray(src.tiles) ? src.tiles.map((r) => (Array.isArray(r) ? r.join('') : String(r ?? ''))) : [];
  const out = { ...src, tiles, ents: Array.isArray(src.ents) ? src.ents.map((e) => ({ ...e })) : [] };
  if (out.author == null) delete out.author;
  return out;
}

function newId() {
  return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function listUserLevels() {
  const store = readStore();
  return Object.values(store.levels)
    .filter((e) => e && e.id && e.level)
    .map((e) => ({ id: e.id, name: e.name, theme: e.theme, w: e.w, h: e.h, updatedAt: e.updatedAt || 0 }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadUserLevel(id) {
  const e = readStore().levels[id];
  return e && e.level ? JSON.parse(JSON.stringify(e.level)) : null;
}

// id 省略で新規。戻り値は id（localStorage へ書けなかったときもメモリには残るので id を返す）。
export function saveUserLevel(level, id) {
  const store = readStore();
  const lv = toSerialized(level);
  const useId = id && typeof id === 'string' ? id : newId();
  store.levels[useId] = {
    id: useId,
    name: String(lv.name || '名前のないステージ'),
    theme: lv.theme,
    w: lv.w,
    h: lv.h,
    updatedAt: Date.now(),
    level: lv,
  };
  writeStore(store);
  return useId;
}

export function deleteUserLevel(id) {
  const store = readStore();
  if (!store.levels[id]) return;
  delete store.levels[id];
  writeStore(store);
}

// ---- 編集中の下書き ----
// meta はエディタ側の付帯情報（保存先の id、未保存の変更があるか など）。
export function saveDraft(level, meta = {}) {
  return writeRaw(KEY_DRAFT, JSON.stringify({ at: Date.now(), meta, level: toSerialized(level) }));
}
export function loadDraft() {
  const d = readDraftObj();
  return d ? d.level : null;
}
export function loadDraftMeta() {
  const d = readDraftObj();
  return d && d.meta && typeof d.meta === 'object' ? d.meta : {};
}
function readDraftObj() {
  const s = readRaw(KEY_DRAFT);
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (o && typeof o === 'object' && o.level && typeof o.level === 'object') return o;
  } catch { /* 壊れていたら無いものとして扱う */ }
  return null;
}
export function clearDraft() { removeRaw(KEY_DRAFT); }

// ---- 共有コード ----
// 'z1.' + base64url(deflate-raw(JSON))。圧縮が使えない環境では 'j1.' + base64url(JSON)。
function bytesToB64url(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlToBytes(s) {
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  const bin = atob(b); // 不正な文字なら例外
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipeBytes(bytes, stream, max = Infinity) {
  const rd = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > max) { rd.cancel().catch(() => {}); throw new Error('大きすぎます'); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function encodeShare(level) {
  const json = JSON.stringify(toSerialized(level));
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') {
    try {
      const z = await pipeBytes(bytes, new CompressionStream('deflate-raw'));
      return 'z1.' + bytesToB64url(z);
    } catch { /* deflate-raw が無い環境は下の形へ */ }
  }
  return 'j1.' + bytesToB64url(bytes);
}

// 貼り付けた文字が、ステージの JSON そのものか（AIエージェントが書き出した形。前後の説明や ``` は、取りのぞく）
function parseJsonText(s) {
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a || !/"(tiles|draw)"/.test(s)) return null;
  let o;
  try { o = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error(`JSONとして読めません（${String(e.message).slice(0, 80)}）`); }
  if (!o || typeof o !== 'object' || !(Array.isArray(o.tiles) || Array.isArray(o.draw))) throw new Error('ステージのデータではありません（tiles も draw もありません）');
  return expandDraw(o);
}

// 共有コード（または共有URLそのもの、またはステージの JSON）→ normalizeLevel 前の level。壊れたコードは例外。
export async function decodeShare(code) {
  let s = String(code ?? '').trim();
  if (s.length > SHARE_MAX_CHARS) throw new Error('文字が長すぎます');
  const plain = parseJsonText(s);
  if (plain) return plain;
  const at = s.indexOf('lv=');
  if (at >= 0) s = s.slice(at + 3);
  s = s.split('&')[0].replace(/\s+/g, '');
  try { s = decodeURIComponent(s); } catch { /* そのまま使う */ }
  if (!s) throw new Error('共有コードが空です');
  if (s.length > SHARE_MAX_CHARS) throw new Error('共有コードが長すぎます');
  const dot = s.indexOf('.');
  const ver = dot > 0 ? s.slice(0, dot) : '';
  const body = dot > 0 ? s.slice(dot + 1) : '';
  let bytes;
  try { bytes = b64urlToBytes(body); } catch { throw new Error('共有コードが壊れています'); }
  let jsonBytes;
  if (ver === 'z1') {
    if (typeof DecompressionStream !== 'function') throw new Error('このブラウザでは圧縮された共有コードを読めません');
    try { jsonBytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'), OPEN_MAX_BYTES); } catch (e) { throw new Error(e && e.message === '大きすぎます' ? '共有コードの中身が大きすぎます' : '共有コードが壊れています'); }
  } else if (ver === 'j1') {
    jsonBytes = bytes;
  } else {
    throw new Error('共有コードの形式がわかりません');
  }
  let obj;
  try { obj = JSON.parse(new TextDecoder().decode(jsonBytes)); } catch { throw new Error('共有コードが壊れています'); }
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.tiles)) throw new Error('ステージのデータではありません');
  return obj;
}

export function shareUrl(code) {
  const base = location.origin && location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0];
  return `${base}#lv=${code}`;
}

// ---- ファイル ----
export function downloadLevelFile(level) {
  const lv = toSerialized(level);
  const name = String(lv.name || 'stage').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'stage';
  const blob = new Blob([JSON.stringify(lv, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.zanstage.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// File → level（JSON を読むだけ。normalize は呼び出し側）。読めなければ例外。
export async function readLevelFile(file) {
  if (!file) throw new Error('ファイルがありません');
  if (file.size > FILE_MAX_BYTES) throw new Error('ファイルが大きすぎます');
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('ステージのファイルとして読めません'); }
  if (!obj || typeof obj !== 'object') throw new Error('ステージのファイルとして読めません');
  return expandDraw(obj);
}
