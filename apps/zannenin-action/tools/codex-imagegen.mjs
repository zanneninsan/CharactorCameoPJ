// Codexの内蔵画像生成の入口。本体は Skill codex-imagegen（全案件共通）。
// 使い方: node tools/codex-imagegen.mjs <ジョブ名> <指示本文ファイル> [参照画像...]
// このファイルの1つ上（apps/zannenin-action）を基準に、結果を imagegen/<ジョブ名>/ へ出す。
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.CODEX_IMAGEGEN_PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await import(pathToFileURL('C:/Users/JSL_SERVER1/.claude/skills/codex-imagegen/scripts/codex-imagegen.mjs').href);
