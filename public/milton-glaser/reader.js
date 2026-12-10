'use strict';
(() => {
  const P=window.ZinePaper, audio=window.ZineSound;
  const reader=document.querySelector('#reader'), canvas=reader.querySelector('canvas');
  const fallback=reader.querySelector('#paper-fallback'), status=reader.querySelector('#position');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let n=0, turn=null, renderer=null, frame=0, fallbackMode=false;
  const zoom=window.ZineZoom(reader,view=>{
    fallback.style.setProperty('--zoom',view.scale);
    fallback.style.setProperty('--pan-x',view.x+'px');
    fallback.style.setProperty('--pan-y',view.y+'px');
    invalidate();
  },cancelHeldPage,()=>{
    const {opened}=P.config(n,turn);
    const cam=P.camera(reader.clientWidth,reader.clientHeight,opened);
    const open=P.clamp(Math.min(opened,P.leaves-opened));
    return {width:(1+P.smooth(open))*cam.scale,height:P.H*cam.scale};
  });
  function camera(opened=P.config(n,turn).opened) {
    const cam=P.camera(reader.clientWidth,reader.clientHeight,opened);
    cam.scale*=zoom.view.scale;
    cam.offsetX=zoom.view.x; cam.offsetY=zoom.view.y;
    return cam;
  }
  function invalidate() { if (!frame) frame=requestAnimationFrame(tick); }
  function describe() {
    const position=n===0 ? 'Front cover, page 1' : n===P.leaves ? 'Back cover, page '+P.pageCount :
      'Pages '+(n*2)+' and '+(n*2+1);
    status.textContent=position+' of '+P.pageCount+'.';
  }
  function fallbackPages() {
    fallback.hidden=false;
    fallback.classList.toggle('open',n>0 && n<P.leaves);
    const pages=n===0 ? [1] : n===P.leaves ? [P.pageCount] : [n*2,n*2+1];
    fallback.replaceChildren(...pages.map(page=>{
      const img=new Image(); img.src=P.pagePath(page); img.alt=''; img.draggable=false; return img;
    }));
  }
  function useFallback() {
    if (fallbackMode) return;
    fallbackMode=true; canvas.hidden=true; canvas.style.display='none';
    renderer=null; fallbackPages(); invalidate();
  }
  function finish(completed) {
    if (completed) n=P.clamp(n+turn.side,0,P.leaves);
    audio.rubAt(0); audio.flutter(completed?.40:.21,true);
    turn=null;
    if (renderer) renderer.prepare(n); else fallbackPages();
    if (zoom.view.scale>1) zoom.resize();
    describe();
  }
  function cancelHeldPage() {
    if (!turn || turn.landing) return;
    turn=null; audio.rubAt(0); reader.style.cursor='';
    if (fallbackMode) fallbackPages();
    invalidate();
  }
  function tick(time) {
    frame=0;
    if (turn?.landing) {
      const t=turn, land=t.landing;
      const elapsed=P.clamp((time-land.start)/land.duration);
      const remaining=1-elapsed;
      // Bounded endpoint velocities make this cubic monotonic through landing.
      const eased=P.smooth(elapsed)+land.slope*elapsed*remaining*remaining;
      const prev=t.p;
      t.p=P.mix(land.from,land.to,eased);
      const dt=Math.max(.001,(time-land.lastTime)/1000);
      t.velocity=(t.p-prev)/dt;
      land.lastTime=time;
      audio.rubAt(t.velocity);
      if (elapsed===1) finish(land.to===1);
    }
    if (turn && !turn.snapped && turn.p>.51 && turn.velocity>.14) {
      audio.flutter(.48); turn.snapped=true;
    }
    if (renderer) {
      const ready=renderer.draw(n,turn,camera());
      if (ready) fallback.hidden=true;
    } else if (turn) {
      // The DOM path also supports a held, double-sided leaf if the GPU is unavailable.
      const current = fallback.querySelector('.turning-leaf');
      if (current) {
        const t=turn;
        current.style.transform='rotateY('+(-t.side*t.p*180)+'deg)';
      }
    }
    if (turn?.landing) invalidate();
  }
  function fallbackTurn() {
    fallback.classList.add('open');
    const s=turn.side, viewport=P.config(n,turn);
    fallback.replaceChildren();
    for (const [side,count] of [[-1,viewport.left],[1,viewport.right]]) {
      if (!count) continue;
      const img=new Image(); img.src=P.pagePath(P.stackPage(side,count)); img.alt='';
      Object.assign(img.style,{position:'absolute',left:side<0?'0':'50%'}); fallback.append(img);
    }
    const sheet=document.createElement('div');
    const front = s>0 ? 2*n+1 : 2*n;
    sheet.className='turning-leaf';
    Object.assign(sheet.style,{position:'absolute',top:'0',left:s>0?'50%':'0',width:'50%',height:'100%',
      transformOrigin:s>0?'left center':'right center',transformStyle:'preserve-3d'});
    for (const back of [false,true]) {
      const image=new Image(); image.src=P.pagePath(front+(back?s:0)); image.alt='';
      Object.assign(image.style,{position:'absolute',inset:'0',width:'100%',height:'100%',
        backfaceVisibility:'hidden',transform:back?'rotateY(180deg)':'none'});
      sheet.append(image);
    }
    fallback.append(sheet);
  }
  function start(side,sGrip,grip,pointer,x,y,pointerType) {
    const now=performance.now();
    turn={side,p:0,skew:(grip-.5)*.95,sGrip,grip,pointer,velocity:0,x0:x,y0:y,
      inputX:x,inputY:y,holdRadius:pointerType==='touch'?3.5:3,
      moved:false,last:now,lastMotion:now,startScale:camera(n).scale,snapped:false,landing:null};
    if (fallbackMode) fallbackTurn();
    invalidate();
  }
  function hit(x,y) {
    if (fallbackMode) {
      const rect=fallback.getBoundingClientRect();
      if (x<rect.left || x>rect.right || y<rect.top || y>rect.bottom) return null;
      const u=(x-rect.left)/rect.width;
      const localX=n===0?u:n===P.leaves?u-1:2*u-1;
      if (Math.abs(localX)<.012) return null;
      return {side:localX<0?-1:1,s:P.clamp(Math.abs(localX),.04,1),v:1-(y-rect.top)/rect.height};
    }
    const cam=camera(), ny=(cam.height/2+cam.offsetY-y)/cam.scale;
    const worldY=P.clamp(ny/.99756,-P.H/2,P.H/2);
    const w=1-(.033*.99756-worldY*.06976)/6.5;
    const localX=(x-cam.width/2-cam.offsetX)/cam.scale*w+cam.center;
    if (Math.abs(ny)>P.H*.515 || Math.abs(localX)>1.025 || Math.abs(localX)<.012) return null;
    const side=localX<0?-1:1;
    if ((side<0 && n===0) || (side>0 && n===P.leaves)) return null;
    return {side,s:P.clamp(Math.abs(localX),.04,1),v:P.clamp(.5+ny/P.H)};
  }
  function dragTo(x,y,now) {
    const t=turn;
    const travel=Math.hypot(x-t.inputX,y-t.inputY);
    if (travel<t.holdRadius) return;
    t.moved=true;
    t.inputX=x; t.inputY=y;
    const dx=(x-t.x0)/t.startScale, dy=(t.y0-y)/t.startScale;
    const camAt=p=>camera(n+t.side*p);
    const rest=P.project(...P.restPoint(t.side,t.side>0?P.leaves-n:n,t.sGrip,t.grip),camAt(0));
    const wantedX=rest.x+dx*t.startScale, wantedY=rest.y-dy*t.startScale;
    const preferredSkew=P.clamp((t.grip-.5)*.95-dy*1.40,-.82,.82);
    // Several curls can put the gripped point at the same screen coordinate.
    // A small hand movement should continue the existing fold.
    const travelInPageWidths=travel/t.startScale;
    const pRange=Math.min(1,3.2*travelInPageWidths);
    const skewRange=Math.min(1.64,4.5*travelInPageWidths);
    const minP=P.clamp(t.p-pRange), maxP=P.clamp(t.p+pRange);
    const minSkew=Math.max(-.82,t.skew-skewRange), maxSkew=Math.min(.82,t.skew+skewRange);
    let best={cost:Infinity,p:t.p,skew:t.skew};
    function tryPose(p,skew,cam) {
      const candidate={...t,p,skew};
      const tip=P.project(...P.heldPoint(candidate,n),cam);
      const ex=(tip.x-wantedX)/t.startScale, ey=(tip.y-wantedY)/t.startScale;
      const distance=ex*ex+ey*ey*.65;
      const cost=distance+.022*(skew-preferredSkew)**2+.0015*(p-t.p)**2+.006*(skew-t.skew)**2;
      if (cost<best.cost) best={cost,p,skew};
    }
    // Fit only poses the sheet can physically reach. An unreachable pointer
    // stops the hand at the nearest pose without lengthening the paper.
    tryPose(t.p,t.skew,camAt(t.p));
    for (let i=0;i<=16;i++) {
      const p=P.mix(minP,maxP,i/16), cam=camAt(p);
      tryPose(p,P.clamp(preferredSkew,minSkew,maxSkew),cam);
      for (let j=0;j<=8;j++) tryPose(p,P.mix(minSkew,maxSkew,j/8),cam);
    }
    for (const step of [.019,.005,.0013]) {
      const center=best;
      for (let i=-2;i<=2;i++) {
        const p=P.clamp(center.p+i*step,minP,maxP), cam=camAt(p);
        for (let j=-2;j<=2;j++) tryPose(p,P.clamp(center.skew+j*step*3,minSkew,maxSkew),cam);
      }
    }
    const elapsed=Math.max(.009,(now-t.last)/1000);
    if (Math.abs(best.p-t.p)>.0004) {
      t.velocity=P.mix(t.velocity,P.clamp((best.p-t.p)/elapsed,-6,6),.55);
      t.lastMotion=now;
    }
    audio.rubAt(t.velocity);
    t.p=best.p; t.skew=best.skew; t.last=now;
    invalidate();
  }
  function settle(commit,automatic=false) {
    const t=turn, now=performance.now(), to=commit?1:0;
    const distance=Math.abs(to-t.p), sign=Math.sign(to-t.p);
    let speed=now-t.lastMotion>110?0:Math.max(0,t.velocity*sign);
    if (automatic) {t.grip=.16; t.skew=-.34; speed=.68;}
    const duration=(reduced.matches?.16:.18+.35*Math.sqrt(distance))/Math.max(1,1+speed*.12);
    t.landing={from:t.p,to,start:now,lastTime:now,duration:duration*1000,
      slope:distance>.0001?P.clamp(speed*duration/distance,0,2.8):0};
    t.pointer=null; reader.style.cursor=''; invalidate();
  }
  reader.addEventListener('dragstart',e=>e.preventDefault());
  reader.addEventListener('pointerdown',e=>{
    if (turn || zoom.gesturing || !e.isPrimary || e.button!==0) return;
    const target=hit(e.clientX,e.clientY); if (!target) return;
    reader.classList.remove('keyboard'); audio.init(); reader.focus({preventScroll:true});
    start(target.side,target.s,target.v,e.pointerId,e.clientX,e.clientY,e.pointerType);
    reader.setPointerCapture(e.pointerId); reader.style.cursor='grabbing';
  });
  reader.addEventListener('pointermove',e=>{
    if (!turn) { reader.style.cursor=hit(e.clientX,e.clientY)?'grab':''; return; }
    if (turn.pointer!==e.pointerId) return;
    dragTo(e.clientX,e.clientY,performance.now());
  });
  reader.addEventListener('pointerup',e=>{
    if (!turn || turn.pointer!==e.pointerId) return;
    const swipe=performance.now()-turn.lastMotion<115 ? turn.velocity : 0;
    const commit=!turn.moved || turn.p+P.clamp(swipe*.085,-.24,.24)>.5;
    settle(commit,!turn.moved);
    if (reader.hasPointerCapture(e.pointerId)) reader.releasePointerCapture(e.pointerId);
  });
  function interrupted(e) {
    if (turn && turn.pointer===e.pointerId) settle(turn.p>.5);
  }
  reader.addEventListener('pointercancel',interrupted);
  reader.addEventListener('lostpointercapture',interrupted);
  window.addEventListener('blur',()=>{ if (turn && turn.pointer!==null) settle(turn.p>.5); });
  window.addEventListener('keydown',e=>{
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    reader.classList.add('keyboard');
    if (zoom.key(e.key)) {e.preventDefault(); return;}
    if (zoom.gesturing) return;
    if (e.key.toLowerCase()==='m' && !e.repeat) {
      audio.init(); const muted=audio.toggle(); status.textContent=muted?'Paper sound muted.':'Paper sound on.'; return;
    }
    let side=0;
    if (['ArrowRight','PageDown',' '].includes(e.key)) side=1;
    if (['ArrowLeft','PageUp'].includes(e.key)) side=-1;
    if (!side) return;
    e.preventDefault();
    if (turn || (side>0 && n===P.leaves) || (side<0 && n===0)) return;
    audio.init(); start(side,.92,.19,null,0,0); settle(true,true);
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();useFallback();});
  canvas.addEventListener('artworkerror',useFallback);
  if (location.protocol==='file:') useFallback();
  else try {
    renderer=window.ZineRenderer.create(canvas,invalidate); renderer.prepare(n);
  } catch { useFallback(); }
  describe();
  new ResizeObserver(()=>zoom.resize()).observe(reader);
  invalidate();
})();
