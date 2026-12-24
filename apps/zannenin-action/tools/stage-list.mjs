// ゲームに入っているステージを、番号から取り出す（tools/stage-check.mjs・headless-stage.mjs・make-stage-guide.mjs 用）
import * as L from '../src/levels.js';

export async function findStage(id) {
  let tricks = [];
  try { tricks = (await import('../src/trick-levels.js')).TRICKS; } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  const t = tricks.find((q) => q.id === id);
  if (t) return t.level();
  if (L.STAGES.some((s) => s.id === id)) return L.stageLevel(id);
  throw new Error(`その番号のステージは無い：${id}`);
}
