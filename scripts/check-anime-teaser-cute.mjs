import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist/anime/manzokukyo-zannenin-cute');
const html = await readFile(path.join(output, 'index.html'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'IDs must be unique');
for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert(ids.includes(target), `Missing anchor: ${target}`);
for (const [, target] of html.matchAll(/aria-(?:controls|labelledby)="([^"]+)"/g)) {
  for (const id of target.split(' ')) assert(ids.includes(id), `Missing accessible target: ${id}`);
}
for (const [, target] of html.matchAll(/(?:src|href|poster|data-preview)="(\.\/[^"#]+)"/g)) {
  assert((await stat(path.join(output, decodeURIComponent(target.split(/[?#]/)[0])))).isFile(), `Missing asset: ${target}`);
}
assert(!html.includes('{{TEASER_'));
assert.match(html, /property="og:image" content="https?:[^"]+\/assets\/og-renewal.jpg"/);
const og = await sharp(path.join(output, 'assets/og-renewal.jpg')).metadata();
assert.deepEqual([og.width, og.height], [1200, 630]);
assert.equal((html.match(/data-open="film"/g) ?? []).length, 2);
assert.match(html, /<video [^>]*preload="none"/);
const film = './assets/kyoso-15s.mp4?v=trio';
assert.deepEqual([...html.matchAll(/data-open="film"[^>]*href="([^"]+)"/g)].map(m => m[1]), [film, film]);
assert.equal(html.match(/<video [^>]*src="([^"]+)"/)?.[1], film);
assert.equal(html.match(/data-preview="([^"]+)"/)?.[1], './assets/kyoso-preview.mp4');
assert.equal((html.match(/<time datetime="PT15S">0:15<\/time>/g) ?? []).length, 2);
const captions = html.match(/<track kind="captions" srclang="ja"[^>]*src="([^"]+)"/)?.[1];
assert.equal(captions, './assets/kyoso-15s.ja.vtt?v=trio');
const vtt = await readFile(path.join(output, captions.split('?')[0]), 'utf8');
assert.match(vtt, /（信者F）ショートアニメ\s+00:00:11\.655 --> 00:00:13\.665\s+（3人）『満足教の残念院さん』！/);
for (const name of ['zannenin-current.webp', 'believer-f.webp', 'believer-b.webp', 'title-logo.png', 'emblem.png']) {
  const metadata = await sharp(path.join(output, 'assets', name)).metadata();
  assert(metadata.hasAlpha, `${name} must preserve transparency`);
}

// Small DOM doubles test behavior without requiring a browser or new dependencies.
class Element {
  attrs = {}; listeners = {}; hidden = false; tabIndex = 0; textContent = ''; focused = false;
  classes = new Set();
  classList = { toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name) };
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name]; }
  addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
  fire(name, event = {}) { this.listeners[name]?.forEach(callback => callback(event)); }
  focus() { this.focused = true; }
}
const menu = new Element(); menu.attrs['aria-expanded'] = 'false';
menu.querySelector = () => new Element();
const nav = new Element(); const links = [new Element(), new Element()];
nav.querySelectorAll = () => links;
const tabs = ['z', 'f', 'b'].map(id => { const tab = new Element(); tab.attrs['aria-controls'] = `panel-${id}`; tab.querySelector = () => ({ textContent: { z: '残念院さん', f: '信者F', b: '信者B' }[id] }); return tab; });
links.forEach((link, index) => { link.hash = index ? '#news' : '#top'; });
const panels = tabs.map(() => new Element());
const prev = new Element(), next = new Element(), stage = new Element(), count = new Element();
const shot = new Element(), shotLabel = new Element();
shot.querySelector = () => shotLabel;
const browser = new Element(); browser.querySelectorAll = () => tabs;
browser.querySelector = selector => ({ '.shot-toggle': shot, '[data-prev]': prev, '[data-next]': next, '.cast-stage': stage, '.cast-count': count })[selector];
const doc = new Element();
const viewer = new Element(), art = new Element(), video = new Element(), close = new Element(), title = new Element();
const openers = ['art', 'film', 'film'].map(open => Object.assign(new Element(), { dataset: { open } }));
viewer.querySelector = selector => ({ video, img: art, button: close, h2: title })[selector];
viewer.showModal = () => { viewer.open = true; };
viewer.close = () => { viewer.open = false; viewer.fire('close'); };
video.play = () => { video.paused = false; return Promise.resolve(); };
video.pause = () => { video.paused = true; };
doc.querySelectorAll = selector => selector === '[data-open]' ? openers : [];
doc.querySelector = selector => ({ '[data-viewer]': viewer, '.menu-button': menu, '.site-menu': nav, '[data-cast-browser]': browser })[selector];
doc.getElementById = id => panels[tabs.findIndex(tab => tab.attrs['aria-controls'] === id)];
const context = vm.createContext({ document: doc, window: new Element() });
vm.runInContext(await readFile(path.join(output, 'site.js'), 'utf8'), context);
function assertSelected(index) {
  tabs.forEach((tab, i) => {
    assert.equal(tab.attrs['aria-selected'], String(i === index));
    assert.equal(tab.tabIndex, i === index ? 0 : -1);
    assert.equal(panels[i].hidden, i !== index);
  });
  assert.equal(count.textContent, ['残念院さん', '信者F', '信者B'][index]);
}
shot.fire('click'); assert.equal(shot.attrs['aria-pressed'], 'true'); assert.equal(shotLabel.textContent, '全身');
shot.fire('click'); assert.equal(shot.attrs['aria-pressed'], 'false'); assert.equal(shotLabel.textContent, 'アップ');
tabs[1].fire('click'); assertSelected(1);
next.fire('click'); assertSelected(2);
next.fire('click'); assertSelected(0);
prev.fire('click'); assertSelected(2);
let prevented = false;
tabs[2].fire('keydown', { key: 'Home', preventDefault() { prevented = true; } });
assert(prevented); assertSelected(0); assert(tabs[0].focused);
tabs[0].fire('keydown', { key: 'End', preventDefault() {} }); assertSelected(2);
tabs[2].fire('keydown', { key: 'ArrowRight', preventDefault() {} }); assertSelected(0);
stage.fire('touchstart', { touches: [{ clientX: 220, clientY: 100 }] });
stage.fire('touchend', { changedTouches: [{ clientX: 90, clientY: 105 }] }); assertSelected(1);
stage.fire('touchstart', { touches: [{ clientX: 220, clientY: 100 }] });
stage.fire('touchend', { changedTouches: [{ clientX: 215, clientY: 280 }] }); assertSelected(1);
menu.fire('click'); assert.equal(menu.attrs['aria-expanded'], 'true'); assert(nav.classes.has('is-open'));
links[0].fire('click'); assert.equal(menu.attrs['aria-expanded'], 'false');
menu.fire('click'); doc.fire('keydown', { key: 'Escape' }); assert.equal(menu.attrs['aria-expanded'], 'false'); assert(menu.focused);
menu.fire('click'); doc.fire('click', { target: { closest: () => null } }); assert.equal(menu.attrs['aria-expanded'], 'false');
for (const link of openers) {
  const film = link.dataset.open === 'film';
  video.currentTime = 5;
  let intercepted = false;
  link.fire('click', { preventDefault() { intercepted = true; } });
  assert(intercepted && viewer.open);
  assert.equal(video.hidden, !film);
  assert.equal(art.hidden, film);
  if (film) {
    assert.equal(video.currentTime, 0);
    assert.equal(video.paused, false);
  }
  if (film) close.fire('click');
  else viewer.fire('click', { target: viewer });
  assert(!viewer.open && video.paused);
}
console.log('Cute teaser checks passed: links, images, tabs, keyboard, swipe, menu, artwork and video viewer.');
