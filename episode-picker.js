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
  .ep-bigwrap{position:relative;width:min(300px,80vw);margin:8px auto 0}
  .ep-big{position:relative;display:block;width:100%;height:auto;overflow:visible;opacity:0}
  .ep-track{position:absolute;left:50%;top:59%;width:0;height:0;opacity:0;transition:opacity .3s;animation:ep-orbit 7s linear infinite}
  .ep-big.opening ~ .ep-track{opacity:1}
  .ep-big.settled ~ .ep-track{opacity:0;transition:opacity .5s}
  .ep-orb{position:absolute;left:-36px;top:-25px;width:72px;height:50px}
  .ep-orb-in{width:100%;height:100%;box-sizing:border-box;border-radius:8px;border:1.5px solid #7ff5ff;background:linear-gradient(160deg,#3b1450,#131a2c) center/cover;color:#fff;padding:4px 5px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;box-shadow:0 0 12px rgba(60,220,255,.7);animation:ep-orbit-rev 7s linear infinite}
  .ep-orb-code{font-size:9px;color:#f0c8ff;letter-spacing:.05em}
  .ep-orb-in b{font-size:10px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  @keyframes ep-orbit-rev{to{transform:rotate(-360deg)}}
  .ep-big .ep-bigglow,.ep-big .ep-dome,.ep-big .ep-rings,.ep-big .ep-emblem{transform-box:view-box}
  .ep-big .ep-bigglow{transform-origin:150px 130px;transform:scale(.6);opacity:0;transition:transform .8s ease-out,opacity .8s}
  .ep-big .ep-dome{transform-origin:150px 100px;transition:transform .7s cubic-bezier(.2,.8,.2,1)}
  .ep-big .ep-rings{transform-origin:150px 118px;opacity:0;transition:opacity .4s}
  .ep-big .ep-emblem{transform-origin:222px 122px;transform:scale(.2);opacity:0;transition:transform .5s cubic-bezier(.2,1.4,.4,1),opacity .4s}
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
  :root.light .ep-picker{background:rgba(238,242,248,.96);color:#141825}
  :root.light .ep-kicker,:root.light .ep-note,:root.light .ep-card .ep-code,:root.light .ep-tile .ep-code{color:#0f7f7a}
  :root.light .ep-note{color:#656c7d}
  :root.light .ep-close,:root.light .ep-more{color:#141825;border-color:rgba(35,43,67,.22)}
  :root.light .ep-card{background:linear-gradient(160deg,#ffffff,#e4f7f4);color:#0c2a2a;border-color:rgba(20,150,140,.45);box-shadow:0 10px 30px rgba(70,80,110,.15)}
  :root.light .ep-card.landed{border-color:#0f9e90;box-shadow:0 0 0 3px rgba(15,158,144,.25),0 0 24px rgba(15,158,144,.35)}
  :root.light .ep-tile{background:#ffffff;color:#141825;border-color:rgba(35,43,67,.14)}
  :root.light .ep-orb-in{background:linear-gradient(160deg,#ffffff,#e4f7f4) center/cover;color:#0c2a2a}
  :root.light .ep-orb-code{color:#0f7f7a}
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
 for (let a = 0; a < 360; a += 40) sparks.push('<line x1="150" y1="62" x2="150" y2="50" transform="rotate(' + a + ' 150 112)" stroke="#7ff5ff" stroke-width="3" stroke-linecap="round"/>');
 const bigYoyo = '<svg class="ep-big" viewBox="0 0 300 200" aria-hidden="true">'
  + '<defs>'
  + '<radialGradient id="epGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d8fbff"/><stop offset=".45" stop-color="#2fd6e6" stop-opacity=".6"/><stop offset="1" stop-color="#2fd6e6" stop-opacity="0"/></radialGradient>'
  + '<radialGradient id="epBase" cx="50%" cy="35%" r="62%"><stop offset="0" stop-color="#3fb8d6"/><stop offset=".5" stop-color="#0d4a63"/><stop offset="1" stop-color="#04151f"/></radialGradient>'
  + '<radialGradient id="epShell" cx="40%" cy="28%" r="74%"><stop offset="0" stop-color="#b8fff6"/><stop offset=".38" stop-color="#1fb3a6"/><stop offset=".78" stop-color="#0a5a57"/><stop offset="1" stop-color="#03292a"/></radialGradient>'
  + '<linearGradient id="epGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c2"/><stop offset=".45" stop-color="#d9a441"/><stop offset="1" stop-color="#7a4d12"/></linearGradient>'
  + '<radialGradient id="epCore" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#fffbe6"/><stop offset=".6" stop-color="#ffd45c"/><stop offset="1" stop-color="#9a6a1a"/></radialGradient>'
  + '<filter id="epBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  + '<filter id="epSoft" x="-40%" y="-120%" width="180%" height="340%"><feGaussianBlur stdDeviation="6"/></filter>'
  + '</defs>'
  + '<ellipse cx="150" cy="190" rx="118" ry="9" fill="#000" opacity=".6" filter="url(#epSoft)"/>'
  + '<ellipse class="ep-bigglow" cx="150" cy="130" rx="150" ry="64" fill="url(#epGlow)"/>'
  + '<ellipse cx="150" cy="140" rx="138" ry="50" fill="url(#epBase)"/>'
  + '<ellipse cx="150" cy="140" rx="138" ry="50" fill="none" stroke="url(#epGold)" stroke-width="5"/>'
  + '<g class="ep-rings" filter="url(#epBlur)">'
  + sparks.join('')
  + '<ellipse cx="150" cy="118" rx="124" ry="38" fill="none" stroke="#7ff5ff" stroke-width="2.2" stroke-dasharray="6 5"/>'
  + '<ellipse cx="150" cy="118" rx="96" ry="52" fill="none" stroke="#4fd8ff" stroke-width="1.5" stroke-dasharray="3 4"/></g>'
  + '<g class="ep-dome">'
  + '<ellipse cx="150" cy="98" rx="122" ry="66" fill="url(#epShell)"/>'
  + '<ellipse cx="150" cy="98" rx="96" ry="50" fill="none" stroke="#03302e" stroke-width="2" opacity=".35"/>'
  + '<ellipse cx="150" cy="98" rx="70" ry="34" fill="none" stroke="#03302e" stroke-width="2" opacity=".25"/>'
  + '<ellipse cx="118" cy="56" rx="62" ry="14" fill="#fff" opacity=".3" transform="rotate(-10 118 56)"/>'
  + '<ellipse cx="192" cy="72" rx="14" ry="6" fill="#fff" opacity=".22" transform="rotate(-18 192 72)"/></g>'
  + '<g class="ep-emblem" filter="url(#epBlur)"><circle cx="222" cy="122" r="22" fill="none" stroke="url(#epGold)" stroke-width="2.5"/><circle cx="222" cy="122" r="16" fill="url(#epCore)"/><polygon points="222.0,113.0 224.4,118.8 230.6,119.2 225.8,123.2 227.3,129.3 222.0,126.0 216.7,129.3 218.2,123.2 213.4,119.2 219.6,118.8" fill="#9a6a1a" opacity=".85"/></g>'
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
    + '<div class="ep-bigwrap">' + bigYoyo + '<div class="ep-track"></div></div>'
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
   const big = overlay.querySelector(".ep-big");
   const track = overlay.querySelector(".ep-track");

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

   reelEpisodes.slice(0, 6).forEach((episode, i) => {
    const a = i * 60;
    const orb = document.createElement("div");
    orb.className = "ep-orb";
    orb.style.transform = "rotate(" + a + "deg) translateX(118px) rotate(-" + a + "deg)";
    const inner = document.createElement("div");
    inner.className = "ep-orb-in";
    if (episode.thumbnail && /^https:\/\//.test(episode.thumbnail)) {
     inner.style.backgroundImage = 'linear-gradient(rgba(10,6,20,.3),rgba(10,6,20,.8)),url("' + episode.thumbnail + '")';
    }
    const code = document.createElement("span");
    code.className = "ep-orb-code";
    code.textContent = "S" + pad(episode.season) + "E" + pad(episode.episode);
    const name = document.createElement("b");
    name.textContent = episode.title || "";
    inner.append(code, name);
    orb.append(inner);
    track.append(orb);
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
