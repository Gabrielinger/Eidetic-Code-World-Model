const viewer = document.querySelector('#viewer');
const player = viewer.querySelector('video');
// Tile order (four per row, 480 × 270 each) inside the *-multi.mp4 videos.
const multiGrid = ['paintress','cwm','streaming-cwm','agentgarten','gen3c','spmem','alaya-evoke','hy-worldplay','lyra-2-0','matrix-game-4'];
// Only one video plays at a time across the page. The muted hero film is decoration and stays out of this.
document.addEventListener('play', event => {
  if (event.target.classList.contains('hero-film')) return;
  for (const video of document.querySelectorAll('video:not(.hero-film)')) {
    if (video !== event.target && !video.paused) video.pause();
  }
}, true);
// Top-view route maps from the benchmark's camera files (made by Paintress-Teaser/tools/route-map.py). Every video of a
// route with a camera file gets one: the hero film, the film dialog and the route wall. Frame n of the 24 fps clip is
// frame n of the file.
const routeFiles = { 'lumiere-r2': 'assets/lumiere-r2-15-route.json', 'sirene-r1-15s': 'assets/sirene-r1-15s-route.json' };
const routeRequests = new Map();
function routeKey(source) {
  if (/(^|\/)hero-route\.mp4$/.test(source || '')) return 'lumiere-r2';
  const match = /(lumiere-r2|sirene-r1-15s)-/.exec(source || '');
  return match ? match[1] : null;
}
function loadRoute(key) {
  if (!routeFiles[key]) return Promise.resolve(null);
  if (!routeRequests.has(key)) {
    routeRequests.set(key, fetch(routeFiles[key]).then(response => response.ok ? response.json() : null).catch(() => null));
  }
  return routeRequests.get(key);
}
function drawRouteMap(figure, data) {
  const svg = figure.querySelector('svg');
  const ns = 'http://www.w3.org/2000/svg';
  const add = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.appendChild(node);
    return node;
  };
  svg.replaceChildren();
  svg.setAttribute('viewBox', data.view_box.join(' '));
  svg.style.aspectRatio = data.view_box[2] + ' / ' + data.view_box[3];
  add('path', { class: 'route', d: data.path });
  const walked = add('path', { class: 'walked', d: data.path, pathLength: 1000, 'stroke-dasharray': '1000 1000', 'stroke-dashoffset': 1000 });
  const [mu, mv] = data.memorial;
  const sight = add('line', { class: 'sight', x1: mu, y1: mv, x2: mu, y2: mv });
  add('rect', { class: 'memorial', x: mu - 1.5, y: mv - 1.5, width: 3, height: 3, transform: `rotate(45 ${mu} ${mv})` });
  add('circle', { class: 'shared', cx: data.shared_pose[0], cy: data.shared_pose[1], r: 2.4 });
  const camera = add('g', {});
  const half = data.fov_deg / 2 * Math.PI / 180;
  const x = (10 * Math.cos(half)).toFixed(2), y = (10 * Math.sin(half)).toFixed(2);
  add('path', { class: 'cone', d: `M0,0 L${x},${-y} L${x},${y} Z` }, camera);
  add('circle', { class: 'cam', r: 1.3 }, camera);
  return frame => {
    const f = data.frames[Math.max(0, Math.min(data.frames.length - 1, frame))];
    camera.setAttribute('transform', `translate(${f[0]} ${f[1]}) rotate(${f[2]})`);
    walked.setAttribute('stroke-dashoffset', (1000 * (1 - f[4] / data.length)).toFixed(1));
    sight.setAttribute('x2', f[0]);
    sight.setAttribute('y2', f[1]);
    figure.classList.toggle('sees', f[3] === 1);
  };
}

// Matched first and return frame indices in the 24 fps website videos.
const filmFrames = {
  'assets/lumiere-r2-paintress-route.mp4': [172, 706]
};
const jumpControls = viewer.querySelector('.film-jumps');
let requestedTime = 0;
let playOnOpen = false;
let returnFocus;

function showRequestedFrame() {
  if (!playOnOpen) player.pause();
  player.currentTime = requestedTime;
  if (playOnOpen) player.play().catch(() => { /* Playback can also start from native controls. */ });
}

function openVideo(time, trigger, play = false) {
  explainer.pause();
  requestedTime = time;
  playOnOpen = play;
  returnFocus = trigger;
  const source = trigger.getAttribute('href')?.split('#')[0] || 'assets/lumiere-r2-paintress-route.mp4';
  jumpControls.hidden = !filmFrames[source];
  jumpControls.querySelector('output').textContent = '';
  viewer.querySelector('#film-title').textContent = trigger.dataset.title || 'Lumière revisit';
  const description = trigger.dataset.scene || 'Lumière · Paintress';
  viewer.querySelector('.film-foot span').textContent = description;
  player.setAttribute('aria-label', description);
  if (typeof viewer.showModal !== 'function') {
    location.href = source + '#t=' + time;
    return;
  }
  viewer.showModal();
  showFilmMap(source);
  if (player.getAttribute('src') !== source) {
    player.src = source;
    player.load();
  } else if (player.readyState >= 1) {
    showRequestedFrame();
  }
}

const filmMap = viewer.querySelector('.film-map');
let filmMapDraw = null;
let filmMapKey = null;
let filmMapLoop = 0;
function followFilm() {
  if (filmMapDraw) filmMapDraw(Math.floor(player.currentTime * 24));
  filmMapLoop = viewer.open ? requestAnimationFrame(followFilm) : 0;
}
function showFilmMap(source) {
  const key = routeKey(source);
  filmMapKey = key;
  filmMapDraw = null;
  filmMap.hidden = true;
  cancelAnimationFrame(filmMapLoop);
  if (!key) return;
  loadRoute(key).then(data => {
    if (!data || filmMapKey !== key || !viewer.open) return;
    filmMapDraw = drawRouteMap(filmMap, data);
    filmMap.hidden = false;
    followFilm();
  });
}

player.addEventListener('loadedmetadata', () => {
  if (viewer.open) showRequestedFrame();
});
for (const jump of jumpControls.querySelectorAll('button')) {
  jump.addEventListener('click', () => {
    const frame = filmFrames[player.getAttribute('src')][Number(jump.dataset.jump)];
    requestedTime = frame / 24;
    playOnOpen = false;
    if (player.readyState >= 1) showRequestedFrame();
    jumpControls.querySelector('output').textContent = jump.textContent;
  });
}
player.addEventListener('play', () => { jumpControls.querySelector('output').textContent = ''; });
for (const link of document.querySelectorAll('[data-video]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const time = Number(link.dataset.video);
    openVideo(time, link, time === 0);
  });
}
viewer.addEventListener('close', () => {
  player.pause();
  cancelAnimationFrame(filmMapLoop);
  returnFocus?.focus({ preventScroll: true });
});
viewer.addEventListener('click', event => {
  if (event.target !== viewer) return;
  const box = viewer.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) viewer.close();
});

// A scroll cue is useful only when some columns are off screen.
if ('ResizeObserver' in window) {
  const tableSize = new ResizeObserver(entries => {
    for (const {target} of entries) {
      const hint = target.previousElementSibling;
      const overflows = target.scrollWidth > target.clientWidth + 1;
      hint.hidden = !overflows;
      if (overflows) target.setAttribute('aria-describedby', hint.id);
      else target.removeAttribute('aria-describedby');
    }
  });
  for (const region of document.querySelectorAll('.result-block .table-scroll')) {
    tableSize.observe(region);
  }
}

const explainer = document.querySelector('#paper-player');
const chapters = document.querySelector('.film-chapters');
for (const chapter of chapters.querySelectorAll('button')) {
  chapter.addEventListener('click', () => {
    explainer.currentTime = Number(chapter.dataset.start);
    explainer.play().catch(() => { /* Native controls also allow starting playback. */ });
  });
}
chapters.hidden = false;
explainer.addEventListener('play', () => player.pause());

// The film section opens on the 49 s teaser; the 41 s short and the 4:31 explainer (with its chapters) are one switch away.
const films = {
  teaser: { src: 'assets/paintress-teaser.mp4', poster: 'assets/paintress-teaser-poster.jpg' },
  short: { src: 'assets/paintress-short.mp4', poster: 'assets/paintress-short-poster.jpg' },
  explainer: { src: 'assets/paintress_explainer_en.mp4', poster: 'assets/paintress-explainer-poster.jpg' }
};
const filmSwitch = document.querySelector('.film-switch');
let film = 'teaser';
function chooseFilm(name) {
  if (name === film) return;
  film = name;
  explainer.pause();
  explainer.poster = films[name].poster;
  explainer.src = films[name].src;
  explainer.load();
  for (const button of filmSwitch.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.film === name));
  for (const copy of document.querySelectorAll('[data-film-copy]')) copy.hidden = copy.dataset.filmCopy !== name;
}
for (const button of filmSwitch.querySelectorAll('button')) button.addEventListener('click', () => chooseFilm(button.dataset.film));
filmSwitch.hidden = false;

const modelRoute = document.querySelector('.model-route');
const modelTiles = document.querySelectorAll('.model-tile');
const modelViewer = document.querySelector('#model-viewer');
function updateModelGrid() {
  const route = modelRoute.querySelector(':checked');
  document.querySelector('.model-cue').textContent = route.dataset.cue;
  for (const tile of modelTiles) {
    const base = 'assets/' + route.value + '-' + tile.dataset.model;
    const article = tile.closest('article');
    const name = article.querySelector('h3').textContent;
    const scene = route.parentElement.textContent.trim();
    const link = article.querySelector('.model-film');
    const source = base + '-route.mp4';
    link.href = source;
    filmFrames[source] = [Number(route.dataset.firstFrame), Number(route.dataset.returnFrame)];
    link.dataset.scene = scene + ' · 15 seconds away';
    link.setAttribute('aria-label', 'Play ' + name + ' route in ' + scene);
    const [first, revisit] = tile.querySelectorAll('img');
    first.src = base + '-first.webp';
    revisit.src = base + '-return.webp';
  }
}
modelRoute.addEventListener('change', updateModelGrid);

// Progressive disclosure: the first four systems are shown; the other six wait behind one button.
const modelMore = document.querySelector('.model-more');
const extraModels = [...document.querySelectorAll('.model-grid > .model-example')].slice(4);
for (const article of extraModels) article.hidden = true;
modelMore.hidden = false;
modelMore.addEventListener('click', () => {
  const open = modelMore.getAttribute('aria-expanded') !== 'true';
  for (const article of extraModels) article.hidden = !open;
  modelMore.setAttribute('aria-expanded', String(open));
  modelMore.textContent = open ? 'Show four systems' : 'Show the other six systems';
  if (!open) modelMore.scrollIntoView({ block: 'nearest' });
});
updateModelGrid();
modelRoute.hidden = false;
for (const tile of modelTiles) {
  tile.disabled = false;
  tile.addEventListener('click', () => {
    const name = tile.closest('article').querySelector('h3').textContent;
    const route = modelRoute.querySelector(':checked');
    const scene = route.parentElement.textContent.trim();
    document.querySelector('#model-title').textContent = name;
    document.querySelector('#model-scene').textContent = scene + ' · 15 seconds away';
    const pair = tile.querySelectorAll('img');
    for (const [i, img] of modelViewer.querySelectorAll('img').entries()) {
      img.src = pair[i].src;
      img.alt = name + ', ' + scene + ', ' + img.previousElementSibling.textContent.toLowerCase();
    }
    modelViewer.showModal();
  });
}

// One video holds all ten views of each pose. Every pane draws from that same decoded frame.
function setupRouteWall() {
  const wall = document.querySelector('.route-wall');
  const video = wall.querySelector('video');
  const grid = wall.querySelector('.wall-panes');
  const count = wall.querySelector('.wall-count');
  const phone = window.matchMedia('(max-width: 700px)');
  const desktopCount = count.value;
  function setDefaultCount() {
    count.value = phone.matches ? '2' : desktopCount;
    layout();
  }
  const play = wall.querySelector('.wall-play');
  const seek = wall.querySelector('.wall-seek');
  const time = wall.querySelector('.wall-time');
  const message = wall.querySelector('.wall-message');
  const fps = 24;
  const width = 480;
  const height = 270;
  const models = multiGrid;
  const names = new Map(Array.from(modelTiles, tile => [tile.dataset.model, tile.closest('article').querySelector('h3').textContent]));
  const order = ['paintress','cwm','agentgarten','lyra-2-0', ...models.filter(m => !['paintress','cwm','agentgarten','lyra-2-0'].includes(m))];
  let route, poster, pendingFrame;
  let animation = 0;
  let paintedFrame = -1;
  let panes = [];

  function clock(frame) {
    const seconds = frame / fps;
    return Math.floor(seconds / 60) + ':' + (seconds % 60).toFixed(1).padStart(4, '0');
  }

  const wallMap = wall.querySelector('.wall-map');
  let wallMapDraw = null;
  function showWallMap() {
    const key = route.value;
    wallMapDraw = null;
    wallMap.hidden = true;
    loadRoute(key).then(data => {
      if (!data || route.value !== key) return;
      wallMapDraw = drawRouteMap(wallMap, data);
      wallMap.hidden = false;
      wallMapDraw(Number(seek.value));
    });
  }

  function displayFrame(frame) {
    if (wallMapDraw) wallMapDraw(frame);
    seek.value = String(frame);
    time.value = clock(frame) + ' / ' + clock(Number(seek.max));
    seek.setAttribute('aria-valuetext', clock(frame));
  }

  function paint() {
    const source = video.readyState >= 2 && video.getAttribute('src') && !video.seeking ? video : poster;
    if (!source || (source === poster && !poster?.naturalWidth)) return;
    for (const pane of panes) {
      const index = models.indexOf(pane.select.value);
      pane.ctx.drawImage(source, (index % 4) * width, Math.floor(index / 4) * height,
        width, height, 0, 0, width, height);
    }
  }

  function layout() {
    grid.replaceChildren();
    panes = [];
    grid.dataset.count = count.value;
    for (let i = 0; i < Number(count.value); i++) {
      const figure = document.createElement('figure');
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Model in view ' + (i + 1));
      for (const id of models) select.add(new Option(names.get(id), id));
      select.value = order[i];
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.setAttribute('role', 'img');
      figure.append(select, canvas);
      grid.append(figure);
      panes.push({select, canvas, ctx: canvas.getContext('2d')});
      select.addEventListener('change', () => {
        const other = order.indexOf(select.value);
        [order[other], order[i]] = [order[i], order[other]];
        panes.forEach((pane, j) => { pane.select.value = order[j]; });
        labelPanes();
        paint();
      });
    }
    labelPanes();
    paint();
  }

  function labelPanes() {
    panes.forEach(pane => pane.canvas.setAttribute('aria-label', names.get(pane.select.value) + ' · ' + route.parentElement.textContent.trim()));
  }

  function tick() {
    if (!video.paused && !video.ended) animation = requestAnimationFrame(tick);
    if (!video.seeking && video.readyState >= 2 && pendingFrame === null) {
      const frame = Math.min(Number(seek.max), Math.floor(video.currentTime * fps));
      if (frame !== paintedFrame) {
        paint();
        displayFrame(frame);
        paintedFrame = frame;
      }
    }
  }

  function load() {
    if (!video.getAttribute('src')) {
      video.preload = 'auto';
      video.src = 'assets/' + route.value + '-multi.mp4';
    }
  }

  function applySeek() {
    if (pendingFrame === null || video.readyState < 1) return;
    // Seek inside the frame so browsers do not round the boundary to the previous pose.
    video.currentTime = (pendingFrame + 0.5) / fps;
    pendingFrame = null;
  }

  function jump(frame) {
    video.pause();
    pendingFrame = frame;
    displayFrame(frame);
    load();
    applySeek();
  }

  function changeScene() {
    video.pause();
    video.removeAttribute('src');
    video.load();
    route = modelRoute.querySelector(':checked');
    seek.max = route.dataset.lastFrame;
    pendingFrame = Number(route.dataset.firstFrame);
    message.textContent = '';
    poster = new Image();
    poster.onload = paint;
    poster.src = 'assets/' + route.value + '-multi.jpg';
    for (const pane of panes) pane.ctx.clearRect(0, 0, width, height);
    labelPanes();
    showWallMap();
    displayFrame(pendingFrame);
  }

  play.addEventListener('click', () => {
    if (!video.paused) { video.pause(); return; }
    explainer.pause();
    if (video.error) video.load();
    load();
    if (video.ended || seek.value === seek.max) jump(0);
    message.textContent = '';
    video.play().catch(e => {
      if (e.name !== 'AbortError') message.textContent = 'Playback could not start. Try Play together again.';
    });
  });
  video.addEventListener('play', () => {
    paintedFrame = -1;
    play.textContent = 'Pause together';
    cancelAnimationFrame(animation);
    tick();
  });
  video.addEventListener('pause', () => {
    cancelAnimationFrame(animation);
    play.textContent = 'Play together';
  });
  video.addEventListener('ended', () => { displayFrame(Number(seek.max)); paint(); });
  video.addEventListener('loadedmetadata', applySeek);
  video.addEventListener('loadeddata', paint);
  video.addEventListener('seeked', paint);
  video.addEventListener('error', () => { message.textContent = 'The shared video could not load. Try again or use Play route below.'; });
  seek.addEventListener('input', () => jump(seek.valueAsNumber));
  for (const button of wall.querySelectorAll('[data-frame]')) {
    button.addEventListener('click', () => jump(Number(route.dataset[button.dataset.frame])));
  }
  phone.addEventListener('change', setDefaultCount);
  count.addEventListener('change', () => {
    phone.removeEventListener('change', setDefaultCount);
    layout();
  });
  modelRoute.addEventListener('change', changeScene);
  explainer.addEventListener('play', () => video.pause());
  document.addEventListener('click', e => {
    if (e.target.closest('[data-video], .model-tile')) video.pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  changeScene();
  setDefaultCount();
  wall.hidden = false;
}
setupRouteWall();

// Compare band: CWM and Paintress at the matched first-visit and return frames of Lumière R2.
// Flip between the two, drag one shared divider across both panes, or zoom both onto the same detail.
function setupCompare() {
  const root = document.querySelector('.hero-compare');
  const viewButtons = root.querySelectorAll('[data-show]');
  const focusButtons = root.querySelectorAll('[data-focus]');
  const sliders = root.querySelectorAll('.wipe-slider');
  const badges = root.querySelectorAll('.pane-badge');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const badgeText = { first: 'First visit', return: 'Return · 15 s later' };
  let sweep = null;
  let autoFlip = 0;

  function setSplit(percent) {
    const value = Math.round(percent);
    root.style.setProperty('--split', value + '%');
    for (const slider of sliders) {
      slider.value = String(value);
      slider.setAttribute('aria-valuetext', value + '% first visit, ' + (100 - value) + '% return');
    }
  }

  function stopSweep() {
    if (!sweep) return;
    const shown = parseFloat(getComputedStyle(root).getPropertyValue('--split'));
    sweep.cancel();
    sweep = null;
    setSplit(shown);
  }

  function sweepTo(target, start) {
    stopSweep();
    setSplit(target);
    if (reduced.matches || start === target || !('registerProperty' in CSS)) return;
    const animation = root.animate([{ '--split': start + '%' }, { '--split': target + '%' }],
      { duration: 260 + 6 * Math.abs(target - start), easing: 'cubic-bezier(.16,1,.3,1)' });
    sweep = animation;
    animation.onfinish = () => { if (sweep === animation) sweep = null; };
  }

  // What the panes show: first visit, return, or both with a divider.
  function setView(view) {
    const previous = root.dataset.view;
    stopSweep();
    root.dataset.view = view;
    for (const slider of sliders) slider.hidden = view !== 'wipe';
    if (view !== 'wipe') {
      for (const badge of badges) badge.textContent = badgeText[view];
    } else if (previous !== 'wipe') {
      // Open the divider from whichever frame was showing, so the change reads as a reveal.
      sweepTo(50, previous === 'return' ? 0 : 100);
    }
  }

  function setFocus(focus) {
    root.dataset.focus = focus;
    for (const button of focusButtons) button.setAttribute('aria-pressed', String(button.dataset.focus === focus));
  }

  // Auto mode keeps flipping between the two matched frames while the band is on screen.
  // Choosing First visit, Return or Drag to compare stops it; Auto starts it again.
  const autoButton = root.querySelector('[data-show="auto"]');
  const flipEvery = 1800;
  let auto = !reduced.matches;
  let onScreen = !('IntersectionObserver' in window);

  function restartTick() {
    autoButton.classList.remove('is-ticking');
    void autoButton.offsetWidth;
    autoButton.classList.add('is-ticking');
  }

  function flip() {
    if (document.hidden) return;
    setView(root.dataset.view === 'first' ? 'return' : 'first');
    restartTick();
  }

  function syncAuto() {
    const run = auto && onScreen && !document.hidden;
    if (run && !autoFlip) {
      autoFlip = setInterval(flip, flipEvery);
      restartTick();
    } else if (!run && autoFlip) {
      stopAutoFlip();
    }
    autoButton.classList.toggle('is-ticking', run);
  }

  function choose(name) {
    auto = name === 'auto';
    if (auto && root.dataset.view === 'wipe') setView('first');
    if (!auto) setView(name);
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.show === name));
    stopAutoFlip();
    syncAuto();
  }

  function stopAutoFlip() {
    clearInterval(autoFlip);
    autoFlip = 0;
  }

  for (const button of viewButtons) {
    button.addEventListener('click', () => choose(button.dataset.show));
  }
  for (const button of focusButtons) {
    button.addEventListener('click', () => setFocus(button.dataset.focus));
  }
  for (const slider of sliders) {
    for (const type of ['pointerdown', 'keydown']) slider.addEventListener(type, stopSweep);
    slider.addEventListener('input', () => { stopSweep(); setSplit(slider.valueAsNumber); });
  }
  reduced.addEventListener('change', () => { if (reduced.matches) sweep?.finish(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      onScreen = entries[entries.length - 1].isIntersecting;
      syncAuto();
    }, { threshold: 0.3 }).observe(root.querySelector('.compare-panes'));
  }
  document.addEventListener('visibilitychange', syncAuto);

  setSplit(50);
  setView('first');
  setFocus('full');
  choose(auto ? 'auto' : 'first');
  root.querySelector('.compare-controls').hidden = false;
}
setupCompare();

// Hero film: Paintress's own Lumière route at 1×. The HUD follows the video frame by frame; at the first
// visit the frame is "written to memory", and at the matched return the film holds while a scan line
// sweeps the stored first-visit frame over the live one.
function setupHeroFilm() {
  const stage = document.querySelector('.hero-stage');
  const film = stage.querySelector('.hero-film');
  const toggle = stage.querySelector('.hud-toggle');
  const timeText = stage.querySelector('.hud-time');
  const phaseText = stage.querySelector('.hud-phase-text');
  const speedText = stage.querySelector('.hud-speed');
  const playhead = stage.querySelector('.hud-playhead');
  const fps = 24;
  const lastFrame = 717;
  const firstFrame = 172;
  const returnFrame = 706;
  // Canonical events of the Lumière R2, 15 s episode (supplementary Table S2).
  const phases = [[0, 'explore', 'Exploring'], [71, 'approach', 'Target in sight'], [160, 'first', 'First visit'],
    [184, 'leave', 'Walking away'], [258, 'away', 'Out of view'], [617, 'back', 'Coming back'], [694, 'return', 'Back · same pose']];
  // Time-lapse the walking; play the two matched moments at 1×. One loop takes about 14 s instead of 34 s.
  const speeds = [[0, 3], [150, 1], [190, 4], [600, 2], [690, 1]];
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  // Phones show the hero in a 4:3 box, so they get the visible 4:3 middle at the source's own resolution
  // (446 x 334, 2.5 MB) instead of the 768 x 400 film (7 MB). Same frames and timing, so the HUD and minimap agree.
  const heroSource = () => (window.matchMedia('(max-width:760px)').matches && film.dataset.srcPhone) || film.dataset.src;
  let raf = 0;
  let holdTimer = 0;
  let holding = false;
  let snapped = false;
  let userPaused = quiet;
  let visible = true;

  // Minimap: the camera's top-view position, heading and field of view, frame by frame, from the benchmark's
  // camera file for this clip (assets/lumiere-r2-15-route.json, made by Paintress-Teaser/tools/route-map.py).
  const mapFigure = stage.querySelector('.hud-map');
  let map = null;
  let shownFrame = 0;
  loadRoute(routeKey(film.dataset.src))
    .then(data => {
      if (!data) return;
      map = drawRouteMap(mapFigure, data);
      mapFigure.hidden = false;
      map(shownFrame);
    });

  function render(frame) {
    shownFrame = frame;
    if (map) map(frame);
    let phase = phases[0];
    for (const entry of phases) if (frame >= entry[0]) phase = entry;
    stage.dataset.phase = phase[1];
    phaseText.textContent = phase[1] === 'away' ? phase[2] + ' · ' + ((frame - 258) / fps).toFixed(1) + ' s' : phase[2];
    timeText.textContent = (frame / fps).toFixed(1).padStart(4, '0');
    playhead.style.left = (100 * frame / lastFrame) + '%';
  }

  function setSpeed(frame) {
    let rate = speeds[0][1];
    for (const [start, value] of speeds) if (frame >= start) rate = value;
    if (film.playbackRate !== rate) film.playbackRate = rate;
    stage.classList.toggle('is-ff', rate > 1);
    speedText.textContent = rate + '×';
  }

  function snapshot() {
    snapped = true;
    stage.classList.remove('is-snap');
    void stage.offsetWidth;
    stage.classList.add('is-snap', 'has-memory');
  }

  function hold() {
    holding = true;
    film.pause();
    film.currentTime = (returnFrame + 0.5) / fps;
    render(returnFrame);
    setSpeed(returnFrame);
    stage.classList.add('is-comparing');
    holdTimer = setTimeout(restart, 3800);
  }

  function restart() {
    holdTimer = 0;
    holding = false;
    snapped = false;
    stage.classList.remove('is-comparing', 'has-memory', 'is-snap');
    film.currentTime = 0;
    run();
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    if (holding || film.readyState < 2) return;
    const frame = Math.min(lastFrame, Math.floor(film.currentTime * fps));
    render(frame);
    setSpeed(frame);
    if (!snapped && frame >= firstFrame && frame < returnFrame) snapshot();
    if (frame >= returnFrame) hold();
  }

  function run() {
    if (userPaused || !visible || document.hidden) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    if (holding) {
      if (!holdTimer) holdTimer = setTimeout(restart, 1800);
      return;
    }
    film.play().catch(() => {
      userPaused = true;
      setToggle();
    });
  }

  function halt() {
    cancelAnimationFrame(raf);
    clearTimeout(holdTimer);
    holdTimer = 0;
    film.pause();
  }

  function setToggle() {
    toggle.classList.toggle('is-paused', userPaused);
    toggle.setAttribute('aria-label', userPaused ? 'Play background video' : 'Pause background video');
  }

  toggle.addEventListener('click', () => {
    userPaused = !userPaused;
    setToggle();
    if (userPaused) {
      halt();
      return;
    }
    if (stage.classList.contains('is-static')) {
      stage.classList.remove('is-static');
      film.currentTime = 0;
    }
    if (!film.getAttribute('src')) {
      film.preload = 'auto';
      film.src = heroSource();
    }
    run();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) run();
      else halt();
    }, { threshold: 0.15 }).observe(stage);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) halt();
    else run();
  });

  setToggle();
  toggle.hidden = false;
  if (quiet) {
    // Reduced motion or data saver: a still split of the matched pair instead of the film.
    film.poster = 'assets/hero-return.jpg';
    stage.classList.add('is-static', 'has-memory');
    render(returnFrame);
    setSpeed(returnFrame);
    return;
  }
  render(0);
  setSpeed(0);
  film.preload = 'auto';
  film.src = heroSource();
  run();
}
setupHeroFilm();

const copyBibtex = document.querySelector('.copy-bibtex');
if (navigator.clipboard) {
  const copyStatus = document.querySelector('.copy-status');
  copyBibtex.addEventListener('click', () => {
    navigator.clipboard.writeText(document.querySelector('#bibtex').textContent).then(
      () => { copyStatus.textContent = 'Copied.'; },
      () => { copyStatus.textContent = 'Copy failed. Select the text above instead.'; }
    );
  });
  copyBibtex.closest('.citation-actions').hidden = false;
}

// Sticky section bar: mark the section being read, and keep that link in view on narrow screens.
function setupSectionNav() {
  const nav = document.querySelector('.research-nav');
  const row = nav.querySelector('.research-nav-links');
  const links = new Map();
  for (const link of row.querySelectorAll('a[href^="#"]')) {
    const section = document.getElementById(link.getAttribute('href').slice(1));
    if (section) links.set(section, link);
  }
  const sections = [...links.keys()];
  let current = null;
  let queued = false;

  function update() {
    queued = false;
    const line = window.innerHeight * 0.3;
    let active = null;
    for (const section of sections) if (section.getBoundingClientRect().top <= line) active = section;
    if (active && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      active = sections[sections.length - 1];
    }
    nav.classList.toggle('is-stuck', nav.getBoundingClientRect().top <= 0);
    if (active === current) return;
    links.get(current)?.removeAttribute('aria-current');
    current = active;
    const link = links.get(active);
    if (!link) return;
    link.setAttribute('aria-current', 'true');
    if (row.scrollWidth > row.clientWidth) {
      row.scrollTo({ left: link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2, behavior: 'smooth' });
    }
  }
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  update();
}
setupSectionNav();

// Detail-retention chart: a tooltip per bar on hover and keyboard focus (arrow keys move between bars).
function setupRetentionChart() {
  const figure = document.querySelector('.retention-chart');
  const chart = figure.querySelector('.bar-chart');
  const tip = figure.querySelector('.bar-tip');
  const rows = [...chart.querySelectorAll('.bar-row')];

  function show(row) {
    for (const other of rows) other.classList.toggle('is-hot', other === row);
    tip.querySelector('.tip-value').textContent = row.querySelector('.bar-value').textContent + ' of details kept';
    tip.querySelector('.tip-name').textContent = row.querySelector('.bar-name').textContent;
    tip.querySelector('.tip-extra').textContent = 'First-visit coverage ' + row.dataset.coverage + '%';
    tip.hidden = false;
    const box = figure.getBoundingClientRect();
    const track = row.querySelector('.bar-track').getBoundingClientRect();
    const bar = row.querySelector('.bar').getBoundingClientRect();
    const anchor = Math.max(bar.right, track.left) - box.left;
    const left = Math.min(Math.max(anchor - tip.offsetWidth / 2, 0), box.width - tip.offsetWidth);
    tip.style.left = left + 'px';
    tip.style.top = (track.top - box.top - tip.offsetHeight - 8) + 'px';
  }

  function hide() {
    tip.hidden = true;
    for (const row of rows) row.classList.remove('is-hot');
  }

  rows.forEach((row, index) => {
    row.tabIndex = index === 0 ? 0 : -1;
    row.setAttribute('aria-label', row.querySelector('.bar-name').textContent + ', ' + row.querySelector('.bar-value').textContent + ' detail retention');
    row.addEventListener('pointerenter', () => show(row));
    row.addEventListener('focus', () => show(row));
    row.addEventListener('keydown', event => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (event.key === 'Escape') { hide(); return; }
      if (!step) return;
      event.preventDefault();
      const next = rows[Math.min(rows.length - 1, Math.max(0, index + step))];
      row.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
  });
  chart.addEventListener('pointerleave', () => { if (!chart.contains(document.activeElement)) hide(); });
  chart.addEventListener('focusout', event => { if (!chart.contains(event.relatedTarget)) hide(); });
}
setupRetentionChart();

// Links into the folded tables open the fold first, so the browser can scroll to them.
function revealInFold(id) {
  const target = id && document.getElementById(id);
  const fold = target?.closest('details');
  if (!fold || fold.open) return null;
  fold.open = true;
  return target;
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) revealInFold(decodeURIComponent(link.hash.slice(1)));
});
window.addEventListener('hashchange', () => revealInFold(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView());
if (location.hash) revealInFold(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();

// Paper figures open in a viewer on the page. Click the figure or press Zoom in to see it at full
// resolution; drag with a mouse or scroll to move around.
function setupFigureViewer() {
  const dialog = document.querySelector('#figure-viewer');
  if (typeof dialog.showModal !== 'function') return;
  const stage = dialog.querySelector('.figure-stage');
  const image = stage.querySelector('img');
  const title = dialog.querySelector('#figure-viewer-title');
  const caption = dialog.querySelector('.figure-caption');
  const zoom = dialog.querySelector('.figure-zoom');
  let opener = null;
  let drag = null;
  let dragged = false;

  function setZoom(on, point) {
    const before = image.getBoundingClientRect();
    dialog.classList.toggle('is-zoomed', on);
    zoom.setAttribute('aria-pressed', String(on));
    zoom.textContent = on ? 'Fit to screen' : 'Zoom in';
    if (!on) return;
    const fx = point ? (point.clientX - before.left) / before.width : 0.5;
    const fy = point ? (point.clientY - before.top) / before.height : 0.5;
    stage.scrollLeft = fx * image.offsetWidth - stage.clientWidth / 2;
    stage.scrollTop = fy * image.offsetHeight - stage.clientHeight / 2;
  }

  for (const link of document.querySelectorAll('.paper-figure > a[href], .paper-figure figcaption > a[href]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      const figure = link.closest('figure');
      const label = figure.querySelector('figcaption strong').textContent;
      title.textContent = label.replace(/\.$/, '');
      caption.textContent = figure.querySelector('figcaption span').textContent.replace(label, '').trim();
      image.alt = figure.querySelector('img').alt;
      image.src = link.getAttribute('href');
      setZoom(false);
      opener = link;
      dialog.showModal();
    });
  }

  zoom.addEventListener('click', () => setZoom(!dialog.classList.contains('is-zoomed')));
  stage.addEventListener('click', event => {
    if (dragged) return;
    if (event.target !== image && !dialog.classList.contains('is-zoomed')) return;
    setZoom(!dialog.classList.contains('is-zoomed'), event);
  });
  stage.addEventListener('pointerdown', event => {
    dragged = false;
    if (event.pointerType !== 'mouse' || !dialog.classList.contains('is-zoomed')) return;
    drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      dragged = true;
      stage.classList.add('is-dragging');
    }
    stage.scrollLeft = drag.left - dx;
    stage.scrollTop = drag.top - dy;
  });
  const endDrag = () => {
    drag = null;
    stage.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
}
setupFigureViewer();


// Expedition-33 opener: select a route (or point at it with a mouse) to trace it on the map.
function setupRouteStudy() {
  const study = document.querySelector('.route-study');
  if (!study) return;
  const wrap = study.querySelector('.rf-map-wrap');
  const shared = wrap.querySelector('.rf-shared');
  const rows = [...study.querySelectorAll('.rf-row')];
  let pinned = null;
  function show(route) {
    wrap.classList.toggle('has-focus', Boolean(route));
    for (const node of wrap.querySelectorAll('[data-route]')) node.classList.toggle('is-on', node.dataset.route === route);
    const path = route && wrap.querySelector(`.rf-route[data-route="${route}"]`);
    if (path) shared.before(path);                      // draw the traced route above the others
  }
  for (const row of rows) {
    row.addEventListener('click', () => {
      pinned = pinned === row.dataset.route ? null : row.dataset.route;
      for (const other of rows) other.setAttribute('aria-pressed', String(other.dataset.route === pinned));
      show(pinned);
    });
    row.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') show(row.dataset.route); });
    row.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') show(pinned); });
  }
}
setupRouteStudy();

// Method opener: drag the divider between the scene-code whitebox and the Paintress frame.
for (const compare of document.querySelectorAll('.wb-compare')) {
  const slider = compare.querySelector('.wb-slider');
  const update = () => {
    compare.style.setProperty('--split', slider.value + '%');
    slider.setAttribute('aria-valuetext', `${slider.value}% scene code, ${100 - slider.value}% Paintress`);
  };
  slider.addEventListener('input', update);
  update();
}
