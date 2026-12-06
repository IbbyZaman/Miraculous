// Global song player: one bar at the bottom of every page while a song is loaded.
// Playback position and queue are remembered per viewer in this browser only.
(() => {
 const KEY = "mh-song-player";
 const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } };
 const write = value => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch (e) {} };
 const saved = read();
 const state = {
  song: saved.song || null,
  queue: Array.isArray(saved.queue) ? saved.queue : [],
  time: Number(saved.time) || 0,
  playing: !!saved.playing,
  shuffle: !!saved.shuffle,
  repeat: !!saved.repeat,
  volume: typeof saved.volume === "number" ? saved.volume : 1
 };
 const icons = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>',
  volume: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>'
 };

 const style = document.createElement("style");
 style.textContent = `
  .mhp{position:fixed;left:0;right:0;bottom:0;z-index:9000;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr) minmax(0,1fr);align-items:center;gap:16px;padding:10px 18px;min-height:76px;box-sizing:border-box;background:rgba(0,0,0,.94);color:#e7e7e7;font:500 12px/1.3 system-ui,sans-serif;box-shadow:0 -6px 24px rgba(0,0,0,.4)}
  .mhp[hidden]{display:none}
  .mh-player-on{padding-bottom:88px}
  .mhp-track{display:flex;align-items:center;gap:10px;min-width:0}
  .mhp-cover{width:44px;height:44px;border-radius:6px;object-fit:cover;flex:0 0 auto}
  .mhp-cover[hidden]{display:none}
  .mhp-title{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
  .mhp-artist{display:block;color:#9a9a9a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mhp-main{display:grid;justify-items:center;gap:6px;min-width:0}
  .mhp-controls{display:flex;align-items:center;gap:18px}
  .mhp-btn{background:none;border:0;color:#8f8f8f;padding:4px;cursor:pointer;width:30px;height:30px;display:grid;place-items:center}
  .mhp-btn[aria-pressed="true"]{color:#fff}
  .mhp-btn:hover{color:#fff}
  .mhp-btn svg,.mhp-side svg{width:22px;height:22px;fill:currentColor}
  .mhp-play{width:44px;height:44px;border-radius:50%;border:0;background:#5b5b5b;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}
  .mhp-play:hover{background:#6c6c6c}
  .mhp-play svg{width:24px;height:24px;fill:currentColor}
  .mhp-progress{display:flex;align-items:center;gap:10px;width:100%;max-width:560px}
  .mhp-time{color:#9a9a9a;min-width:36px;font-variant-numeric:tabular-nums}
  .mhp-time.mhp-end{text-align:right}
  .mhp-seek,.mhp-vol{accent-color:#e7e7e7;width:100%;margin:0}
  .mhp-side{display:flex;justify-content:flex-end;align-items:center;gap:10px;color:#8f8f8f}
  .mhp-vol{max-width:120px}
  .mhp-disc{display:none;position:fixed;left:12px;bottom:14px;z-index:9001;width:56px;height:56px;border-radius:50%;border:2px solid rgba(255,255,255,.25);padding:0;overflow:hidden;background:#1b1b1b;box-shadow:0 6px 18px rgba(0,0,0,.5);cursor:pointer}
  .mhp-disc[hidden]{display:none!important}
  .mhp-disc img{display:block;width:100%;height:100%;object-fit:cover;border-radius:50%;animation:mhp-spin 6s linear infinite;animation-play-state:paused}
  .mhp-disc img[hidden]{display:none}
  .mhp-disc.is-playing img{animation-play-state:running}
  .mhp-disc.no-cover{background:radial-gradient(circle,#3a3a3a 0 28%,#111 30%)}
  .mhp-close{display:block;position:absolute;top:2px;right:8px;background:none;border:0;color:#9a9a9a;font-size:24px;line-height:1;padding:4px;cursor:pointer}
  @keyframes mhp-spin{to{transform:rotate(360deg)}}
  :root.light .mhp{background:rgba(255,255,255,.96);color:#141825;box-shadow:0 -6px 24px rgba(70,80,110,.18)}
  :root.light .mhp-title{color:#141825}
  :root.light .mhp-artist,:root.light .mhp-time,:root.light .mhp-btn,:root.light .mhp-side,:root.light .mhp-close{color:#656c7d}
  :root.light .mhp-btn:hover,:root.light .mhp-btn[aria-pressed="true"]{color:#141825}
  :root.light .mhp-play{background:#2a2f3d;color:#fff}
  :root.light .mhp-disc{background:#ffffff;border-color:rgba(35,43,67,.2)}
  :root.light .mhp-seek,:root.light .mhp-vol{accent-color:#2a2f3d}
  @media (max-width:720px){
   .mh-player-on{padding-bottom:0}
   .mhp{grid-template-columns:1fr;gap:8px;padding:10px 12px 12px}
   .mhp:not(.mhp-open){display:none}
   .mhp-close{display:block}
   .mhp-side{display:none}
   .mhp-disc{display:block}
   .mh-player-expanded{padding-bottom:170px}
   .mh-player-expanded .mhp-disc{display:none}
  }
 `;
 document.head.append(style);

 const root = document.createElement("div");
 root.id = "mhp";
 root.className = "mhp";
 root.hidden = true;
 root.setAttribute("role", "region");
 root.setAttribute("aria-label", "Song player");
 root.innerHTML = `
  <button class="mhp-close" data-act="close" aria-label="Close player">✕</button>
  <div class="mhp-track">
   <img class="mhp-cover" alt="" hidden>
   <div style="min-width:0"><strong class="mhp-title"></strong><span class="mhp-artist"></span></div>
  </div>
  <div class="mhp-main">
   <div class="mhp-controls">
    <button class="mhp-btn" data-act="shuffle" aria-label="Shuffle" aria-pressed="false">${icons.shuffle}</button>
    <button class="mhp-btn" data-act="prev" aria-label="Previous">${icons.prev}</button>
    <button class="mhp-play" data-act="toggle" aria-label="Play">${icons.play}</button>
    <button class="mhp-btn" data-act="next" aria-label="Next">${icons.next}</button>
    <button class="mhp-btn" data-act="repeat" aria-label="Repeat" aria-pressed="false">${icons.repeat}</button>
   </div>
   <div class="mhp-progress">
    <span class="mhp-time mhp-now">0:00</span>
    <input class="mhp-seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Seek">
    <span class="mhp-time mhp-end">0:00</span>
   </div>
  </div>
  <div class="mhp-side">
   <span aria-hidden="true">${icons.volume}</span>
   <input class="mhp-vol" type="range" min="0" max="1" step="0.01" aria-label="Volume">
  </div>`;
 document.body.append(root);

 const disc = document.createElement("button");
 disc.type = "button";
 disc.className = "mhp-disc";
 disc.hidden = true;
 disc.setAttribute("aria-label", "Open song player");
 disc.setAttribute("aria-expanded", "false");
 disc.innerHTML = '<img alt="" hidden>';
 document.body.append(disc);

 function setExpanded(open) {
  root.classList.toggle("mhp-open", open);
  document.body.classList.toggle("mh-player-expanded", open);
  disc.setAttribute("aria-expanded", String(open));
 }
 disc.addEventListener("click", () => setExpanded(!root.classList.contains("mhp-open")));

 const $ = selector => root.querySelector(selector);
 const audio = new Audio();
 audio.preload = "auto";
 audio.volume = state.volume;
 audio.loop = state.repeat;
 let pendingTime = null;
 let lastSave = 0;

 const worker = () => (window.MH_SITE_CONFIG && window.MH_SITE_CONFIG.uploaderWorker) || "";
 const fileUrl = (song, cover) => worker() + "/song?id=" + encodeURIComponent(song.id) + (cover ? "&cover=1" : "");
 const fmt = seconds => {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
 };
 const persist = () => {
  write({
   song: state.song,
   queue: state.queue,
   time: pendingTime !== null ? pendingTime : audio.currentTime,
   playing: !audio.paused && !audio.ended,
   shuffle: state.shuffle,
   repeat: state.repeat,
   volume: audio.volume
  });
 };

 function tick() {
  const seek = $(".mhp-seek");
  const duration = audio.duration;
  seek.max = isFinite(duration) ? duration : 0;
  seek.value = audio.currentTime || 0;
  $(".mhp-now").textContent = fmt(audio.currentTime);
  $(".mhp-end").textContent = fmt(duration);
 }

 function render() {
  const song = state.song;
  document.dispatchEvent(new CustomEvent("mhp-change", { detail: { id: song ? song.id : null, playing: !audio.paused } }));
  root.hidden = !song;
  disc.hidden = !song;
  document.body.classList.toggle("mh-player-on", !!song);
  if (!song) { setExpanded(false); return; }
  const discCover = disc.querySelector("img");
  const playingNow = !audio.paused;
  disc.classList.toggle("is-playing", playingNow);
  disc.classList.toggle("no-cover", !song.coverKey);
  discCover.hidden = !song.coverKey;
  if (song.coverKey && discCover.dataset.id !== song.id) {
   discCover.dataset.id = song.id;
   discCover.src = fileUrl(song, true);
  }
  $(".mhp-title").textContent = song.title || "";
  $(".mhp-artist").textContent = song.artist || "";
  const toggle = $('[data-act="toggle"]');
  const playing = !audio.paused;
  toggle.innerHTML = playing ? icons.pause : icons.play;
  toggle.setAttribute("aria-label", playing ? "Pause" : "Play");
  $('[data-act="shuffle"]').setAttribute("aria-pressed", String(state.shuffle));
  $('[data-act="repeat"]').setAttribute("aria-pressed", String(state.repeat));
  $(".mhp-vol").value = audio.volume;
  if ("mediaSession" in navigator && window.MediaMetadata) {
   navigator.mediaSession.metadata = new MediaMetadata({ title: song.title || "", artist: song.artist || "" });
  }
 }

 function loadSong(song, time, autoplay) {
  state.song = song;
  pendingTime = Number(time) || 0;
  const cover = $(".mhp-cover");
  cover.hidden = !song.coverKey;
  if (song.coverKey && cover.dataset.id !== song.id) {
   cover.dataset.id = song.id;
   cover.src = fileUrl(song, true);
  }
  audio.src = fileUrl(song, false);
  audio.onloadedmetadata = () => {
   if (pendingTime) audio.currentTime = Math.min(pendingTime, audio.duration || pendingTime);
   pendingTime = null;
   tick();
   persist();
  };
  if (autoplay) audio.play().catch(() => {});
  render();
  tick();
  persist();
 }

 function play(song, queue) {
  if (Array.isArray(queue)) state.queue = queue;
  loadSong(song, 0, true);
 }

 function toggle() {
  if (!state.song) return;
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
 }

 function step(direction) {
  if (!state.song || !state.queue.length) return;
  const index = state.queue.findIndex(item => item.id === state.song.id);
  let next;
  if (state.shuffle && state.queue.length > 1) {
   do { next = Math.floor(Math.random() * state.queue.length); } while (next === index);
  } else {
   next = index < 0 ? 0 : index + direction;
   if (next < 0 || next >= state.queue.length) {
    if (direction < 0) audio.currentTime = 0;
    else audio.pause();
    return;
   }
  }
  loadSong(state.queue[next], 0, true);
 }

 function dismiss() {
  audio.pause();
  state.song = null;
  persist();
  render();
 }

 root.addEventListener("click", event => {
  const button = event.target.closest("[data-act]");
  if (!button) return;
  const act = button.dataset.act;
  if (act === "toggle") toggle();
  if (act === "close") { if (window.matchMedia("(max-width:720px)").matches) setExpanded(false); else dismiss(); }
  if (act === "prev") { if (audio.currentTime > 3) audio.currentTime = 0; else step(-1); }
  if (act === "next") step(1);
  if (act === "shuffle") { state.shuffle = !state.shuffle; render(); persist(); }
  if (act === "repeat") { state.repeat = !state.repeat; audio.loop = state.repeat; render(); persist(); }
 });
 $(".mhp-seek").addEventListener("input", event => { audio.currentTime = Number(event.target.value); tick(); });
 $(".mhp-vol").addEventListener("input", event => { audio.volume = Number(event.target.value); persist(); });

 audio.addEventListener("play", () => { render(); persist(); });
 audio.addEventListener("pause", () => { render(); persist(); });
 audio.addEventListener("timeupdate", () => {
  tick();
  if (Date.now() - lastSave > 2000) { lastSave = Date.now(); persist(); }
 });
 audio.addEventListener("ended", () => { if (!audio.loop) step(1); persist(); });
 window.addEventListener("pagehide", persist);

 if ("mediaSession" in navigator) {
  const session = navigator.mediaSession;
  session.setActionHandler("play", () => audio.play().catch(() => {}));
  session.setActionHandler("pause", () => audio.pause());
  session.setActionHandler("previoustrack", () => step(-1));
  session.setActionHandler("nexttrack", () => step(1));
 }

 window.MHPlayer = {
  play,
  status() { return { id: state.song ? state.song.id : null, playing: !audio.paused }; },
  setQueue(queue) { state.queue = Array.isArray(queue) ? queue : []; persist(); }
 };

 if (state.song) loadSong(state.song, state.time, state.playing);
})();
