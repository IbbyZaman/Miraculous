/* Gentle falling snowflakes over every page. Each flake is a six-armed crystal
   with branches, drawn once and reused, and slowly turns as it falls.
   Purely decorative: it ignores clicks, pauses when the tab is hidden,
   and is switched off for reduced motion. */
(function(){
  if(window.__mhSnow)return;
  window.__mhSnow=true;
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  var canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
  document.body.appendChild(canvas);
  var ctx=canvas.getContext('2d');
  var w=0,h=0,dpr=Math.min(window.devicePixelRatio||1,2),flakes=[],sprites=[],raf=null,last=0;

  // Draw one crystal: six arms, each with two side branches, and a small centre.
  function crystal(variant){
    var S=96,c=document.createElement('canvas');
    c.width=S;c.height=S;
    var g=c.getContext('2d'),mid=S/2,arm=S*0.46;
    g.translate(mid,mid);
    g.strokeStyle='#ffffff';g.fillStyle='#ffffff';g.lineCap='round';g.lineJoin='round';
    g.lineWidth=S*(variant===0?0.028:0.034);
    for(var i=0;i<6;i++){
      g.save();
      g.rotate(i*Math.PI/3);
      g.beginPath();g.moveTo(0,0);g.lineTo(0,-arm);g.stroke();
      var steps=variant===2?[0.42,0.66,0.86]:[0.5,0.74];
      for(var j=0;j<steps.length;j++){
        var y=-arm*steps[j],len=arm*(j===steps.length-1?0.2:0.28)*(variant===1?0.8:1);
        g.beginPath();g.moveTo(0,y);g.lineTo(-len*0.7,y-len*0.7);g.stroke();
        g.beginPath();g.moveTo(0,y);g.lineTo(len*0.7,y-len*0.7);g.stroke();
      }
      g.restore();
    }
    // Small hexagonal centre.
    g.beginPath();
    for(var k=0;k<6;k++){var a=k*Math.PI/3;g.lineTo(Math.cos(a)*S*0.05,Math.sin(a)*S*0.05)}
    g.closePath();g.fill();
    return c;
  }
  for(var v=0;v<3;v++)sprites.push(crystal(v));

  function size(){
    w=window.innerWidth;h=window.innerHeight;
    canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    var count=Math.round(Math.min(70,Math.max(22,w*h/22000)));
    while(flakes.length<count)flakes.push(make(true));
    flakes.length=count;
  }
  function make(anywhere){
    return {
      x:Math.random()*w,
      y:anywhere?Math.random()*h:-30,
      size:12+Math.random()*16,
      sprite:Math.floor(Math.random()*sprites.length),
      angle:Math.random()*Math.PI*2,
      spin:(Math.random()-0.5)*0.9,
      vy:22+Math.random()*30,
      drift:Math.random()*Math.PI*2,
      sway:0.35+Math.random()*0.7,
      alpha:0.55+Math.random()*0.4
    };
  }
  function frame(now){
    var dt=Math.min(0.05,(now-last)/1000||0);last=now;
    ctx.clearRect(0,0,w,h);
    for(var i=0;i<flakes.length;i++){
      var f=flakes[i];
      f.drift+=dt*f.sway;
      f.angle+=dt*f.spin;
      f.y+=f.vy*dt;
      f.x+=Math.sin(f.drift)*16*dt;
      if(f.y>h+30||f.x<-40||f.x>w+40){flakes[i]=make(false);continue}
      ctx.save();
      ctx.globalAlpha=f.alpha;
      ctx.translate(f.x,f.y);
      ctx.rotate(f.angle);
      ctx.drawImage(sprites[f.sprite],-f.size/2,-f.size/2,f.size,f.size);
      ctx.restore();
    }
    raf=requestAnimationFrame(frame);
  }
  function start(){if(raf===null){last=performance.now();raf=requestAnimationFrame(frame)}}
  function stop(){if(raf!==null){cancelAnimationFrame(raf);raf=null}}

  size();
  window.addEventListener('resize',size);
  document.addEventListener('visibilitychange',function(){document.hidden?stop():start()});
  start();
})();
