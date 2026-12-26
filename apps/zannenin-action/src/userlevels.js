// 自作ステージの保存（localStorage）と共有（共有コード・URL・ファイル）。
// localStorage が使えない環境（プライベートモード、容量切れなど）でも落ちないよう、
// 読み書きの失敗はメモリ上の控えで受け止める（その場合、ページを閉じると消える）。
import { expandDraw } from './stage-draw.js';

export const STAGE_MAX = 10; // 1人が持てるステージの数。ログインしていなくても同じ（firebase/firestore.rules と合わせる）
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
// 'zanact.userLevels' は { version: 1, levels: { [id]: { id, name, theme, w, h, updatedAt, level, acct?, up? } } } の1つのJSON。
// acct：だれの物か（アカウントの番号）。ログイン中に作った・直した・クラウドから受け取った物に付く。まだ上がっていなくても付ける（付けないと、つぎに入った別の人のクラウドへ混ざる）。
// up：その人のクラウドにあるか（src/cloud-stages.js が付ける）。どちらも無ければ、この端末だけの物で、つぎにログインした人の物になる（adopt）
function parseStore() {
  try {
    const o = JSON.parse(readRaw(KEY_LEVELS) || 'null');
    if (o && typeof o === 'object' && o.levels && typeof o.levels === 'object') return o;
  } catch { /* 壊れていたら空として扱う */ }
  return null;
}
const readStore = () => parseStore() || { version: 1, levels: {} };
function writeStore(store) { userStages.stamp += 1; return writeRaw(KEY_LEVELS, JSON.stringify(store)); }
function changed(store) { writeStore(store); if (userStages.onChange) userStages.onChange(); }
const entries = (store) => Object.values(store.levels).filter((e) => e && e.id && e.level);
// いまの人の分か。同じ端末で、別のアカウントに保存してある物は、数にも、クラウドへ上げる分にも入れない
const mine = (e) => !(userStages.owner && e.acct && e.acct !== userStages.owner);
const makeEntry = (id, lv, at) => ({ id, name: String(lv.name || '名前のないステージ'), theme: lv.theme, w: lv.w, h: lv.h, updatedAt: at, level: lv });
// クラウド保存（cloud-stages.js）との受け渡し。工房と一覧の画面は、下の関数だけを使う
export const userStages = {
  owner: '',       // ログイン中のアカウントの番号。していなければ空
  stamp: 0,        // 書きかわるたびに増える（一覧の画面が、作り直すかを見る）
  onChange: null,  // 人が保存・削除したときの知らせ
  onDrop: null,    // 別のアカウントに保存してある物を、この端末から消したときの知らせ（アカウントの番号, id）
  open: false,     // 工房を開いているか
  mine,
  // 端末にある物 { id: 中身 }。しまってある所が無い・壊れているときは null（人が全部消したときとは、分ける）
  // 端末に書けているか。書けていないあいだに合わせると、ページを開きなおしたとき「人が消した」と取りちがえて、クラウドからも消してしまう
  get safe() { return !unsaved.has(KEY_LEVELS); },
  read() { const s = parseStore(); return s && Object.fromEntries(entries(s).map((e) => [e.id, e])); },
  // 工房で編集中の物。開いているか、保存していない下書きがあるときだけ
  editing() { const m = loadDraftMeta(); return m.savedId && (this.open || m.dirty) ? m.savedId : ''; },
  entry: (id, level, at) => makeEntry(id, toSerialized(level), at),
  newId: () => newId(),
  // クラウドで変わった分を、端末に入れる。書けなければ false
  apply(put, del) {
    const s = readStore();
    for (const e of put) s.levels[e.id] = e;
    for (const id of del) delete s.levels[id];
    return writeStore(s);
  },
  // だれの物でもない物（ログインする前に作った物）を、この人の物にする。クラウドに上がれるかどうかは、関係ない
  adopt(uid) {
    const s = readStore(), l = entries(s).filter((e) => !e.acct);
    for (const e of l) e.acct = uid;
    if (l.length) writeStore(s);
  },
  // クラウドにある物へ、印を付ける。has(id) が偽なら「クラウドにある」だけを外す（この人の物なのは変わらない）
  claim(uid, has) {
    const s = readStore();
    let n = 0;
    for (const e of entries(s)) {
      if (has(e.id)) { if (e.acct !== uid || !e.up) { e.acct = uid; e.up = true; n += 1; } } else if (e.acct === uid && e.up) { delete e.up; n += 1; }
    }
    if (n) writeStore(s);
  },
  // アカウントが消えた：この人の物を、だれの物でもない、この端末だけの物に戻す
  release(uid) {
    const s = readStore(), l = entries(s).filter((e) => e.acct === uid);
    for (const e of l) { delete e.acct; delete e.up; }
    if (l.length) writeStore(s);
  },
};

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
  const { owner } = userStages;
  return entries(readStore())
    // away：ログイン中なのに、クラウドにはまだ無い
    .map((e) => ({ id: e.id, name: e.name, theme: e.theme, w: e.w, h: e.h, updatedAt: e.updatedAt || 0, mine: mine(e), away: !!owner && !(e.acct === owner && e.up) }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadUserLevel(id) {
  const e = readStore().levels[id];
  return e && e.level ? JSON.parse(JSON.stringify(e.level)) : null;
}

// 新しいステージを保存できるか（前から上限より多く持っている人の分は、消さない。新しく足せないだけ）
export const hasRoom = () => entries(readStore()).filter(mine).length < STAGE_MAX;

// id 省略で新規。戻り値は id（localStorage へ書けなかったときもメモリには残るので id を返す）。上限まで持っていて、新しく足せないときは空の文字。
export function saveUserLevel(level, id) {
  const store = readStore();
  // 別のアカウントに保存してある物を直して保存したら、もとの1本はそのまま残し、いまの人の新しい1本にする（同じ番号のままだと、前の人のクラウドへ混ざる）
  const kept = id && typeof id === 'string' ? store.levels[id] : null, fork = !!kept && !mine(kept);
  const useId = id && typeof id === 'string' && !fork ? id : newId(), old = fork ? null : kept;
  if (!old && !hasRoom()) return '';
  store.levels[useId] = makeEntry(useId, toSerialized(level), Date.now());
  const who = userStages.owner || (old && old.acct);
  if (who) store.levels[useId].acct = who;
  if (old && old.up) store.levels[useId].up = true;
  changed(store);
  return useId;
}

export function deleteUserLevel(id) {
  const store = readStore();
  const old = store.levels[id];
  if (!old) return;
  if (!mine(old) && userStages.onDrop) userStages.onDrop(old.acct, id);
  delete store.levels[id];
  changed(store);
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
