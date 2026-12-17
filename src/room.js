// Draw the low-poly room using the shared WebGL context while the full
// renderer is being downloaded. No extra canvas or offscreen render targets.
//
// The HTML runs this script directly after the canvas so the drawing buffer
// is sized and the shaders compile while the compact mesh and progressive
// base mip arrive. Frame 1 draws synchronously from the base mip, and the
// full 1536x508 lightmap atlas upgrades the same texture as soon as its
// off-thread ImageBitmap decode finishes.
const canvas = document.querySelector('#scene-canvas');
const touch = matchMedia('(pointer: coarse)').matches
  || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 1024);
const pixelBudget = touch ? 720_000 : 1_500_000;
function sizeCanvas() {
  const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(pixelBudget / Math.max(1, innerWidth * innerHeight)));
  const w = Math.max(1, Math.floor(innerWidth * scale));
  const h = Math.max(1, Math.floor(innerHeight * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h];
}
const canDraw = canvas.inert && !canvas.hasAttribute('data-engine');
if (canDraw) sizeCanvas();
// Three keeps this context, including its antialias setting.
const gl = canDraw && canvas.getContext('webgl2', { antialias: false });

const decode = encoded => Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
  : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));

let active = !!gl;
let program, vao, vertices, indices, texture, frame, start;
let indexCount = 0;
let mode = 1;
let atlasW = 1536;
let atlasH = 432;
let last = -Infinity;
let uViewport, uTime, uMode, uAtlasSize;

if (gl) {
  canvas.addEventListener('cabin:release-room', () => {
    active = false;
    cancelAnimationFrame(frame);
    if (!gl.isContextLost()) {
      if (texture) draw(performance.now());
      if (texture) gl.deleteTexture(texture);
      if (vao) gl.deleteVertexArray(vao);
      if (vertices) gl.deleteBuffer(vertices);
      if (indices) gl.deleteBuffer(indices);
      gl.useProgram(null);
      gl.deleteProgram(program);
    }
  }, { once: true });

  // Compile without blocking while the compact mesh and mip download.
  // Vertices are in overview-camera space in 2 mm units, plus a lightmap tile.
  program = gl.createProgram();
  const shader = (type, source) => {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  };
  shader(gl.VERTEX_SHADER, `#version 300 es
layout(location=0)in vec3 position;
layout(location=1)in vec3 tile;
uniform vec2 viewport;
uniform float t;
uniform float mode;
out vec2 uv;
void main(){
float z=position.z;
vec2 xy=position.xy*2.414214;
uv=mode>0.?vec2(768.,216.)*z+216.*xy:tile.xy*z+tile.z*xy;
xy.y+=sin(t*.45)*6.;
gl_Position=vec4(xy.x*viewport.y/viewport.x,xy.y,z-100.,z);
}`);
  shader(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform vec2 viewport;
uniform vec2 atlasSize;
uniform float t;
in vec2 uv;
out vec4 color;
float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float noise(vec2 p){vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
void main(){
vec2 p=(gl_FragCoord.xy-.5*viewport)/viewport.y,e=gl_FragCoord.xy/viewport-.5;
vec3 rgb=texture(atlas,uv*gl_FragCoord.w/atlasSize).rgb;
if(gl_FragCoord.w<1./4650.){vec2 fl=(p+vec2(.004,.068)*t)*27.,ct=vec2(hash(floor(fl)),hash(floor(fl)+17.))*.8+.1;rgb+=.16*(1.-smoothstep(0.,.1,distance(fract(fl),ct)));}
vec2 f=(p-vec2(-.245,-.09))*vec2(20.,10.);
rgb+=vec3(.4,.32,.23)*exp(-.65*length(f*vec2(.78,1.2)))*(.98+.05*sin(t*9.));
if(gl_FragCoord.w<1./3700.&&abs(f.x)<1.1&&abs(f.y)<.62){vec2 q=f*vec2(6.,2.8)-vec2(0.,t*4.);float w=noise(q)*.8+noise(2.1*q)*.4+noise(5.*q)*.2,wd=.49-f.y*.64,ht=(.35+w*.85-abs(f.x)/wd-f.y*.71)*smoothstep(-.55,-.4,f.y);rgb+=vec3(.77,.7,.56)*smoothstep(.01,.78,ht)*(1.-smoothstep(.31,.6,f.y));}
color=vec4(rgb*(1.-dot(e,e)*.38),1.);
}`);
  gl.linkProgram(program);
}

function uploadMesh(bytes) {
  const [groups, vCount, count] = new Uint16Array(bytes.buffer, bytes.byteOffset, 3);
  indexCount = count;
  const meta = new Int16Array(bytes.buffer, bytes.byteOffset + 6, groups * 4);
  let p = 6 + groups * 8;
  const next = () => {
    let u = 0, s = 0, b;
    do {
      b = bytes[p++];
      u |= (b & 127) << s;
      s += 7;
    } while (b & 128);
    return (u >>> 1) ^ -(u & 1);
  };
  const vertexData = new Int16Array(vCount * 6);
  for (let c = 0; c < 3; c++) {
    for (let i = 0, v = 0; i < vCount; i++) vertexData[i * 6 + c] = v += next();
  }
  for (let g = 0, i = 0; g < groups; g++) {
    const tx = meta[g * 4], ty = meta[g * 4 + 1], ts = meta[g * 4 + 2], n = meta[g * 4 + 3];
    for (let k = 0; k < n; k++, i++) {
      vertexData[i * 6 + 3] = tx;
      vertexData[i * 6 + 4] = ty;
      vertexData[i * 6 + 5] = ts;
    }
  }
  const indexData = new Uint16Array(count);
  for (let i = 0, hi = 0; i < count; i++) {
    const v = hi + next();
    indexData[i] = v;
    if (v > hi) hi = v;
  }
  vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.SHORT, false, 12, 6);
  indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indexData, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
}

// Decode the compact YCbCr 4:2:0 base mip synchronously into RGBA (~0.15 ms).
function decodeMip(bytes) {
  const mw = bytes[0] | (bytes[1] << 8);
  const mh = bytes[2] | (bytes[3] << 8);
  const qY = bytes[4], qC = bytes[5];
  const cw = mw >> 1, ch = mh >> 1, yLen = mw * mh, cLen = cw * ch;
  const hY = qY ? 1 << (qY - 1) : 0;
  const hC = qC ? 1 << (qC - 1) : 0;
  const Y = new Uint8Array(yLen);
  const Cb = new Int16Array(cLen);
  const Cr = new Int16Array(cLen);
  for (let y = 0, p = 6; y < mh; y++) {
    for (let x = 0, v = 0; x < mw; x++, p++) {
      v = (v + bytes[p]) & 255;
      const val = (v << qY) + hY;
      Y[y * mw + x] = val > 255 ? 255 : val;
    }
  }
  for (let y = 0, p = 6 + yLen; y < ch; y++) {
    for (let x = 0, v = 0; x < cw; x++, p++) {
      v = (v + bytes[p]) & 255;
      Cb[y * cw + x] = Math.min(255, (v << qC) + hC) - 128;
    }
  }
  for (let y = 0, p = 6 + yLen + cLen; y < ch; y++) {
    for (let x = 0, v = 0; x < cw; x++, p++) {
      v = (v + bytes[p]) & 255;
      Cr[y * cw + x] = Math.min(255, (v << qC) + hC) - 128;
    }
  }
  const rgba = new Uint8Array(yLen * 4);
  for (let y = 0; y < mh; y++) {
    const cy = (y >> 1) * cw;
    const row = y * mw;
    for (let x = 0; x < mw; x++) {
      const yv = Y[row + x];
      const ci = cy + (x >> 1);
      const cb = Cb[ci], cr = Cr[ci];
      const o = (row + x) * 4;
      const r = yv + 1.402 * cr;
      const g = yv - 0.34414 * cb - 0.71414 * cr;
      const b = yv + 1.772 * cb;
      rgba[o] = r < 0 ? 0 : r > 255 ? 255 : r;
      rgba[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      rgba[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      rgba[o + 3] = 255;
    }
  }
  return { mw, mh, rgba };
}

function draw(now) {
  const [w, h] = sizeCanvas();
  gl.viewport(0, 0, w, h);
  gl.useProgram(program);
  gl.bindVertexArray(vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(.04, .03, .03, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(uViewport, w, h);
  gl.uniform1f(uTime, (now - start) / 1000);
  gl.uniform1f(uMode, mode);
  gl.uniform2f(uAtlasSize, atlasW, atlasH);
  gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
  gl.bindVertexArray(null);
  last = now;
}

function tick(now) {
  if (!active || gl.isContextLost()) return;
  if (now - last >= 1000 / 24 - 0.5) draw(now);
  frame = requestAnimationFrame(tick);
}

self.cabinRoom = {
  first(meshEncoded, mipEncoded) {
    if (!active || gl.isContextLost()) return;
    try {
      uploadMesh(decode(meshEncoded));
      const { mw, mh, rgba } = decodeMip(decode(mipEncoded));
      texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      uViewport = gl.getUniformLocation(program, 'viewport');
      uTime = gl.getUniformLocation(program, 't');
      uMode = gl.getUniformLocation(program, 'mode');
      uAtlasSize = gl.getUniformLocation(program, 'atlasSize');
      start = performance.now();
      tick(start);
      gl.flush();
    } catch (error) {
      console.warn('Initial room mesh unavailable', error);
    }
  },
  atlas(webpEncoded) {
    delete self.cabinRoom;
    if (!active || gl.isContextLost()) return;
    createImageBitmap(new Blob([decode(webpEncoded)], { type: 'image/webp' }), {
      premultiplyAlpha: 'none', colorSpaceConversion: 'none',
    }).then(image => {
      if (!active || gl.isContextLost() || !texture) {
        image.close();
        return;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      atlasW = image.width;
      atlasH = image.height;
      mode = 0;
      image.close();
      draw(performance.now());
    }).catch(error => console.warn('Initial room mesh unavailable', error));
  },
};
