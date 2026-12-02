// Episode picker: a yo-yo button in the header. It spins, shows episode tiles, lands on a random
// episode this browser has not opened yet, and starts it. "Seen" is kept per browser.
(() => {
 const SEEN_KEY = "mh-seen-episodes";
 const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch (e) { return []; } };
 const codeOf = e => e.season + "x" + e.episode;
 const pad = n => String(n).padStart(2, "0");

 const style = document.createElement("style");
 style.textContent = `
  .yoyo-btn svg{width:20px;height:20px;display:block;margin:auto}
  .yoyo-btn svg{overflow:visible}
  .yoyo-btn.spinning{filter:drop-shadow(0 0 6px rgba(200,60,255,.9))}
  .yoyo-btn.spinning .yoyo-body{animation:ep-yoyo .45s linear infinite;transform-origin:16px 15px}
  .yoyo-btn.spinning .yoyo-orbit{animation:ep-orbit 1.1s linear infinite;transform-origin:16px 16px}
  .yoyo-core{opacity:0;transform-origin:16px 15px}
  .yoyo-btn.call .yoyo-core{animation:ep-core .9s ease-out forwards}
  @keyframes ep-yoyo{to{transform:rotate(360deg)}}
  @keyframes ep-orbit{to{transform:rotate(360deg)}}
  @keyframes ep-core{0%{opacity:0;transform:scale(.2)}35%{opacity:1;transform:scale(2.4)}100%{opacity:0;transform:scale(1)}}
  .ep-picker{position:fixed;inset:0;z-index:9500;background:rgba(5,7,12,.94);color:#f5f7ff;overflow:auto;padding:24px 18px 40px;box-sizing:border-box;font-family:system-ui,sans-serif}
  .ep-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;max-width:1100px;margin:0 auto 18px}
  .ep-head h2{margin:2px 0 4px;font-size:clamp(24px,4vw,34px)}
  .ep-kicker{margin:0;color:#8ea0c8;letter-spacing:.12em;font-size:12px}
  .ep-note{margin:0;color:#b9c3d9;font-size:14px}
  .ep-close{background:none;border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:50%;width:40px;height:40px;font-size:24px;line-height:1;cursor:pointer;flex:0 0 auto}
  .ep-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;max-width:1100px;margin:0 auto}
  .ep-tile{text-align:left;border:1px solid rgba(140,170,255,.25);background:#131a2c;color:#fff;border-radius:12px;padding:14px;cursor:pointer;min-height:92px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;transition:transform .08s,border-color .08s,background .08s}
  .ep-tile.seen{opacity:.45}
  .ep-tile .ep-code{font-size:12px;color:#8ea0c8;letter-spacing:.06em}
  .ep-tile .ep-title{font-size:15px;line-height:1.3}
  .ep-tile.hot{border-color:#c83cff;background:#2a1234;transform:scale(1.04)}
  .ep-tile.landed{border-color:#d7ff5a;background:#3b1450;box-shadow:0 0 0 4px rgba(200,60,255,.4),0 0 18px rgba(215,255,90,.5)}
 `;
 document.head.append(style);

 const yoyo = '<svg viewBox="0 0 32 32" aria-hidden="true"><g class="yoyo-orbit"><ellipse cx="16" cy="16" rx="14" ry="5.5" fill="none" stroke="#ff4fd8" stroke-width="1.1" stroke-dasharray="3 2.5"/><ellipse cx="16" cy="16" rx="11" ry="14" transform="rotate(60 16 16)" fill="none" stroke="#c83cff" stroke-width="0.9" stroke-dasharray="2 3"/></g><g class="yoyo-body"><line x1="16" y1="23" x2="16" y2="31" stroke="#ff4fd8" stroke-width="1"/><circle cx="16" cy="15" r="8" fill="#e6262b"/><circle cx="12.5" cy="12" r="1.7" fill="#111"/><circle cx="19.5" cy="13" r="1.7" fill="#111"/><circle cx="15" cy="19" r="1.4" fill="#111"/></g><circle class="yoyo-core" cx="16" cy="15" r="2.6" fill="#d7ff5a"/></svg>';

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

 function openPicker(onReady) {
  ensureData(() => {
   const episodes = (window.MH_EPISODES || []).filter(e => e && e.season && e.episode);
   if (!episodes.length) { onReady(false); return; }
   const seen = new Set(readSeen());
   const unseen = episodes.filter(e => !seen.has(codeOf(e)));
   const pool = unseen.length ? unseen : episodes;
   const pick = pool[Math.floor(Math.random() * pool.length)];

   const overlay = document.createElement("div");
   overlay.className = "ep-picker";
   overlay.setAttribute("role", "dialog");
   overlay.setAttribute("aria-label", "Pick an episode");
   overlay.innerHTML = '<div class="ep-head"><div><p class="ep-kicker">MIRACULOUSHUB</p><h2>Pick an episode</h2><p class="ep-note"></p></div><button class="ep-close" type="button" aria-label="Close">×</button></div><div class="ep-grid"></div>';
   overlay.querySelector(".ep-note").textContent = unseen.length
    ? unseen.length + " not opened yet"
    : "You have opened every episode, so this is a random pick.";
   const grid = overlay.querySelector(".ep-grid");
   let busy = true;
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); onReady(false); };
   const onKey = event => { if (event.key === "Escape") close(); };
   overlay.querySelector(".ep-close").addEventListener("click", close);
   document.addEventListener("keydown", onKey);

   const tiles = episodes.map(e => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "ep-tile" + (seen.has(codeOf(e)) ? " seen" : "");
    const code = document.createElement("span");
    code.className = "ep-code";
    code.textContent = "S" + pad(e.season) + "E" + pad(e.episode);
    const title = document.createElement("b");
    title.className = "ep-title";
    title.textContent = e.title || "";
    tile.append(code, title);
    tile.addEventListener("click", () => { if (!busy) go(e); });
    grid.append(tile);
    return tile;
   });
   document.body.append(overlay);

   const target = episodes.indexOf(pick);
   const steps = 16 + Math.floor(Math.random() * 8);
   let index = Math.floor(Math.random() * tiles.length);
   let count = 0;
   const step = () => {
    tiles.forEach(t => t.classList.remove("hot"));
    const last = count >= steps - 1;
    if (last) {
     index = target;
    } else {
     do { index = Math.floor(Math.random() * tiles.length); } while (index === target && tiles.length > 1);
    }
    tiles[index].classList.add("hot");
    tiles[index].scrollIntoView({ block: "nearest" });
    count++;
    if (last) {
     tiles[index].classList.add("landed");
     busy = false;
     onReady(true);
     setTimeout(() => go(pick), 900);
     return;
    }
    const progress = count / steps;
    setTimeout(step, 50 + progress * progress * 300);
   };
   step();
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
   button.classList.add("spinning");
   openPicker(landed => {
    button.classList.remove("spinning");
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
