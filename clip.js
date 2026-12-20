// Clip tool for the watch page (beta). Records a chosen part of the episode in real time
// with the browser's MediaRecorder and downloads it as a file.
(function () {
  const video = document.getElementById("video");
  const button = document.getElementById("clipBtn");
  const panel = document.getElementById("clipPanel");
  if (!video || !button || !panel) return;

  const startLabel = document.getElementById("clipStartLabel");
  const endLabel = document.getElementById("clipEndLabel");
  const status = document.getElementById("clipStatus");
  const goButton = document.getElementById("clipGo");
  let start = null;
  let end = null;
  let busy = false;

  const fmt = seconds => {
    const t = Math.max(0, Math.floor(seconds || 0));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  };
  const say = text => { status.textContent = text || ""; };

  function refresh() {
    startLabel.textContent = start == null ? "--:--" : fmt(start);
    endLabel.textContent = end == null ? "--:--" : fmt(end);
    goButton.disabled = busy || start == null || end == null || end <= start;
  }

  function supported() {
    return typeof MediaRecorder !== "undefined" && (video.captureStream || video.mozCaptureStream);
  }

  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (!supported()) say("Clips are not supported in this browser yet.");
    refresh();
  });

  document.getElementById("clipSetStart").addEventListener("click", () => {
    start = video.currentTime;
    if (end != null && end <= start) end = null;
    say(""); refresh();
  });

  document.getElementById("clipSetEnd").addEventListener("click", () => {
    if (start == null) { say("Set the start first."); return; }
    if (video.currentTime <= start) { say("The end has to be after the start."); return; }
    end = video.currentTime;
    say(""); refresh();
  });

  goButton.addEventListener("click", () => {
    if (busy || start == null || end == null || end <= start) return;
    if (!supported()) { say("Clips are not supported in this browser yet."); return; }
    recordClip(start, end);
  });

  function recordClip(from, to) {
    busy = true; refresh();
    const wasPaused = video.paused;
    const resumeAt = video.currentTime;
    const title = (document.getElementById("playerTitle")?.textContent || "episode").replace(/[^\w\- ]+/g, "").trim() || "episode";
    say("Recording… " + fmt(to - from) + " long.");

    const finish = () => {
      busy = false; refresh();
      try { video.currentTime = resumeAt; } catch {}
      if (wasPaused) video.pause();
    };

    video.pause();
    const seekedOnce = () => {
      const stream = (video.captureStream ? video.captureStream() : video.mozCaptureStream());
      const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
        .find(m => MediaRecorder.isTypeSupported(m)) || "";
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        video.removeEventListener("timeupdate", stopAtEnd);
        const mime = recorder.mimeType || type || "video/webm";
        const blob = new Blob(chunks, { type: mime });
        const extension = mime.includes("mp4") ? "mp4" : "webm";
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${title} ${fmt(from).replace(":", "m")}s-${fmt(to).replace(":", "m")}s.${extension}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        say("Clip downloaded.");
        finish();
      };
      const stopAtEnd = () => {
        if (video.currentTime >= to - 0.05 || video.ended) {
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
        }
      };
      video.addEventListener("timeupdate", stopAtEnd);
      recorder.start(500);
      video.play().catch(() => {
        if (recorder.state !== "inactive") recorder.stop();
        say("Press play once, then try the clip again.");
        finish();
      });
    };

    if (Math.abs(video.currentTime - from) < 0.05) seekedOnce();
    else {
      video.addEventListener("seeked", seekedOnce, { once: true });
      video.currentTime = from;
    }
  }

  // Start again when the episode changes.
  video.addEventListener("loadstart", () => { start = null; end = null; say(""); refresh(); });
  refresh();
})();
