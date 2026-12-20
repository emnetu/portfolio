const trigger = document.createElement('button');
trigger.type = 'button';
trigger.className = 'interview-note';
trigger.setAttribute('aria-label', 'Play Satya Nadella on agent handoffs, 11 seconds');
trigger.setAttribute('aria-haspopup', 'dialog');
trigger.innerHTML = `<span><img src="./portrait.webp" alt="" width="1536" height="864" loading="lazy">
  <span class="interview-play" aria-hidden="true">
    <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2 14 8 4 14Z"/></svg>
  </span></span>
  <span><strong>Satya Nadella <time datetime="PT11S">0:11</time></strong>On agent handoffs</span>`;
document.getElementById('team').append(trigger);

const { player, video, start } = makePlayer();
const dialog = document.createElement('dialog');
dialog.className = 'interview-dialog';
dialog.setAttribute('aria-labelledby', 'interview-heading');
dialog.innerHTML = `<div><div><strong id="interview-heading">Satya Nadella, Microsoft CEO</strong>
  <span>Yahoo Finance, September 2026</span></div>
  <form method="dialog"><button aria-label="Close video" type="submit">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path d="m3 3 12 12M3 15 15 3" stroke="currentColor" stroke-width="1.5"/></svg>
  </button></form></div>`;
dialog.append(player);
document.body.append(dialog);
trigger.addEventListener('click', () => {
  dialog.showModal();
  start();
});
dialog.addEventListener('close', () => { if (!dialog.open) video.pause(); });
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

// Keep playback controls below the captions already in the footage.
function makePlayer() {
  const player = document.createElement('div');
  player.className = 'interview-player';
  player.innerHTML = `
    <video aria-label="Satya Nadella on agent handoffs" width="1440" height="810" playsinline preload="none"></video>
    <button type="button" class="interview-toggle" aria-label="Play interview">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M4 2 14 8 4 14Z"/><path d="M3 2h4v12H3zm6 0h4v12H9z"/>
      </svg>
    </button>
    <input type="range" aria-label="Interview position" min="0" max="10.9" step="0.1" value="0">
    <span aria-hidden="true">0:11</span>
    <button type="button">Mute</button>
    <button type="button" aria-controls="interview-text" aria-expanded="false">Transcript</button>
    <p role="status"></p>
    <p id="interview-text" hidden>I think of Autopilot as something that has an identity. It does complete jobs, but then when it hands off or when I&rsquo;m trying to instruct it, I need my Copilot and my Cowork.</p>`;

  const video = player.querySelector('video');
  const status = player.querySelector('[role="status"]');
  const [toggle, volume, transcript] = player.querySelectorAll('button');
  const position = player.querySelector('input');
  const remaining = player.querySelector('span');
  const text = player.querySelector('#interview-text');

  function start() {
    if (!video.src || video.error) {
      video.poster = './portrait.webp';
      video.src = './interview.mp4';
    }
    toggle.focus({ preventScroll: true });
    video.play().catch(error => {
      if (video.error || error.name === 'AbortError') return;
      status.textContent = 'Playback stopped. Press play or open the transcript.';
      console.error('Interview playback failed', error);
    });
  }
  function syncTime() {
    position.value = video.currentTime;
    position.style.setProperty('--elapsed', `${100 * video.currentTime / position.max}%`);
    position.setAttribute('aria-valuetext', `${position.value} seconds`);
    remaining.textContent = `0:${String(Math.ceil(position.max - video.currentTime)).padStart(2, '0')}`;
  }
  toggle.addEventListener('click', () => video.paused ? start() : video.pause());
  video.addEventListener('play', () => toggle.setAttribute('aria-label', 'Pause interview'));
  video.addEventListener('pause', () => {
    toggle.setAttribute('aria-label', 'Play interview');
    if (!video.error) status.textContent = '';
    syncTime();
  });
  video.addEventListener('timeupdate', syncTime);
  position.addEventListener('input', () => { video.currentTime = position.valueAsNumber; });
  volume.addEventListener('click', () => {
    video.muted = !video.muted;
    volume.textContent = video.muted ? 'Unmute' : 'Mute';
  });
  transcript.addEventListener('click', () => {
    text.hidden = !text.hidden;
    transcript.setAttribute('aria-expanded', String(!text.hidden));
  });
  video.addEventListener('waiting', () => { status.textContent = 'Loading video...'; });
  video.addEventListener('playing', () => { status.textContent = ''; });
  video.addEventListener('error', () => { status.textContent = "The video couldn't load. Press play to retry or open the transcript."; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  return { player, video, start };
}
