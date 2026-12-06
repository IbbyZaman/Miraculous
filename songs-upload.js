// Songs upload: stores the audio and optional cover in R2, then publishes a song catalogue entry.
(() => {
 const $ = id => document.getElementById(id);
 const WORKER = window.MH_SITE_CONFIG.uploaderWorker;
 const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
 const extOf = name => (name.split(".").pop() || "").toLowerCase();
 const say = text => { $("songStatus").textContent = text; };

 async function fail(response, fallback) {
  const body = await response.json().catch(() => ({}));
  throw new Error(body.error || fallback);
 }

 $("songForm").addEventListener("submit", async event => {
  event.preventDefault();
  const title = $("songTitle").value.trim();
  const artist = $("songArtist").value.trim();
  const file = $("songFile").files[0];
  const cover = $("songCover").files[0];
  const id = slug(title);
  const button = $("songSave");

  if (!title) return say("Enter a song title.");
  if (!id) return say("The title needs at least one letter or number.");
  if (!file) return say("Choose an audio file.");
  const audioExt = extOf(file.name);
  if (!["mp3", "m4a", "ogg", "wav"].includes(audioExt)) return say("The song must be an MP3, M4A, OGG or WAV file.");
  let coverExt = "";
  if (cover) {
   coverExt = extOf(cover.name) === "jpeg" ? "jpg" : extOf(cover.name);
   if (!["jpg", "png", "webp"].includes(coverExt)) return say("The cover must be a JPG, PNG or WEBP image.");
  }

  button.disabled = true;
  try {
   const token = await window.mhAdminToken();
   const password = $("password").value;
   const auth = { Authorization: "Bearer " + token, "X-Upload-Password": password };

   say("Uploading audio…");
   let response = await fetch(`${WORKER}/upload?action=put&key=${encodeURIComponent(`songs/${id}.${audioExt}`)}`, {
    method: "PUT", headers: { ...auth, "Content-Type": file.type || "application/octet-stream" }, body: file
   });
   if (!response.ok) await fail(response, "The audio upload failed.");

   if (cover) {
    say("Uploading cover…");
    response = await fetch(`${WORKER}/upload?action=put&key=${encodeURIComponent(`songs/${id}.cover.${coverExt}`)}`, {
     method: "PUT", headers: { ...auth, "Content-Type": cover.type || "image/jpeg" }, body: cover
    });
    if (!response.ok) await fail(response, "The cover upload failed.");
   }

   say("Publishing song…");
   response = await fetch(WORKER + "/catalog", {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "song", id, title, artist, ext: audioExt, coverExt: coverExt || null })
   });
   if (!response.ok) await fail(response, "The song could not be saved.");
   say(`Saved “${title}”. Listen at ${WORKER}/song?id=${id}`);
   $("songForm").reset();
  } catch (error) {
   say(error.message);
  } finally {
   button.disabled = false;
  }
 });
})();
