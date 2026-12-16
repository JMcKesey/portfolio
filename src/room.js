import meshUrl from './room.bin?url&inline';
import atlasUrl from './room.webp?inline';

// Draw the low-poly room using the shared WebGL context while the full
// renderer is being downloaded. No extra canvas or offscreen render targets.
const canvas = document.querySelector('#scene-canvas');
// Three keeps this context, including its antialias setting.
const gl = canvas.inert && !canvas.hasAttribute('data-engine')
  && canvas.getContext('webgl2', { antialias: false });
if (gl) {
  const atlas = new Image();
  atlas.src = atlasUrl;
  let active = true;
  let dispose;
  canvas.addEventListener('cabin:release-room', () => {
    active = false;
    dispose?.();
  }, { once: true });
  atlas.decode().then(() => {
    if (active && !gl.isContextLost()) dispose = renderRoom(gl, atlas);
  }).catch(error => console.warn('Initial room mesh unavailable', error));
}

function renderRoom(gl, atlas) {
  // Vertices are in overview-camera space in millimeters, plus a lightmap
  // tile origin and scale. Match the 45 degree camera on every viewport.
  const encoded = meshUrl.split(',')[1];
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const [vertexBytes, indexCount] = new Uint32Array(bytes.buffer, 0, 2);
  const program = gl.createProgram();
  function shader(type, source) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  }
  shader(gl.VERTEX_SHADER, `#version 300 es
    layout(location = 0) in vec3 position;
    layout(location = 1) in vec3 tile;
    uniform vec2 viewport;
    uniform float t;
    out vec2 uv;
    void main() {
      float z = position.z;
      vec2 xy = position.xy * 2.414214;
      uv = tile.xy * z + tile.z * xy;
      xy.y += sin(t * 0.45) * 12.0;
      gl_Position = vec4(xy.x * viewport.y / viewport.x, xy.y, z - 200.0, z);
    }`);
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform sampler2D atlas;
    uniform vec2 viewport;
    uniform float t;
    in vec2 uv;
    out vec4 color;
    float hash(vec2 p) {
      vec3 v = fract(vec3(p.xyx) * .1031);
      v += dot(v, v.yzx + 33.33);
      return fract((v.x + v.y) * v.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = smoothstep(0., 1., fract(p));
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                 mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
    }
    void main() {
      vec2 p = (gl_FragCoord.xy - .5 * viewport) / viewport.y;
      vec2 e = gl_FragCoord.xy / viewport - .5;
      vec3 rgb = texture(atlas, uv * gl_FragCoord.w / vec2(textureSize(atlas, 0))).rgb;
      // The snowy forest is the farthest surface, beyond the window frame.
      if (gl_FragCoord.w < 1. / 9300.) {
        vec2 flake = (p + vec2(.004, .068) * t) * 27.;
        vec2 center = vec2(hash(floor(flake)), hash(floor(flake)+17.)) * .8 + .1;
        rgb += .16 * (1. - smoothstep(.0, .1, distance(fract(flake), center)));
      }
      // Flickering hearth and bloom, gated by the depth of the firebox.
      vec2 f = (p - vec2(-.245, -.09)) * vec2(20., 10.);
      float glow = exp(-.65 * length(f * vec2(.78, 1.2)));
      rgb += vec3(.40, .32, .23) * glow * (.98 + .05 * sin(t*9.));
      if (gl_FragCoord.w < 1. / 7400. && abs(f.x) < 1.1 && abs(f.y) < .62) {
        vec2 q = f * vec2(6., 2.8) - vec2(0., t * 4.);
        float warp = noise(q) * .8 + noise(2.1*q)*.4 + noise(5.*q)*.2;
        float width = .49 - f.y * .64;
        float heat = (.35 + warp * .85 - abs(f.x)/width - f.y*.71) * smoothstep(-.55, -.4, f.y);
        rgb += vec3(.77,.70,.56) * smoothstep(.01,.78,heat) * (1.-smoothstep(.31,.6,f.y));
      }
      color = vec4(rgb * (1. - dot(e,e) * .38), 1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error(error);
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, bytes.subarray(8, 8 + vertexBytes), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.SHORT, false, 12, 6);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bytes.subarray(8 + vertexBytes), gl.STATIC_DRAW);
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  const viewport = gl.getUniformLocation(program, 'viewport');
  const time = gl.getUniformLocation(program, 't');
  let frame;
  const start = performance.now();
  let last = -Infinity;
  function draw(now) {
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1_500_000 / (innerWidth * innerHeight)));
    const w = Math.floor(innerWidth * scale), h = Math.floor(innerHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(.04, .03, .03, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(viewport, w, h);
    gl.uniform1f(time, (now - start) / 1000);
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    last = now;
  }
  function tick(now) {
    if (gl.isContextLost()) return;
    if (now - last >= 1000 / 24 - 0.5) draw(now);
    frame = requestAnimationFrame(tick);
  }
  tick(start);
  return () => {
    cancelAnimationFrame(frame);
    if (!gl.isContextLost()) draw(performance.now());
    gl.deleteTexture(texture);
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(vertices);
    gl.deleteBuffer(indices);
    gl.useProgram(null);
    gl.deleteProgram(program);
  };
}
