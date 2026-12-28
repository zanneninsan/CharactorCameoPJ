// The cover uses the game's existing illustrations. A change of scene is always intentional.
const scenes = [
  ["day", "朝", "./assets/brand/cathedral.jpg", "大聖堂の扉を開き、こちらに手を差し出す残念院さん", '<circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/>'],
  ["dusk", "夕", "./assets/brand/evening.jpg", "夕焼けの商店街で手を振る残念院さん", '<path d="M2 17h20M6 21h12M6 17a6 6 0 0 1 12 0M12 3v4M2 8l3 3m14 0 3-3"/>'],
  ["night", "夜", "./action/assets/ui/title-kv.jpg", "満月と街の明かりを背に立つ残念院さん", '<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 3v6m-3-3h6"/>']
];

// A semicircular fan of rays with a star at the zenith, modelled on the emblem.
function corona() {
  const rays = Array.from({ length: 61 }, (_, i) => {
    const radius = i % 6 === 0 ? 185 : i % 2 === 0 ? 163 : 151;
    return `<path d="M0 -132V-${radius}" transform="rotate(${i * 3 - 90})"/>`;
  });
  return `<svg class="zn-corona" viewBox="-212 -206 424 216" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width=".65">
      ${rays.join("")}
      <path d="M-170 0a170 170 0 0 1 340 0M-126 0a126 126 0 0 1 252 0M-119 0a119 119 0 0 1 238 0"/>
      <path d="M-192 0a192 192 0 0 1 384 0" stroke-dasharray="1 6"/>
    </g>
    <g fill="currentColor">
      <path d="M0-203Q2-172 15-170Q2-168 0-139Q-2-168-15-170Q-2-172 0-203"/>
      <path d="M0-127 5-119 0-111-5-119Z"/>
      ${[-72,-36,36,72].map(angle => `<path transform="rotate(${angle})" d="M0-198Q1-193 6-192Q1-191 0-186Q-1-191-6-192Q-1-193 0-198"/>`).join("")}
    </g>
  </svg>`;
}

export function renderCover(character, { escapeHtml: esc, renderLinkIcon, hasVideos }) {
  const name = esc(character.displayName);
  const contents = [
    ["anime","アニメ"], ["works","作品"], ["intro","自己紹介"], ["visual","設定資料"],
    ...(hasVideos ? [["videos","動画"]] : []), ["fanworks","二次創作"],
    ["prompts","AIプロンプト"], ["profile","プロフィール"], ["glossary","用語集"], ["settings","設定"], ["side-flavors","サイドフレーバー"],
    ["timeline","年表"], ["awards","受賞歴"], ["links","公式リンク・あしあと帳"], ["rights","権利表記"]
  ];
  const nav = (items) => items.map(([id,label]) => `<a href="#${id}">${label}</a>`).join("");
  return `
    <header class="zn-mast">
      <a class="zn-brand" href="#top" aria-label="${name} トップへ">
        <img src="../anime/manzokukyo-zannenin-cute/assets/emblem.png" alt="" width="44" height="48">
        <span>ZANNENIN SAN<small>OFFICIAL SITE</small></span>
      </a>
      <nav aria-label="メインメニュー">${nav(contents.slice(0,hasVideos ? 6 : 5))}</nav>
      <div class="zn-social">
        ${character.links.map(link => `<a href="${esc(link.url)}" aria-label="${esc(link.label)}" target="_blank" rel="noopener noreferrer">${renderLinkIcon(link)}</a>`).join("")}
      </div>
      <button type="button" class="zn-menu" aria-haspopup="dialog" aria-controls="zn-index" hidden><i></i>MENU</button>
    </header>
    <dialog id="zn-index" aria-label="もくじ">
      <form method="dialog"><span>もくじ</span><button aria-label="メニューを閉じる">×</button></form>
      <nav aria-label="全セクション">${nav(contents)}<a href="../">Character Canon</a></nav>
    </dialog>
    <section class="zn-cover" data-film="ninpo" data-scene="day" aria-label="${name}のキービジュアル">
      <div class="zn-landscape">
        ${scenes.map(([key,,src,alt],i) => `<img data-art="${key}" ${i ? 'data-src' : 'fetchpriority="high" src'}="${src}" alt="${alt}" aria-hidden="${!!i}">`).join("")}
        ${preview("ninpo")}
      </div>
      <div class="zn-cover-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="zn-cover-copy">
        <div class="zn-title">
          ${corona()}
          <p class="zn-role">満足教の開祖にして教祖</p>
          <h1><img src="./assets/generated/brand/logo-1024.webp" alt="${name}" fetchpriority="high"></h1>
          <p class="zn-roman">ZANNENIN SAN</p>
        </div>
        <p class="zn-invitation">今日、何かひとつでも<br>ご満足なさいまして？</p>
        ${watch("ninpo", true)}
      </div>
      <div class="zn-clock" role="group" aria-label="風景を切り替える" hidden>
        ${motion("ninpo")}
        ${scenes.map(([key,label,,alt,icon],i) => `<button type="button" data-scene-choice="${key}" aria-pressed="${!i}" aria-label="${label}の風景" title="${alt}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</button>`).join("")}
      </div>
      <p class="zn-scene-notice" role="status"></p>
    </section>`;
}

const groups = {
  game:"ゲーム", teaser:"アニメ・世界観", reference:"アニメ・世界観",
  app:"アプリ・ツール", tool:"アプリ・ツール", guide:"ゲーム", "fan-game":"ファン作品"
};

export function renderWorks(character, { escapeHtml: esc, renderLinkIcon, guestbook }) {
  const projects = character.contentLinks.filter(link => link.type !== "community" && !link.url.startsWith("https://drive.google.com/"));
  const networks = character.contentLinks.filter(link => !projects.includes(link));
  const featured = projects.filter(link => link.feature);
  const rest = projects.filter(link => !link.feature);
  const category = link => groups[link.type] || "その他";
  const filters = [...new Set([...featured, ...rest].map(category))];
  const target = link => `href="${esc(link.canonicalUrl?.startsWith("zannenin/") ? "./" + link.canonicalUrl.slice("zannenin/".length) : link.url)}" target="_blank" rel="noopener noreferrer"`;
  const arrow = '<span class="zn-go" aria-hidden="true">↗</span>';
  return `
    <section id="works" class="zn-works">
      <div class="zn-shell">
        <div class="zn-catalog">
          <h2 class="zn-heading">作品<span>Works</span></h2>
          <div class="zn-filters" role="group" aria-label="作品の種類" hidden>
            ${["すべて",...filters].map((filter,i) => `<button type="button" aria-pressed="${!i}" data-filter="${i ? esc(filter) : ""}">${esc(filter)}</button>`).join("")}
          </div>
        </div>
        <div class="zn-features">
          ${featured.map(link => `<a class="zn-feature" ${target(link)} data-kind="${esc(category(link))}">
            <div class="zn-print"><img src="${esc(link.feature.image)}" alt="" loading="lazy"></div>
            <small>${esc(link.feature.tag)}</small>
            <h3>${esc(link.label)} ${arrow}</h3>
            <p>${esc(link.description)}</p>
          </a>`).join("")}
        </div>
        <div class="zn-entries">
          ${rest.map(link => `<article data-kind="${esc(category(link))}">
            ${renderLinkIcon(link)}
            <div>
              <h3><a ${target(link)}>${esc(link.label)}${arrow}</a></h3>
              ${link.creatorLabel ? `<a class="zn-credit" href="${esc(link.creatorUrl)}" target="_blank" rel="noopener noreferrer">by ${esc(link.creatorLabel)}</a>` : `<p>${esc(link.description ?? "")}</p>`}
            </div>
          </article>`).join("")}
        </div>
        <nav id="links" class="zn-networks" aria-label="公式リンク">
          ${[...networks,...character.links].map(link => `<a ${target(link)}>${renderLinkIcon(link)}${esc(link.label)}</a>`).join("")}
        </nav>
        ${guestbook}
      </div>
    </section>`;
}

export function renderAwards(awards, esc) {
  if (!awards?.length) return "";
  return `
    <section id="awards" class="zn-awards">
      <div class="zn-shell">
        <h2 class="zn-heading">受賞歴<span>Awards</span></h2>
        <ul>
          ${awards.map(item => `<li>
            <time>${item.year}</time>
            <div><h3>${esc(item.contest)}</h3>
              ${item.workUrl ? `<a class="zn-winning-work" href="${esc(item.workUrl)}" target="_blank" rel="noopener noreferrer">▶　${esc(item.work)}</a>` : item.work ? `<p>${esc(item.work)}</p>` : ""}
            </div>
            <strong>${esc(item.prize)}</strong>
            <a class="zn-award-source" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(item.contest)}の${esc(item.linkLabel)}">${esc(item.linkLabel)} ↗</a>
          </li>`).join("")}
        </ul>
      </div>
    </section>`;
}

const films = {
  ninpo: { title: "忍法・二度寝封じ", duration: "0:30", action: "本編を観る", alt: "布団をのぞき込む忍者姿の残念院さん" },
  eight: { title: "8番が落ちる前に", duration: "0:31", action: "本編を観る", alt: "緑のラシャに身を寄せ、キューの先を見据える残念院さん" },
  meeting: { title: "満足教の残念院さん", duration: "0:07", action: "この一幕を観る", alt: "窓際で笑う信者と、その隣に歩み寄る残念院さん" }
};

function preview(id) {
  const clip = id === "meeting" ? id : id + "-loop";
  return `<video class="zn-loop" data-preview="./assets/cinema/${clip}.mp4" preload="none" muted loop playsinline aria-hidden="true" disablepictureinpicture></video>`;
}

function motion(id) {
  return `<button hidden type="button" class="zn-motion" data-motion="${id}" aria-label="背景映像を再生">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor" stroke="none"><path d="M7 4v16l13-8Z"/></svg>
  </button>`;
}

function watch(id, cover = false) {
  const film = films[id];
  return `<a class="${cover ? 'zn-visit' : 'zn-watch'}" data-watch="${id}" href="./assets/cinema/${id}.mp4" aria-label="${film.title}　${film.action}">
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M2 0v16l13-8Z"/></svg>
    <span>${cover ? film.title : film.action}</span><time>${film.duration}</time>
  </a>`;
}

function screen(id) {
  const film = films[id];
  return `<div class="zn-screen">
    <a href="./assets/cinema/${id}.mp4" data-watch="${id}" tabindex="-1" aria-hidden="true">
      <img loading="lazy" width="960" height="540" src="./assets/cinema/${id}.webp" alt="${film.alt}">
      ${preview(id)}
    </a>
    ${motion(id)}
  </div>`;
}

export function renderCinema() {
  return `
    <section id="anime" class="zn-cinema" aria-label="アニメ">
      <div class="zn-shell zn-program" data-film="eight">
        ${screen("eight")}
        <div class="zn-show">
          <p class="zn-slate">短編アニメ <span>Short Film</span></p>
          <h2><em>8</em>番が<br>落ちる前に</h2>
          ${watch("eight")}
        </div>
      </div>
    </section>
    <dialog id="zn-theater" aria-labelledby="zn-screen-title">
      <div class="zn-theater-head">
        <h2 id="zn-screen-title"></h2>
        <form method="dialog"><button aria-label="上映を閉じる" autofocus>×</button></form>
      </div>
      <video controls playsinline preload="none"></video>
      <p role="status" hidden>再生できない場合は<a target="_blank" rel="noopener noreferrer">MP4を開く ↗</a></p>
      <nav aria-label="上映作品">
        ${Object.entries(films).map(([id, film]) => `<a data-watch="${id}" href="./assets/cinema/${id}.mp4"><span>${film.title}${id === "meeting" ? '（一幕）' : ''}</span><time>${film.duration}</time></a>`).join("")}
      </nav>
    </dialog>`;
}

export function renderMeeting() {
  return `
    <section class="zn-meeting" aria-label="ショートアニメの一幕">
      <div class="zn-shell zn-program" data-film="meeting">
        ${screen("meeting")}
        <div class="zn-show">
          <p class="zn-slate">ショートアニメ <span>In Production</span></p>
          <h2>満足教の<br>残念院さん</h2>
          <p class="zn-subtitle">サティスファクション計画</p>
          ${watch("meeting")}
          <a class="zn-teaser-link" href="../anime/manzokukyo-zannenin-cute/">アニメ公式サイトへ ↗</a>
        </div>
      </div>
    </section>`;
}
