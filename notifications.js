/* Notification bell in the top bar.
   - Everyone: release news from the catalogue (a release date being set, or an episode now out).
   - Signed-in people: replies to their comments.
   Read state is kept on this device only. */
(function(){
  if(window.__mhBell) return;
  window.__mhBell = true;
  var actions = document.querySelector('.actions');
  if(!actions) return;

  var READ_KEY = 'mh-notif-read-until';
  var WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
  var replies = [], releases = [], replyUid = null, unsubscribe = null;

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function readUntil(){ try{ return Number(localStorage.getItem(READ_KEY)) || 0; }catch(e){ return 0; } }
  function setReadUntil(t){ try{ localStorage.setItem(READ_KEY, String(t)); }catch(e){} }
  function ago(t){
    var d = Date.now() - t;
    if(d < 60000) return 'just now';
    if(d < 3600000) return Math.floor(d / 60000) + ' min ago';
    if(d < 86400000) return Math.floor(d / 3600000) + ' h ago';
    return new Date(t).toLocaleDateString('en-GB', {day:'numeric', month:'short'});
  }

  var wrap = document.createElement('div');
  wrap.className = 'mh-bell-wrap';
  wrap.innerHTML = '<button class="icon-btn mh-bell" id="mhBell" type="button" aria-label="Notifications" aria-expanded="false">&#128276;<span class="mh-bell-count" hidden></span></button>' +
    '<div class="mh-bell-panel" id="mhBellPanel" hidden>' +
      '<div class="mh-bell-head"><strong>Notifications</strong><button type="button" id="mhBellRead">Mark all read</button></div>' +
      '<div class="mh-bell-list" id="mhBellList"></div>' +
    '</div>';
  actions.insertBefore(wrap, document.getElementById('mobileMenuToggle') || null);
  var bell = wrap.querySelector('#mhBell'), panel = wrap.querySelector('#mhBellPanel'),
      list = wrap.querySelector('#mhBellList'), count = wrap.querySelector('.mh-bell-count');

  function allItems(){
    return replies.concat(releases).sort(function(a, b){ return b.time - a.time; }).slice(0, 30);
  }
  function render(){
    var until = readUntil(), items = allItems();
    var unread = items.filter(function(i){ return i.time > until; }).length;
    count.hidden = unread === 0;
    count.textContent = unread > 9 ? '9+' : String(unread);
    bell.setAttribute('aria-label', unread ? 'Notifications, ' + unread + ' new' : 'Notifications');
    if(!items.length){ list.innerHTML = '<p class="mh-bell-empty">Nothing new yet.</p>'; return; }
    list.innerHTML = items.map(function(i){
      return '<div class="mh-bell-item' + (i.time > until ? ' is-new' : '') + '"><strong>' + esc(i.title) +
             '</strong><span>' + esc(i.text) + '</span><small>' + esc(ago(i.time)) + '</small></div>';
    }).join('');
  }
  function togglePanel(open){
    panel.hidden = !open;
    bell.setAttribute('aria-expanded', open ? 'true' : 'false');
    if(open) render();
  }
  bell.addEventListener('click', function(e){ e.stopPropagation(); togglePanel(panel.hidden); });
  document.addEventListener('click', function(e){ if(!wrap.contains(e.target)) togglePanel(false); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape') togglePanel(false); });
  wrap.querySelector('#mhBellRead').addEventListener('click', function(e){
    e.stopPropagation();
    setReadUntil(Date.now());
    render();
  });

  // Release news from the catalogue timers.
  async function loadReleases(){
    try{
      var worker = (window.MH_SITE_CONFIG && window.MH_SITE_CONFIG.uploaderWorker) || 'https://upload.miraculoushub.co.uk';
      var r = await fetch(worker + '/catalog', {signal: AbortSignal.timeout(10000)});
      if(!r.ok) return;
      var data = await r.json();
      var now = Date.now(), out = [];
      (data.entries || []).forEach(function(row){
        if(!row || row.kind !== 'timer' || row.enabled === false || !row.targetAt) return;
        var target = Date.parse(row.targetAt), updated = Date.parse(row.updatedAt || row.targetAt);
        if(!isFinite(target)) return;
        if(target <= now){
          if(now - target <= WINDOW_MS) out.push({ key: 'out-' + row.id, title: row.title + ' is out', text: row.description || 'Now available.', time: target });
        } else if(isFinite(updated) && now - updated <= WINDOW_MS){
          out.push({ key: 'date-' + row.id + '-' + updated, title: row.title + ': release date set',
                     text: 'Lands ' + new Date(target).toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'}), time: updated });
        }
      });
      releases = out;
      render();
    }catch(e){}
  }
  loadReleases();
  setInterval(loadReleases, 5 * 60 * 1000);

  // Replies to the signed-in person's comments.
  setInterval(function(){
    if(!window.MH_CLOUD || !window.MH_CLOUD.subscribeReplies) return;
    var uid = (window.MH_USER && window.MH_USER.uid) || null;
    if(uid === replyUid) return;
    replyUid = uid;
    if(unsubscribe){ try{ unsubscribe(); }catch(e){} unsubscribe = null; }
    replies = [];
    if(!uid){ render(); return; }
    unsubscribe = window.MH_CLOUD.subscribeReplies(function(items, error){
      if(error) return;
      replies = (items || []).map(function(c){
        return { key: 'reply-' + c.id, title: (c.authorNickname || 'Someone') + ' replied to your comment', text: c.text || '', time: c.time || Date.now() };
      });
      render();
    });
  }, 1500);

  render();
})();
