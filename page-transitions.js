/* Smooth page changes: the old page fades out, and the new page stays hidden until
   it has loaded (including its images), then fades in. Works the same in every browser.
   Turned off for people who ask for reduced motion. Never hides a page for more than 3 seconds. */
(function(){
  if(window.__mhPageTransitions)return;
  window.__mhPageTransitions=true;

  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root=document.documentElement;

  var css=[
    'html.mh-hold body{opacity:0}',
    'html.mh-in body{animation:mh-fade-in .32s ease both}',
    'html.mh-out body{animation:mh-fade-out .2s ease both;pointer-events:none}',
    '@keyframes mh-fade-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '@keyframes mh-fade-out{from{opacity:1}to{opacity:0}}'
  ].join('');
  var style=document.createElement('style');
  style.textContent=css;
  document.head.appendChild(style);

  if(reduce)return;

  // Hide the new page straight away, then reveal it once it is ready.
  root.classList.add('mh-hold');

  function loaded(){
    return new Promise(function(resolve){
      if(document.readyState==='complete')return resolve();
      window.addEventListener('load',function(){resolve()},{once:true});
    });
  }
  function imagesReady(){
    var pending=Array.prototype.slice.call(document.images).filter(function(img){return !img.complete});
    return Promise.all(pending.map(function(img){
      return new Promise(function(resolve){
        img.addEventListener('load',resolve,{once:true});
        img.addEventListener('error',resolve,{once:true});
      });
    }));
  }
  function reveal(){
    if(!root.classList.contains('mh-hold'))return;
    root.classList.remove('mh-hold');
    root.classList.add('mh-in');
    setTimeout(function(){root.classList.remove('mh-in')},400);
  }

  var safety=setTimeout(reveal,3000);
  Promise.race([
    loaded().then(imagesReady),
    new Promise(function(resolve){setTimeout(resolve,2500)})
  ]).then(function(){
    clearTimeout(safety);
    reveal();
  });

  // Fade the current page out when leaving for another page on this site.
  document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return;
    var url;try{url=new URL(a.href,location.href)}catch(_){return}
    if(url.origin!==location.origin)return;
    if(url.pathname===location.pathname&&url.search===location.search)return;
    if(url.hash&&url.pathname===location.pathname)return;
    e.preventDefault();
    root.classList.add('mh-out');
    setTimeout(function(){location.href=url.href},200);
  });
})();
