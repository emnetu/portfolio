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
