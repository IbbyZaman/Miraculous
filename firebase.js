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

  window.MH_AUTH = {
    async signIn(email, password) {
      const result = await api("/auth/login", { method: "POST", body: { email, password } });
      setToken(result.token);
      setUser(result.user);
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

  window.MH_FIREBASE_READY = window.MH_AUTH_READY.then(() => {
    window.dispatchEvent(new Event("mh-firebase-ready"));
    return true;
  });
})();
