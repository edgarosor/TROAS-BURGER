/* Humo de carbón y brasas. Una sola capa para la portada y la carta. */
(() => {
  const canvas = document.getElementById('embers');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 760px), (pointer: coarse)');
  if (!canvas || !window.CSS?.supports('selector(:has(*))')) return;

  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power'
  });
  if (!gl) return; // The CSS background also works without GPU acceleration.

  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = position * .5 + .5;
      gl_Position = vec4(position, 0., 1.);
    }`;

  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform sampler2D grain;
    uniform float time;
    uniform float aspect;
    uniform vec3 touchPoint;
    uniform vec2 breeze;

    // Seamless, smoothly interpolated noise. The two channels curl the smoke independently.
    vec2 field(vec2 p) {
      vec2 f = fract(p);
      return texture2D(grain, (floor(p) + f*f*(3.-2.*f) + .5)/256.).ra;
    }
    float smoke(vec2 p) {
      mat2 turn = mat2(1.65, 1.24, -1.24, 1.65);
      float v = .54*field(p).r;
      p = turn*p + 9.7;
      v += .27*field(p).r;
      p = turn*p + 3.2;
      v += .135*field(p).r;
      #ifndef MOBILE
      v += .055*field(turn*p).r;
      #endif
      return v;
    }
    float sparks(vec2 p, float t, float count) {
      vec2 grid = vec2(p.x*count, p.y*7. - t);
      vec2 cell = floor(grid);
      vec2 seed = field(cell*3.1);
      vec2 delta = fract(grid) - (.18 + .64*seed);
      delta.x += .09*sin(t*1.9 + seed.y*39.);
      delta.y *= .83;
      float d = dot(delta,delta);
      float flicker = .65 + .35*sin(t*4. + seed.x*81.);
      return (1.05*exp(-d*480.) + .21*exp(-d*70.))*flicker*smoothstep(.57,.87,seed.x);
    }
    void main() {
      vec2 p = (uv - vec2(.5,0.))*vec2(aspect,1.);
      vec2 delta = (uv - touchPoint.xy)*vec2(aspect,1.);
      float current = touchPoint.z * exp(-dot(delta,delta)*20.);
      p -= current*(breeze + vec2(-delta.y,delta.x)*.68 + vec2(0.,.045));
      vec2 flow = vec2(p.x*3.7, p.y*2.7 - time*.29);
      vec2 wind = field(flow*.81 + vec2(time*.083,1.)) - .5;
      vec2 curl = field(flow*1.53 + 1.7*wind - vec2(0.,time*.084)) - .5;
      vec2 plume = flow + 1.8*wind + .74*curl;
      float density = smoke(plume);
      float strand = 1. - smoothstep(.015,.16,abs(density-.49));
      float side = smoothstep(.05,.46,abs(uv.x-.5));
      float veil = (.4 + .6*side) * (1.-.44*uv.y);
      vec3 col = vec3(.047,.023,.019);
      col += vec3(.105,.026,.008)*exp(-4.*length(vec2(p.x,(p.y-.71)*.81)));
      vec2 fine = field(plume*3.3 - vec2(0.,time*.18));
      float wisp = 1. - smoothstep(.014,.11,abs(density+.11*fine.x-.54));
      col += vec3(.29,.215,.175)*veil*(strand*.36 + density*.38 + wisp*.30 + .035);
      float heat = exp(-max(0.,p.y-.05)*(6.1 + wind.x*2.8));
      col += vec3(.61,.165,.029)*heat*(.39+.72*density+.27*strand);
      // Broken charcoal, edged with hot orange fissures.
      float coal = field(p*vec2(23.,31.) + wind*.57).r;
      float cracks = abs(coal + .18*(fine.y-.5) - .46);
      float bed = 1.-smoothstep(.032,.16,uv.y + .05*(coal-.5));
      col *= 1.-bed*.7*smoothstep(.03,.25,cracks);
      col += vec3(.98,.34,.045)*bed*exp(-cracks*22.)*(.25+.75*density);
      float hot = sparks(p + wind*.043, time*.64, 15.);
      #ifndef MOBILE
      hot += .66*sparks(p + vec2(.23,0.) + curl*.028,time*.88,23.);
      #endif
      col += vec3(1.,.52,.115) * hot * (1.-smoothstep(.07,.88,uv.y)) * (.62+current);
      col += vec3(.21,.068,.012)*current*(.6+strand);
      // Cap the luminance behind the navigation and the menu.
      gl_FragColor = vec4(min(col,vec3(.82,.43,.19)),1.);
    }`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  }
  let uniforms;
  function setup() {
    const program = gl.createProgram();
    const quality = mobile.matches ? '#define MOBILE\n' : '';
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, quality + fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const pos = gl.getAttribLocation(program, 'position');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const noise = new Uint8Array(256*256*2);
    for (let i=0; i<noise.length; i++) noise[i]=Math.random()*256;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE_ALPHA,256,256,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,noise);
    uniforms = {};
    for (const name of ['time','aspect','touchPoint','breeze']) uniforms[name]=gl.getUniformLocation(program,name);
  }

  let width, height, frame=0, last=0, time=0, lastInput=-Infinity;
  let x=.5, y=.5, aimX=.5, aimY=.5, strength=0;
  function resize() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if (!width || !height) return;
    const pixels=mobile.matches ? 145000 : 780000;
    const scale=Math.min(mobile.matches ? .63 : 1,Math.sqrt(pixels/(width*height)));
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  function draw(now) {
    frame=0;
    const interval=1000/(mobile.matches ? 30 : 60);
    if (!width || !height) return;
    if (!last || now-last>=interval-1) {
      const dt=last ? Math.min((now-last)/1000,.08) : 0;
      last=now;
      time+=dt;
      const follow=1-Math.exp(-dt*12);
      x+=(aimX-x)*follow;
      y+=(aimY-y)*follow;
      strength+=((now-lastInput<270 ? 1 : 0)-strength)*(1-Math.exp(-dt*6));
      gl.uniform1f(uniforms.time,time);
      gl.uniform1f(uniforms.aspect,width/height);
      gl.uniform3f(uniforms.touchPoint,x,y,strength);
      gl.uniform2f(uniforms.breeze,(aimX-x)*.35,(aimY-y)*.35);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if (!gl.isContextLost() && !document.body.classList.contains('grill-on')) document.body.classList.add('grill-on');
    }
    if (!reduced.matches) frame=requestAnimationFrame(draw);
  }
  function update() {
    cancelAnimationFrame(frame);
    last=0;
    if (document.hidden || gl.isContextLost() || document.querySelector('dialog[open],.pick:not([hidden])')) return;
    if (reduced.matches) {strength=0;lastInput=-Infinity;}
    frame=requestAnimationFrame(draw);
  }
  function stir(e) {
    if (e.isPrimary===false || reduced.matches || !width || !height) return;
    if (performance.now()-lastInput>1400) { x=e.clientX/width; y=1-e.clientY/height; }
    aimX=e.clientX/width;
    aimY=1-e.clientY/height;
    lastInput=performance.now();
  }
  function start() {
    try { setup(); resize(); update(); }
    catch (error) { console.warn('Fondo estático de Troas Burger',error); }
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    cancelAnimationFrame(frame);
    document.body.classList.remove('grill-on');
  });
  canvas.addEventListener('webglcontextrestored',start);
  for (const name of ['pointermove','pointerdown']) window.addEventListener(name,stir,{passive:true,capture:true});
  // Scrolling can cancel pointer events on touchscreens. Listen without blocking scrolling.
  window.addEventListener('touchmove',e=>{if(e.touches.length===1) stir(e.touches[0])},{passive:true,capture:true});
  const overlays=new MutationObserver(update);
  document.querySelectorAll('dialog,.pick').forEach(el=>overlays.observe(el,{attributes:true,attributeFilter:['open','hidden']}));
  window.addEventListener('resize',()=>{resize();update()});
  document.addEventListener('visibilitychange',update);
  reduced.addEventListener('change',update);
  start();
})();
