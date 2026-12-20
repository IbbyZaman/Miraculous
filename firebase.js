// MiraculousHub account and cloud client (beta). Firebase has been replaced by the
// Cloudflare API in functions/api. The global names (MH_AUTH, MH_USER, MH_CLOUD,
// MH_AUTH_READY, MH_FIREBASE_READY) are unchanged, so the rest of the site keeps working.
(function () {
  const API = "/api";
  const TOKEN_KEY = "mh-session-token";
  const PLAYBACK_POLL_MS = 15000;
  const COMMENT_POLL_MS = 6000;
  const REPLY_POLL_MS = 30000;

  let token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch {}
  let currentUser = null;
  let playbackCache = null;

  function setToken(value) {
    token = value || null;
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(API + path, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      credentials: "same-origin"
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(data.error || "Something went wrong. Try again.");
      error.code = data.code || "api/" + response.status;
      throw error;
    }
    return data;
  }

  function makeUser(user) {
    if (!user) return null;
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified === true,
      isAnonymous: false,
      nickname: user.nickname || null,
      getIdToken: async () => token || ""
    };
  }

  function setUser(user) {
    currentUser = makeUser(user);
    if (!user) applyCharacterTheme(null);
    window.MH_USER = currentUser;
    window.dispatchEvent(new CustomEvent("mh-auth-changed", { detail: currentUser }));
  }

  function requireUser() {
    if (!currentUser) throw new Error("Sign in required");
  }

  function playbackStatus(state, error = null) {
    window.MH_PLAYBACK_CLOUD_ERROR = error;
    window.dispatchEvent(new CustomEvent("mh-cloud-playback-status", {
      detail: { state, code: error?.code || null, message: error?.message || "" }
    }));
  }

  function normalisePlaybackItems(items) {
    return items.map(item => {
      const data = item || {};
      const id = String(data.id || "");
      const normal = /^s(\d+)e(\d+)$/i.exec(id);
      const anime = /^anime-([a-z0-9-]+)-e(\d+)$/i.exec(id);
      const special = /^special-(\d+)$/i.exec(id);
      const animeSlug = data.animeSlug || anime?.[1] || null;
      const season = animeSlug ? 0 : special ? "Special" : data.season ?? (normal ? Number(normal[1]) : null);
      const episode = data.episode ?? (anime ? Number(anime[2]) : special ? Number(special[1]) : normal ? Number(normal[2]) : null);
      const show = animeSlug ? (window.MH_ANIME_SHOWS || []).find(a => a.slug === animeSlug) : null;
      const known = show
        ? show.episodes?.find(e => Number(e.episode) === Number(episode))
        : (window.MH_EPISODES || []).find(e => Number(e.season) === Number(season) && Number(e.episode) === Number(episode));
      const rawDuration = Number(data.duration);
      const rawPosition = Number(data.position ?? data.currentTime ?? data.time ?? NaN);
      const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
      const rawProgress = Number(data.progress);
      const position = Number.isFinite(rawPosition) && rawPosition >= 0 ? rawPosition
        : Number.isFinite(rawProgress) && duration > 0 ? Math.max(0, rawProgress / 100 * duration) : 0;
      const progress = duration > 0 ? Math.min(100, position / duration * 100)
        : Number.isFinite(rawProgress) ? Math.max(0, Math.min(100, rawProgress)) : 0;
      return {
        ...data, id, season, episode, animeSlug,
        animeTitle: show?.title || data.animeTitle || null,
        type: animeSlug ? "anime" : special ? "special" : data.type || "episode",
        title: data.title || known?.title || "Episode",
        position, duration, progress, pendingCloud: false
      };
    });
  }

  function wrapComment(item) {
    const ms = Number(item.createdAt) || 0;
    return { ...item, createdAt: { seconds: Math.floor(ms / 1000), toMillis: () => ms, toDate: () => new Date(ms) } };
  }

  function poll(run, intervalMs) {
    let stopped = false;
    let timer = null;
    const tick = async () => {
      if (stopped) return;
      try { await run(); } catch {}
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    tick();
    return () => { stopped = true; clearTimeout(timer); };
  }

  window.MH_FIREBASE = null;
  window.MH_FIREBASE_ERROR = null;

  // Characters are grouped. Each group has one or more forms; a person picks one form.
  const CHARACTERS = [
    { id: "ladybug", name: "Ladybug", color: "#e0384f", forms: [
      { id: "ladybug", name: "Ladybug", image: "avatars/ladybug.webp" }, { id: "marinette", name: "Marinette", image: "avatars/marinette.webp" } ] },
    { id: "cat-noir", name: "Cat Noir", color: "#2b2139", forms: [
      { id: "cat-noir", name: "Cat Noir" }, { id: "adrien", name: "Adrien" } ] },
    { id: "chrysilis", name: "Chrysilis", color: "#5b3fa0", forms: [ { id: "chrysilis", name: "Chrysilis" } ] },
    { id: "cerise", name: "Cerise", color: "#c2185b", forms: [ { id: "cerise", name: "Cerise" } ] },
    { id: "aglae", name: "Aglaé", color: "#d4a017", forms: [ { id: "aglae", name: "Aglaé" } ] },
    { id: "lila", name: "Lila", color: "#8e44ad", forms: [ { id: "lila", name: "Lila" } ] },
    { id: "iris", name: "Iris", color: "#2b8ea8", forms: [ { id: "iris", name: "Iris" } ] },
    { id: "alya", name: "Alya", color: "#b8452c", forms: [
      { id: "alya", name: "Alya" }, { id: "rena-rouge", name: "Rena Rouge" } ] },
    { id: "nino", name: "Nino", color: "#1f9d6b", forms: [
      { id: "nino", name: "Nino" }, { id: "carapace", name: "Carapace" } ] }
  ];

  function findCharacter(id) {
    if (!id) return null;
    for (const group of CHARACTERS) {
      const form = group.forms.find(f => f.id === id);
      if (form) return { group, form };
    }
    return null;
  }

  window.MH_CHARACTERS = CHARACTERS;
  window.MH_FIND_CHARACTER = findCharacter;

  function injectCharacterStyle() {
    if (document.getElementById("mhCharacterStyle")) return;
    const style = document.createElement("style");
    style.id = "mhCharacterStyle";
    style.textContent = `
      .mhcc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px}
      .mhcc-tile{display:grid;justify-items:center;gap:7px;padding:14px 8px;border-radius:16px;border:1px solid rgba(255,210,122,.22);background:rgba(255,255,255,.04);color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-align:center;transition:transform .15s ease,box-shadow .15s ease}
      .mhcc-tile:hover,.mhcc-tile:focus-visible{transform:translateY(-2px);box-shadow:0 10px 22px rgba(0,0,0,.35);outline:2px solid #ffd27a;outline-offset:2px}
      .mhcc-tile[aria-pressed="true"]{outline:2px solid #ffd27a;outline-offset:2px}
      .mhcc-tile:disabled{opacity:.6;cursor:wait}
      .mhcc-badge{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;color:#fff;font-size:20px;font-weight:800}
      .mhcc-img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}
      .mhcc-back{grid-column:1/-1;justify-self:start;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,210,122,.35);background:none;color:#ffd27a;font:inherit;font-size:13px;font-weight:700;cursor:pointer}
    `;
    document.head.appendChild(style);
  }

  // Shows the groups, then the forms of a chosen group. onChoose(formId or null).
  function renderCharacterChoices(container, selectedId, onChoose, options = {}) {
    if (!container) return;
    injectCharacterStyle();
    const selected = findCharacter(selectedId);
    let openGroup = null;

    const tile = (label, color, pressed, handler, image) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mhcc-tile";
      button.setAttribute("aria-pressed", String(pressed));
      const badge = document.createElement("span");
      badge.className = "mhcc-badge";
      badge.style.background = `linear-gradient(160deg, ${color}, #1a1426)`;
      if (image) {
        const img = document.createElement("img");
        img.src = image;
        img.alt = "";
        img.loading = "lazy";
        img.className = "mhcc-img";
        badge.textContent = "";
        badge.appendChild(img);
      } else {
        badge.textContent = label.charAt(0).toUpperCase();
      }
      button.appendChild(badge);
      button.appendChild(document.createTextNode(label));
      button.addEventListener("click", handler);
      return button;
    };

    const draw = () => {
      container.replaceChildren();
      const grid = document.createElement("div");
      grid.className = "mhcc-grid";
      if (openGroup) {
        const back = document.createElement("button");
        back.type = "button";
        back.className = "mhcc-back";
        back.textContent = "← All characters";
        back.addEventListener("click", () => { openGroup = null; draw(); });
        grid.appendChild(back);
        openGroup.forms.forEach(form => {
          grid.appendChild(tile(form.name, openGroup.color, selectedId === form.id, () => choose(form.id, grid), form.image));
        });
      } else {
        if (options.allowNone) {
          grid.appendChild(tile("None", "#3a3350", !selectedId, () => choose(null, grid)));
        }
        CHARACTERS.forEach(group => {
          const pressed = !!selected && selected.group.id === group.id;
          const single = group.forms.length === 1 ? group.forms[0] : null;
          grid.appendChild(tile(group.name, group.color, pressed, () => {
            if (single) choose(single.id, grid);
            else { openGroup = group; draw(); }
          }, single?.image));
        });
      }
      container.appendChild(grid);
    };

    const choose = (id, grid) => {
      grid.querySelectorAll("button").forEach(b => { b.disabled = true; });
      Promise.resolve(onChoose(id)).catch(() => {
        grid.querySelectorAll("button").forEach(b => { b.disabled = false; });
      });
    };

    draw();
  }
  window.MH_RENDER_CHARACTERS = renderCharacterChoices;

  function showCharacterPicker() {
    if (document.getElementById("mhCharacterPicker")) return;
    const overlay = document.createElement("div");
    overlay.id = "mhCharacterPicker";
    overlay.innerHTML = `<div class="mhcp-card" role="dialog" aria-modal="true" aria-labelledby="mhcpTitle">
      <h2 id="mhcpTitle">Choose your Miraculous character</h2>
      <p>Pick the hero you're most like. You can change this later.</p>
      <div class="mhcp-area"></div>
      <p class="mhcp-error" role="alert"></p>
      <button class="mhcp-skip" type="button">Skip for now</button>
    </div>`;
    if (!document.getElementById("mhCharacterPickerStyle")) {
      const style = document.createElement("style");
      style.id = "mhCharacterPickerStyle";
      style.textContent = `
        #mhCharacterPicker{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:18px;background:rgba(5,4,10,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
        #mhCharacterPicker .mhcp-card{width:min(560px,100%);max-height:92vh;overflow:auto;padding:24px;border-radius:22px;border:1px solid rgba(255,210,122,.3);background:#14101e;color:#f3eef8;box-shadow:0 30px 80px rgba(0,0,0,.6);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
        #mhCharacterPicker h2{margin:0 0 6px;font-size:24px;letter-spacing:-.01em}
        #mhCharacterPicker p{margin:0 0 18px;color:#b9b0c8;font-size:14px}
        #mhCharacterPicker .mhcp-skip{margin-top:16px;width:100%;padding:11px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:none;color:#b9b0c8;font:inherit;font-size:14px;cursor:pointer}
        #mhCharacterPicker .mhcp-error{color:#ff8a98;font-size:13px;min-height:18px;margin:10px 0 0}`;
      document.head.appendChild(style);
    }
    const area = overlay.querySelector(".mhcp-area");
    const error = overlay.querySelector(".mhcp-error");
    const close = () => overlay.remove();
    renderCharacterChoices(area, null, async id => {
      try {
        await api("/data/profile/public", { method: "PUT", body: { character: id } });
        if (currentUser) currentUser.character = id;
        close();
      } catch {
        error.textContent = "Could not save your character. Try again.";
        throw new Error("save failed");
      }
    });
    overlay.querySelector(".mhcp-skip").addEventListener("click", close);
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
    document.body.appendChild(overlay);
  }

  // Each character can recolour the site. Marinette = pink.
  function injectThemeStyle() {
    if (document.getElementById("mhCharacterThemeStyle")) return;
    const style = document.createElement("style");
    style.id = "mhCharacterThemeStyle";
    style.textContent = `
      html[data-character="marinette"]{
        --bg:#160812; --bg2:#1f0c1a;
        --line:rgba(255,143,199,.22); --line-strong:rgba(255,143,199,.38);
        --pink:#ff5fa2; --rose:#ffb3d9; --violet:#ff8fc7; --blue:#ffc2e6; --mint:#ffd6ec;
        --xmas-gold:#ffb3d9; --xmas-red:#ff5fa2; --xmas-green:#ff8fc7;
      }
      html[data-character="marinette"] body{
        background-image:
          radial-gradient(circle, rgba(255,179,217,.09) 2px, transparent 2.6px) 0 0/34px 34px,
          radial-gradient(900px 520px at 12% -10%, rgba(255,95,162,.26), transparent 62%),
          radial-gradient(820px 520px at 100% 0%, rgba(255,179,217,.18), transparent 62%) !important;
      }
      html[data-character="marinette"] .brand-text span{color:#ffb3d9}
      html[data-character="marinette"] .comment-avatar{box-shadow:0 0 0 2px rgba(255,179,217,.45)}
      html[data-character="marinette"] h1,html[data-character="marinette"] h2{text-shadow:0 0 22px rgba(255,95,162,.25)}
      html[data-character="marinette"] .episode-comments .comment-replies{border-left-color:rgba(255,95,162,.45)}

      html[data-character="ladybug"]{
        --bg:#140405; --bg2:#1d0808;
        --line:rgba(224,56,79,.28); --line-strong:rgba(224,56,79,.5);
        --pink:#e0384f; --rose:#ff6b6b; --violet:#c62828; --blue:#ff8a8a; --mint:#ffb3b3;
        --xmas-gold:#ff6b6b; --xmas-red:#e0384f; --xmas-green:#8e1b1b;
      }
      html[data-character="ladybug"] body{
        background-image:
          radial-gradient(circle, rgba(0,0,0,.5) 9px, transparent 10px) 0 0/90px 90px,
          radial-gradient(900px 520px at 12% -10%, rgba(224,56,79,.28), transparent 62%),
          radial-gradient(820px 520px at 100% 0%, rgba(255,107,107,.16), transparent 62%) !important;
      }
      html[data-character="ladybug"] .brand-text span{color:#ff6b6b}
      html[data-character="ladybug"] .comment-avatar{box-shadow:0 0 0 2px rgba(224,56,79,.55)}
      html[data-character="ladybug"] h1,html[data-character="ladybug"] h2{text-shadow:0 0 22px rgba(224,56,79,.3)}
      html[data-character="ladybug"] .episode-comments .comment-replies{border-left-color:rgba(224,56,79,.55)}`;
    document.head.appendChild(style);
  }

  const DIARY_PAGES = [
    { title: "Sketchbook day", text: "Designed three new outfits before breakfast. Tikki says the red one is too loud. She might be right." },
    { title: "Bakery shift", text: "Helped Papa with the croissants. Flour on my nose again. Nobody told me, but I'm sure someone noticed." },
    { title: "Fencing practice", text: "Lost to Chloé, won the rematch. Good footwork matters more than shouting, I keep telling myself." },
    { title: "Late night", text: "Homework is done. The sewing machine is not. A tiny sleeve is still waiting for its other half." },
    { title: "Sunday plans", text: "Movie with Alya and Nino. We are picking the snacks. Tikki has already claimed the cookies." }
  ];

  function injectDiaryStyle() {
    if (document.getElementById("mhDiaryStyle")) return;
    const style = document.createElement("style");
    style.id = "mhDiaryStyle";
    style.textContent = `
      .mh-diary{position:fixed;right:14px;bottom:14px;z-index:9000;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .mh-diary-toggle{width:64px;height:64px;border:0;border-radius:18px;background:linear-gradient(160deg,#ff5fa2,#ffb3d9);box-shadow:0 12px 28px rgba(255,95,162,.45);cursor:pointer;display:grid;place-items:center;font-size:30px;transform:rotate(-6deg);transition:transform .2s ease}
      .mh-diary-toggle:hover{transform:rotate(0deg) scale(1.05)}
      .mh-diary-panel{position:absolute;right:0;bottom:76px;width:min(280px,calc(100vw - 28px));padding:16px 16px 14px;border-radius:18px;background:#fff7fb;color:#4a1a33;box-shadow:0 18px 40px rgba(0,0,0,.35);border:2px dashed #ff8fc7;transform-origin:bottom right;animation:mhDiaryIn .25s ease}
      .mh-diary-panel[hidden]{display:none}
      .mh-diary-panel h3{margin:0 0 4px;font-size:16px;color:#c2185b}
      .mh-diary-panel .mh-diary-date{font-size:11px;color:#9a4a72;margin-bottom:8px;letter-spacing:.04em;text-transform:uppercase}
      .mh-diary-panel p{margin:0 0 12px;font-size:14px;line-height:1.5}
      .mh-diary-next{border:0;border-radius:999px;padding:7px 14px;background:#ff5fa2;color:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
      @keyframes mhDiaryIn{from{opacity:0;transform:scale(.9) translateY(8px)}to{opacity:1;transform:none}}
      @media (prefers-reduced-motion:reduce){.mh-diary-panel{animation:none}}`;
    document.head.appendChild(style);
  }

  function syncDiary(id) {
    const existing = document.getElementById("mhDiary");
    if (id !== "marinette") {
      existing?.remove();
      return;
    }
    if (existing) return;
    injectDiaryStyle();
    let page = Math.floor(Math.random() * DIARY_PAGES.length);
    const wrap = document.createElement("div");
    wrap.id = "mhDiary";
    wrap.className = "mh-diary";
    wrap.innerHTML = `
      <div class="mh-diary-panel" hidden>
        <h3>Marinette's Diary</h3>
        <div class="mh-diary-date"></div>
        <h4 class="mh-diary-title" style="margin:0 0 6px;font-size:14px"></h4>
        <p class="mh-diary-text"></p>
        <button class="mh-diary-next" type="button">Next page</button>
      </div>
      <button class="mh-diary-toggle" type="button" aria-label="Open Marinette's diary" aria-expanded="false">📔</button>`;
    const panel = wrap.querySelector(".mh-diary-panel");
    const toggle = wrap.querySelector(".mh-diary-toggle");
    const show = () => {
      const entry = DIARY_PAGES[page];
      wrap.querySelector(".mh-diary-date").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
      wrap.querySelector(".mh-diary-title").textContent = entry.title;
      wrap.querySelector(".mh-diary-text").textContent = entry.text;
    };
    toggle.addEventListener("click", () => {
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) show();
    });
    wrap.querySelector(".mh-diary-next").addEventListener("click", () => {
      page = (page + 1) % DIARY_PAGES.length;
      show();
    });
    document.body.appendChild(wrap);
  }

  const YOYO_LINKS = [
    { href: "index.html", label: "Home" },
    { href: "episodes.html", label: "Episodes" },
    { href: "songs.html", label: "Songs" },
    { href: "games.html", label: "Games" },
    { href: "gc.html", label: "Miraculous GC" },
    { href: "trailer.html", label: "Trailers" },
    { href: "season7.html", label: "Season 7" },
    { href: "app.html", label: "Apps" }
  ];

  function injectYoyoStyle() {
    if (document.getElementById("mhYoyoStyle")) return;
    const style = document.createElement("style");
    style.id = "mhYoyoStyle";
    style.textContent = `
      .mh-yoyo{position:fixed;right:16px;bottom:96px;z-index:9001;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .mh-yoyo-toggle{width:64px;height:64px;padding:0;border:0;background:none;cursor:pointer;filter:drop-shadow(0 10px 16px rgba(0,0,0,.45))}
      .mh-yoyo-toggle svg{width:100%;height:100%;display:block;transform-origin:50% 50%;transition:transform .4s ease}
      .mh-yoyo-toggle:hover svg,.mh-yoyo-toggle:focus-visible svg{animation:mhYoyoSpin 1.1s linear infinite}
      .mh-yoyo-toggle[aria-expanded="true"] svg{animation:mhYoyoSpin .8s ease-out 1}
      .mh-yoyo-menu{position:absolute;right:0;bottom:76px;width:min(240px,calc(100vw - 32px));padding:10px;border-radius:18px;background:#1d0808;border:1px solid rgba(224,56,79,.45);box-shadow:0 18px 40px rgba(0,0,0,.5);display:grid;gap:4px;transform-origin:bottom right;animation:mhYoyoIn .22s ease}
      .mh-yoyo-menu[hidden]{display:none}
      .mh-yoyo-menu a{display:block;padding:10px 12px;border-radius:12px;color:#fff;text-decoration:none;font-size:14px;font-weight:700}
      .mh-yoyo-menu a:hover,.mh-yoyo-menu a:focus-visible{background:rgba(224,56,79,.25);outline:none}
      @keyframes mhYoyoSpin{to{transform:rotate(360deg)}}
      @keyframes mhYoyoIn{from{opacity:0;transform:scale(.9) translateY(8px)}to{opacity:1;transform:none}}
      @media (prefers-reduced-motion:reduce){.mh-yoyo-toggle svg,.mh-yoyo-menu{animation:none!important}}`;
    document.head.appendChild(style);
  }

  function syncYoyo(id) {
    const existing = document.getElementById("mhYoyo");
    if (id !== "ladybug") {
      existing?.remove();
      return;
    }
    if (existing) return;
    injectYoyoStyle();
    const wrap = document.createElement("div");
    wrap.id = "mhYoyo";
    wrap.className = "mh-yoyo";
    const here = location.pathname.split("/").pop() || "index.html";
    wrap.innerHTML = `
      <nav class="mh-yoyo-menu" aria-label="Site navigation" hidden>
        ${YOYO_LINKS.map(link => `<a href="${link.href}"${link.href === here ? ' aria-current="page"' : ""}>${link.label}</a>`).join("")}
      </nav>
      <button class="mh-yoyo-toggle" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="mhYoyoMenu">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <line x1="32" y1="0" x2="32" y2="18" stroke="#f3eef8" stroke-width="1.6" opacity=".7"/>
          <circle cx="32" cy="36" r="26" fill="#c62828"/>
          <circle cx="32" cy="36" r="22" fill="#e0384f"/>
          <circle cx="32" cy="36" r="8" fill="#2b2139"/>
          <circle cx="32" cy="36" r="3" fill="#f3eef8" opacity=".85"/>
        </svg>
      </button>`;
    const menu = wrap.querySelector(".mh-yoyo-menu");
    menu.id = "mhYoyoMenu";
    const toggle = wrap.querySelector(".mh-yoyo-toggle");
    toggle.addEventListener("click", () => {
      const open = menu.hidden;
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !menu.hidden) { menu.hidden = true; toggle.setAttribute("aria-expanded", "false"); }
    });
    document.body.appendChild(wrap);
  }

  const MARINETTE_DESIGNS = [
    "A bolero jacket with pink piping and tiny star buttons.",
    "A sundress that turns into a cape when the wind picks up.",
    "Sneakers with polka-dot laces, for rainy Paris days.",
    "A scarf knitted from the thread left over from every outfit.",
    "A bakery apron with a croissant pocket for the morning rush.",
    "A ladybug-inspired hairclip that doubles as a sewing pin.",
    "A pastel trench coat with a hood that's secretly a bag."
  ];
  const MARINETTE_COOKIE_AT = 5;

  function injectMarinetteExtras() {
    if (document.getElementById("mhMarinetteExtrasStyle")) return;
    const style = document.createElement("style");
    style.id = "mhMarinetteExtrasStyle";
    style.textContent = `
      html[data-character="marinette"], html[data-character="marinette"] a, html[data-character="marinette"] button{
        cursor:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 24 24'><path d='M12 21s-7-4.5-9.3-9C1 8.6 3.4 5 7 5c2 0 3.6 1.2 5 3 1.4-1.8 3-3 5-3 3.6 0 6 3.6 4.3 7C19 16.5 12 21 12 21z' fill='%23ff5fa2' stroke='white' stroke-width='1.2'/></svg>") 12 12, auto;
      }
      .mh-sketch{margin:22px 0;padding:18px 20px;border-radius:18px;background:#fff4fa;color:#4a1a33;border:2px dashed #ff8fc7;box-shadow:0 14px 30px rgba(255,95,162,.18);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;position:relative}
      .mh-sketch .mh-sketch-kicker{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#c2185b;font-weight:800;margin-bottom:6px}
      .mh-sketch h3{margin:0 0 6px;font-size:18px;color:#4a1a33}
      .mh-sketch p{margin:0;font-size:14px;line-height:1.5}
      .mh-sketch::after{content:"✂";position:absolute;right:14px;top:10px;color:#ff5fa2;font-size:18px;opacity:.7}
      .mh-thread{position:fixed;inset:0;z-index:99998;display:grid;place-items:center;background:rgba(22,8,18,.82);transition:opacity .3s ease}
      .mh-thread-spin{width:58px;height:58px;border-radius:50%;border:5px solid rgba(255,179,217,.25);border-top-color:#ff5fa2;animation:mhThreadSpin .8s linear infinite}
      @keyframes mhThreadSpin{to{transform:rotate(360deg)}}
      .mh-confetti{position:fixed;top:-20px;z-index:99997;width:9px;height:14px;border-radius:3px;pointer-events:none;animation:mhConfetti linear forwards}
      @keyframes mhConfetti{to{transform:translateY(110vh) rotate(720deg);opacity:.2}}
      .marinette-stats{margin:10px 0 4px;padding:12px 14px;border-radius:14px;border:1px dashed #ff8fc7;background:rgba(255,95,162,.08);font-size:14px;line-height:1.6}
      .marinette-stats[hidden]{display:none}
      @media (prefers-reduced-motion:reduce){.mh-thread-spin,.mh-confetti{animation-duration:.01s!important}}

      /* Marinette's watch page and player */
      html[data-character="marinette"] .player{box-shadow:0 0 0 2px rgba(255,95,162,.55),0 22px 60px rgba(255,95,162,.25)!important;border-radius:20px}
      html[data-character="marinette"] .progress-current{background:linear-gradient(90deg,#ff8fc7,#ff5fa2)!important;box-shadow:0 0 12px rgba(255,95,162,.6)}
      html[data-character="marinette"] .progress-knob{width:18px!important;height:18px!important;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M12 21s-7-4.5-9.3-9C1 8.6 3.4 5 7 5c2 0 3.6 1.2 5 3 1.4-1.8 3-3 5-3 3.6 0 6 3.6 4.3 7C19 16.5 12 21 12 21z' fill='%23ff5fa2' stroke='white' stroke-width='1.4'/></svg>")  center/contain no-repeat!important;border:0!important;box-shadow:none!important}
      html[data-character="marinette"] .player-time{color:#ffb3d9!important}
      html[data-character="marinette"] .player-title::before{content:"🎀 ";color:#ffb3d9}
      html[data-character="marinette"] .player-top::after{content:"";display:inline-block;width:34px;height:20px;margin-left:10px;vertical-align:middle;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 24'><path d='M20 12 L4 2 L4 22 Z M20 12 L36 2 L36 22 Z' fill='%23ff5fa2' stroke='white' stroke-width='1'/><circle cx='20' cy='12' r='3.5' fill='%23ffb3d9'/></svg>") center/contain no-repeat;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))}
      html[data-character="marinette"] .watch-shell .episode-comments{border-color:rgba(255,95,162,.35)!important}
      html[data-character="marinette"] .watch-shell .comment-item{border-bottom-color:rgba(255,95,162,.18)}

      /* Marinette's thumbnails: pink ribbon and bow on the card strips */
      html[data-character="marinette"] .episode-library-card .card-info,
      html[data-character="marinette"] #latestGrid .card-info{
        background:linear-gradient(90deg,transparent calc(50% - 5px),#ffb3d9 calc(50% - 5px),#ffb3d9 calc(50% + 5px),transparent calc(50% + 5px)),linear-gradient(180deg,#ff5fa2,#b0236a)!important;
        border-top:3px solid #ffb3d9;position:relative;
      }
      html[data-character="marinette"] .episode-library-card .card-info::before,
      html[data-character="marinette"] #latestGrid .card-info::before{
        content:"";position:absolute;left:50%;top:-14px;width:40px;height:24px;transform:translateX(-50%);background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 24'><path d='M20 12 L4 2 L4 22 Z M20 12 L36 2 L36 22 Z' fill='%23ff5fa2' stroke='white' stroke-width='1'/><circle cx='20' cy='12' r='3.5' fill='%23ffb3d9'/></svg>") center/contain no-repeat;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));
      }
      html[data-character="marinette"] .episode-library-card .card-info h3{color:#fff}
      html[data-character="marinette"] .episode-library-card .card-info p{color:rgba(255,236,246,.95)!important}

      /* Marinette's player, rebuilt: pink ribbon title, heart play button, stitched thread scrubber, pink round controls */
      html[data-character="marinette"] .player{border-radius:26px!important;background:radial-gradient(circle at 20% 10%,rgba(255,179,217,.12),transparent 42%),#1d0a17!important;box-shadow:0 0 0 3px #ff8fc7,0 0 0 7px rgba(255,95,162,.22),0 30px 70px rgba(255,95,162,.28)!important}
      html[data-character="marinette"] .player-overlay{background:linear-gradient(180deg,rgba(40,8,28,.9),transparent 24%,transparent 58%,rgba(40,8,28,.94))!important}
      html[data-character="marinette"] .player-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 18px}
      html[data-character="marinette"] .player-title{font-size:17px;font-weight:800;color:#fff;background:linear-gradient(90deg,#ff8fc7,#ff5fa2);padding:7px 18px 7px 14px;border-radius:999px;box-shadow:0 8px 18px rgba(255,95,162,.4);text-shadow:none}
      html[data-character="marinette"] .player-subtitle{font-size:12px;letter-spacing:.1em;color:#ffe3f1;background:rgba(255,255,255,.12);padding:6px 11px;border-radius:999px}
      html[data-character="marinette"] .center-play{width:96px!important;height:96px!important;border:0!important;border-radius:0!important;background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M12 21s-7-4.5-9.3-9C1 8.6 3.4 5 7 5c2 0 3.6 1.2 5 3 1.4-1.8 3-3 5-3 3.6 0 6 3.6 4.3 7C19 16.5 12 21 12 21z' fill='%23ff5fa2' stroke='white' stroke-width='1.2'/></svg>") center/contain no-repeat!important;color:transparent!important;font-size:0!important;box-shadow:none!important;filter:drop-shadow(0 12px 26px rgba(255,95,162,.65))}
      html[data-character="marinette"] .progress-track{height:9px!important;border-radius:999px!important;background:repeating-linear-gradient(90deg,rgba(255,255,255,.4) 0 6px,transparent 6px 12px)!important}
      html[data-character="marinette"] .progress-current{border-radius:999px!important;background:repeating-linear-gradient(90deg,rgba(255,255,255,.85) 0 6px,transparent 6px 12px),linear-gradient(90deg,#ff8fc7,#ff5fa2)!important;box-shadow:0 0 14px rgba(255,95,162,.55)}
      html[data-character="marinette"] .control-row{gap:10px;flex-wrap:wrap}
      html[data-character="marinette"] .pbtn{width:46px;height:46px;border-radius:50%!important;background:linear-gradient(160deg,#ff5fa2,#b0236a)!important;border:2px solid #ffd6ec!important;box-shadow:0 6px 16px rgba(255,95,162,.38)!important;color:#fff!important;transition:transform .15s ease}
      html[data-character="marinette"] .pbtn:hover,html[data-character="marinette"] .pbtn:focus-visible{transform:translateY(-2px) scale(1.07)}
      html[data-character="marinette"] .player-time{background:rgba(255,255,255,.12);padding:7px 13px;border-radius:999px;color:#ffe3f1!important}
      html[data-character="marinette"] .settings-menu{background:#2a0f22!important;border:1px solid rgba(255,143,199,.4)!important;border-radius:18px!important}
      html[data-character="marinette"] body .pbtn{width:46px!important;height:46px!important;min-width:46px!important;padding:0!important;font-size:16px!important;line-height:1!important}
      html[data-character="marinette"] body .pbtn small{font-size:9px!important}
      html[data-character="marinette"] body .control-row{display:flex!important;flex-wrap:wrap!important;justify-content:center!important;align-items:center!important;gap:10px!important;padding:0!important}
      html[data-character="marinette"] body .player-bottom{padding:12px 14px 14px!important}
      html[data-character="marinette"] body .player-spacer{display:none!important}
      html[data-character="marinette"] body .player-time{font-size:12px!important;white-space:nowrap}
      html[data-character="marinette"] .player-loading-ring{border-top-color:#ff5fa2!important;border-right-color:#ffb3d9!important}`;
    document.head.appendChild(style);
  }

  function syncSketchbook(id) {
    const isHome = /(^\/$|\/index\.html$)/.test(location.pathname);
    const existing = document.getElementById("mhSketch");
    if (id !== "marinette" || !isHome) { existing?.remove(); return; }
    if (existing) return;
    const main = document.querySelector("main");
    if (!main) return;
    const day = Math.floor(Date.now() / 86400000);
    const section = document.createElement("section");
    section.id = "mhSketch";
    section.className = "mh-sketch";
    section.innerHTML = `<div class="mh-sketch-kicker">Marinette's sketchbook · design of the day</div><h3></h3><p>Sketch it, sew it, wear it. Tikki approves of the pink ones.</p>`;
    section.querySelector("h3").textContent = MARINETTE_DESIGNS[day % MARINETTE_DESIGNS.length];
    main.insertBefore(section, main.children[1] || null);
  }

  function showThreadLoader() {
    if (document.readyState === "complete") return;
    const loader = document.createElement("div");
    loader.className = "mh-thread";
    loader.innerHTML = '<div class="mh-thread-spin" aria-label="Loading"></div>';
    document.body.appendChild(loader);
    const done = () => { loader.style.opacity = "0"; setTimeout(() => loader.remove(), 300); };
    window.addEventListener("load", done, { once: true });
    setTimeout(done, 1500);
  }

  function marinetteConfetti() {
    const colours = ["#ff5fa2", "#ffb3d9", "#ff8fc7", "#ffffff", "#ffd6ec"];
    for (let i = 0; i < 46; i++) {
      const piece = document.createElement("span");
      piece.className = "mh-confetti";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.background = colours[i % colours.length];
      piece.style.animationDuration = (1.6 + Math.random() * 1.2) + "s";
      piece.style.animationDelay = (Math.random() * 0.4) + "s";
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 3200);
    }
  }

  // Shows the account's croissant count (films watched) and Tikki's cookie. Called from the profile panel.
  window.MH_MARINETTE_STATS = async function (container) {
    if (!container) return;
    if (!currentUser || currentUser.character !== "marinette") { container.hidden = true; container.textContent = ""; return; }
    container.hidden = false;
    container.textContent = "Loading your bakery…";
    try {
      const watched = await window.MH_CLOUD.getAllWatched();
      const count = watched.length;
      const cookie = count >= MARINETTE_COOKIE_AT
        ? "🍪 Tikki's cookie unlocked!"
        : `🍪 Unlock Tikki's cookie after ${MARINETTE_COOKIE_AT} episodes (${count}/${MARINETTE_COOKIE_AT})`;
      container.textContent = `🥐 Croissants baked: ${count}. ${cookie}`;
    } catch {
      container.textContent = "Could not load your bakery stats.";
    }
  };

  async function refreshCharacter() {
    if (!currentUser) return null;
    const profile = await api("/data/profile/public");
    const id = profile.item?.character || null;
    const valid = findCharacter(id) ? id : null;
    currentUser.character = valid;
    applyCharacterTheme(valid);
    return valid;
  }

  function applyCharacterTheme(id) {
    injectThemeStyle();
    injectMarinetteExtras();
    if (id) document.documentElement.dataset.character = id;
    else delete document.documentElement.dataset.character;
    try { if (id) localStorage.setItem("mh-character", id); else localStorage.removeItem("mh-character"); } catch {}
    syncDiary(id);
    syncYoyo(id);
    syncSketchbook(id);
  }

  window.MH_AUTH = {
    async signIn(email, password) {
      const result = await api("/auth/login", { method: "POST", body: { email, password } });
      setToken(result.token);
      setUser(result.user);
      try {
        const character = await refreshCharacter();
        if (character === "marinette") marinetteConfetti();
      } catch {}
      return currentUser;
    },
    async signUp(email, password) {
      let result;
      try {
        result = await api("/auth/signup", { method: "POST", body: { email, password } });
      } catch (error) {
        if (error.code !== "auth/owner-code") throw error;
        const code = window.prompt("Enter the owner setup code");
        if (!code) throw error;
        result = await api("/auth/signup", { method: "POST", body: { email, password, ownerCode: code.trim() } });
      }
      setToken(result.token);
      setUser(result.user);
      // Let the sign-up dialog close first, then ask for a character once.
      setTimeout(showCharacterPicker, 400);
      return currentUser;
    },
    async google() {
      const error = new Error("Google sign-in is not available yet. Use your email and password.");
      error.code = "auth/unavailable";
      throw error;
    },
    async signOut() {
      try { await api("/auth/logout", { method: "POST" }); } catch {}
      setToken(null);
      playbackCache = null;
      setUser(null);
    },
    user: () => currentUser
  };

  window.MH_AUTH_READY = (async () => {
    if (token) {
      try {
        const result = await api("/auth/me");
        if (result.user) currentUser = makeUser(result.user);
        else setToken(null);
      } catch {}
    }
    if (currentUser) {
      try { await refreshCharacter(); } catch {}
    }
    window.MH_USER = currentUser;
    window.dispatchEvent(new CustomEvent("mh-auth-changed", { detail: currentUser }));
    return currentUser;
  })();

  window.MH_CLOUD = {
    async getPlayback(key) {
      if (!currentUser) return null;
      const result = await api("/data/playback/" + encodeURIComponent(key));
      return result.item ? { ...result.item, pendingCloud: false } : null;
    },
    async savePlayback(key, data) {
      if (!currentUser) throw new Error("Not signed in");
      const { pendingCloud, ...playback } = data;
      const timer = setTimeout(() => {
        if (currentUser && !window.MH_PLAYBACK_CLOUD_ERROR) {
          playbackStatus("pending", Object.assign(new Error("Waiting for the server; check your connection"), { code: "unavailable" }));
        }
      }, 10000);
      try {
        await api("/data/playback/" + encodeURIComponent(key), { method: "PUT", body: playback });
        playbackCache = null;
        if (currentUser) playbackStatus("synced");
        return true;
      } catch (error) {
        if (currentUser) playbackStatus("error", error);
        throw error;
      } finally {
        clearTimeout(timer);
      }
    },
    async getFavourite(key) {
      if (!currentUser) return false;
      const result = await api("/data/favourites/" + encodeURIComponent(key));
      return !!result.item;
    },
    async setFavourite(key, episode) {
      requireUser();
      const path = "/data/favourites/" + encodeURIComponent(key);
      const existing = await api(path);
      if (existing.item) {
        await api(path, { method: "DELETE" });
        return false;
      }
      await api(path, { method: "PUT", body: { ...episode, addedAt: Date.now() } });
      return true;
    },
    async markWatched(key, episode) {
      if (!currentUser) return;
      await api("/data/watched/" + encodeURIComponent(key), {
        method: "PUT",
        body: { ...episode, watched: true, watchedAt: Date.now() }
      });
    },
    async getWatched(key) {
      if (!currentUser) return false;
      const result = await api("/data/watched/" + encodeURIComponent(key));
      return !!result.item;
    },
    async getAllPlayback() {
      if (!currentUser) return [];
      if (playbackCache && Date.now() < playbackCache.expires) return playbackCache.promise;
      const request = { expires: Date.now() + 1000, promise: null };
      request.promise = api("/data/playback").then(result => normalisePlaybackItems(result.items || []))
        .catch(error => { if (playbackCache === request) playbackCache = null; throw error; });
      playbackCache = request;
      return request.promise;
    },
    subscribePlayback(callback) {
      const uid = currentUser?.uid;
      if (!uid) return () => {};
      return poll(async () => {
        if (currentUser?.uid !== uid) return;
        const result = await api("/data/playback");
        const items = normalisePlaybackItems(result.items || []);
        playbackCache = { expires: Date.now() + 1000, promise: Promise.resolve(items) };
        callback(items);
      }, PLAYBACK_POLL_MS);
    },
    async getAllWatched() {
      if (!currentUser) return [];
      return (await api("/data/watched")).items || [];
    },
    async getAllFavourites() {
      if (!currentUser) return [];
      return (await api("/data/favourites")).items || [];
    },
    async getCharacter() {
      if (!currentUser) return null;
      const result = await api("/data/profile/public");
      const id = result.item?.character || null;
      return findCharacter(id) ? id : null;
    },
    async setCharacter(id) {
      requireUser();
      if (id !== null && !findCharacter(id)) throw new Error("Unknown character");
      await api("/data/profile/public", { method: "PUT", body: { character: id } });
      if (currentUser) currentUser.character = id;
      applyCharacterTheme(id);
      return id;
    },
    async getNickname() {
      if (!currentUser) return null;
      return currentUser.nickname || null;
    },
    async setNickname(value) {
      requireUser();
      const result = await api("/auth/nickname", { method: "PUT", body: { nickname: value } });
      currentUser.nickname = result.nickname;
      window.MH_USER = currentUser;
      return result.nickname;
    },
    async addComment(episodeKey, text) {
      requireUser();
      const result = await api("/comments", { method: "POST", body: { episodeKey, text } });
      return result.item;
    },
    async addReply(episodeKey, parentId, text) {
      requireUser();
      const result = await api("/comments", { method: "POST", body: { episodeKey, parentId: String(parentId), text } });
      return result.item;
    },
    async deleteComment(commentId) {
      requireUser();
      await api("/comments/" + encodeURIComponent(commentId), { method: "DELETE" });
    },
    async setCommentSpoiler(commentId, spoiler) {
      requireUser();
      await api("/comments/" + encodeURIComponent(commentId) + "/spoiler", { method: "POST", body: { spoiler: !!spoiler } });
    },
    async addReport(report) {
      requireUser();
      return api("/reports", { method: "POST", body: report });
    },
    subscribeComments(episodeKey, callback) {
      return poll(async () => {
        try {
          const result = await api("/comments?episode=" + encodeURIComponent(episodeKey));
          callback((result.items || []).map(wrapComment));
        } catch (error) {
          callback(null, error);
        }
      }, COMMENT_POLL_MS);
    },
    subscribeReplies(callback) {
      const uid = currentUser?.uid;
      if (!uid) return () => {};
      return poll(async () => {
        const result = await api("/replies");
        callback((result.items || []).map(wrapComment));
      }, REPLY_POLL_MS);
    }
  };

  // Apply the theme from the last visit straight away, before the account check finishes.
  try {
    const remembered = localStorage.getItem("mh-character");
    if (remembered && findCharacter(remembered)) {
      const apply = () => { applyCharacterTheme(remembered); if (remembered === "marinette") showThreadLoader(); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply, { once: true });
      else apply();
    }
  } catch {}

  window.MH_FIREBASE_READY = window.MH_AUTH_READY.then(() => {
    window.dispatchEvent(new Event("mh-firebase-ready"));
    return true;
  });
})();
