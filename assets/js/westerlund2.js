window.W2Palette={tint:[1,1,1],amount:2};
window.W2Motion={strength:2.05,speed:3.8,parallax:1.8};
(() => {
  'use strict';
  const host = document.querySelector('.space-bg');
  if (!host) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'nebula-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false,
    preserveDrawingBuffer: false, powerPreference: 'low-power'
  });
  if (!gl) { canvas.remove(); return; }

  const vertex = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;
  const fragment = `precision highp float;
uniform vec2 resolution;uniform float time;uniform sampler2D noiseTexture;uniform sampler2D spaceTexture;uniform float imageAspect;uniform float motion;uniform float parallax;uniform float detail;uniform vec3 highlightTint;uniform float recolor;
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 v=texture2D(noiseTexture,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.).rg;return mix(v.x,v.y,f.z);}
float fbm(vec3 p){if(detail<.5)return .68*noise(p)+.32*noise(p*2.03+7.);return .58*noise(p)+.28*noise(p*2.03+7.)+.14*noise(p*4.11+19.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 vortex(vec2 p,vec2 c,float t,float phase,float direction){vec2 d=(p-c)*vec2(imageAspect,1.);float e=exp(-dot(d,d)*12.);d=rot(direction*.045*motion*e*sin(t*.29+phase))*d;return c+d/vec2(imageAspect,1.);}
vec2 flow(vec2 uv,float t,float layer){vec2 q=uv;q=vortex(q,vec2(.24,.34),t,layer,1.);q=vortex(q,vec2(.75,.72),t,layer+2.1,-1.);q=vortex(q,vec2(.56,.19),t,layer+4.7,-1.);vec2 p=q*vec2(imageAspect,1.);vec2 n=vec2(fbm(vec3(p*5.+layer,t*.22)),fbm(vec3(p*5.4+11.+layer,-t*.19)))-.5;vec2 fine=vec2(noise(vec3(p*17.,t*.33)),noise(vec3(p*19.+9.,-t*.27)))-.5;return q+(n*.017+fine*.0026)*motion/vec2(imageAspect,1.);}
vec3 source(vec2 uv){return texture2D(spaceTexture,clamp(uv,.003,.997)).rgb;}
vec3 starLight(vec2 uv){vec2 px=vec2(1./2200.,imageAspect/2200.)*2.7;vec3 center=source(uv);vec3 blur=(source(uv+vec2(px.x,0))+source(uv-vec2(px.x,0))+source(uv+vec2(0,px.y))+source(uv-vec2(0,px.y)))*.25;vec3 bright=max(center-blur*1.18,0.);return bright*smoothstep(.035,.18,max(bright.r,max(bright.g,bright.b)));}
vec3 gas(vec2 uv){return max(source(uv)-starLight(uv),0.);}

float starHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 extraStars(vec2 uv,float t,float grid,float layer){
 vec2 p=uv*vec2(imageAspect,1.);
 p+=vec2(sin(t*.27+layer*2.),cos(t*.21+layer*3.))*.0035*parallax*(.5+layer*.35);
 p*=grid;vec2 cell=floor(p);vec2 local=fract(p);
 float seed=starHash(cell+layer*37.);
 vec2 center=.2+.6*vec2(starHash(cell+17.+layer),starHash(cell+71.+layer));
 float d=length(local-center);
 float pixel=grid*min(1.,imageAspect/(resolution.x/resolution.y))*.955/resolution.y;
 float radius=mix(.013,.034,seed);
 float core=1.-smoothstep(max(0.,radius-pixel*.65),radius+pixel*.8,d);
 float halo=exp(-d*d/((radius*3.5)*(radius*3.5)))*.12;
 float visible=step(.48,seed);
 float shimmer=.78+.22*sin(t*(.65+seed)+seed*91.);
 vec3 tint=mix(vec3(.56,.73,1.),vec3(1.,.89,.78),starHash(cell+95.));
 return tint*(core+halo)*visible*shimmer*(.32+layer*.16);
}

void main(){vec2 screen=gl_FragCoord.xy/resolution;float aspect=resolution.x/resolution.y;vec2 fit=vec2(min(1.,aspect/imageAspect),min(1.,imageAspect/aspect));vec2 uv=.5+(screen-.5)*fit*.955;float t=time*.25;float st=t*(3.1/3.8);
// Each depth plane has its own local flow, scale, direction and phase.
vec2 farShift=vec2(sin(t*.17),cos(t*.23))*.0018*parallax;
vec2 nearShift=vec2(sin(t*.31+2.),cos(t*.19+1.))*.0045*parallax;
vec2 a=flow(uv+farShift,t,0.);vec2 b=flow(uv+nearShift,-t*.71,6.8);
float density=fbm(vec3(uv*8.,t*.11));float veil=.10+.13*smoothstep(.35,.68,density);
vec3 clouds=mix(gas(a),gas(b),veil);
// Isolate the original photograph's point-source highlights into separate depths.
vec2 starUV=uv+vec2(sin(st*.16+uv.y*4.),cos(st*.21+uv.x*5.))*.0008*parallax;
vec2 nearUV=uv+vec2(sin(st*.23+uv.y*6.+1.),cos(st*.18+uv.x*4.+2.))*.0022*parallax;
vec3 stars=starLight(starUV)*.70+starLight(nearUV)*.30;
float glimmer=1.+.07*sin(st*.42+uv.x*21.+uv.y*17.);
// Regrade the complete gas volume, preserving photographic intensity and dust structure.
vec3 starTint=vec3(1.);
if(recolor>.5){
 float hi=max(clouds.r,max(clouds.g,clouds.b));
 float warm=clamp(.5+(clouds.r-clouds.b)/max(hi,.04)*.7,0.,1.);
 vec3 cool;vec3 hot;vec3 rim;
 if(recolor<1.5){cool=vec3(.18,.29,.78);hot=vec3(.12,.60,.65);rim=vec3(.57,.77,.92);starTint=vec3(.69,.83,1.);}
 else if(recolor<2.5){cool=vec3(.36,.22,.66);hot=vec3(.70,.28,.43);rim=vec3(.86,.62,.77);starTint=vec3(.88,.77,1.);}
 else {cool=vec3(.13,.47,.53);hot=vec3(.74,.40,.17);rim=vec3(.88,.72,.50);starTint=vec3(.98,.88,.72);}
 vec3 pigment=mix(cool,hot,smoothstep(.1,.9,warm));
 pigment=mix(pigment,rim,smoothstep(.55,1.,hi)*.38);
 clouds=pigment*pow(hi,.94)*1.12;
 float starEnergy=max(stars.r,max(stars.g,stars.b));
 stars=mix(stars,starTint*starEnergy,.78);
}
vec3 color=clouds*(.985+.025*density)+stars*glimmer;
color+=(extraStars(uv,st,65.,0.)+extraStars(uv,-st*.81,43.,1.)+extraStars(uv,st*.67,26.,2.))*mix(vec3(1.),starTint,.55);
gl_FragColor=vec4(color,1.);}`;

  let program, buffer, uniforms, raf=0, lost=false, elapsed=0, previous=0;
  let scale=1, average=16.7, samples=0, lastAdapt=0;
  let intensity=1,depth=1;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const spaceArt=document.getElementById('space-art');
  const compact=matchMedia('(max-width: 767px)');
  const paused=()=>document.body.classList.contains('pause-all-motion') || reduced.matches;
  function compile(type, source) {
    const shader=gl.createShader(type); gl.shaderSource(shader,source); gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      const message=gl.getShaderInfoLog(shader); gl.deleteShader(shader); throw new Error(message);
    }
    return shader;
  }
  function setup() {
    const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
    program=gl.createProgram(); gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,'position');
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    uniforms=Object.fromEntries(['resolution','time','detail','motion','parallax','highlightTint','recolor'].map(k=>[k,gl.getUniformLocation(program,k)]));
    const lattice=new Uint8Array(256*256),pixels=new Uint8Array(256*256*4);
    let seed=1117;
    for(let i=0;i<lattice.length;i++) { seed=(Math.imul(seed,1664525)+1013904223)>>>0;lattice[i]=seed>>>24; }
    for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
      const i=(y*256+x)*4;
      pixels[i]=lattice[y*256+x]; pixels[i+1]=lattice[((y+17)&255)*256+((x+37)&255)];pixels[i+3]=255;
    }
    const texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.uniform1i(gl.getUniformLocation(program,'noiseTexture'),0);
    const artwork=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,artwork);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,spaceArt);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(gl.getUniformLocation(program,'spaceTexture'),1);gl.uniform1f(gl.getUniformLocation(program,'imageAspect'),spaceArt.naturalWidth/spaceArt.naturalHeight);
    resize(); draw(); document.body.classList.add('nebula-webgl');
    canvas.dataset.renderer='webgl';
  }
  function resize() {
    if(lost) return;
    // Fixed CSS viewport height avoids reallocations as mobile browser chrome collapses.
    const width=host.clientWidth,height=host.clientHeight;
    const budget=compact.matches?240000:1500000;
    const ratio=Math.min(devicePixelRatio||1,1.25,Math.sqrt(budget/Math.max(1,width*height)))*scale;
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(canvas.width!==w || canvas.height!==h) { canvas.width=w;canvas.height=h; }
    gl.viewport(0,0,w,h);
    canvas.dataset.resolution=w+'×'+h;
  }
  function draw() {
    if(lost || !program) return;
    gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);
    gl.uniform1f(uniforms.time,elapsed);
    const preset=window.W2Motion||{strength:1,parallax:1};intensity+=(preset.strength-intensity)*.06;depth+=(preset.parallax-depth)*.06;gl.uniform1f(uniforms.motion,intensity);gl.uniform1f(uniforms.parallax,depth);
    gl.uniform1f(uniforms.detail,compact.matches||scale<0.8?0:1);
    const palette=window.W2Palette||{tint:[.24,.12,.68],amount:1};
    gl.uniform3fv(uniforms.highlightTint,palette.tint);gl.uniform1f(uniforms.recolor,palette.amount);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function frame(now) {
    raf=0;
    if(lost || document.hidden || paused()) { previous=0; return; }
    if(previous) {
      const delta=now-previous;
      elapsed+=Math.min(delta,100)/1000*(window.W2Motion?.speed||1);
      average=average*0.96+delta*0.04; samples++;
      if(samples>90 && now-lastAdapt>5000) {
        const next=average>23?Math.max(compact.matches?0.4:0.5,scale*0.85):average<18?Math.min(1,scale+0.05):scale;
        if(next!==scale) { scale=next;resize(); }
        lastAdapt=now;
        canvas.dataset.frameInterval=average.toFixed(1);
      }
    }
    previous=now; draw(); raf=requestAnimationFrame(frame);
  }
  function sync() {
    if(raf) cancelAnimationFrame(raf);
    raf=0;previous=0;
    if(!lost && !document.hidden && !paused()) raf=requestAnimationFrame(frame);
  }
  function fallback(error) {
    lost=true; sync(); document.body.classList.remove('nebula-webgl');
    canvas.dataset.renderer='fallback';
    console.warn('TAZZRUGS nebula: using still-image fallback.',error);
  }
  canvas.addEventListener('webglcontextlost',event=>{ event.preventDefault();fallback('context lost'); });
  canvas.addEventListener('webglcontextrestored',()=>{ lost=false;try { setup();sync(); } catch(error) { fallback(error); } });
  const observer=new MutationObserver(records=>{
    // Scroll classes must never reset the render clock or requestAnimationFrame.
    if(records.some(r=>(r.oldValue||'').split(/\s+/).includes('pause-all-motion')!==document.body.classList.contains('pause-all-motion'))) sync();
  });
  observer.observe(document.body,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  addEventListener('resize',()=>{resize();draw();},{passive:true});
  addEventListener('pagehide',()=>{if(raf)cancelAnimationFrame(raf);raf=0;previous=0;});
  addEventListener('pageshow',sync);
  function start(){try { setup();sync(); } catch(error) { fallback(error); }}
  if(spaceArt.complete && spaceArt.naturalWidth)start();else spaceArt.addEventListener('load',start,{once:true});
})();
