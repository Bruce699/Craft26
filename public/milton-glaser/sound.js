'use strict';
window.ZineSound = (() => {
  let ctx, noise, rub, filter, master, muted=false;
  function init() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx=new Audio();
        master=ctx.createGain(); master.gain.value=muted?0:.55; master.connect(ctx.destination);
        const frames=Math.floor(ctx.sampleRate*1.7);
        noise=ctx.createBuffer(1,frames,ctx.sampleRate);
        const a=noise.getChannelData(0);
        let pink=0, grain=0;
        for (let i=0;i<frames;i++) {
          const w=Math.random()*2-1;
          pink=(pink+w*.14)/1.09;
          if (Math.random()<.0011) grain=.25+Math.random()*.75;
          grain*=.986;
          a[i]=(w*.19+pink*.81)*(grain+.24);
        }
        const loop=ctx.createBufferSource(); loop.buffer=noise; loop.loop=true;
        filter=ctx.createBiquadFilter(); filter.type='bandpass'; filter.frequency.value=2200; filter.Q.value=.65;
        rub=ctx.createGain(); rub.gain.value=0;
        loop.connect(filter); filter.connect(rub); rub.connect(master); loop.start();
      } catch { ctx=null; return; }
    }
    if (ctx.state==='suspended') ctx.resume().catch(()=>{});
  }
  function rubAt(speed) {
    if (!ctx) return;
    const now=ctx.currentTime, level=Math.min(1,Math.abs(speed)*.30);
    rub.gain.cancelScheduledValues(now);
    rub.gain.setTargetAtTime(.15*level,now,level ? .018 : .035);
    if (level) rub.gain.setTargetAtTime(0,now+.055,.025);
    filter.frequency.setTargetAtTime(1100+level*3100,now,.04);
  }
  function flutter(weight=1,land=false) {
    if (!ctx) return;
    const t=ctx.currentTime, source=ctx.createBufferSource(), band=ctx.createBiquadFilter(), gain=ctx.createGain();
    const length=(land?.15:.20)+Math.random()*.07;
    source.buffer=noise;
    source.playbackRate.value=.76+Math.random()*.42;
    band.type='bandpass'; band.Q.value=land?.55:.85;
    band.frequency.setValueAtTime((land?1300:3800)+Math.random()*480,t);
    band.frequency.exponentialRampToValueAtTime(land?180:960,t+length);
    gain.gain.setValueAtTime(.001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(.002,(land?.44:.60)*weight),t+.009);
    gain.gain.exponentialRampToValueAtTime(.001,t+length);
    source.connect(band); band.connect(gain); gain.connect(master);
    source.start(t,Math.random()*.6); source.stop(t+length+.02);
    source.onended=()=>{ source.disconnect(); band.disconnect(); gain.disconnect(); };
  }
  function toggle() {
    muted=!muted;
    if (master) master.gain.setTargetAtTime(muted?0:.55,ctx.currentTime,.012);
    return muted;
  }
  return {init,rubAt,flutter,toggle};
})();
