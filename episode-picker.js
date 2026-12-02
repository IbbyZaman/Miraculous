// Episode picker: the header yo-yo opens, episode cards fly up, a 3D reel spins through them and
// lands on a random episode this browser has not opened yet, then plays it.
(() => {
 const SEEN_KEY = "mh-seen-episodes";
 const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch (e) { return []; } };
 const codeOf = e => e.season + "x" + e.episode;
 const pad = n => String(n).padStart(2, "0");
 const shuffle = list => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
 };

 const style = document.createElement("style");
 style.textContent = `
  .yoyo-btn svg{width:22px;height:22px;display:block;margin:auto;overflow:visible}
  .yoyo-body{transform-box:view-box;transform-origin:16px 15px}
  .yoyo-orbit{transform-box:view-box;transform-origin:16px 16px}
  .yoyo-top,.yoyo-bottom{transform-box:fill-box;transform-origin:center;transition:transform .4s ease-out}
  .yoyo-glow{opacity:0;transition:opacity .3s}
  .yoyo-core{opacity:0}
  .yoyo-btn.open .yoyo-top{transform:translate(0,-5px) rotate(-22deg)}
  .yoyo-btn.open .yoyo-bottom{transform:translate(0,4px) rotate(14deg)}
  .yoyo-btn.open .yoyo-glow{opacity:.9}
  .yoyo-btn.spinning{filter:drop-shadow(0 0 6px rgba(200,60,255,.9))}
  .yoyo-btn.spinning .yoyo-orbit{animation:ep-orbit 1s linear infinite}
  .yoyo-btn.spinning .yoyo-body{animation:ep-yoyo .45s linear infinite}
  .yoyo-btn.call .yoyo-core{animation:ep-core .9s ease-out forwards}
  @keyframes ep-yoyo{to{transform:rotate(360deg)}}
  @keyframes ep-orbit{to{transform:rotate(360deg)}}
  @keyframes ep-core{0%{opacity:0;transform:scale(.2)}35%{opacity:1;transform:scale(2.4)}100%{opacity:0;transform:scale(1)}}
  .ep-picker{position:fixed;inset:0;z-index:9500;background:rgba(5,7,12,.94);color:#f5f7ff;overflow:auto;padding:24px 18px 40px;box-sizing:border-box;font-family:system-ui,sans-serif}
  .ep-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;max-width:1100px;margin:0 auto}
  .ep-head h2{margin:2px 0 4px;font-size:clamp(24px,4vw,34px)}
  .ep-kicker{margin:0;color:#8ea0c8;letter-spacing:.12em;font-size:12px}
  .ep-note{margin:0;color:#b9c3d9;font-size:14px}
  .ep-close{background:none;border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:50%;width:40px;height:40px;font-size:24px;line-height:1;cursor:pointer;flex:0 0 auto}
  .ep-stage{position:relative;height:270px;perspective:1000px;max-width:1100px;margin:8px auto 0}
  .ep-ring{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}
  .ep-card{position:absolute;left:-78px;top:-58px;width:156px;height:116px;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid rgba(200,60,255,.5);background:linear-gradient(160deg,#2b1236,#121a2e);color:#fff;display:flex;flex-direction:column;justify-content:space-between;text-align:left;cursor:pointer;backface-visibility:hidden;font:inherit}
  .ep-card.seen{opacity:.55}
  .ep-card.landed{border-color:#d7ff5a;box-shadow:0 0 0 3px rgba(215,255,90,.35),0 0 24px rgba(215,255,90,.55)}
  .ep-card .ep-code,.ep-tile .ep-code{font-size:12px;color:#d9a8ff;letter-spacing:.06em}
  .ep-card .ep-title,.ep-tile .ep-title{font-size:15px;line-height:1.25}
  .ep-actions{text-align:center;margin:18px 0 10px}
  .ep-more{background:none;border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:999px;padding:8px 16px;cursor:pointer;font:inherit}
  .ep-grid{display:none;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;max-width:1100px;margin:0 auto}
  .ep-grid.open{display:grid}
  .ep-tile{text-align:left;border:1px solid rgba(140,170,255,.25);background:#131a2c;color:#fff;border-radius:12px;padding:14px;cursor:pointer;min-height:92px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;font:inherit}
  .ep-tile.seen{opacity:.45}
 `;
 document.head.append(style);

 const yoyo = '<svg viewBox="0 0 32 32" aria-hidden="true">'
  + '<g class="yoyo-orbit"><ellipse cx="16" cy="16" rx="14" ry="5.5" fill="none" stroke="#ff4fd8" stroke-width="1.1" stroke-dasharray="3 2.5"/>'
  + '<ellipse cx="16" cy="16" rx="11" ry="14" transform="rotate(60 16 16)" fill="none" stroke="#c83cff" stroke-width="0.9" stroke-dasharray="2 3"/></g>'
  + '<circle class="yoyo-glow" cx="16" cy="15" r="7" fill="#c83cff"/>'
  + '<g class="yoyo-body"><line x1="16" y1="23" x2="16" y2="31" stroke="#ff4fd8" stroke-width="1"/>'
  + '<g class="yoyo-top"><path d="M8 15 A8 8 0 0 1 24 15 Z" fill="#e6262b"/><circle cx="12.5" cy="11.5" r="1.7" fill="#111"/><circle cx="19.5" cy="12.5" r="1.7" fill="#111"/></g>'
  + '<g class="yoyo-bottom"><path d="M8 15 A8 8 0 0 0 24 15 Z" fill="#e6262b"/><circle cx="15" cy="19" r="1.4" fill="#111"/></g></g>'
  + '<circle class="yoyo-core" cx="16" cy="15" r="2.6" fill="#d7ff5a"/></svg>';

 function ensureData(callback) {
  if (Array.isArray(window.MH_EPISODES) && window.MH_EPISODES.length) return callback();
  const script = document.createElement("script");
  script.src = "data.js";
  script.onload = callback;
  script.onerror = callback;
  document.body.append(script);
 }

 function go(episode) {
  location.href = "watch.html?season=" + episode.season + "&episode=" + episode.episode + "&play=1";
 }

 function openPicker(button, onDone) {
  ensureData(() => {
   const episodes = (window.MH_EPISODES || []).filter(e => e && e.season && e.episode);
   if (!episodes.length) { onDone(false); return; }
   const seen = new Set(readSeen());
   const unseen = episodes.filter(e => !seen.has(codeOf(e)));
   const pool = unseen.length ? unseen : episodes;
   const pick = pool[Math.floor(Math.random() * pool.length)];

   const timers = [];
   const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
   let busy = true;
   let finished = false;

   const overlay = document.createElement("div");
   overlay.className = "ep-picker";
   overlay.setAttribute("role", "dialog");
   overlay.setAttribute("aria-label", "Pick an episode");
   overlay.innerHTML = '<div class="ep-head"><div><p class="ep-kicker">MIRACULOUSHUB</p><h2>Pick an episode</h2><p class="ep-note"></p></div><button class="ep-close" type="button" aria-label="Close">×</button></div>'
    + '<div class="ep-stage"><div class="ep-ring"></div></div>'
    + '<div class="ep-actions"><button class="ep-more" type="button">Show all episodes</button></div>'
    + '<div class="ep-grid"></div>';
   overlay.querySelector(".ep-note").textContent = unseen.length
    ? unseen.length + " not opened yet"
    : "You have opened every episode, so this is a random pick.";
   const stage = overlay.querySelector(".ep-stage");
   const ring = overlay.querySelector(".ep-ring");
   const grid = overlay.querySelector(".ep-grid");
   const more = overlay.querySelector(".ep-more");

   const onKey = event => { if (event.key === "Escape") close(); };
   const close = () => {
    timers.forEach(clearTimeout);
    overlay.remove();
    document.removeEventListener("keydown", onKey);
    if (!finished) { finished = true; onDone(false); }
   };
   overlay.querySelector(".ep-close").addEventListener("click", close);
   document.addEventListener("keydown", onKey);

   const cardFor = (episode, cls) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = cls + (seen.has(codeOf(episode)) ? " seen" : "");
    const code = document.createElement("span");
    code.className = "ep-code";
    code.textContent = "S" + pad(episode.season) + "E" + pad(episode.episode);
    const title = document.createElement("b");
    title.className = "ep-title";
    title.textContent = episode.title || "";
    card.append(code, title);
    card.addEventListener("click", () => { if (!busy) go(episode); });
    return card;
   };

   // The reel: the picked episode plus other episodes, the unseen ones first.
   const others = shuffle(unseen.filter(e => e !== pick).concat(episodes.filter(e => e !== pick && seen.has(codeOf(e)))));
   const count = Math.min(12, episodes.length);
   const reelEpisodes = shuffle([pick].concat(others.slice(0, count - 1)));
   const target = reelEpisodes.indexOf(pick);
   const step = 360 / count;
   const radius = Math.max(170, Math.round(78 / Math.tan(Math.PI / count)));
   const cards = reelEpisodes.map((episode, i) => {
    const card = cardFor(episode, "ep-card");
    card.style.transform = "rotateY(" + (i * step) + "deg) translateZ(" + radius + "px)";
    ring.append(card);
    return card;
   });

   episodes.forEach(episode => grid.append(cardFor(episode, "ep-tile")));
   more.addEventListener("click", () => {
    const open = grid.classList.toggle("open");
    more.textContent = open ? "Hide list" : "Show all episodes";
   });

   document.body.append(overlay);

   // Episode cards fly up out of the yo-yo.
   const from = button.getBoundingClientRect();
   const to = stage.getBoundingClientRect();
   const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
   const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
   stage.animate(
    [{ transform: "translate(" + dx + "px," + dy + "px) scale(.2)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 700, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" }
   );

   // Then the reel spins and slows down until the picked card faces the viewer.
   later(() => {
    ring.style.transition = "transform 3200ms cubic-bezier(.12,.62,.14,1)";
    ring.style.transform = "rotateY(" + (-(target * step) - 3 * 360) + "deg)";
   }, 700);

   later(() => {
    busy = false;
    cards[target].classList.add("landed");
    finished = true;
    onDone(true);
    later(() => go(pick), 900);
   }, 3900);
  });
 }

 function addButton() {
  const actions = document.querySelector(".actions");
  if (!actions || document.getElementById("episodePicker")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "episodePicker";
  button.className = "icon-btn yoyo-btn";
  button.title = "Pick an episode";
  button.setAttribute("aria-label", "Pick an episode");
  button.innerHTML = yoyo;
  button.addEventListener("click", () => {
   if (button.classList.contains("spinning")) return;
   button.classList.add("open", "spinning");
   openPicker(button, landed => {
    button.classList.remove("open", "spinning");
    if (landed) {
     button.classList.add("call");
     setTimeout(() => button.classList.remove("call"), 950);
    }
   });
  });
  actions.insertBefore(button, document.getElementById("searchOpen") || actions.firstChild);
 }

 if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButton);
 else addButton();
})();
