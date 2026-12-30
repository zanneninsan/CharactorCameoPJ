const menuButton = document.querySelector('.menu-button');
const navigation = document.querySelector('.site-menu');
function setMenu(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('is-open', open);
  menuButton.querySelector('span').textContent = open ? 'とじる' : 'メニュー';
}
menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
navigation.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') { setMenu(false); menuButton.focus(); }
});
document.addEventListener('click', event => { if (!event.target.closest('.masthead')) setMenu(false); });

const browser = document.querySelector('[data-cast-browser]');
const tabs = [...browser.querySelectorAll('[data-tab]')];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
let selected = 0;
function selectCast(index, focus = false) {
  selected = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === selected));
    tab.tabIndex = i === selected ? 0 : -1;
    panels[i].hidden = i !== selected;
  });
  browser.querySelector('.cast-count').textContent = tabs[selected].querySelector('strong').textContent;
  if (focus) tabs[selected].focus({ preventScroll: true });
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectCast(index));
  tab.addEventListener('keydown', event => {
    const indices = { ArrowRight: selected + 1, ArrowLeft: selected - 1, Home: 0, End: tabs.length - 1 };
    if (Object.hasOwn(indices, event.key)) { event.preventDefault(); selectCast(indices[event.key], true); }
  });
});
browser.querySelector('[data-prev]').addEventListener('click', () => selectCast(selected - 1));
browser.querySelector('[data-next]').addEventListener('click', () => selectCast(selected + 1));

// The two views use the same full-resolution standing art.
const shot = browser.querySelector('.shot-toggle');
shot.addEventListener('click', () => {
  const closeUp = shot.getAttribute('aria-pressed') !== 'true';
  shot.setAttribute('aria-pressed', String(closeUp));
  shot.querySelector('span').textContent = closeUp ? '全身' : 'アップ';
});

const stage = browser.querySelector('.cast-stage');
let touchStart;
stage.addEventListener('touchstart', event => {
  if (event.touches.length === 1) touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
stage.addEventListener('touchend', event => {
  if (!touchStart) return;
  const dx = event.changedTouches[0].clientX - touchStart.x;
  const dy = event.changedTouches[0].clientY - touchStart.y;
  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) selectCast(selected + (dx < 0 ? 1 : -1));
  touchStart = null;
}, { passive: true });
stage.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });

const viewer = document.querySelector('[data-viewer]');
if (viewer && typeof viewer.showModal === 'function') {
  const video = viewer.querySelector('video');
  document.querySelectorAll('[data-open]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const film = link.dataset.open === 'film';
      viewer.querySelector('img').hidden = film;
      video.hidden = !film;
      viewer.querySelector('h2').textContent = film ? '番宣CM「教祖は必要？篇」' : '満足教の残念院さん';
      viewer.showModal();
      if (film) {
        video.currentTime = 0;
        // The native play button remains available if autoplay is blocked.
        video.play().catch(() => {});
      }
    });
  });
  viewer.querySelector('button').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('close', () => video.pause());
}

// A silent preview runs only while the movie link is pointed at or focused.
const filmLink = document.querySelector('.film-link');
if (filmLink && window.matchMedia('(hover: hover)').matches) {
  const preview = document.createElement('video');
  preview.muted = true;
  preview.playsInline = true;
  preview.disablePictureInPicture = true;
  preview.setAttribute('aria-hidden', 'true');
  preview.hidden = true;
  filmLink.querySelector('.preview').append(preview);
  function previewFilm() {
    if (viewer.open || navigator.connection?.saveData ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!preview.src) preview.src = filmLink.dataset.preview;
    preview.play().catch(stopPreview);
  }
  function stopPreview() {
    preview.pause();
    preview.hidden = true;
  }
  preview.addEventListener('playing', () => { preview.hidden = false; });
  preview.addEventListener('ended', stopPreview);
  filmLink.addEventListener('pointerenter', previewFilm);
  filmLink.addEventListener('focus', () => { if (filmLink.matches(':focus-visible')) previewFilm(); });
  filmLink.addEventListener('pointerleave', stopPreview);
  filmLink.addEventListener('blur', stopPreview);
  filmLink.addEventListener('click', stopPreview);
  document.addEventListener('visibilitychange', stopPreview);
}

// Keep the menu marker in sync with the section being read, including short end sections.
const menuLinks = [...navigation.querySelectorAll('a')];
const sections = menuLinks.map(link => document.getElementById(link.hash.slice(1)));
let currentLink;
function updateLocation() {
  const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  let current = atBottom ? sections.length - 1 :
    sections.findLastIndex(section => section.getBoundingClientRect().top <= Math.min(165, window.innerHeight * .3));
  // On wide screens the story and movie share a row.
  const requested = menuLinks.findIndex(link => link.hash === window.location.hash);
  if (requested >= 0 && current >= 0) {
    const top = sections[requested].getBoundingClientRect().top;
    if (top === sections[current].getBoundingClientRect().top || (atBottom && top >= 0)) current = requested;
  }
  if (menuLinks[current] === currentLink) return;
  currentLink?.removeAttribute('aria-current');
  currentLink = menuLinks[current];
  currentLink?.setAttribute('aria-current', 'location');
}
let scheduled = false;
function trackLocation() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    updateLocation();
  });
}
window.addEventListener('scroll', trackLocation, { passive: true });
window.addEventListener('resize', trackLocation);
window.addEventListener('load', trackLocation);
window.addEventListener('hashchange', trackLocation);
