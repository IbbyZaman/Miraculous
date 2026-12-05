/* Smooth page changes: a soft cross-fade between pages.
   Uses the browser's View Transitions API where it exists (Chrome, Edge, Safari),
   and falls back to a quick fade on the page body everywhere else.
   Turned off automatically for people who ask for reduced motion. */
(function(){
  if(window.__mhPageTransitions)return;
  window.__mhPageTransitions=true;

  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var css=[
    '@view-transition{navigation:auto}',
    '::view-transition-old(root),::view-transition-new(root){animation-duration:.32s;animation-timing-function:cubic-bezier(.2,.7,.2,1)}',
    'html.mh-fallback-in body{animation:mh-fade-in .35s ease both}',
    'html.mh-fallback-out body{animation:mh-fade-out .22s ease both;pointer-events:none}',
    '@keyframes mh-fade-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '@keyframes mh-fade-out{from{opacity:1}to{opacity:0}}',
    '@media (prefers-reduced-motion: reduce){::view-transition-old(root),::view-transition-new(root),html.mh-fallback-in body,html.mh-fallback-out body{animation:none!important}}'
  ].join('');
  var style=document.createElement('style');
  style.textContent=css;
  document.head.appendChild(style);

  var hasNative=!!(window.CSS&&CSS.supports&&CSS.supports('view-transition-name','none'))&&('startViewTransition' in document);
  if(reduce)return;

  if(!hasNative){
    // Fade the page in on arrival.
    document.documentElement.classList.add('mh-fallback-in');
    setTimeout(function(){document.documentElement.classList.remove('mh-fallback-in')},600);
  }

  // Fade out when leaving to another page on this site.
  document.addEventListener('click',function(e){
    if(hasNative)return;
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
    var url;try{url=new URL(a.href,location.href)}catch(_){return}
    if(url.origin!==location.origin)return;
    if(url.pathname===location.pathname&&url.search===location.search)return;
    if(url.hash&&url.pathname===location.pathname)return;
    e.preventDefault();
    document.documentElement.classList.add('mh-fallback-out');
    setTimeout(function(){location.href=url.href},200);
  });
})();
