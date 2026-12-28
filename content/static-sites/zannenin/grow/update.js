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
  const badge = document.createElement('span')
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
    badge.hidden = !intro()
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
    if (!latest || failed || !intro() || document.hidden) return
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
