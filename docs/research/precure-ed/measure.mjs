import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// Representative stills only. Never write, fetch or change a source image.
export async function measure(input) {
  const img = sharp(input, { failOn: 'error' })
  const { width, height, hasAlpha, orientation, pages } = await img.metadata()
  if (pages && pages !== 1) throw new Error('複数フレームの入力は対象外です')
  if (!width || !height || Math.abs(width / height - 16/9) > 0.02)
    throw new Error('16:9の表示用静止画を指定してください')
  if (orientation && orientation !== 1) throw new Error('表示方向が未確定です')
  const w = 320, h = 180
  const {data, info} = await img.resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const y = new Float64Array(w*h)
  for (let i=0; i<y.length; i++) {
    const j = i*info.channels
    if (hasAlpha && info.channels === 4 && data[j+3] !== 255)
      throw new Error('透明画素のある比較は対象外です')
    y[i] = 0.2126*data[j] + 0.7152*data[j+1] + 0.0722*data[j+2]
  }
  function zone(x0, x1) {
    let n=0, bright=0, edges=0, pairs=0
    const values = []
    for (let row=0; row<h; row++) for (let x=x0; x<x1; x++) {
      const i = row*w+x
      n++
      values.push(y[i])
      if (y[i] >= 230) bright++
      if (x>x0) { pairs++; if (Math.abs(y[i]-y[i-1]) >= 24) edges++ }
      if (row>0) { pairs++; if (Math.abs(y[i]-y[i-w]) >= 24) edges++ }
    }
    values.sort((a,b)=>a-b)
    return { p50: +values[Math.floor((n-1)*0.5)].toFixed(1),
      highPct: +(100*bright/n).toFixed(1), edgePct: +(100*edges/pairs).toFixed(1) }
  }
  return {width,height,sharp:sharp.versions.sharp, vips:sharp.versions.vips,
    full:zone(0,w), left:zone(0,80), middle:zone(80,240), right:zone(240,320)}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('node measure.mjs <still> [more stills]')
  for (const name of process.argv.slice(2))
    console.log(JSON.stringify({ name, ...await measure(await readFile(name)) }))
}
