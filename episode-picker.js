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
  .ep-big{position:relative;display:block;width:min(300px,80vw);height:auto;margin:8px auto 0;overflow:visible;opacity:0}
  .ep-big .ep-bigglow,.ep-big .ep-dome,.ep-big .ep-rings,.ep-big .ep-emblem{transform-box:view-box}
  .ep-big .ep-bigglow{transform-origin:150px 125px;transform:scale(.6);opacity:0;transition:transform .8s ease-out,opacity .8s}
  .ep-big .ep-dome{transform-origin:150px 110px;transition:transform .7s cubic-bezier(.2,.8,.2,1)}
  .ep-big .ep-rings{transform-origin:150px 112px;opacity:0;transition:opacity .4s}
  .ep-big .ep-emblem{transform-origin:238px 104px;transform:scale(.2);opacity:0;transition:transform .5s cubic-bezier(.2,1.4,.4,1),opacity .4s}
  .ep-big.pop{animation:ep-pop .5s ease-out both}
  .ep-big.opening{opacity:1}
  .ep-big.opening .ep-dome{transform:translateY(-16px) scaleY(1.06)}
  .ep-big.opening .ep-bigglow{transform:scale(1.15);opacity:1}
  .ep-big.opening .ep-rings{opacity:1;animation:ep-orbit 1.1s linear infinite}
  .ep-big.settled .ep-dome{transform:translateY(-6px) scaleY(1.02)}
  .ep-big.settled .ep-rings{opacity:0;animation:none}
  .ep-big.settled .ep-emblem{transform:scale(1);opacity:1}
  @keyframes ep-pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}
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

 const sparks = [];
 for (let a = 0; a < 360; a += 40) sparks.push('<line x1="150" y1="62" x2="150" y2="50" transform="rotate(' + a + ' 150 112)" stroke="#ff7be8" stroke-width="3" stroke-linecap="round"/>');
 const bigYoyo = '<svg class="ep-big" viewBox="0 0 300 190" aria-hidden="true">'
  + '<defs>'
  + '<radialGradient id="epGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f3c6ff"/><stop offset=".4" stop-color="#b43cff" stop-opacity=".8"/><stop offset="1" stop-color="#b43cff" stop-opacity="0"/></radialGradient>'
  + '<radialGradient id="epPurple" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#d27bff"/><stop offset=".55" stop-color="#6a20a8"/><stop offset="1" stop-color="#1d0633"/></radialGradient>'
  + '<radialGradient id="epDome" cx="38%" cy="28%" r="78%"><stop offset="0" stop-color="#ff9a7a"/><stop offset=".42" stop-color="#e6262b"/><stop offset="1" stop-color="#7d0c15"/></radialGradient>'
  + '<radialGradient id="epSpot" cx="40%" cy="35%" r="60%"><stop offset="0" stop-color="#4a1212"/><stop offset="1" stop-color="#0a0303"/></radialGradient>'
  + '<radialGradient id="epCore" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#fbffd6"/><stop offset=".55" stop-color="#c8ff4a"/><stop offset="1" stop-color="#4f8a14"/></radialGradient>'
  + '<filter id="epBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  + '<filter id="epSoft" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="7"/></filter>'
  + '</defs>'
  + '<ellipse cx="150" cy="160" rx="118" ry="13" fill="#000" opacity=".55" filter="url(#epSoft)"/>'
  + '<ellipse class="ep-bigglow" cx="150" cy="125" rx="138" ry="54" fill="url(#epGlow)"/>'
  + '<ellipse cx="150" cy="128" rx="112" ry="38" fill="url(#epPurple)"/>'
  + '<ellipse cx="150" cy="124" rx="116" ry="40" fill="none" stroke="#9c1420" stroke-width="5"/>'
  + '<g class="ep-rings" filter="url(#epBlur)">'
  + sparks.join('')
  + '<ellipse cx="150" cy="112" rx="118" ry="34" fill="none" stroke="#ff4fd8" stroke-width="2.2" stroke-dasharray="6 5"/>'
  + '<ellipse cx="150" cy="112" rx="92" ry="50" fill="none" stroke="#d64dff" stroke-width="1.5" stroke-dasharray="3 4"/>'
  + '<circle cx="32" cy="112" r="10" fill="none" stroke="#ffa3f0" stroke-width="2.2"/><circle cx="32" cy="112" r="3" fill="#e7ff8a"/>'
  + '<circle cx="268" cy="112" r="9" fill="none" stroke="#ffa3f0" stroke-width="2.2"/><circle cx="268" cy="112" r="3" fill="#e7ff8a"/>'
  + '<circle cx="150" cy="70" r="8" fill="none" stroke="#ffa3f0" stroke-width="2"/>'
  + '<circle cx="150" cy="158" r="8" fill="none" stroke="#ffa3f0" stroke-width="2"/></g>'
  + '<g class="ep-dome">'
  + '<path d="M36 112 C36 40 92 18 150 18 C208 18 264 40 264 112 C232 132 196 130 150 126 C104 130 68 132 36 112 Z" fill="url(#epDome)"/>'
  + '<ellipse cx="118" cy="44" rx="46" ry="11" fill="#fff" opacity=".22" transform="rotate(-12 118 44)"/>'
  + '<ellipse cx="95" cy="62" rx="12" ry="9" fill="url(#epSpot)" transform="rotate(-15 95 62)"/>'
  + '<ellipse cx="150" cy="44" rx="12" ry="9" fill="url(#epSpot)"/>'
  + '<ellipse cx="205" cy="62" rx="12" ry="9" fill="url(#epSpot)" transform="rotate(15 205 62)"/>'
  + '<ellipse cx="120" cy="94" rx="11" ry="8" fill="url(#epSpot)"/>'
  + '<ellipse cx="182" cy="96" rx="11" ry="8" fill="url(#epSpot)"/></g>'
  + '<g class="ep-emblem" filter="url(#epBlur)"><circle cx="238" cy="104" r="22" fill="none" stroke="#ffa3f0" stroke-width="2"/><circle cx="238" cy="104" r="16" fill="url(#epCore)"/><circle cx="234" cy="101" r="2.2" fill="#2f5a0c"/><circle cx="242" cy="101" r="2.2" fill="#2f5a0c"/><circle cx="238" cy="108" r="2.2" fill="#2f5a0c"/></g>'
  + '</svg>';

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
    + bigYoyo + '<div class="ep-stage"><div class="ep-ring"></div></div>'
    + '<div class="ep-actions"><button class="ep-more" type="button">Show all episodes</button></div>'
    + '<div class="ep-grid"></div>';
   overlay.querySelector(".ep-note").textContent = unseen.length
    ? unseen.length + " not opened yet"
    : "You have opened every episode, so this is a random pick.";
   const stage = overlay.querySelector(".ep-stage");
   const ring = overlay.querySelector(".ep-ring");
   const grid = overlay.querySelector(".ep-grid");
   const more = overlay.querySelector(".ep-more");
   const big = overlay.querySelector(".ep-big");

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

   // The yo-yo pops in, opens with the rings orbiting, then settles with the green core showing.
   big.classList.add("pop");
   later(() => big.classList.add("opening"), 450);
   later(() => big.classList.add("settled"), 1600);

   // Episode cards fly up out of the yo-yo.
   later(() => {
    const from = big.getBoundingClientRect();
    const to = stage.getBoundingClientRect();
    const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    stage.animate(
     [{ transform: "translateY(" + dy + "px) scale(.25)", opacity: 0 }, { transform: "none", opacity: 1 }],
     { duration: 800, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" }
    );
   }, 1600);

   // Then the reel spins and slows down until the picked card faces the viewer.
   later(() => {
    ring.style.transition = "transform 3200ms cubic-bezier(.12,.62,.14,1)";
    ring.style.transform = "rotateY(" + (-(target * step) - 3 * 360) + "deg)";
   }, 2400);

   later(() => {
    busy = false;
    cards[target].classList.add("landed");
    finished = true;
    onDone(true);
    later(() => go(pick), 900);
   }, 5600);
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
