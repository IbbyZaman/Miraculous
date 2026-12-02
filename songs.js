(async () => {
 const list = document.getElementById("songList"), status = document.getElementById("songsStatus");
 const worker = window.MH_SITE_CONFIG.uploaderWorker;
 const coverUrl = id => worker + "/song?id=" + encodeURIComponent(id) + "&cover=1";
 try {
  const response = await fetch(worker + "/catalog", { signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!Array.isArray(data.entries)) throw new Error("Invalid catalogue");
  const songs = data.entries.filter(e => e.kind === "song").sort((a, b) => String(a.title).localeCompare(String(b.title)));
  if (!songs.length) { status.textContent = "No songs yet."; return; }
  status.hidden = true;
  if (window.MHPlayer) window.MHPlayer.setQueue(songs);
  for (const song of songs) {
   const card = document.createElement("article");
   card.className = "song-card";
   if (song.coverKey) {
    const img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.src = coverUrl(song.id);
    card.append(img);
   }
   const info = document.createElement("div");
   const title = document.createElement("h2"); title.textContent = song.title;
   const artist = document.createElement("p"); artist.textContent = song.artist || "";
   const play = document.createElement("button");
   play.type = "button"; play.className = "song-play"; play.textContent = "▶ Play";
   play.addEventListener("click", () => window.MHPlayer.play(song, songs));
   info.append(title, artist, play);
   card.append(info);
   list.append(card);
  }
 } catch (error) {
  status.textContent = "Songs could not be loaded right now.";
 }
})();
