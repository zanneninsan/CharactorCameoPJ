// Keep grow independent of the main site's releases. All game entry pages,
// including result-card links, must agree on the same build and module graph.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

async function filesUnder(root, prefix = '') {
  const files = []
  for (const item of await readdir(path.join(root, prefix), { withFileTypes:true })) {
    const file = prefix + item.name
    if (item.isDirectory()) files.push(...await filesUnder(root, file + '/'))
    else if (item.isFile()) files.push(file)
  }
  return files
}

// Called once on the freshly copied site, after rewriting its social links.
export async function stampGrow(root) {
  const manifest = path.join(root, 'version.json')
  const {v, date} = JSON.parse(await readFile(manifest, 'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(v) || !/^\d{4}-\d\d-\d\d$/.test(date))
    throw Error('Invalid grow version or release date')

  const files = (await filesUnder(root)).sort()
  const hash = createHash('sha256')
  for (const file of files) {
    const data = await readFile(path.join(root, file))
    const text = /\.(js|css|html|json|txt|svg)$/.test(file)
    const digest = createHash('sha256').update(text ? data.toString('utf8').replaceAll('\r\n','\n') : data).digest('hex')
    hash.update(file + '\0' + digest + '\n')
  }
  const build = hash.digest('hex').slice(0, 10)
  const src = 'src-' + build
  // Leave old paths usable for cached HTML. Voice files resolve from
  // import.meta.url. The large model already has a content-addressed URL.
  for (const file of files) {
    if (/\.(js|mp3)$/.test(file) && file !== 'update.js' || file === 'assets/model.json') {
      const to = path.join(root, src, file)
      await mkdir(path.dirname(to), { recursive:true })
      await copyFile(path.join(root, file), to)
    }
    if (!file.endsWith('.html')) continue
    const target = path.join(root, file)
    const html = await readFile(target, 'utf8')
    const entry = /<script type="module" src="\.\/main\.js[^"]*"><\/script>/
    if (!entry.test(html)) {
      if (file === 'index.html' || file.startsWith('r-')) throw Error('Missing grow entry in ' + file)
      continue
    }
    const stamped = html
      .replace(/(<link rel="stylesheet" href="[^"?]+\.css)(?:\?[^"]*)?"/g, '$1?v=' + build + '"')
      .replace(/href="\.\/(assets\/(?:three\.js|model\.json))(?=[?"])/g, 'href="./' + src + '/$1')
      .replace(entry, [
        `<link rel="stylesheet" href="./update.css?v=${build}">`,
        `<script defer src="./update.js?v=${build}" data-build="${build}" data-version="${v}"></script>`,
        `<script type="module" src="./${src}/main.js"></script>`
      ].join('\n  '))
    await writeFile(target, stamped)
  }
  await writeFile(manifest, JSON.stringify({build, v, date}) + '\n')
  return build
}
