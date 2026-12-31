// Keep the shared canon, links, reference viewer and playlist in the standard template.
export function createShizumiOtoPageOverride({ character, escapeHtml, assetVersionQuery }) {
  const version = assetVersionQuery ? `?${escapeHtml(assetVersionQuery)}` : "";
  const poses = [
    ["idol", "アイドル", "星をあしらったステージ衣装の静見おと"],
    ["roomwear", "プライベート", "ラベンダー色の部屋着の静見おと"]
  ];
  return {
    headExtra: `<link rel="stylesheet" href="./assets/site/oto.css${version}">`,
    bodyClass: "oto",
    mainClass: "oto-page",
    beforeHero: `
      <header class="oto-mast">
        <a class="oto-brand" href="../" aria-label="Character Canon 公式設定アーカイブへ">
          <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <circle cx="24" cy="24" r="16" stroke="currentColor"/>
            <ellipse cx="24" cy="24" rx="25" ry="7" transform="rotate(-31 24 24)" stroke="currentColor"/>
            <path d="M24 11Q25 23 34 24Q25 25 24 37Q23 25 14 24Q23 23 24 11Z" fill="currentColor"/>
            <circle cx="36" cy="9" r="2" fill="#ffc2dc"/>
          </svg>
          Character Canon
        </a>
        <nav aria-label="静見おとのナビゲーション">
          <a href="#about">自己紹介</a>
          <a href="#visual">資料</a>
          <a href="#links">リンク</a>
          <a class="oto-archive" href="https://shizumi-oto-archive.pages.dev/">作品アーカイブ <span aria-hidden="true">↗</span></a>
        </nav>
      </header>`,
    heroDetails: `
      <p class="oto-roman" lang="en">${escapeHtml(character.profile["英字表記"])}</p>
      <div class="oto-actions">
        <a href="#videos">
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M5 3L17 10 5 17Z" fill="currentColor"/></svg>
          MVを観る
        </a>
        <a href="#visual">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="2" y="3" width="16" height="14" rx="2"/><path d="M2 14L7 9 12 14 15 11 18 14"/><circle cx="13" cy="7" r="1"/>
          </svg>
          三面図を見る
        </a>
      </div>`,
    afterHero: `
      <section class="oto-about" id="about" aria-labelledby="oto-about-title">
        <div class="oto-introduction">
          <h2 class="section-title" id="oto-about-title"><span>About</span><small>静見おとについて</small></h2>
          <p>${escapeHtml(character.summary)}</p>
        </div>
        <fieldset class="oto-poses">
          <legend>立ち絵を切り替える</legend>
          ${poses.map(([key, label, alt], i) => `
            <input type="radio" id="oto-${key}" name="oto-pose" value="${key}"${i === 0 ? " checked" : ""}>
            <label for="oto-${key}">${label}</label>
            <img src="./assets/site/${key}.webp${version}" width="${i === 0 ? 800 : 799}" height="1200"
              loading="lazy" decoding="async" alt="${alt}">`).join("")}
        </fieldset>
      </section>`
  };
}
