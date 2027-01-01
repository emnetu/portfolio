// The side view: push the button in when the clip does.
for (const watch of document.querySelectorAll('.ot-watch--side')) {
  const video = watch.querySelector('video');
  const [a, b, c, d] = watch.dataset.press.split(' ').map(Number);
  const step = () => {
    const t = video.currentTime;
    watch.classList.toggle('is-pressed', (t >= a && t < b) || (t >= c && t < d));
    if (!video.paused) requestAnimationFrame(step);
  };
  video.addEventListener('play', step);
}
// With reduced motion, every clip waits for its Play button.
if (matchMedia('(prefers-reduced-motion: reduce)').matches) for (const loop of document.querySelectorAll('[data-loop]')) {
  const video = loop.querySelector('video'), button = loop.querySelector('button');
  const rest = () => { if (!video.paused) button.click(); };
  if (video.paused) video.addEventListener('playing', rest, { once: true }); else rest();
  button.addEventListener('pointerdown', () => video.removeEventListener('playing', rest), { once: true });
  button.addEventListener('keydown', () => video.removeEventListener('playing', rest), { once: true });
}
