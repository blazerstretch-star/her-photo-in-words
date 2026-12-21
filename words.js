/*
 * Her photo, made of words.
 *
 * The picture is drawn only with words: tens of thousands of "Marlboro", "Fristi" and "Sargam",
 * picked at random, set at random sizes and heights, each one floating gently on its own.
 * From a distance the words are tiny, like fine grain, and add up to her photo. Zoom in,
 * far in, and they open up into big, crisp, readable words, each letter one solid colour
 * from the photo. It opens as a starry sky that turns into her.
 *
 *   const p = new WordsPortrait({ el, photo: 'photo.jpg', words: 'words-sdf.png' });
 *   p.replay()  p.zoomIn()  p.zoomOut()  p.destroy()
 *
 * words-sdf.png holds the three words, pre-drawn as distance fields (red) with their real ink (green) (Playfair Display
 * Black, narrowed to 70%, in the spirit of the Marlboro lettering), one word per 512 x 192 band.
 * One WebGL 2 draw call renders every word, so zooming stays smooth on a phone.
 */
(function () {
  'use strict';

  const PHOTO_W = 720;
  const PHOTO_H = 1280;
  // the word bands in words-sdf.png
  const CELL_W = 512;
  const CELL_H = 192;
  const LINE_PX = 140;                    // band pixels that make one line of text
  const ADVANCE = [440.2, 252.0, 355.9];  // each word's width in band pixels: Marlboro, Fristi, Sargam
  const NAMES = ['Marlboro', 'Fristi', 'Sargam'];
  // where each letter starts and ends inside its band (pixels), measured from the font; 9 slots a word
  const EDGES = [
    [35.9, 130.5, 181.8, 229, 258.2, 317.1, 373.5, 420.6, 476.1],
    [130, 189.6, 236.7, 269.1, 315.3, 349.6, 382, 382, 382],
    [78, 138.1, 190.1, 237.3, 293.1, 344.2, 434, 434, 434],
  ];
  const LETTERS = [8, 6, 6];
  // how much of its band each word's tile needs once the words are readable (the word and its edge),
  // so less is drawn; tiny words keep the whole band for the soft glow around them
  const TRIM = [[1.0, 0.833], [0.625, 0.833], [0.828, 0.833]];
  const MID_Y = 101.7;                    // the middle of the lowercase letters in a band
  const INK = 0.29;                       // share of the space around a word that its letters cover
  const PINCH_BOOST = 1.3;

  const VERT = `#version 300 es
in vec2 aCorner;
in vec4 aA;      // centre x, y (photo pixels), size, word
in vec4 aB;      // phase 1, phase 2, float speed, turn in the intro
in float aStar;
uniform vec2 uRes;
uniform vec4 uView;
uniform vec2 uPhotoPx;
uniform float uLine;
uniform vec2 uQuad;
uniform float uTime;
uniform float uFloat;
uniform float uReveal;
uniform float uSky;
uniform float uDevPx;    // device pixels per photo pixel at this zoom
uniform vec2 uTrim[3];
uniform float uPlain;    // the endless zoom: words appear in cloud order, straight in colour
uniform float uMorph;    // the endless zoom: big words become tiles of the next photo
out vec2 vTex;
out vec2 vUV;
out vec2 vHomePx;
flat out float vLayer;
flat out vec2 vHome;
flat out float vSize;
out float vVis;
out float vTint;

// a smooth cloudy pattern over the photo (0..1), for the endless zoom's dissolve
float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloudAt(vec2 uv) {
  return clamp((0.6 * vnoise(uv * vec2(3.0, 5.3)) + 0.4 * vnoise(uv * vec2(7.0, 12.4) + 3.7) - 0.2) / 0.6, 0.0, 1.0);
}

void main() {
  float s = aA.z * uLine;
  vHome = aA.xy;
  vSize = s;
  vec2 corner = aCorner * mix(vec2(1.0), uTrim[int(aA.w + 0.5)], step(15.0, uLine * uDevPx) * step(uMorph, 0.0));
  if (uMorph > 0.0) corner = aCorner * vec2(1.12, 1.4);
  vec2 q = corner * uQuad * s;
  vHomePx = aA.xy + q;
  // every word floats: a slow sway, bob and tilt. Neighbours drift almost together, like words
  // on water, so they never bump into each other (and barely move at all while they are tiny)
  float amp = uFloat * mix(0.25, 1.0, smoothstep(4.0, 16.0, uLine * uDevPx));
  vec2 c = aA.xy + amp * uLine * vec2(0.17 * sin(uTime * aB.z + aB.x), 0.2 * sin(uTime * aB.z * 0.83 + aB.y));
  float ang = amp * 0.05 * sin(uTime * aB.z * 0.6 + aB.x * 1.7);
  q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
  vec2 p = c + q;
  vUV = p / uPhotoPx;
  vec2 scr = uView.xy + vUV * uView.zw;
  gl_Position = vec4(scr.x / uRes.x * 2.0 - 1.0, 1.0 - scr.y / uRes.y * 2.0, 0.0, 1.0);
  vTex = corner + 0.5;
  vLayer = aA.w;
  // the intro: a few words twinkle white like stars, then each word lights up and takes her colour
  float turn = uPlain > 0.0 ? 0.85 * cloudAt(aA.xy / uPhotoPx) + 0.06 * aStar : aB.w;
  float k = (uReveal - turn) / (uPlain > 0.0 ? 0.08 : 0.12);
  float star = uSky * step(aStar, 0.035) * (0.45 + 0.55 * sin(uTime * (1.5 + 50.0 * aStar) + aB.x));
  vVis = max(clamp(k + 1.0, 0.0, 1.0), star);
  vTint = clamp(k, 0.0, 1.0);
}`;

  const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uWords;
uniform sampler2D uImg;
uniform vec2 uPhotoPx;
uniform vec2 uCellPx;
uniform float uLinePx;
uniform float uMidY;
uniform float uB[27];    // letter edges in each word band: 9 per word
uniform float uN[3];     // letters per word
uniform float uAdv[3];   // each word's width in its band
uniform float uInk;
uniform float uDevPx;
uniform vec4 uView;
// used only by the endless zoom (endless.js); left at 0 they change nothing
uniform float uMorph;      // how much each letter takes its colour from a second photo laid over the screen
uniform vec4 uMorphView;   // where that photo is on screen, in device pixels
uniform float uPlain;      // 1: words appear straight in their colour, without the white flash
uniform float uDissolve;   // how far the next photo's words have arrived; these letters leave where they have
uniform float uPass;       // 1: draw only the tiles, 2: only the letters (0: everything, as usual)
in vec2 vTex;
in vec2 vUV;
in vec2 vHomePx;
flat in float vLayer;
flat in vec2 vHome;
flat in float vSize;
in float vVis;
in float vTint;
out vec4 outColor;

const vec3 LUMA = vec3(0.299, 0.587, 0.114);

// a smooth cloudy pattern over the photo (0..1), for the endless zoom's dissolve
float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloudAt(vec2 uv) {
  return clamp((0.6 * vnoise(uv * vec2(3.0, 5.3)) + 0.4 * vnoise(uv * vec2(7.0, 12.4) + 3.7) - 0.2) / 0.6, 0.0, 1.0);
}

void main() {
  int w = int(vLayer + 0.5);
  vec2 band = vTex * uCellPx;
  float line = vSize * uDevPx;                       // how many screen pixels tall this word's line is
  float tiny = 1.0 - smoothstep(5.0, 14.0, line);    // too small to read: the words work as fine grain
  float far = 1.0 - smoothstep(8.0, 24.0, line);     // small: colour follows the photo pixel by pixel

  // which letter of the word this pixel belongs to
  int n = int(uN[w] + 0.5);
  int b0 = w * 9;
  int li = 0;
  for (int i = 1; i < 8; i++) {
    if (i < n && band.x > uB[b0 + i]) li = i;
  }
  float lc = 0.5 * (uB[b0 + li] + uB[b0 + li + 1]);
  // up close each letter is one solid colour: the photo where that letter sits (its home, so it keeps it while floating)
  vec2 home = vHome + vec2(lc - 0.5 * uCellPx.x, uMidY - 0.5 * uCellPx.y) / uLinePx * vSize;
  vec3 cLetter = textureLod(uImg, clamp(home / uPhotoPx, 0.0, 1.0), log2(max(1.0, 0.4 * vSize))).rgb;
  vec3 cPixel = texture(uImg, clamp(vHomePx / uPhotoPx, 0.0, 1.0)).rgb;
  vec3 photo = mix(cLetter, cPixel, far);
  // the endless zoom: the letter takes the colour of the next photo where it sits on screen,
  // and letters outside that photo fade away
  float gone = 0.0;
  if (uMorph > 0.0) {
    vec2 m = (uView.xy + home / uPhotoPx * uView.zw - uMorphView.xy) / uMorphView.zw;
    float lodM = log2(max(1.0, 0.4 * vSize * uDevPx * uPhotoPx.x / uMorphView.z));
    photo = mix(photo, textureLod(uImg, clamp(m, 0.0, 1.0), lodM).rgb, uMorph);
    gone = uMorph * (1.0 - step(0.0, m.x) * step(m.x, 1.0) * step(0.0, m.y) * step(m.y, 1.0));
    // pixel by pixel, they leave just as the new words there have arrived, so no hole opens and
    // nothing stacks up (a giant letter melts away along the same edge the new picture comes in)
    vec2 mPx = (uView.xy + vUV * uView.zw - uMorphView.xy) / uMorphView.zw;
    gone = max(gone, clamp((uDissolve - (0.85 * cloudAt(mPx) + 0.1)) / 0.08 + 1.0, 0.0, 1.0));
  }

  vec2 sg = texture(uWords, vec3(vTex, vLayer)).rg;
  float v = sg.r;
  float lum = dot(photo, LUMA);
  // tiny words are bolder where she is bright and thinner where she is dark, like halftone;
  // readable words all have the same, slightly heavy weight so thin strokes stay crisp
  float bold = smoothstep(0.03, 0.85, lum);
  float e = 0.5 - mix(0.03, mix(-0.06, 0.08, bold), tiny);
  float aa = max(fwidth(v) * 0.7, 0.003);
  float inkEdge = smoothstep(e - aa, e + aa, v);
  float kb = mix(0.9, 1.9, bold);
  float inkCover = min(1.0, sg.g * kb);
  float ink = mix(inkEdge, inkCover, tiny);

  // brightness: letters are lit up so that, with the dark between them, each spot matches the photo
  float maxc = max(max(photo.r, photo.g), max(photo.b, 0.02));
  float gain = min(1.8, 0.98 / maxc);
  vec3 lit = photo * gain;
  // while tiny, the space around the letters (inside the word's own line) glows faintly in the same
  // colour, only as much as the tone needs, so the photo stays clear and the grain stays words
  float fb = min(0.95, uInk * kb);
  float g = clamp((1.0 / gain - fb) / (1.0 - fb), 0.0, mix(0.55, 0.85, bold));
  vec2 d = abs(band - 0.5 * uCellPx) - vec2(0.5 * uAdv[w] + 0.21 * uLinePx, 0.54 * uLinePx);
  vec2 fw = max(fwidth(band), vec2(1e-3));
  float box = (1.0 - smoothstep(-fw.x, fw.x, d.x)) * (1.0 - smoothstep(-fw.y, fw.y, d.y));
  float tint = max(vTint, uPlain);
  float fill = g * box * tiny * tint;
  // the endless zoom: while big words turn into the next photo, each sits on a solid, softer tile
  // of its colours. Tiles overlap so the mosaic has no gaps; they are drawn first, all of them,
  // and the letters after, so no tile ever covers a letter
  vec2 dT = abs(band - 0.5 * uCellPx) - vec2(0.5 * uAdv[w] + 0.35 * uLinePx, 0.8 * uLinePx);
  float tile = uMorph * tint * (1.0 - smoothstep(-fw.x, fw.x, dT.x)) * (1.0 - smoothstep(-fw.y, fw.y, dT.y));
  // up close: dark letters are lifted so every word reads, and a thin dark edge keeps a word
  // floating over another one legible
  float near = smoothstep(12.0, 40.0, line);
  float l2 = dot(lit, LUMA);
  vec3 hue = clamp(mix(vec3(1.0), lit / max(l2, 0.02), 0.5), 0.0, 2.0);
  lit = max(lit, hue * 0.3 * near);
  float edge = smoothstep(e - 0.18, e - 0.05, v) * 0.9 * (1.0 - tiny);
  if (uPass > 1.5) tile = 0.0;
  if (uPass > 0.5 && uPass < 1.5) {
    ink = 0.0;
    fill = 0.0;
    edge = 0.0;
  }

  float a = ink + (1.0 - ink) * max(max(fill, edge), tile);
  float light = ink + (1.0 - ink) * max(fill, 0.5 * tile);
  float inside = step(0.0, vUV.x) * step(vUV.x, 1.0) * step(0.0, vUV.y) * step(vUV.y, 1.0) * (1.0 - gone);
  a *= vVis * inside;
  if (a < 0.003) discard;
  vec3 col = mix(vec3(1.0, 0.97, 0.92), lit, tint);
  outColor = vec4(col * light * vVis * inside, a);
}`;

  function smooth(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function vnoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  }

  class WordsPortrait {
    constructor(opts) {
      this.o = Object.assign({
        photo: 'photo.jpg',
        words: 'words-sdf.png',
        pick: NAMES,      // which of the words to use
        rows: 560,        // lines of words down the photo
        maxZoom: 64,
        intro: 4.5,
        seed: 7,
        onInteract: null,
      }, opts);
      this.el = opts.el;
      this.still = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.Z = 1;
      this.cx = 0.5;
      this.cy = 0.5;
      this.pointers = new Map();
      this.vel = { x: 0, y: 0 };

      this.gc = document.createElement('canvas');
      Object.assign(this.gc.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none' });
      this.gc.setAttribute('role', 'img');
      this.pick = this.o.pick.map((name) => NAMES.indexOf(name)).filter((i) => i >= 0);
      if (!this.pick.length) this.pick = [0, 1, 2];
      const said = this.pick.map((i) => NAMES[i]);
      const list = said.length > 1 ? said.slice(0, -1).join(', ') + ' and ' + said[said.length - 1] : said[0];
      this.gc.setAttribute('aria-label', 'Her photo, made entirely of the floating words ' + list + '.');
      this.el.append(this.gc);

      this.gl = this.gc.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!this.gl) {
        this.fallback();
        return;
      }
      this.gc.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.ready = false;
      });
      this.gc.addEventListener('webglcontextrestored', () => this.initGL());

      let left = 2;
      const loaded = () => {
        if (--left === 0) this.initGL();
      };
      this.photo = new Image();
      this.photo.onload = loaded;
      this.photo.src = this.o.photo;
      this.sdf = new Image();
      this.sdf.onload = loaded;
      this.sdf.src = this.o.words;

      this.ro = new ResizeObserver(() => this.layout());
      this.ro.observe(this.el);
      this.bind();
      const loop = (now) => {
        if (this.dead) return;
        this.raf = requestAnimationFrame(loop);
        this.tick(now);
      };
      this.raf = requestAnimationFrame(loop);
    }

    destroy() {
      this.dead = true;
      cancelAnimationFrame(this.raf);
      if (this.ro) this.ro.disconnect();
    }

    fallback() {
      const p = document.createElement('p');
      p.textContent = 'This needs a browser with WebGL 2.';
      Object.assign(p.style, { position: 'absolute', inset: '0', margin: 'auto', height: '2em', textAlign: 'center', color: '#ccc' });
      this.el.replaceChildren(p);
    }

    // ---------- the words: where each one sits ----------

    buildWords() {
      const rnd = mulberry32(this.o.seed);
      const rows = this.o.rows;
      const LH = PHOTO_H / rows;
      // a small copy of the photo: brighter parts light up first in the intro
      const sm = document.createElement('canvas');
      sm.width = 45;
      sm.height = 80;
      const sg = sm.getContext('2d', { willReadFrequently: true });
      sg.drawImage(this.photo, 0, 0, 45, 80);
      const px = sg.getImageData(0, 0, 45, 80).data;
      const lumAt = (x, y) => {
        const i = (Math.min(79, Math.max(0, Math.floor((y / PHOTO_H) * 80))) * 45 + Math.min(44, Math.max(0, Math.floor((x / PHOTO_W) * 45)))) * 4;
        return (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
      };
      const out = [];
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * LH;
        let x = -rnd() * 2.5 * LH;
        let prev = -1;
        while (x < PHOTO_W) {
          // a random word, rarely the same as the one before it
          const n = this.pick.length;
          let i = Math.floor(rnd() * n);
          if (this.pick[i] === prev && n > 2) i = (i + 1 + Math.floor(rnd() * (n - 1))) % n;
          else if (this.pick[i] === prev && n === 2 && rnd() < 0.65) i = 1 - i;
          const w = this.pick[i];
          prev = w;
          const s = 0.88 + 0.16 * rnd();
          const width = (ADVANCE[w] / LINE_PX) * LH * s;
          const cx = x + width / 2;
          const cy = y + (rnd() - 0.5) * 0.24 * LH;
          const ux = cx / PHOTO_W;
          const uy = cy / PHOTO_H;
          const cloud = 0.65 * vnoise(ux * 4, uy * 7) + 0.35 * vnoise(ux * 11 + 3.7, uy * 19 + 3.7);
          const turn = 0.5 * cloud + 0.3 * rnd() + 0.2 * (1 - lumAt(cx, cy));
          // the float: phase and speed vary slowly across the photo, plus a little of the word's own
          const fx = cx / (16 * LH);
          const fy = cy / (8 * LH);
          const ph1 = 9.0 * vnoise(fx, fy) + 0.7 * rnd();
          const ph2 = 9.0 * vnoise(fx + 17.3, fy + 5.1) + 0.7 * rnd();
          const speed = 0.55 + 0.12 * vnoise(cx / 300 + 2.2, cy / 300 + 7.9);
          out.push(cx, cy, s, w, ph1, ph2, speed, turn, rnd());
          x += width + LH * (0.3 + 0.25 * rnd());
        }
      }
      this.count = out.length / 9;
      this.LH = LH;
      return new Float32Array(out);
    }

    // ---------- WebGL setup ----------

    initGL() {
      if (!this.photo.naturalWidth || !this.sdf.naturalWidth || this.dead) return;
      const gl = this.gl;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      this.u = {};
      const nu = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < nu; i++) {
        const name = gl.getActiveUniform(prog, i).name;
        this.u[name] = gl.getUniformLocation(prog, name);
      }

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const corner = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corner);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
      const aCorner = gl.getAttribLocation(prog, 'aCorner');
      gl.enableVertexAttribArray(aCorner);
      gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

      const data = this.buildWords();
      const inst = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = 9 * 4;
      const attr = (name, size, offset) => {
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
        gl.vertexAttribDivisor(loc, 1);
      };
      attr('aA', 4, 0);
      attr('aB', 4, 4);
      attr('aStar', 1, 8);

      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.photo);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      // the three word bands become three layers of one texture
      const c = document.createElement('canvas');
      c.width = CELL_W;
      c.height = CELL_H * 3;
      const cg = c.getContext('2d', { willReadFrequently: true });
      cg.drawImage(this.sdf, 0, 0);
      const rgba = cg.getImageData(0, 0, CELL_W, CELL_H * 3).data;
      const rg = new Uint8Array(CELL_W * CELL_H * 3 * 2);
      for (let i = 0; i < CELL_W * CELL_H * 3; i++) {
        rg[i * 2] = rgba[i * 4];
        rg[i * 2 + 1] = rgba[i * 4 + 1];
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RG8, CELL_W, CELL_H, 3, 0, gl.RG, gl.UNSIGNED_BYTE, rg);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.uniform1i(this.u.uImg, 0);
      gl.uniform1i(this.u.uWords, 1);
      gl.uniform2f(this.u.uPhotoPx, PHOTO_W, PHOTO_H);
      gl.uniform1f(this.u.uLine, this.LH);
      gl.uniform2f(this.u.uQuad, CELL_W / LINE_PX, CELL_H / LINE_PX);
      gl.uniform2f(this.u.uCellPx, CELL_W, CELL_H);
      gl.uniform1f(this.u.uLinePx, LINE_PX);
      gl.uniform1f(this.u.uMidY, MID_Y);
      gl.uniform1fv(this.u['uB[0]'] || this.u.uB, new Float32Array([].concat(...EDGES)));
      gl.uniform1fv(this.u['uN[0]'] || this.u.uN, new Float32Array(LETTERS));
      gl.uniform1fv(this.u['uAdv[0]'] || this.u.uAdv, new Float32Array(ADVANCE));
      gl.uniform1f(this.u.uInk, INK);
      gl.uniform2fv(this.u['uTrim[0]'] || this.u.uTrim, new Float32Array([].concat(...TRIM)));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 1);

      this.ready = true;
      this.W = 0;
      this.layout();
      if (!this.started) this.replay();
    }

    layout() {
      if (!this.ready) return;
      const cssW = Math.max(1, this.el.clientWidth);
      const cssH = Math.max(1, this.el.clientHeight);
      // full phone sharpness (up to 3x), unless the phone has shown it can't keep up
      const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap || 3);
      const W = Math.round(cssW * dpr);
      const H = Math.round(cssH * dpr);
      if (W === this.W && H === this.H) return;
      Object.assign(this, { cssW, cssH, dpr, W, H });
      this.gc.width = W;
      this.gc.height = H;
      const s = Math.min(cssW / PHOTO_W, cssH / PHOTO_H);
      this.bw = PHOTO_W * s;
      this.bh = PHOTO_H * s;
      this.gl.viewport(0, 0, W, H);
      this.clampView();
    }

    // ---------- timeline and controls ----------

    replay() {
      this.started = true;
      this.t0 = performance.now();
      this.Z = 1;
      this.cx = 0.5;
      this.cy = 0.5;
      this.zanim = null;
      this.vel.x = this.vel.y = 0;
      this.intro = !this.still.matches;
    }

    zoomIn() {
      this.animZoom(this.cssW / 2, this.cssH / 2, 2.5);
    }

    zoomOut() {
      this.animZoom(this.cssW / 2, this.cssH / 2, 1 / 2.5);
    }

    animZoom(px, py, k) {
      this.interact();
      const from = this.zanim ? this.zanim.target : this.Z;
      this.zanim = { px, py, target: Math.min(this.o.maxZoom, Math.max(1, from * k)) };
    }

    interact() {
      this.intro = false;
      if (this.o.onInteract) {
        this.o.onInteract();
        this.o.onInteract = null;
      }
    }

    // ---------- the view ----------

    view() {
      const vw = this.bw * this.Z;
      const vh = this.bh * this.Z;
      return { x: this.cssW / 2 - this.cx * vw, y: this.cssH / 2 - this.cy * vh, w: vw, h: vh };
    }

    clampView() {
      const hx = this.cssW / 2 / (this.bw * this.Z);
      const hy = this.cssH / 2 / (this.bh * this.Z);
      this.cx = hx >= 0.5 ? 0.5 : Math.min(1 - hx, Math.max(hx, this.cx));
      this.cy = hy >= 0.5 ? 0.5 : Math.min(1 - hy, Math.max(hy, this.cy));
    }

    zoomAt(px, py, k) {
      if (!this.bw || !(k > 0)) return;
      const Z1 = Math.min(this.o.maxZoom, Math.max(1, this.Z * k));
      if (Z1 === this.Z) return;
      const v = this.view();
      const ux = (px - v.x) / v.w;
      const uy = (py - v.y) / v.h;
      this.Z = Z1;
      const vw = this.bw * Z1;
      const vh = this.bh * Z1;
      this.cx = (this.cssW / 2 - (px - ux * vw)) / vw;
      this.cy = (this.cssH / 2 - (py - uy * vh)) / vh;
      this.clampView();
    }

    pan(dx, dy) {
      if (!this.bw) return;
      this.cx -= dx / (this.bw * this.Z);
      this.cy -= dy / (this.bh * this.Z);
      this.clampView();
    }

    // ---------- input: pinch, drag, wheel, trackpad, double-tap ----------

    bind() {
      const cv = this.gc;
      const pos = (e) => {
        const r = cv.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };

      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;
        else if (e.deltaMode === 2) dy *= 400;
        const p = pos(e);
        this.interact();
        if (e.ctrlKey) {
          // trackpad pinch in Chrome, Edge and Firefox
          this.zanim = null;
          this.zoomAt(p.x, p.y, Math.exp(-dy * 0.012));
        } else {
          this.animZoom(p.x, p.y, Math.exp(-dy * 0.004));
        }
      }, { passive: false });

      // Safari trackpad pinch arrives as gesture events; on iPhone the pointers below handle it
      let gScale = 1;
      cv.addEventListener('gesturestart', (e) => {
        e.preventDefault();
        gScale = 1;
      }, { passive: false });
      cv.addEventListener('gesturechange', (e) => {
        e.preventDefault();
        const k = e.scale / gScale;
        gScale = e.scale;
        if (this.pointers.size >= 2) return;
        const p = pos(e);
        this.interact();
        this.zanim = null;
        this.zoomAt(p.x, p.y, Math.pow(k, PINCH_BOOST));
      }, { passive: false });
      cv.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });
      cv.addEventListener('touchstart', (e) => {
        if (e.touches.length > 1) e.preventDefault();
      }, { passive: false });
      cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

      cv.addEventListener('pointerdown', (e) => {
        try {
          cv.setPointerCapture(e.pointerId);
        } catch (err) {
          // capture can be refused; dragging still works
        }
        const p = pos(e);
        this.pointers.set(e.pointerId, p);
        this.interact();
        this.zanim = null;
        this.vel.x = this.vel.y = 0;
        this.lastMove = performance.now();
        this.downAt = { x: p.x, y: p.y, t: performance.now() };
        cv.style.cursor = 'grabbing';
      });

      cv.addEventListener('pointermove', (e) => {
        if (!this.pointers.has(e.pointerId)) return;
        const ids = Array.from(this.pointers.keys());
        const before = ids.map((id) => this.pointers.get(id));
        this.pointers.set(e.pointerId, pos(e));
        const after = ids.map((id) => this.pointers.get(id));
        if (ids.length === 1) {
          const dx = after[0].x - before[0].x;
          const dy = after[0].y - before[0].y;
          this.pan(dx, dy);
          const now = performance.now();
          const dt = Math.max(1, now - this.lastMove) / 1000;
          this.lastMove = now;
          this.vel.x = 0.6 * this.vel.x + 0.4 * (dx / dt);
          this.vel.y = 0.6 * this.vel.y + 0.4 * (dy / dt);
          return;
        }
        const mid = (q) => ({ x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 });
        const dist = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) || 1;
        const m0 = mid(before);
        const m1 = mid(after);
        this.pan(m1.x - m0.x, m1.y - m0.y);
        this.zoomAt(m1.x, m1.y, Math.pow(dist(after) / dist(before), PINCH_BOOST));
      });

      const up = (e) => {
        if (!this.pointers.has(e.pointerId)) return;
        const p = pos(e);
        this.pointers.delete(e.pointerId);
        if (this.pointers.size) {
          this.vel.x = this.vel.y = 0;
          return;
        }
        cv.style.cursor = '';
        if (performance.now() - this.lastMove > 80) this.vel.x = this.vel.y = 0;
        // double tap: zoom in there, or back out from deep in
        const now = performance.now();
        if (!this.downAt || now - this.downAt.t > 250 || Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) > 12) return;
        const last = this.lastTap;
        if (last && now - last.t < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 30) {
          this.animZoom(p.x, p.y, this.Z >= this.o.maxZoom / 3 ? 1 / this.Z : 3);
          this.lastTap = null;
        } else {
          this.lastTap = { x: p.x, y: p.y, t: now };
        }
      };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
    }

    // ---------- every frame ----------

    tick(now) {
      const dt = this.lastNow ? Math.min(0.05, (now - this.lastNow) / 1000) : 0;
      this.lastNow = now;
      if (!this.ready || !this.W) return;

      if (this.zanim) {
        const a = this.zanim;
        this.zoomAt(a.px, a.py, Math.exp((Math.log(a.target) - Math.log(this.Z)) * (1 - Math.exp(-dt * 9))));
        if (Math.abs(Math.log(a.target / this.Z)) < 0.002) {
          this.zoomAt(a.px, a.py, a.target / this.Z);
          this.zanim = null;
        }
      }
      if (!this.pointers.size && (this.vel.x || this.vel.y)) {
        this.pan(this.vel.x * dt, this.vel.y * dt);
        const decay = Math.exp(-dt * 4.5);
        this.vel.x *= decay;
        this.vel.y *= decay;
        if (Math.hypot(this.vel.x, this.vel.y) < 8) this.vel.x = this.vel.y = 0;
      }

      this.watchSpeed(dt);

      let reveal = 1.15;
      if (this.intro) {
        const t = (now - this.t0) / 1000;
        reveal = Math.min(1.15, Math.max(0, (t - 0.6) / this.o.intro));
        if (reveal >= 1.15) this.intro = false;
      }
      this.draw(now / 1000, reveal);
    }

    watchSpeed(dt) {
      if (this.dpr <= 2 || !dt) return;
      const w = this.speed || (this.speed = { n: 0, slow: 0 });
      if (++w.n < 20) return;
      if (dt > 0.024) w.slow++;
      if (w.n >= 140) {
        if (w.slow > 60) {
          this.dprCap = 2;
          this.W = 0;
          this.layout();
        }
        w.n = 0;
        w.slow = 0;
      }
    }

    draw(time, reveal) {
      const gl = this.gl;
      const u = this.u;
      const v = this.view();
      const s = this.dpr;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uRes, this.W, this.H);
      gl.uniform4f(u.uView, v.x * s, v.y * s, v.w * s, v.h * s);
      gl.uniform1f(u.uTime, time % 3600);
      gl.uniform1f(u.uFloat, this.still.matches ? 0 : 1);
      gl.uniform1f(u.uReveal, reveal);
      gl.uniform1f(u.uSky, 1 - smooth(0, 0.5, reveal));
      gl.uniform1f(u.uDevPx, (v.w * s) / PHOTO_W);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    }
  }

  WordsPortrait.WORDS = NAMES;
  window.WordsPortrait = WordsPortrait;
})();
