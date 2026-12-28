import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { noteFaults } from '../apps/zannenin-action/tools/notes-style.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const game = 'content/static-sites/zannenin/grow'
const file = game+'/history.json'
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

function newer(a,b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number)
  for (let i=0;i<3;i++) if (left[i] !== right[i]) return left[i] > right[i]
  return false
}

export function validateHistory(history) {
  if (!Array.isArray(history) || !history.length) throw Error(file+' に履歴が必要です')
  for (const [i,item] of history.entries()) {
    const {v,date,notes} = item
    if (typeof v !== 'string' || !versionPattern.test(v) || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date)
      throw Error(file+' の版番号または日付が不正です '+v)
    if (i && (!newer(history[i-1].v,v) || history[i-1].date < date))
      throw Error(file+' を新しい順に並べてください '+v)
    for (const lang of ['notes','en','zh','ko']) {
      const lines = item[lang]
      if (!Array.isArray(lines) || lines.length === 0 || lines.length !== notes.length ||
          lines.some(line=>typeof line!=='string' || !line.trim() || /[\r\n]/.test(line)))
        throw Error(file+' に変更点を一件ずつ記入してください '+v+' '+lang)
    }
    for (const line of notes) {
      const faults = noteFaults(line)
      if (faults.length) throw Error(file+' '+v+' '+faults.join('、')+' '+line)
    }
  }
  return history[0]
}

export async function readGrowHistory(dir) {
  const history = JSON.parse(await readFile(path.join(dir,'history.json'),'utf8'))
  validateHistory(history)
  return history
}

// npm run check compares the working tree (including new files) with the
// branch point. No git history is needed to build a static copy of the game.
export async function checkGrowHistory() {
  const history = await readGrowHistory(path.join(root,game))
  const git = (...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  let base
  try { base = git('merge-base','HEAD','origin/main') }
  catch {
    try { base = git('rev-parse','--verify','HEAD') }
    catch { return }
  }
  const changed = git('diff','--name-only',base,'--',game) || git('ls-files','--others','--exclude-standard','--',game)
  if (!changed) return
  const oldPath = git('ls-tree','--name-only',base,'--',file) || game+'/version.json'
  if (!git('ls-tree','--name-only',base,'--',oldPath)) return
  const previous = JSON.parse(git('show',base+':'+oldPath))
  const releases = Array.isArray(previous) ? previous : [previous]
  const last = releases[0]
  if (!newer(history[0].v,last.v))
    throw Error('水やりゲームの更新です。'+file+' の先頭に '+last.v+' より新しい版と変更点を追加してください')
  const versions = new Set(history.map(item=>item.v))
  if (releases.some(entry=>!versions.has(entry.v)))
    throw Error(file+' から過去の版が削除されています')
}
