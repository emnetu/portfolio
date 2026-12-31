// The opening film. It fills the window, and the site is a sheet that rises over it. How far the page has scrolled
// decides everything you see here, in three stretches:
//   peek   the sheet comes up by the height of its header and rests there
//   give   the film plays on, whole, while a line fills along the sheet's edge. A first flick ends in here
//   q      0 to 1, the sheet rises the rest of the way and the film makes room for it
// Who sees what:
//   first visit                       the film, already moving: six projects at once, which fall into the cursor
//   back from a project, or reload    the same spot in the projects
//   a link into the page, the nav     the projects
//   a later visit                     the film's last frame, which settles straight into the projects
// The film stays above the page. Scrolling up returns to it where it was left.
// Sound: it starts with sound if the browser lets a page do that, and otherwise plays silently, with a tag on the
// cursor that says how to get it. Any click, tap or letter key on the film brings it in. Turning it off is remembered.
(() => {
  const root = document.documentElement, $ = s => document.querySelector(s);
  const film = $('.film'), stage = $('.film-stage'), view = $('.film-view'), video = $('.film-view video'), card = $('.film-card');
  const edge = $('.film-edge'), grain = $('.film-grain'), poster = $('.film-first'), firstImg = poster.lastElementChild, tag = $('.film-tag'), measure = $('.film-measure');
  const bar = $('.film-bar'), sound = $('.film-sound'), toggle = $('.film-toggle');
  const base = document.currentScript.src.replace(/[^/]*$/, '');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), coarse = matchMedia('(pointer: coarse)');

  // The film's own measurements, wide and tall: its size, how much edge can be lost, first caret, last frame.
  const CUTS = {
    wide: { src: 'wide.mp4', still: 'wide.webp', W: 1920, H: 1080, slack: 1.05, caret: [101, 602.54, 6.12, 133.12], line: [96, 600, 1], role: [96, 960, 1], arrow: [782.69, 738, 8] },
    tall: { src: 'tall.mp4', still: 'tall.webp', W: 1080, H: 1920, slack: 1.07, caret: [75.5, 1237.78, 4.29, 93.18], line: [72, 1236, .7], role: [72, 1477, .93], arrow: [542.88, 1384.4, 3.6] },
  };
  // The files open with 190 frames from the film's own ending, the wall of six falling into the caret. Then the film.
  const CARET = 190 / 60, FPS = 60;
  const ARROW = [[0, 0], [17.6, 8.2], [8.7, 10.5], [5.6, 19.6]];
  const clamp = v => Math.min(1, Math.max(0, v)), lerp = (a, b, p) => a + (b - a) * p, smooth = p => p * p * (3 - 2 * p);
  const read = (store, k) => { try { return JSON.parse(window[store].getItem(k)); } catch { return null; } };
  const write = (store, k, v) => { try { window[store].setItem(k, JSON.stringify(v)); } catch { /* private mode: every visit is a first one */ } };

  let cut, H = 0, k = 1, ox = 0, oy = 0, s = 0, tween = 0, ended = false, wanted = true, blocked = false, began = false, landed = true, idleAt = 0;
  let peek = 0, give = 0, R = 0, A = 0; // R: where the give ends. A: where the site has arrived
  const gone = () => clamp((scrollY - R) / (A - R));
  const lift = () => Math.min(scrollY, peek) * (1 - gone()); // the film goes up with the sheet's header, so nothing at its foot is covered

  const pen = edge.getContext('2d'), FINE = 64, DEEP = 24;

  // ---------- fitting the film to any window ----------
  function fit() {
    const w = root.clientWidth, h = stage.clientHeight, was = [0, peek, R, A], name = w / h < .9 ? 'tall' : 'wide';
    H = h;
    peek = calm.matches ? 0 : measure.offsetWidth; give = calm.matches ? 0 : measure.offsetHeight;
    R = peek + give; A = H + give;
    if (cut !== CUTS[name]) {
      const at = reached(), had = cut;
      cut = CUTS[name];
      if (had && began) { view.classList.remove('live'); load(at); }
      if (!(firstImg.currentSrc || firstImg.src).endsWith(cut.still)) { poster.querySelector('source')?.remove(); firstImg.src = base + cut.still; }
      for (const [el, [x, y, z]] of [[card.children[1], cut.line], [card.children[2], [cut.line[0], cut.line[1] + 124 * cut.line[2], cut.line[2]]], [card.children[3], cut.role]]) el.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
      const c = card.children[0].style;
      [c.left, c.top, c.width, c.height] = cut.caret.map(v => v + 'px');
    }
    const least = Math.min(w / cut.W, h / cut.H), most = Math.max(w / cut.W, h / cut.H);
    k = Math.min(most, least * cut.slack);
    ox = (w - cut.W * k) / 2; oy = (h - cut.H * k) / 2;
    // Where the window is wider or taller than the film, the film's own edge carries on to the window's edge.
    const gapX = ox > .5, gapY = oy > .5, soft = 'transparent, #000 14px calc(100% - 14px), transparent';
    const mask = gapX ? `linear-gradient(90deg, ${soft})` : gapY ? `linear-gradient(${soft})` : 'none';
    for (const el of [video, poster]) Object.assign(el.style, { width: cut.W * k + 'px', height: cut.H * k + 'px', transform: `translate(${ox}px, ${oy}px)`, maskImage: mask, webkitMaskImage: mask });
    card.style.transform = `translate(${ox}px, ${oy}px) scale(${k})`;
    edge.hidden = grain.hidden = !gapX && !gapY;
    edge.width = gapX ? 2 : FINE; edge.height = gapX ? FINE : 2;
    pen.imageSmoothingQuality = 'high';
    grain.style.backgroundSize = 512 * k + 'px';
    edge.dataset.axis = gapX ? 'x' : 'y';
    paintEdge();
    keep(was);
    draw();
  }
  // A new window size moves the film's stretches. The visitor stays where they were in them, or at the same place in the work.
  function keep(was) {
    const now = [0, peek, R, A], i = was.findIndex(v => s < v);
    if (!was[3] || !s || tween || !placed || now.every((v, j) => v === was[j])) return;
    scrollTo({ top: i < 0 ? s + A - was[3] : lerp(now[i - 1], now[i], (s - was[i - 1]) / (was[i] - was[i - 1])), behavior: 'instant' });
    last = scrollY;
  }
  // Two strips, one from each open side of the picture, stretched to the window's edges. Small on purpose: scaling
  // them up is what keeps them soft. The film's own grain lies over them.
  function paintEdge() {
    const first = view.classList.contains('first'), from = first ? firstImg : video;
    if (edge.hidden || (first ? !from.complete || !from.naturalWidth : video.readyState < 2)) return;
    const W = first ? from.naturalWidth : video.videoWidth, V = first ? from.naturalHeight : video.videoHeight;
    if (edge.dataset.axis === 'x') { pen.drawImage(from, 0, 0, DEEP, V, 0, 0, 1, FINE); pen.drawImage(from, W - DEEP, 0, DEEP, V, 1, 0, 1, FINE); }
    else { pen.drawImage(from, 0, 0, W, DEEP, 0, 0, FINE, 1); pen.drawImage(from, 0, V - DEEP, W, DEEP, 0, 1, FINE, 1); }
  }
  firstImg.addEventListener('load', paintEdge);

  // ---------- the picture for a scroll position ----------
  let placed = false; // until the page knows where it starts, nothing is drawn or played
  const nameEl = $('.film-name'), [pill, label, svg] = nameEl.children, [halo, body] = svg.children;
  function draw() {
    if (!placed) return;
    s = scrollY;
    const q = gone(), still = calm.matches, line = $('.film-pull');
    stage.style.visibility = q >= 1 ? 'hidden' : '';
    view.style.transform = s > 0 && !still ? `translateY(${-lift()}px) scale(${1 - q})` : '';
    card.style.opacity = still ? 1 : 1 - smooth(clamp((q - .4) / .35));
    bar.style.opacity = still ? 1 : clamp(1 - q * 9);
    bar.style.visibility = !still && q > .12 ? 'hidden' : '';
    if (line) { line.style.transform = `scaleX(${give ? clamp((s - peek) / give) : 0})`; line.style.opacity = clamp(1 - q * 4); }
    drawName(q, still);
    if (q >= 1 && !landed) land();
    if (q < .9) landed = false;
    follow(q);
  }
  function drawName(q0, still) {
    const on = view.classList.contains('end') && q0 < 1;
    nameEl.classList.toggle('on', on);
    root.classList.toggle('film-landing', on && !still);
    if (!on) return;
    const link = $('.mast .name') || label; // the header may still be on its way
    const box = link.getBoundingClientRect(), css = getComputedStyle(link), size = parseFloat(css.fontSize);
    const q = still ? 0 : smooth(clamp(q0 / .74)), t = cut.arrow[2] * k, up = still ? -s : -lift(); // in the header's row well before the page stops
    // from: the tag beside the pointer in the last frame. to: the name in the header, wherever the header is now.
    const from = { x: ox + (cut.arrow[0] + 23.3 * cut.arrow[2]) * k, y: oy + (cut.arrow[1] + 20.05 * cut.arrow[2]) * k + up, f: 12 * t };
    const to = { x: box.left, y: box.top + parseFloat(css.paddingTop) + size * .05, f: size };
    const f = from.f * (to.f / from.f) ** q, x = lerp(from.x, to.x, q), y = lerp(from.y, to.y, q), fade = still ? 0 : smooth(clamp((q0 - .72) / .2)); // the tag dissolves on paper, never over the work
    Object.assign(label.style, {
      transform: `translate(${x}px, ${y}px)`, fontSize: f + 'px', fontWeight: lerp(600, 560, q), letterSpacing: lerp(.1 / 12, -.042, q) + 'em',
      color: `color-mix(in srgb, ${css.color} ${fade * 100}%, #fffefa)`,
    });
    const z = f / 12, w = label.offsetWidth;
    Object.assign(pill.style, { transform: `translate(${x - 10 * z}px, ${y - 4.75 * z}px)`, width: w + 20 * z + 'px', height: 22.2 * z + 'px', borderRadius: 11.1 * z + 'px', opacity: 1 - fade });
    // The pointer turns back into the caret it started as, at the end of the name.
    const m = still ? 1 : 1 - smooth(clamp((q0 - .66) / .26)), ch = size * 1.04;
    const px = lerp(x - 23.3 * z, x + w + 2, 1 - m), py = lerp(y - 20.05 * z, y - 1, 1 - m);
    const caret = [[0, 0], [1.5, 0], [1.5, ch], [0, ch]];
    const pts = ARROW.map((a, i) => [px + lerp(caret[i][0], a[0] * z, m), py + lerp(caret[i][1], a[1] * z, m)].map(v => v.toFixed(2)).join()).join(' ');
    halo.setAttribute('points', pts); body.setAttribute('points', pts);
    halo.setAttribute('stroke-width', 5.2 / 2.3 * z * m * (1 - fade)); body.setAttribute('stroke-width', 1.6 / 2.3 * z * m);
  }
  function land() {
    landed = true;
    const c = $('.name-caret');
    if (c && !calm.matches) { c.classList.remove('on'); c.offsetWidth; c.classList.add('on'); }
  }

  // ---------- playing ----------
  let due = 0; // where a file that is still loading will begin
  const reached = () => due || video.currentTime;
  function load(at = 0) {
    began = true;
    due = at;
    video.preload = 'auto';
    video.src = base + cut.src;
    video.load();
  }
  video.addEventListener('loadedmetadata', () => { if (due) video.currentTime = due; due = 0; });
  // first: a still of the first frame, there before the video is. start: the caret on paper. live: the film. end: the last frame, as live type.
  function look(name) {
    view.classList.remove('first', 'start', 'live', 'end', 'under');
    view.classList.add(name);
    toggle.dataset.does = name === 'end' ? 'replay' : 'pause';
    relabel();
    if (name === 'first') paintEdge();
  }
  // The still stays beneath the video for a moment, so a slow computer never shows a gap between the two.
  function under() { view.classList.add('under'); clearTimeout(under.t); under.t = setTimeout(() => view.classList.remove('under'), 900); }
  function relabel() {
    const does = toggle.dataset.does === 'replay' ? (calm.matches && !began ? 'Play film' : 'Replay') : blocked ? 'Play film' : wanted ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', does);
    toggle.title = does;
    toggle.querySelector('path').setAttribute('d', does === 'Replay' ? 'M3 8a5 5 0 1 0 1.7-3.8M4.5 1.8v2.7h2.7' : does === 'Pause' ? 'M5.5 3.5v9m5-9v9' : 'M5 3.2v9.6L12.5 8Z');
    const word = toggle.querySelector('span'), wordy = does !== 'Pause' && does !== 'Play';
    word.textContent = wordy ? does : '';
    word.hidden = !wordy;
    toggle.classList.toggle('quiet', !wordy);
    sound.hidden = toggle.dataset.does === 'replay' && calm.matches && !began;
    stage.classList.toggle('offer', !ended && (blocked || !heard && choice() !== 'off')); // a click anywhere will do something
  }
  // Plays while any of it is in sight, and keeps moving as it makes room for the site.
  function follow(q = gone()) {
    const should = wanted && !ended && q < .85 && !document.hidden && (!calm.matches || began);
    if (should && !began) load(resumeAt());
    if (should && video.paused && !blocked) start();
    if (!should && !video.paused) video.pause();
    volume();
  }
  const resumeAt = () => { const at = read('sessionStorage', 'portfolio-film-at') || 0; return at > CARET + 6 ? at : 0; };
  let starting = false;
  function start() {
    if (starting) return;
    starting = true;
    video.play().then(() => { starting = false; blocked = false; relabel(); follow(); ride(); }, e => {
      starting = false;
      if (e.name !== 'NotAllowedError') return;
      if (!video.muted) { silence(); return start(); } // the browser wants a click before any sound: carry on without it
      blocked = true; relabel(); ride(); // low power mode: the first frame waits, and a tap starts the film
    });
  }
  video.addEventListener('playing', () => {
    let shown = false;
    const show = () => { if (shown || ended || video.paused) return; shown = true; const from = view.classList.contains('first'); look('live'); if (from) under(); frame(); ride(); };
    video.requestVideoFrameCallback?.(show);
    setTimeout(show, 250); // some browsers report no frames for a video that is still out of sight
  });
  let framing = false;
  function frame() {
    if (framing) return;
    framing = true;
    const next = () => {
      paintEdge();
      if (video.paused || ended) { framing = false; return; }
      requestAnimationFrame(next);
    };
    next();
  }
  video.addEventListener('ended', () => {
    finish();
    if (scrollY <= R && !calm.matches) setTimeout(() => { if (ended && scrollY <= R) glide(UP, 2000); }, 200);
  });
  function finish() {
    ended = true;
    write('localStorage', 'portfolio-film-seen', true);
    look('end');
    draw();
  }
  function replay() {
    ended = false; wanted = true; blocked = false;
    if (began) video.currentTime = 0; else load(0);
    look('first');
    if (choice() !== 'off') hear(); // the click on Replay is all a browser asks for
    draw();
    wake(7000);
  }

  // ---------- sound ----------
  let heard = false, gain = 0, fading = 0;
  const choice = () => read('localStorage', 'portfolio-sound');
  function wear() { sound.dataset.on = heard; sound.lastElementChild.textContent = heard ? 'Mute' : 'Turn sound on'; relabel(); }
  // Ready to be heard from the first frame, if the browser agrees. It must not start at nothing: browsers count a
  // video at volume zero as silent, let it play, and then stop it when the volume comes up.
  function assume() {
    const policy = navigator.getAutoplayPolicy?.('mediaelement');
    if (policy && policy !== 'allowed') return;
    heard = true; gain = .2; video.volume = gain * gain; video.muted = false; wear();
  }
  function silence() { heard = false; gain = 0; video.muted = true; wear(); }
  // From a click, a tap or a key: the only moments a browser lets a page make itself heard.
  function hear() {
    const tagged = tag.classList.contains('on');
    heard = true; wanted = true; blocked = false;
    write('localStorage', 'portfolio-sound', 'on');
    if (video.muted) { gain = Math.max(gain, .1); video.volume = gain * gain; video.muted = false; }
    if (!ended && began) video.play().catch(() => {});
    wear(); follow();
    if (tagged) { said = performance.now(); ride(); }
  }
  function mute() { heard = false; write('localStorage', 'portfolio-sound', 'off'); wear(); volume(); }
  // Follows the scroll and never jumps. On an iPhone only the person can set the volume, so there this does nothing and
  // the sound comes in at the file's own level, which is why the files are quieter than the film. Sending it through Web
  // Audio would allow a fade, but in WebKit that freezes the picture for a second (tried 2026-12-31).
  function volume() {
    if (fading) return;
    let last = performance.now();
    const step = now => {
      const target = heard ? clamp(1 - gone() / .75) : 0, d = Math.max(0, now - last) / 550;
      last = now;
      gain += Math.max(-d, Math.min(d, target - gain));
      gain = clamp(gain);
      video.volume = heard ? Math.max(.01, gain * gain) : gain * gain;
      if (!heard && gain < .01) video.muted = true;
      fading = Math.abs(target - gain) > .005 ? requestAnimationFrame(step) : 0;
    };
    fading = requestAnimationFrame(step);
  }
  sound.addEventListener('click', () => { heard ? mute() : hear(); wake(); });
  toggle.addEventListener('click', () => {
    if (toggle.dataset.does === 'replay') return replay();
    if (blocked) { blocked = false; wanted = true; if (choice() !== 'off') hear(); } else wanted = !wanted;
    relabel(); follow(); wake();
  });
  // Anywhere on the film that is not a control or a link.
  stage.addEventListener('click', e => {
    if (e.target.closest('button, a') || ended || !stage.classList.contains('offer')) return;
    if (choice() !== 'off') hear(); else { blocked = false; follow(); }
    wake();
  });
  // Letters and Enter. Space and the arrows scroll the page, as they always do.
  addEventListener('keydown', e => {
    if (heard || ended || choice() === 'off' || !began || gone() > .5 || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('a, button, input, textarea')) return;
    if (e.key === 'Enter' || e.key.length === 1 && e.key !== ' ') { hear(); wake(); }
  });

  // The tag rides with the film's cursor through the first two questions, a little behind it, the way a name tag does.
  // Its path is the cursor's own, frame by frame (track.js).
  let said = 0, riding = 0, tx = 0, ty = 0;
  function ride() {
    if (riding) return;
    let last = 0;
    const step = now => {
      const f = video.currentTime * FPS, mine = !ended && placed && gone() < .15, offer = mine && !heard && choice() !== 'off';
      const path = filmTrack[cut === CUTS.tall ? 'tall' : 'wide'], told = said && now - said < 1300;
      let at = null;
      if (blocked) at = [0, cut.caret[0], cut.caret[1] + cut.caret[3], 0];
      else if (path) for (const p of path) { if (p[0] > f) break; at = p; }
      const on = mine && at?.length > 1 && (told || offer && view.classList.contains(blocked ? 'first' : 'live'));
      if (on) {
        const words = told ? 'Sound on' : `${coarse.matches ? 'Tap' : 'Click'} ${blocked ? 'to play' : 'for sound'}`;
        if (tag.firstChild.textContent !== words) tag.firstChild.textContent = words;
        const x = Math.min(ox + at[1] * k + (at[3] ? 14 : 9), root.clientWidth - tag.offsetWidth - 14);
        const y = Math.min(oy + at[2] * k + (at[3] ? 2 : 7), H - tag.offsetHeight - 14) - lift();
        const lag = ms => last && tag.classList.contains('on') ? 1 - Math.exp((last - now) / ms) : 1;
        tx += (x - tx) * lag(85); ty += (y - ty) * lag(40); // down to a new line at once, so it is never over the words
        tag.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`;
      }
      last = now;
      tag.classList.toggle('on', on);
      const more = told || offer && !video.paused && path && f < path[path.length - 1][0] + 2;
      if (!more) said = 0;
      riding = more ? requestAnimationFrame(step) : 0;
    };
    riding = requestAnimationFrame(step);
  }

  // ---------- moving the page ----------
  // Lets go fast and settles slowly, like the film's own last move. Any input from the visitor takes over at once.
  const ease = t => { const a = t < .16 ? 3.2 * t * t : 0; return t < .16 ? a : 1 - (1 - .08192) * (1 - (t - .16) / .84) ** 4.2; };
  function move(from, to, ms, map = v => v) {
    cancelAnimationFrame(tween);
    const t0 = performance.now();
    const step = now => {
      const t = clamp((now - t0) / ms);
      scrollTo({ top: map(lerp(from, to(), ease(t))), behavior: 'instant' });
      tween = t < 1 ? requestAnimationFrame(step) : 0;
    };
    tween = requestAnimationFrame(step);
  }
  // Moves the sheet to a height (out of sight, up by its header, or arrived), passing over the give, where scrolling
  // does not move it. Heights are functions, because the window can change on the way.
  const DOWN = () => 0, HEADER = () => peek, UP = () => H;
  const glide = (to, ms) => move(scrollY <= peek ? scrollY : scrollY <= R ? peek : scrollY - give, to, ms, v => v < peek ? v : v + give);
  const stop = () => { if (tween) { cancelAnimationFrame(tween); tween = 0; } };
  for (const e of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(e, stop, { passive: true });
  // Every link to the work, from the film or the header at its foot.
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href="#work"]');
    if (!a || scrollY >= A || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    calm.matches ? scrollTo(0, A) : glide(UP, 1500);
    $('#work').focus({ preventScroll: true });
  });
  // The film can rest anywhere up to the end of the give, and so can the visitor. Past that there is nowhere to stop:
  // a scroll that ends halfway is finished for them, the way they were going.
  let left = null, last = 0, touching = false, lull = 0;
  const soon = () => { clearTimeout(lull); lull = setTimeout(settle, 130); };
  function settle() {
    if (tween || touching || calm.matches || !placed) return;
    const from = left, y = scrollY;
    left = null;
    if (from == null || y <= 1 || y >= A - 1) return;
    if (y < peek) return move(y, y > from ? HEADER : DOWN, 320); // a header is either up or down
    if (y <= R) return;
    const far = Math.abs(y - from) > 40;
    glide((far ? y > from : from > (R + A) / 2) ? UP : HEADER, far ? 1000 : 500);
  }
  addEventListener('scroll', () => {
    if (!tween) { left ??= last; soon(); }
    last = scrollY;
    draw();
  }, { passive: true });
  addEventListener('touchstart', () => { touching = true; }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) addEventListener(e, ev => { touching = ev.touches.length > 0; if (!touching) soon(); }, { passive: true });
  addEventListener('resize', fit);
  calm.addEventListener('change', fit);
  document.addEventListener('visibilitychange', () => follow());

  // Controls stay for a moment, then leave the picture alone until the pointer moves.
  function wake(ms = 2600) { stage.classList.remove('idle'); idleAt = Math.max(idleAt, performance.now() + ms); clearTimeout(wake.t); wake.t = setTimeout(rest, idleAt - performance.now()); }
  function rest() { if (performance.now() + 20 < idleAt) return wake(0); stage.classList.add('idle'); }
  for (const e of ['pointermove', 'touchstart', 'focusin']) stage.addEventListener(e, () => wake(), { passive: true });

  // ---------- arriving and leaving ----------
  const place = () => ({ y: Math.max(0, scrollY - A), past: scrollY >= (R + A) / 2 });
  document.addEventListener('click', e => { const a = e.target.closest?.('.collection a.caption'); if (a) write('sessionStorage', 'portfolio-from-project', true); });
  addEventListener('pagehide', () => {
    write('sessionStorage', 'portfolio-place', place());
    write('sessionStorage', 'portfolio-film-at', ended ? 0 : reached() || 0);
  });

  function arrive() {
    const nav = performance.getEntriesByType('navigation')[0]?.type, was = read('sessionStorage', 'portfolio-place');
    let inside = !!was;
    try { inside ||= new URL(document.referrer).origin === location.origin; } catch { /* no referrer */ }
    const fromProject = read('sessionStorage', 'portfolio-from-project');
    write('sessionStorage', 'portfolio-from-project', false);
    const seen = read('localStorage', 'portfolio-film-seen') === true;
    if (location.hash.length > 1 && document.getElementById(location.hash.slice(1))) return { how: 'past', hash: true, seen };
    if (nav === 'reload') return was?.past ? { how: 'past', y: was.y, seen } : { how: 'first' };
    if (inside) return { how: 'past', y: was?.past && (nav === 'back_forward' || fromProject) ? was.y : 0, seen };
    return { how: seen ? 'again' : 'first' };
  }
  // Seen before: the last frame, then straight into the work.
  function again() { ended = true; look('end'); draw(); if (!calm.matches) setTimeout(() => { if (ended && scrollY < 4) glide(UP, 1800); }, 900); }
  function first() {
    if (calm.matches) { ended = true; look('end'); return draw(); }
    ended = false;
    look(resumeAt() || video.currentTime ? 'start' : 'first');
    if (choice() !== 'off') assume(); else silence();
    wake(7000);
    follow();
  }

  history.scrollRestoration = 'manual';
  const visit = arrive();
  if (visit.how === 'past') root.classList.add('film-past');
  look(resumeAt() ? 'start' : 'first');
  placed = visit.how !== 'past';
  fit();
  if (visit.how === 'first') first();
  if (visit.how === 'again') again();
  // Past the film: the page is laid out without it, then it is slipped in above in the same frame, so nothing flashes by.
  window.filmReady = () => {
    document.querySelector('.mast .name').insertAdjacentHTML('beforeend', '<span class="name-caret" aria-hidden="true"></span>');
    if (visit.how !== 'past') return fit();
    if (visit.seen || calm.matches) { ended = true; look('end'); }
    else if (choice() === 'on') assume();
    root.classList.remove('film-past');
    fit();
    scrollTo({ top: A + (visit.y || 0), behavior: 'instant' });
    if (visit.hash) document.getElementById(location.hash.slice(1)).scrollIntoView({ behavior: 'instant' });
    placed = landed = true;
    last = scrollY;
    draw();
  };
  addEventListener('pageshow', e => { if (e.persisted) draw(); });
})();
