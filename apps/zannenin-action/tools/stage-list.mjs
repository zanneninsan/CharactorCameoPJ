// ゲームに入っているステージを、番号から取り出す（tools/stage-check.mjs・headless-stage.mjs・make-stage-guide.mjs 用）
import * as L from '../src/levels.js';

export async function findStage(id) {
  let tricks = [];
  try { tricks = (await import('../src/trick-levels.js')).TRICKS; } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  const t = tricks.find((q) => q.id === id);
  if (t) return t.level();
  const lv = L.stageLevel(id); // 第一章（s1〜）と第二章（c2s1〜）
  if (lv) return lv;
  throw new Error(`その番号のステージは無い：${id}`);
}
