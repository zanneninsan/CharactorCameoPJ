// Loaded separately so an old page can recover even if its game modules are gone.
;(() => {
  const {build,version} = document.currentScript.dataset
  if (!build) return
  const app = document.getElementById('app')
  const url = new URL(location.href)
  const came = url.searchParams.get('u')
  if (came) {
    url.searchParams.delete('u')
    try { history.replaceState(history.state,'',url) } catch {}
  }

  const copy = {
    ja:['新しい版があります','更新する','確認中…','更新中…','いまは通信できません','もう一度','新しい版がまだ届きません','更新すると名前と画像の入力が消えます。更新しますか？'],
    en:['Update available','Update','Checking…','Updating…','Unable to connect','Retry','Update not ready yet','Updating clears your name and image. Continue?'],
    zh:['有新版本','更新','检查中…','更新中…','无法连接','重试','新版本尚未就绪','更新将清除输入的名字和图片。继续吗？'],
    ko:['새 버전이 있어요','업데이트','확인 중…','업데이트 중…','연결할 수 없어요','다시 시도','아직 업데이트할 수 없어요','업데이트하면 입력한 이름과 이미지가 사라져요. 계속할까요?']
  }
  const words = () => copy[document.documentElement.lang.split('-')[0]] || copy.ja
  const labels = {
    ja:['更新履歴','いまの版','もどる','新しい','古い','読み込み中…','履歴を読み込めませんでした','もう一度'],
    en:['Release notes','Current','Back','Newer','Older','Loading…','Could not load release notes','Retry'],
    zh:['更新历史','当前版本','返回','较新','较早','加载中…','无法加载更新历史','重试'],
    ko:['업데이트 내역','현재 버전','뒤로','최신','이전','불러오는 중…','업데이트 내역을 불러오지 못했어요','다시 시도']
  }
  const language = () => document.documentElement.lang.split('-')[0]
  const historyText = () => labels[language()] || labels.ja
  const pageSize = 50
  let dialog, entries, pending
  let page = 0

  function makeHistory() {
    dialog = document.createElement('dialog')
    dialog.id = 'grow-history'
    dialog.setAttribute('aria-labelledby','history-title')
    dialog.innerHTML = `
      <header><h2 id="history-title"></h2><button type="button" class="history-close" autofocus></button></header>
      <div class="history-list" tabindex="0"></div>
      <footer hidden><button type="button"></button><span aria-live="polite"></span><button type="button"></button></footer>`
    document.body.append(dialog)
    dialog.querySelector('.history-close').onclick = () => dialog.close()
    dialog.addEventListener('click',event => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
    })
    dialog.querySelector('footer button:first-child').onclick = () => turnPage(-1)
    dialog.querySelector('footer button:last-child').onclick = () => turnPage(1)
    dialog.onkeydown = event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return
      const list = dialog.querySelector('.history-list')
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        turnPage(event.key === 'ArrowLeft' ? -1 : 1)
      } else if (['ArrowUp','ArrowDown','PageUp','PageDown'].includes(event.key)) {
        const amount = event.key.startsWith('Page') ? list.clientHeight*.85 : 48
        list.scrollBy(0,event.key.endsWith('Up') ? -amount : amount)
      } else return
      event.preventDefault()
    }
  }

  function turnPage(step) {
    if (!entries || page+step < 0 || (page+step)*pageSize >= entries.length) return
    page += step
    drawHistory()
  }

  function drawHistory() {
    const t = historyText()
    const list = dialog.querySelector('.history-list')
    const footer = dialog.querySelector('footer')
    list.replaceChildren()
    for (const item of entries.slice(page*pageSize,(page+1)*pageSize)) {
      const card = document.createElement('article')
      const title = document.createElement('h3')
      title.textContent = 'v'+item.v
      if (item.v === version) {
        const mark = document.createElement('span')
        mark.textContent = t[1]
        title.append(mark)
      }
      const date = document.createElement('time')
      date.dateTime = item.date
      date.textContent = item.date.replaceAll('-','.')
      title.append(date)
      const notes = document.createElement('ul')
      for (const line of item[language()] || item.notes) {
        const li = document.createElement('li')
        li.textContent = line
        notes.append(li)
      }
      card.append(title,notes)
      list.append(card)
    }
    list.scrollTop = 0
    const pages = Math.ceil(entries.length/pageSize)
    footer.hidden = pages <= 1
    const [prev,position,next] = footer.children
    prev.textContent = '‹ '+t[3]
    next.textContent = t[4]+' ›'
    if (dialog.open && (document.activeElement === prev && page === 0 ||
        document.activeElement === next && page === pages-1)) list.focus({preventScroll:true})
    prev.disabled = page === 0
    next.disabled = page === pages-1
    position.textContent = (page+1)+' / '+pages
  }

  async function openHistory() {
    if (!dialog) makeHistory()
    const t = historyText()
    dialog.querySelector('h2').textContent = t[0]
    dialog.querySelector('.history-close').textContent = t[2]+' ×'
    const list = dialog.querySelector('.history-list')
    if (!dialog.open) dialog.showModal()
    page = 0
    if (entries) return drawHistory()
    if (pending) return
    pending = true
    if (list.contains(document.activeElement)) list.focus({preventScroll:true})
    list.textContent = t[5]
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(),8000)
    try {
      const res = await fetch('./history.json?v='+build,{signal:controller.signal})
      if (!res.ok) throw Error('History unavailable')
      const data = await res.json()
      // A tab left open across deployments should show its own version first.
      const from = data.findIndex(item => item.v === version)
      if (from < 0) throw Error('Version unavailable')
      entries = data.slice(from)
      drawHistory()
    } catch {
      entries = null
      list.textContent = t[6]+' '
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.textContent = t[7]
      retry.onclick = openHistory
      list.append(retry)
    } finally { clearTimeout(timer); pending = false }
  }

  const badge = document.createElement('button')
  badge.type = 'button'
  badge.setAttribute('aria-haspopup','dialog')
  badge.onclick = openHistory
  badge.id = 'grow-version'
  badge.textContent = 'v' + version
  badge.title = 'Build ' + build
  const button = document.createElement('button')
  button.type = 'button'
  button.id = 'grow-update'
  button.setAttribute('aria-live','polite')
  const message = document.createElement('span'), go = document.createElement('strong')
  button.append(message,go)
  document.body.append(badge,button)

  let latest = null, busy = false, failed = false, navigating = false
  let last = Date.now(), booting = true
  const intro = () => !app.dataset.mode || app.dataset.mode === 'intro'
  const stuck = () => came?.split('.')[0] === latest?.build

  function render() {
    badge.setAttribute('aria-label',historyText()[0]+' v'+version)
    badge.hidden = !intro()
    if (badge.hidden && dialog?.open) dialog.close()
    button.hidden = !intro() || !latest
    if (button.hidden) return
    const t = words()
    const showVersion = latest.v !== version && /^\d+\.\d+\.\d+$/.test(latest.v)
    message.textContent = failed ? t[4] : stuck() ? t[6] : t[0]+(showVersion?'  v'+latest.v:'')
    button.disabled = busy || navigating
    go.textContent = navigating ? t[3] : busy ? t[2] : failed || stuck() ? t[5] : t[1]
  }

  async function fetchVersion() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(),5000)
    try {
      const response = await fetch('./version.json?t='+Date.now(),{cache:'no-store',signal:controller.signal})
      if (!response.ok) return null
      const data = await response.json()
      return typeof data?.build === 'string' && /^[0-9a-f]{6,40}$/.test(data.build) ? data : null
    } catch { return null }
    finally { clearTimeout(timer) }
  }

  function apply() {
    navigating = true
    render()
    const next = new URL(location.href)
    next.searchParams.set('u',latest.build+(stuck()?'.'+Date.now().toString(36):''))
    location.replace(next.href)
  }

  async function check(force=false) {
    if (busy || latest || navigating || (!booting && document.hidden)) return
    if (!force && Date.now()-last < 180000) return
    busy = true
    last = Date.now()
    const data = await fetchVersion()
    busy = false
    if (!data || data.build === build) return
    latest = data
    if (booting && !came && !app.dataset.mode) apply()
    else render()
  }

  button.onclick = async () => {
    if (busy || navigating || !latest || !intro()) return
    failed = false
    busy = true
    render()
    const data = await fetchVersion()
    busy = false
    if (!data) failed = true
    else latest = data.build === build ? null : data
    render()
    if (!latest || failed || !intro() || dialog?.open || document.hidden) return
    const hasInput = document.getElementById('name')?.value || document.getElementById('image')?.files?.length ||
      document.getElementById('clear')?.hidden === false
    if (hasInput && !confirm(words()[7])) return
    apply()
  }

  render()
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
  const boot = Promise.race([check(true),new Promise(resolve => setTimeout(resolve,1500))])
    .then(() => { booting = false })
  window.growUpdate = {
    boot,
    sync() { render(); if (intro()) check() }
  }
  document.addEventListener('visibilitychange',() => { if (!document.hidden) check() })
  window.addEventListener('pageshow',e => { if (e.persisted) check(true) })
  window.addEventListener('online',() => check())
  setInterval(() => check(),900000)
})()
