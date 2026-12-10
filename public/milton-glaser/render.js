'use strict';
window.ZineRenderer = (() => {
  const P = window.ZinePaper;
  const COLS = 60, ROWS = 40, SHADOW = 512;
  const lightOffset = 'vec2(.23,-.13)';
  const vertex = `
    attribute vec3 aPosition, aNormal;
    attribute vec2 aUV;
    varying vec3 vWorld, vNormal;
    varying vec2 vUV;
    uniform vec3 uCamera;
    uniform vec2 uScreenOffset;
    uniform float uLightView;
    void main() {
      vWorld = aPosition; vNormal = aNormal; vUV = aUV;
      if (uLightView > .5) {
        gl_Position = vec4((aPosition.xy + ${lightOffset} * aPosition.z) * .62, -aPosition.z * .65, 1.);
      } else {
        float depth = aPosition.z * .99756 - aPosition.y * .06976;
        float w = 1. - depth / 6.5;
        gl_Position = vec4((aPosition.x - uCamera.x) * uCamera.y,
          (aPosition.y * .99756 + aPosition.z * .06976) * uCamera.z, -depth * .50, w);
        gl_Position.xy += uScreenOffset * w;
      }
    }`;
  const caster = `
    precision highp float;
    varying vec3 vWorld;
    void main() { gl_FragColor = vec4(vWorld.z / 1.5,1.,0.,1.); }`;
  const fragment = `
    precision highp float;
    varying vec3 vWorld, vNormal;
    varying vec2 vUV;
    uniform sampler2D uFront, uBack, uShadow;
    uniform float uKind, uMoving, uGutter, uCasting;
    uniform vec2 uExtent;
    // R stores caster height multiplied by coverage; G stores coverage.
    // Mip filtering both channels keeps slanting, fine edges continuous.
    float castShadow() {
      if (uCasting < .5 || uMoving > .5) return 0.;
      vec2 uv = (vWorld.xy + ${lightOffset} * vWorld.z) * .31 + .5;
      vec2 probe = texture2D(uShadow, uv, 5.0).rg;
      float height = mix(.72, 1.5*probe.r/max(.001,probe.g), smoothstep(.01,.15,probe.g));
      float gap = max(0., height - vWorld.z);
      float radius = .003 + .064 * smoothstep(0.,.88,gap);
      float sum = 0., weights = 0.;
      for (int i=0; i<20; ++i) {
        float t = (float(i)+.5) / 20.;
        float angle = float(i)*2.399963;
        vec2 sampleUV = uv + vec2(cos(angle),sin(angle))*sqrt(t)*radius;
        vec2 caster = texture2D(uShadow, sampleUV, 2.8).rg;
        float separation = 1.5*caster.r/max(.001,caster.g) - vWorld.z;
        float weight = exp(-2.8*t);
        // Paper close to the stack makes a darker and tighter shadow;
        // a raised free edge softens into the surrounding daylight.
        float opacity = smoothstep(.0006,.015,separation)/(1.+2.5*max(0.,separation));
        sum += weight * caster.g * opacity;
        weights += weight;
      }
      return sum / weights;
    }
    float rectangleDistance(vec2 p, vec2 halfSize) {
      vec2 d = abs(p) - halfSize;
      return length(max(d,0.)) + min(max(d.x,d.y),0.);
    }
    void main() {
      if (uKind < .5) {
        if (abs(vWorld.x)>1.6 || abs(vWorld.y)>1.25) { gl_FragColor=vec4(1.); return; }
        vec2 ctr = vec2((uExtent.x+uExtent.y)*.5+.007,-.008);
        vec2 size = vec2((uExtent.y-uExtent.x)*.5,.6667);
        float d = max(0.,rectangleDistance(vWorld.xy-ctr,size));
        float contact = .074*exp(-d*d/.00017) + .060*exp(-d*d/.00148);
        float light = 1. - contact - .105*exp(-d*12.)*castShadow();
        gl_FragColor = vec4(vec3(light),1.);
      } else if (uKind > 1.5) {
        float stripe = .5 + .5*cos(vWorld.z*1650.);
        float edge = .84 + .10*stripe;
        gl_FragColor = vec4(edge,edge*.993,edge*.976,1.);
      } else {
        vec3 n = normalize(vNormal);
        if (!gl_FrontFacing) n = -n;
        vec3 color = gl_FrontFacing ? texture2D(uFront,vUV).rgb : texture2D(uBack,vec2(1.-vUV.x,vUV.y)).rgb;
        float sun = dot(n,normalize(vec3(-${lightOffset},1.)));
        float light = clamp(.85 + .179*sun,.61,1.005);
        float valley = .075*exp(-abs(vWorld.x)*46.) + .022*exp(-abs(vWorld.x)*14.);
        float shade = (uMoving < .5 ? castShadow()*.25 : 0.) + valley*uGutter*exp(-vWorld.z*4.);
        gl_FragColor = vec4(color * (light-shade),1.);
      }
    }`;

  function create(canvas, redraw) {
    const options = {alpha:false, antialias:true, depth:true, powerPreference:'low-power'};
    const gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
    if (!gl) throw new Error('3D graphics unavailable');
    const modern = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    function makeShader(type, source) {
      if (modern) {
        source = '#version 300 es\n' + source.replaceAll('attribute','in')
          .replaceAll('varying', type === gl.VERTEX_SHADER ? 'out' : 'in')
          .replaceAll('texture2D','texture').replace('precision highp float;', 'precision highp float;\nout vec4 fragColor;')
          .replaceAll('gl_FragColor','fragColor');
      }
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    function program(frag) {
      const id = gl.createProgram();
      const vs = makeShader(gl.VERTEX_SHADER,vertex), fs = makeShader(gl.FRAGMENT_SHADER,frag);
      gl.attachShader(id,vs); gl.attachShader(id,fs);
      for (const [n,name] of ['aPosition','aNormal','aUV'].entries()) gl.bindAttribLocation(id,n,name);
      gl.linkProgram(id);
      if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id));
      gl.deleteShader(vs); gl.deleteShader(fs);
      const uniforms = {};
      for (const name of ['uCamera','uScreenOffset','uLightView','uFront','uBack','uShadow','uKind','uMoving','uGutter','uExtent','uCasting']) {
        uniforms[name] = gl.getUniformLocation(id,name);
      }
      return {id, ...uniforms};
    }
    const lightPass = program(caster), artPass = program(fragment);
    const buffer = gl.createBuffer(), index = gl.createBuffer();
    const shadowTex = gl.createTexture(), depth = gl.createRenderbuffer(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,shadowTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SHADOW,SHADOW,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    function sampling(filter) {
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    }
    sampling(gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,SHADOW,SHADOW);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,shadowTex,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Shadow buffer unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    const ivory = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,ivory);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([249,248,244,255]));
    sampling(gl.LINEAR);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const textures = new Map();
    let wanted = new Set(), canShow = false;
    function prepare(n) {
      const desired = new Set();
      for (let page = Math.max(1,2*n-3); page <= Math.min(P.pageCount,2*n+4); page++) desired.add(page);
      wanted = desired;
      for (const [page,entry] of textures) if (!desired.has(page)) {
        if (entry.tex) gl.deleteTexture(entry.tex);
        textures.delete(page);
      }
      for (const page of desired) {
        if (textures.has(page)) continue;
        const img = new Image(), entry = {tex:null};
        textures.set(page,entry);
        img.onload = () => {
          if (!wanted.has(page) || textures.get(page) !== entry) return;
          let tex;
          try {
            tex = gl.createTexture();
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
            const mip = modern || ((img.width & (img.width-1)) === 0 && (img.height & (img.height-1)) === 0);
            sampling(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
            if (mip) gl.generateMipmap(gl.TEXTURE_2D);
            if (aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
            entry.tex = tex; canShow = true; redraw();
          } catch (e) {
            if (tex) gl.deleteTexture(tex);
            canvas.dispatchEvent(new Event('artworkerror'));
          }
        };
        img.onerror = () => canvas.dispatchEvent(new Event('artworkerror'));
        img.src = P.pagePath(page);
      }
    }
    function gridIndex(cols, rows, side) {
      const result = new Uint16Array(cols*rows*6);
      let i = 0;
      for (let y=0; y<rows; y++) for (let x=0;x<cols;x++) {
        const a = y*(cols+1)+x, b=a+1, c=a+cols+1, d=c+1;
        result.set(side>0 ? [a,b,c,b,d,c] : [a,c,b,b,c,d],i); i+=6;
      }
      return result;
    }
    const grids = {1:gridIndex(COLS,ROWS,1), '-1':gridIndex(COLS,ROWS,-1)};
    function pageMesh(side,count,front,back,turn,n) {
      const data = new Float32Array((COLS+1)*(ROWS+1)*8);
      const pose = turn && P.bendPose(turn,n);
      for (let j=0;j<=ROWS;j++) {
        const v=j/ROWS;
        for (let i=0;i<=COLS;i++) {
          const s=i/COLS, k=(j*(COLS+1)+i)*8;
          data.set(pose ? P.sheetPoint(s,v,pose) : P.restPoint(side,count,s,v),k);
          data[k+6] = side>0 ? s : 1-s; data[k+7]=v;
        }
      }
      for (let j=0;j<=ROWS;j++) for (let i=0;i<=COLS;i++) {
        const k=(j*(COLS+1)+i)*8, a=k-(i>0?8:0), b=k+(i<COLS?8:0);
        const c=k-(j>0?(COLS+1)*8:0), d=k+(j<ROWS?(COLS+1)*8:0);
        const ux=data[b]-data[a], uy=data[b+1]-data[a+1], uz=data[b+2]-data[a+2];
        const vx=data[d]-data[c], vy=data[d+1]-data[c+1], vz=data[d+2]-data[c+2];
        data[k+3]=(uy*vz-uz*vy)*side; data[k+4]=(uz*vx-ux*vz)*side; data[k+5]=(ux*vy-uy*vx)*side;
      }
      return {data,indices:grids[side],front,back,kind:1,moving:turn?1:0};
    }
    function edgeMesh(side,count) {
      const data=[], ids=[];
      const wide=1+count*.00073;
      // Build each exposed stack edge from the very same surface samples
      // as its printed face, including its slight rise at the fore-edge.
      function edge(segments, coords) {
        const start=data.length/8;
        for (let i=0;i<=segments;i++) {
          const [s,v]=coords(i/segments);
          const [x,y,z]=P.restPoint(side,count,s,v);
          data.push(x*wide,y*1.005,0,0,0,1,0,0, x,y,z,0,0,1,0,0);
          if(i) {
            const top=start+i*2;
            ids.push(top-2,top,top-1,top,top+1,top-1);
          }
        }
      }
      edge(COLS, t=>[t,0]);
      edge(ROWS, t=>[1,t]);
      edge(COLS, t=>[1-t,1]);
      return {data:new Float32Array(data),indices:new Uint16Array(ids),kind:2};
    }
    const plane = {kind:0, data:new Float32Array([-40,-40,-.002,0,0,1,0,0, 40,-40,-.002,0,0,1,1,0,
      -40,40,-.002,0,0,1,0,1, 40,40,-.002,0,0,1,1,1]),indices:new Uint16Array([0,1,2,1,3,2])};
    const rest = new Map();
    function resting(side,count,page) {
      const key = side+'/'+count+'/'+page;
      if (!rest.has(key)) rest.set(key,[edgeMesh(side,count),pageMesh(side,count,page,page,null,0)]);
      return rest.get(key);
    }
    function paint(mesh,prog) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STREAM_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);
      if (prog===artPass) {
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);
        gl.uniform1f(prog.uKind,mesh.kind); gl.uniform1f(prog.uMoving,mesh.moving || 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,textures.get(mesh.front)?.tex || ivory);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,textures.get(mesh.back)?.tex || ivory);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
    }
    function draw(n,turn,cam) {
      const {left,right,opened} = P.config(n,turn), meshes=[];
      if (left) meshes.push(...resting(-1,left,P.stackPage(-1,left)));
      if (right) meshes.push(...resting(1,right,P.stackPage(1,right)));
      const front = turn ? (turn.side>0 ? n*2+1 : n*2) : 0;
      const leaf = turn && pageMesh(turn.side,0,front,front+turn.side,turn,n);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      if (leaf) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,null);
        gl.viewport(0,0,SHADOW,SHADOW); gl.clearColor(0,0,0,1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(lightPass.id); gl.uniform1f(lightPass.uLightView,1);
        paint(leaf,lightPass);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.bindTexture(gl.TEXTURE_2D,shadowTex);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      const dpr=Math.min(window.devicePixelRatio || 1,2.25);
      const w=Math.max(1,Math.round(cam.width*dpr)), h=Math.max(1,Math.round(cam.height*dpr));
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,w,h);
      gl.clearColor(1,1,1,1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(artPass.id); gl.uniform1f(artPass.uLightView,0);
      gl.uniform3f(artPass.uCamera,cam.center,cam.scale*2/cam.width,cam.scale*2/cam.height);
      gl.uniform2f(artPass.uScreenOffset,2*(cam.offsetX ?? 0)/cam.width,-2*(cam.offsetY ?? 0)/cam.height);
      gl.uniform1i(artPass.uFront,0); gl.uniform1i(artPass.uBack,1); gl.uniform1i(artPass.uShadow,2);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,shadowTex);
      gl.uniform1f(artPass.uCasting,leaf?1:0);
      gl.uniform1f(artPass.uGutter,P.clamp(Math.min(opened,P.leaves-opened)*2));
      gl.uniform2f(artPass.uExtent,left?-1:0,right?1:0);
      paint(plane,artPass);
      for(const m of meshes) paint(m,artPass);
      if (leaf) {
        // The active leaf is topologically above both stacks. Keep its own
        // depth buffer so its curled front and back still occlude each other.
        gl.clear(gl.DEPTH_BUFFER_BIT);
        paint(leaf,artPass);
      }
      return canShow && (n!==0 || !!textures.get(1)?.tex);
    }
    return {prepare,draw};
  }
  return {create};
})();
