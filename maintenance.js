// MiraculousHub maintenance gate. Shown on every page until MAINTENANCE_ACTIVE is set to false.
// It only covers the page with an overlay. It never clears localStorage, cookies, Firebase data or saved progress.
(function maintenanceGate(){
  const MAINTENANCE_ACTIVE = true;
  if (!MAINTENANCE_ACTIVE) return;
  if (document.getElementById("mh-maintenance-screen")) return;

  function build(){
    const style = document.createElement("style");
    style.textContent = `
      #mh-maintenance-screen{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 35%,#182b52 0%,#090e1b 55%,#05070c 100%);color:#f7f8ff;text-align:center;font-family:system-ui,sans-serif}
      #mh-maintenance-screen .mh-maintenance-card{max-width:560px}
      #mh-maintenance-screen .mh-maintenance-mark{margin:0 auto 22px;width:54px;height:54px;display:grid;place-items:center;border:1px solid #7189c9;border-radius:17px;font-size:25px;font-weight:800;color:#dbe5ff}
      #mh-maintenance-screen h1{margin:0 0 12px;font-size:clamp(30px,6vw,48px);letter-spacing:-.04em}
      #mh-maintenance-screen p{color:#c0c9dc;line-height:1.7;font-size:17px}
      #mh-maintenance-screen a{color:#9fb8ff;font-weight:700;text-decoration:none;border-bottom:1px solid #9fb8ff}
      #mh-maintenance-screen small{display:block;margin-top:24px;color:#91a1c2;letter-spacing:.12em;text-transform:uppercase}
    `;
    document.head.appendChild(style);

    const screen = document.createElement("div");
    screen.id = "mh-maintenance-screen";
    screen.setAttribute("role", "alert");
    screen.innerHTML =
      '<div class="mh-maintenance-card">' +
        '<div class="mh-maintenance-mark">M</div>' +
        '<h1>MiraculousHub is down for maintenance</h1>' +
        '<p>MiraculousHub is offline for maintenance and will be back after Christmas.</p>' +
        '<p>In the meantime, visit <a href="https://miraculous.to">miraculous.to</a>.</p>' +
        '<small>Thank you for your patience · MiraculousHub</small>' +
      '</div>';
    document.body.appendChild(screen);

    // Stop any media that is already playing behind the overlay.
    document.querySelectorAll("video,audio").forEach(function(media){
      try { media.pause(); } catch (e) {}
    });
    document.documentElement.style.overflow = "hidden";
  }

  if (document.body) build();
  else document.addEventListener("DOMContentLoaded", build);
})();
