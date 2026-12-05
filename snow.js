/* Gentle falling snow over every page. Purely decorative: it ignores clicks,
   pauses when the tab is hidden, and is switched off for reduced motion. */
(function(){
  if(window.__mhSnow)return;
  window.__mhSnow=true;
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  var canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
  document.body.appendChild(canvas);
  var ctx=canvas.getContext('2d');
  var w=0,h=0,dpr=Math.min(window.devicePixelRatio||1,2),flakes=[],raf=null,last=0;

  function size(){
    w=window.innerWidth;h=window.innerHeight;
    canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    var count=Math.round(Math.min(90,Math.max(28,w*h/16000)));
    while(flakes.length<count)flakes.push(make(true));
    flakes.length=count;
  }
  function make(anywhere){
    return {
      x:Math.random()*w,
      y:anywhere?Math.random()*h:-10,
      r:1+Math.random()*2.8,
      vy:20+Math.random()*34,
      drift:Math.random()*Math.PI*2,
      sway:0.4+Math.random()*0.9,
      alpha:0.45+Math.random()*0.5
    };
  }
  function frame(now){
    var dt=Math.min(0.05,(now-last)/1000||0);last=now;
    ctx.clearRect(0,0,w,h);
    for(var i=0;i<flakes.length;i++){
      var f=flakes[i];
      f.drift+=dt*f.sway;
      f.y+=f.vy*dt;
      f.x+=Math.sin(f.drift)*18*dt;
      if(f.y>h+10||f.x<-20||f.x>w+20){flakes[i]=make(false);continue}
      ctx.globalAlpha=f.alpha;
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    raf=requestAnimationFrame(frame);
  }
  function start(){if(raf===null){last=performance.now();raf=requestAnimationFrame(frame)}}
  function stop(){if(raf!==null){cancelAnimationFrame(raf);raf=null}}

  size();
  window.addEventListener('resize',size);
  document.addEventListener('visibilitychange',function(){document.hidden?stop():start()});
  start();
})();
