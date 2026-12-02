(async () => {
 const list = document.getElementById("songList"), status = document.getElementById("songsStatus");
 const worker = window.MH_SITE_CONFIG.uploaderWorker;
 const url = id => worker + "/song?id=" + encodeURIComponent(id);
 try {
  const response = await fetch(worker + "/catalog", { signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!Array.isArray(data.entries)) throw new Error("Invalid catalogue");
  const songs = data.entries.filter(e => e.kind === "song").sort((a, b) => String(a.title).localeCompare(String(b.title)));
  if (!songs.length) { status.textContent = "No songs yet."; return; }
  status.hidden = true;
  for (const song of songs) {
   const card = document.createElement("article");
   card.className = "song-card";
   if (song.coverKey) {
    const img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.src = url(song.id) + "&cover=1";
    card.append(img);
   }
   const info = document.createElement("div");
   const title = document.createElement("h2"); title.textContent = song.title;
   const artist = document.createElement("p"); artist.textContent = song.artist || "";
   const audio = document.createElement("audio");
   audio.controls = true; audio.preload = "none"; audio.src = url(song.id);
   info.append(title, artist, audio);
   card.append(info);
   list.append(card);
  }
 } catch (error) {
  status.textContent = "Songs could not be loaded right now.";
 }
})();
