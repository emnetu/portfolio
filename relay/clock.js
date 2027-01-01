// The watch face trick, running: the last digit of the clock picks the drawing.
const clock = document.querySelector('.relay-clock');
const [start, last] = clock.querySelectorAll('.relay-time-now > *');
const frames = clock.querySelectorAll('.relay-how li');
const hold = clock.querySelector('.relay-hold');
let held = matchMedia('(prefers-reduced-motion: reduce)').matches, timer;

function show() {
  const now = new Date(), digits = [now.getHours() % 12 || 12, now.getMinutes(), now.getSeconds()].map((n, i) => i ? String(n).padStart(2, '0') : n).join(':');
  const n = Number(digits.at(-1));
  start.textContent = digits.slice(0, -1);
  last.textContent = n;
  clock.style.setProperty('--frame', n);
  frames.forEach((frame, i) => frame.classList.toggle('on', i === n));
  clearTimeout(timer);
  if (!held) timer = setTimeout(show, 1000 - now.getMilliseconds() + 5);
}
function set(on) {
  held = on;
  hold.textContent = on ? 'Play' : 'Pause';
  hold.setAttribute('aria-pressed', String(on));
  show();
}
hold.addEventListener('click', () => set(!held));
clock.querySelector('.relay-pick').addEventListener('click', event => {
  const pick = event.target.closest('button');
  if (!pick) return;
  for (const one of pick.parentElement.children) one.setAttribute('aria-pressed', String(one === pick));
  clock.style.setProperty('--row', pick.style.getPropertyValue('--row'));
});
set(held);

// With reduced motion, every clip waits for its Play button.
if (held) for (const loop of document.querySelectorAll('[data-loop]')) {
  const video = loop.querySelector('video'), button = loop.querySelector('button');
  const rest = () => { if (!video.paused) button.click(); };
  if (video.paused) video.addEventListener('playing', rest, { once: true }); else rest();
  button.addEventListener('pointerdown', () => video.removeEventListener('playing', rest), { once: true });
  button.addEventListener('keydown', () => video.removeEventListener('playing', rest), { once: true });
}
