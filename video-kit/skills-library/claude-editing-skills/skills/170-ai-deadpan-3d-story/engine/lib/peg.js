// Peg people: toon characters built from lathe shapes (rounded cylinder bodies, egg heads, stick limbs),
// ink outlines (screen-space inverted hull), fabric textures painted on canvases, and 2D faces drawn on a
// decal shell so the expression can change every frame. Everything is posed per frame (no mixer).
import { THREE, V, clamp, lerp, rng } from '/lib/engine.js';

const TAU = Math.PI * 2;
// ---------- ink outline: back faces pushed out along the normal by a constant number of pixels
export const INK = { px: 4.2, res: new THREE.Vector2(1080, 1920) };
const inkMats = new Map();
export function inkMat(color = '#16110e', px = 1) {
  const k = color + px; if (inkMats.has(k)) return inkMats.get(k);
  const m = new THREE.ShaderMaterial({
    uniforms: { uRes: { value: INK.res }, uPx: { value: INK.px * px }, uCol: { value: new THREE.Color(color) } },
    vertexShader: `uniform vec2 uRes; uniform float uPx;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){ vec3 transformed = position; vec3 objectNormal = normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vec3 n = normalize(normalMatrix * objectNormal);
        vec4 c = projectionMatrix * mv; vec2 d = n.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.);
        float k = uPx * clamp(2.6 / max(0.3, -mv.z), 0.45, 1.0);
        c.xy += d * k * 2.0 / uRes * c.w; c.z += 0.00002 * c.w; gl_Position = c; }`,
    fragmentShader: 'uniform vec3 uCol; void main(){ gl_FragColor = vec4(uCol, 1.0); }',
    side: THREE.BackSide,
  });
  inkMats.set(k, m); return m;
}
export function ink(mesh, px = 1, color) { const o = new THREE.Mesh(mesh.geometry, inkMat(color, px)); o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; mesh.add(o); mesh.ink = o; return mesh; }

// ---------- canvas helpers
export function ctex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.canvas = c; t.g = g; return t;
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
// woven fabric: base colour, fine tweed flecks, optional plaid lines
function fabric(g, w, h, base, { pattern = 'tweed', seed = 1, plaid = '#d8b24a', fleck = 0.22 } = {}) {
  const R = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  const n = (w * h) / 26;
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, l = 2 + R() * 5, a = R() * fleck;
    g.fillStyle = R() < 0.5 ? `rgba(255,255,255,${a * 0.6})` : `rgba(0,0,0,${a})`;
    if (pattern === 'knit') g.fillRect(x, y, 2, l); else g.fillRect(x, y, l, 2);
  }
  if (pattern === 'plaid') {
    g.globalAlpha = 0.55; g.strokeStyle = plaid; g.lineWidth = 3;
    for (let x = 0; x < w; x += w / 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += w / 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalAlpha = 0.35; g.strokeStyle = shade(base, -0.12); g.lineWidth = 9;
    for (let x = w / 28; x < w; x += w / 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = w / 28; y < h; y += w / 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalAlpha = 1;
  }
}
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
function mk(geo, mat, parent, x = 0, y = 0, z = 0, px = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (px) ink(m, px); parent?.add(m); return m; }
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p?.add(g); return g; };
// lathe with the seam at the back (u = 0.5 is the front, +z)
const lathe = (pts, seg = 40, a0 = Math.PI, len = TAU) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), seg, a0, len);
// rounded cylinder profile from bottom radius r0 to top radius r1, height h, corner radius c (bottom) / ct (top)
function pill(r0, r1, h, c = 0.03, ct = c, bulge = 0) {
  const P = [[0, 0]], N = 6;
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * (Math.PI / 2); P.push([r0 - c + Math.cos(a) * c, c + Math.sin(a) * c]); }
  for (let i = 1; i < 10; i++) { const s = i / 10; P.push([lerp(r0, r1, s) + Math.sin(s * Math.PI) * bulge, lerp(c, h - ct, s)]); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); P.push([r1 - ct + Math.cos(a) * ct, h - ct + Math.sin(a) * ct]); }
  P.push([0, h]); return P;
}
// a stick limb segment: capsule from 0 down to -len (so it hangs from its pivot)
function stick(r, len, mat, parent, taper = 1) {
  const pts = []; const N = 6;
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * (Math.PI / 2); pts.push([Math.cos(a) * r * taper, -len + Math.sin(a) * r * taper + r * taper]); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push([Math.cos(a) * r, -r + Math.sin(a) * r + r]); }
  const geo = lathe(pts.map(([x, y]) => [x, y]), 12); return mk(geo, mat, parent, 0, 0, 0, 0.75);
}

// ---------- faces: drawn in a 1024 square that maps to the front of the head (x: -1..1 = ±FACE_LON, y: 0..1 = profile angle -1..1 rad)
const FACE_LON = 1.25; // radians either side of front covered by the decal
export const EXPR = {
  neutral: { eyes: 'round', brow: 0, mouth: 'flat' },
  smile: { eyes: 'round', brow: 0.1, mouth: 'smile' },
  happy: { eyes: 'happy', brow: 0.15, mouth: 'grin' },
  proud: { eyes: 'happy', brow: 0.2, mouth: 'smile' },
  laugh: { eyes: 'happy', brow: 0.25, mouth: 'laugh' },
  talk: { eyes: 'round', brow: 0.1, mouth: 'open' },
  shock: { eyes: 'wide', brow: 0.6, mouth: 'o' },
  surprised: { eyes: 'wide', brow: 0.45, mouth: 'smallo' },
  angry: { eyes: 'glare', brow: -0.95, mouth: 'frown' },
  fierce: { eyes: 'glare', brow: -1.0, mouth: 'teeth' },
  watch: { eyes: 'squint', brow: -0.7, mouth: 'flat', look: [0, -0.7] },
  grumpy: { eyes: 'round', brow: -0.55, mouth: 'frown' },
  sus: { eyes: 'squint', brow: -0.35, mouth: 'flat', look: [0.5, 0] },
  doubt: { eyes: 'round', brow: [-0.4, 0.45], mouth: 'smirk' },
  worried: { eyes: 'round', brow: 0.5, mouth: 'wavy', sweat: true },
  wince: { eyes: 'x', brow: 0.5, mouth: 'teeth', sweat: true, blush: true },
  sad: { eyes: 'round', brow: 0.7, mouth: 'frown', look: [0, -0.4] },
  closed: { eyes: 'closed', brow: 0, mouth: 'flat' },
  sleepy: { eyes: 'half', brow: -0.1, mouth: 'flat' },
  smug: { eyes: 'half', brow: 0.1, mouth: 'smirk' },
  think: { eyes: 'round', brow: [0.45, -0.2], mouth: 'flat', look: [0.5, 0.5] },
  scared: { eyes: 'wide', brow: 0.75, mouth: 'grit', irisK: 0.7 },
  relieved: { eyes: 'closed', brow: 0.35, mouth: 'smile', sweat: true },
  calm: { eyes: 'closed', brow: 0.1, mouth: 'smile' },
  deadpan: { eyes: 'half', brow: 0, mouth: 'flat' },
  focus: { eyes: 'half', brow: -0.55, mouth: 'tongue' },
  yell: { eyes: 'half', brow: 0.05, mouth: 'o' },
  grumble: { eyes: 'squint', brow: -0.8, mouth: 'frown' },
  beam: { eyes: 'happy', brow: 0.3, mouth: 'laugh' },
};

function drawFace(g, S, ex, spec, look = [0, 0], blink = 0) {
  g.clearRect(0, 0, S, S);
  const X = (x) => S / 2 + x * S / 2, Y = (y) => S * (1 - y), u = S / 200; // u: one "face unit"
  const lw = 5 * u, inkc = '#1b1411';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const eyeY = spec.eyeY ?? 0.6, ex0 = spec.eyeX ?? 0.26, mouthY = spec.mouthY ?? 0.27;
  const E = { ...ex }; if (blink > 0.5 && !['happy', 'closed', 'x'].includes(E.eyes)) E.eyes = 'closed';
  const lk = E.look ?? look;
  // cheeks
  if (E.blush || spec.blush) { g.fillStyle = 'rgba(235,110,110,.35)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X(s * 0.3), Y(eyeY - 0.13), 13 * u, 7 * u, 0, 0, TAU); g.fill(); } }
  // eyes
  for (const s of [-1, 1]) {
    const cx = X(s * ex0), cy = Y(eyeY); g.strokeStyle = inkc; g.lineWidth = lw; g.fillStyle = inkc;
    const big = spec.bigEyes ?? 1;
    switch (E.eyes) {
      case 'round': case 'wide': case 'squint': case 'half': case 'glare': {
        const rw = (E.eyes === 'wide' ? 16 : 12.5) * u * big, rh = (E.eyes === 'wide' ? 18.5 : 14.5) * u * big;
        if (spec.dotEyes && E.eyes !== 'wide') { // bold dot eyes; glare/squint cut by a heavy lid
          const dx = cx + lk[0] * 3 * u, dy = cy - lk[1] * 3 * u, dw = 8 * u * big, dh = 10.5 * u * big;
          g.beginPath(); g.ellipse(dx, dy, dw, dh, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(dx + 2.6 * u, dy - 3.6 * u, 2.4 * u, 0, TAU); g.fill();
          if (E.eyes === 'glare' || E.eyes === 'squint' || E.eyes === 'half') { const sl = E.eyes === 'glare' ? 0.55 : 0, cut = E.eyes === 'half' ? 0.15 : E.eyes === 'squint' ? -0.1 : -0.25;
            g.fillStyle = spec.skin; g.beginPath(); g.moveTo(dx - s * dw * 1.6, dy + dh * (cut + sl) ); g.lineTo(dx + s * dw * 1.6, dy + dh * (cut - sl)); g.lineTo(dx + s * dw * 1.6, dy - dh * 2); g.lineTo(dx - s * dw * 1.6, dy - dh * 2); g.fill();
            if (E.eyes === 'squint') { g.fillRect(dx - dw * 1.5, dy + dh * 0.45, dw * 3, dh * 2); }
            g.strokeStyle = inkc; g.lineWidth = lw * 0.9; g.beginPath(); g.moveTo(dx - s * dw * 1.3, dy + dh * (cut + sl * 0.8)); g.lineTo(dx + s * dw * 1.3, dy + dh * (cut - sl * 0.8)); g.stroke(); }
        }
        else {
          g.fillStyle = '#fbf8f2'; g.beginPath(); g.ellipse(cx, cy, rw, rh, 0, 0, TAU); g.fill();
          const ir = (E.eyes === 'wide' ? 4.5 : 7.2) * u * big * (E.irisK ?? 1), ix = cx + lk[0] * (rw - ir) * 0.8, iy = cy - lk[1] * (rh - ir) * 0.8;
          g.save(); g.beginPath(); g.ellipse(cx, cy, rw, rh, 0, 0, TAU); g.clip();
          g.fillStyle = spec.iris ?? '#5a3b22'; g.beginPath(); g.arc(ix, iy, ir, 0, TAU); g.fill();
          g.fillStyle = '#120c09'; g.beginPath(); g.arc(ix, iy, ir * 0.55, 0, TAU); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(ix + ir * 0.35, iy - ir * 0.4, ir * 0.28, 0, TAU); g.fill();
          if (E.eyes === 'squint' || E.eyes === 'half') { g.fillStyle = spec.skin; g.fillRect(cx - rw - 2, cy - rh - 2, rw * 2 + 4, rh * (E.eyes === 'squint' ? 1.05 : 0.95)); g.fillRect(cx - rw - 2, cy + rh * (E.eyes === 'squint' ? 0.55 : 0.75), rw * 2 + 4, rh); }
          if (E.eyes === 'glare') { g.fillStyle = spec.skin; g.beginPath(); g.moveTo(cx - s * rw * 1.2, cy - rh * 0.05); g.lineTo(cx + s * rw * 1.2, cy - rh * 0.75); g.lineTo(cx + s * rw * 1.2, cy - rh * 2); g.lineTo(cx - s * rw * 1.2, cy - rh * 2); g.fill(); }
          g.restore();
          g.strokeStyle = inkc; g.lineWidth = lw * 0.8; g.beginPath();
          if (E.eyes === 'squint') { g.moveTo(cx - rw, cy - rh * 0.05); g.lineTo(cx + rw, cy - rh * 0.05); g.moveTo(cx - rw * 0.8, cy + rh * 0.55); g.lineTo(cx + rw * 0.8, cy + rh * 0.55); }
          else if (E.eyes === 'glare') { g.moveTo(cx - s * rw, cy - rh * 0.08); g.lineTo(cx + s * rw, cy - rh * 0.72); g.ellipse(cx, cy, rw, rh, 0, 0.15, Math.PI - 0.15); }
          else if (E.eyes === 'half') { g.moveTo(cx - rw, cy - rh * 0.05); g.lineTo(cx + rw, cy - rh * 0.05); g.ellipse(cx, cy, rw, rh, 0, 0.1, Math.PI - 0.1); }
          else g.ellipse(cx, cy, rw, rh, 0, 0, TAU);
          g.stroke();
          if (spec.lashes) { g.lineWidth = lw * 0.7; g.beginPath(); g.moveTo(cx + s * rw * 0.7, cy - rh * 0.7); g.lineTo(cx + s * rw * 1.25, cy - rh * 1.05); g.stroke(); }
        }
        break;
      }
      case 'happy': g.lineWidth = lw * 1.1; g.beginPath(); g.arc(cx, cy + 4 * u, 9 * u, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); break;
      case 'closed': g.lineWidth = lw; g.beginPath(); g.arc(cx, cy - 6 * u, 9 * u, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); break;
      case 'x': g.lineWidth = lw * 1.1; g.beginPath(); g.moveTo(cx - s * 9 * u, cy - 7 * u); g.lineTo(cx + s * 5 * u, cy); g.lineTo(cx - s * 9 * u, cy + 7 * u); g.stroke(); break;
    }
    // brows
    const b = Array.isArray(E.brow) ? E.brow[(s + 1) / 2] : E.brow ?? 0, by = cy - (spec.browGap ?? 24) * u * (spec.bigEyes ?? 1) - Math.max(0, b) * 8 * u + Math.max(0, -b) * 3 * u;
    g.strokeStyle = spec.browColor ?? inkc; g.lineWidth = lw * (spec.browW ?? 1.15) * 1.55; g.beginPath();
    const inner = cx - s * 10 * u, outer = cx + s * 12 * u, tilt = b * 9 * u;
    g.moveTo(inner, by - tilt * (b > 0 ? 0.9 : 1)); g.quadraticCurveTo(cx, by - 4 * u - (b < 0 ? -b * 3 * u : 0), outer, by + tilt * 0.2); g.stroke();
  }
  // glasses
  if (spec.glasses) { g.strokeStyle = '#2a1f19'; g.lineWidth = lw * 0.75; const gr = 20 * u; for (const s of [-1, 1]) { g.beginPath(); g.arc(X(s * ex0), Y(eyeY), gr, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(X(-ex0) + gr, Y(eyeY) - 2 * u); g.quadraticCurveTo(X(0), Y(eyeY) - 7 * u, X(ex0) - gr, Y(eyeY) - 2 * u); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * ex0) + s * gr, Y(eyeY) - 3 * u); g.lineTo(X(s * 0.75), Y(eyeY) - 6 * u); g.stroke(); } }
  // nose (tiny), cheek lines for old men
  if (spec.nose) { g.strokeStyle = 'rgba(90,50,30,.55)'; g.lineWidth = lw * 0.7; g.beginPath(); g.arc(X(0.02), Y(eyeY - 0.12), 4 * u, Math.PI * 0.1, Math.PI * 0.9); g.stroke(); }
  if (spec.wrinkles) { g.strokeStyle = 'rgba(80,50,35,.45)'; g.lineWidth = lw * 0.6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * (ex0 + 0.12)), Y(eyeY + 0.01)); g.lineTo(X(s * (ex0 + 0.16)), Y(eyeY + 0.04)); g.stroke(); } g.beginPath(); g.moveTo(X(-0.12), Y(0.86)); g.lineTo(X(0.12), Y(0.86)); g.moveTo(X(-0.09), Y(0.9)); g.lineTo(X(0.09), Y(0.9)); g.stroke(); }
  // mouth
  const my = Y(mouthY), mx = X(0); g.strokeStyle = inkc; g.lineWidth = lw; g.fillStyle = '#3a1412';
  const mw = (spec.mouthW ?? 1) * u;
  switch (E.mouth) {
    case 'flat': g.beginPath(); g.moveTo(mx - 8 * mw, my); g.lineTo(mx + 8 * mw, my); g.stroke(); break;
    case 'smile': g.beginPath(); g.arc(mx, my - 9 * u, 13 * mw, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); break;
    case 'smirk': g.beginPath(); g.moveTo(mx - 9 * mw, my + 1 * u); g.quadraticCurveTo(mx + 3 * mw, my + 3 * u, mx + 11 * mw, my - 4 * u); g.stroke(); break;
    case 'frown': g.beginPath(); g.arc(mx, my + 10 * u, 12 * mw, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); break;
    case 'wavy': g.beginPath(); g.moveTo(mx - 12 * mw, my); for (let i = 1; i <= 6; i++) g.lineTo(mx - 12 * mw + i * 4 * mw, my + (i % 2 ? -3 : 3) * u); g.stroke(); break;
    case 'grin': case 'laugh': case 'open': {
      const h = E.mouth === 'laugh' ? 15 : E.mouth === 'grin' ? 10 : 8; g.beginPath(); g.moveTo(mx - 14 * mw, my - 3 * u); g.quadraticCurveTo(mx, my + h * 2 * u, mx + 14 * mw, my - 3 * u); g.closePath(); g.fill(); g.stroke();
      if (E.mouth !== 'open') { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(mx - 11 * mw, my - 1 * u); g.lineTo(mx + 11 * mw, my - 1 * u); g.lineTo(mx + 8 * mw, my + 3 * u); g.lineTo(mx - 8 * mw, my + 3 * u); g.fill(); }
      g.fillStyle = '#d4646a'; g.beginPath(); g.ellipse(mx, my + h * 0.75 * u, 6 * mw, 3 * u, 0, 0, TAU); g.fill(); break;
    }
    case 'o': g.beginPath(); g.ellipse(mx, my, 7 * mw, 10 * u, 0, 0, TAU); g.fill(); g.stroke(); break;
    case 'smallo': g.beginPath(); g.ellipse(mx, my, 4 * mw, 5 * u, 0, 0, TAU); g.fill(); g.stroke(); break;
    case 'grit': { g.fillStyle = '#fbf8f2'; g.beginPath(); g.roundRect(mx - 22 * mw, my - 7 * u, 44 * mw, 14 * u, 4 * u); g.fill(); g.stroke(); g.lineWidth = lw * 0.6; g.beginPath(); g.moveTo(mx - 22 * mw, my); g.lineTo(mx + 22 * mw, my); for (let i = -3; i <= 3; i++) { g.moveTo(mx + i * 6 * mw, my - 7 * u); g.lineTo(mx + i * 6 * mw, my + 7 * u); } g.stroke(); break; }
    case 'tongue': { g.beginPath(); g.moveTo(mx - 10 * mw, my); g.quadraticCurveTo(mx, my + 2 * u, mx + 10 * mw, my - 1 * u); g.stroke(); g.fillStyle = '#e0707a'; g.beginPath(); g.ellipse(mx + 7 * mw, my + 5 * u, 5.5 * mw, 6 * u, 0.3, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(mx + 7 * mw, my + 1 * u); g.lineTo(mx + 7.5 * mw, my + 6 * u); g.stroke(); break; }
    case 'teeth': { g.fillStyle = '#fbf8f2'; g.beginPath(); g.roundRect(mx - 13 * mw, my - 5 * u, 26 * mw, 10 * u, 3 * u); g.fill(); g.stroke(); g.lineWidth = lw * 0.6; g.beginPath(); g.moveTo(mx - 13 * mw, my); g.lineTo(mx + 13 * mw, my); for (let i = -2; i <= 2; i++) { g.moveTo(mx + i * 5 * mw, my - 5 * u); g.lineTo(mx + i * 5 * mw, my + 5 * u); } g.stroke(); break; }
  }
  // moustache (drawn over the mouth)
  if (spec.moustache) {
    const c = spec.moustacheColor ?? '#2a1a12', y = Y(mouthY + 0.055); g.fillStyle = c; g.strokeStyle = inkc; g.lineWidth = lw * 0.6;
    const type = spec.moustache;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(mx, y - 2 * u);
      if (type === 'handlebar') { g.bezierCurveTo(mx + s * 9 * u, y - 7 * u, mx + s * 18 * u, y + 2 * u, mx + s * 25 * u, y - 6 * u); g.bezierCurveTo(mx + s * 22 * u, y + 7 * u, mx + s * 10 * u, y + 6 * u, mx, y + 3 * u); }
      else if (type === 'walrus') { g.bezierCurveTo(mx + s * 10 * u, y - 8 * u, mx + s * 20 * u, y - 2 * u, mx + s * 21 * u, y + 9 * u); g.bezierCurveTo(mx + s * 13 * u, y + 7 * u, mx + s * 6 * u, y + 5 * u, mx, y + 4 * u); }
      else { g.bezierCurveTo(mx + s * 8 * u, y - 6 * u, mx + s * 16 * u, y - 2 * u, mx + s * 17 * u, y + 4 * u); g.bezierCurveTo(mx + s * 10 * u, y + 5 * u, mx + s * 5 * u, y + 4 * u, mx, y + 3 * u); }
      g.closePath(); g.fill(); g.stroke();
    }
    if (spec.goatee) { g.beginPath(); g.moveTo(mx - 4 * u, Y(mouthY - 0.05)); g.lineTo(mx + 4 * u, Y(mouthY - 0.05)); g.lineTo(mx, Y(mouthY - 0.11)); g.closePath(); g.fill(); g.stroke(); }
  }
  if (E.sweat) { g.fillStyle = '#bfe6ff'; g.strokeStyle = inkc; g.lineWidth = lw * 0.6; const sx = X(0.62), sy = Y(0.78); g.beginPath(); g.moveTo(sx, sy - 12 * u); g.quadraticCurveTo(sx + 8 * u, sy + 2 * u, sx, sy + 5 * u); g.quadraticCurveTo(sx - 8 * u, sy + 2 * u, sx, sy - 12 * u); g.fill(); g.stroke(); }
}

// ---------- hats
function hat(spec, head, H, W) {
  const hg = G(head, 0, H * (spec.hatY ?? 0.9), 0); hg.rotation.x = spec.hatTilt ?? -0.06; const c = spec.hat.color ?? '#1c1a1c', band = spec.hat.band;
  const mat = std({ color: c, roughness: 0.8 }); const r = W * 0.52;
  const brim = (rb, th = 0.012, up = 0) => mk(lathe([[0, 0], [rb * 0.98, 0], [rb, th * 0.5 + up], [rb * 0.98, th + up], [0, th]], 48), mat, hg, 0, 0, 0, 0.8);
  switch (spec.hat.type) {
    case 'flat': brim(r * 2.05, 0.014); mk(lathe(pill(r * 1.02, r * 0.98, 0.075, 0.01, 0.025), 40), mat, hg, 0, 0.005, 0); break;
    case 'bowler': brim(r * 1.45, 0.012, 0.01); mk(lathe([[0, 0], ...Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI / 2; return [r * 1.02 * Math.cos(a), 0.1 * Math.sin(a) + 0.02]; }), [0, 0.12]], 40), mat, hg); break;
    case 'top': brim(r * 1.55, 0.012, 0.012); mk(lathe(pill(r * 0.98, r * 1.04, 0.24, 0.005, 0.02), 40), mat, hg); break;
    case 'boater': brim(r * 1.9, 0.012); mk(lathe(pill(r * 1.0, r * 1.0, 0.075, 0.004, 0.012), 40), mat, hg); break;
    case 'cap': { mk(lathe([[0, 0], [r * 1.02, 0], [r * 1.1, 0.06], [r * 1.05, 0.085], [0, 0.09]], 40), mat, hg); const v = mk(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.012, 32, 1, false, -0.9, 1.8), std({ color: spec.hat.visor ?? '#1b1b20' }), hg, 0, 0.004, 0.06, 0.7); v.scale.set(1, 1, 0.9); v.rotation.x = 0.12; break; }
    case 'flatcap': { const m = mk(lathe([[0, 0], [r * 1.06, 0], [r * 1.12, 0.04], [r * 0.9, 0.08], [0, 0.085]], 40), mat, hg); m.scale.set(1, 1, 1.12); m.position.z = 0.02; break; }
    case 'service': { // military service cap: soft crown wider than the band, short dark visor, optional badge
      mk(lathe([[0, 0], [r * 1.03, 0], [r * 1.04, 0.05], [r * 1.22, 0.11], [r * 1.18, 0.135], [0, 0.14]], 40), mat, hg, 0, 0, 0.01);
      const v = mk(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.014, 32, 1, false, -0.85, 1.7), std({ color: spec.hat.visor ?? '#2a2118', roughness: 0.4 }), hg, 0, 0.005, 0.05, 0.7); v.scale.set(1, 1, 0.75); v.rotation.x = 0.28;
      if (spec.hat.badge) { const b = mk(new THREE.CircleGeometry(0.028, 5), std({ color: spec.hat.badge, metalness: 0.6, roughness: 0.35 }), hg, 0, 0.075, r * 1.13, 0); b.rotation.x = -0.45; }
      break; }
    case 'lady': brim(r * 1.35, 0.012); mk(lathe(pill(r * 0.92, r * 0.88, 0.08, 0.005, 0.02), 40), mat, hg); break;
  }
  if (band) { const h = spec.hat.type === 'top' ? 0.035 : 0.025; mk(lathe([[r * 1.025, 0], [r * 1.03, h], [0, h]].map(([a, b]) => [a + (spec.hat.type === 'top' ? 0.003 : 0), b]), 40, Math.PI, TAU).translate(0, spec.hat.type === 'cap' ? 0.012 : 0.012, 0), std({ color: band }), hg, 0, 0, 0, 0); }
  return hg;
}

// ---------- torso garments (painted texture; front of the lathe is u = 0.5)
function garment(spec, h) {
  const T = spec.top, W = 1024, Hh = 1024;
  return ctex(W, Hh, (g) => {
    fabric(g, W, Hh, T.color, { pattern: T.pattern, seed: spec.seed ?? 3, plaid: T.plaid, fleck: spec.fleck ?? 0.22 });
    const cx = W / 2, top = 0, k = W / 1024; g.lineJoin = 'round';
    const L = (x) => cx + x * k, Yp = (y) => y * Hh; // y from top 0..1 of the garment height
    const vDepth = T.vDepth ?? 0.42 * (0.62 / h);
    if (T.kind === 'dress' || T.kind === 'blouse') { // blouse top (white) over skirt
      if (T.blouse) { g.fillStyle = T.blouse; g.fillRect(0, 0, W, Yp(T.waist ?? 0.38)); fabric(g, W, Yp(T.waist ?? 0.38), T.blouse, { seed: 9, fleck: 0.1 }); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, Yp(T.waist ?? 0.38) - 6, W, 6); }
      if (T.collar !== false) { g.fillStyle = '#f6f2ea'; g.fillRect(L(-60), 0, 120 * k, Yp(0.05)); g.strokeStyle = '#1b1411'; g.lineWidth = 4; g.strokeRect(L(-60), -4, 120 * k, Yp(0.05) + 4); }
      return;
    }
    // shirt V with collar points
    g.fillStyle = T.shirt ?? '#f4f0e8'; g.beginPath(); g.moveTo(L(-70), 0); g.lineTo(L(70), 0); g.lineTo(L(0), Yp(vDepth)); g.closePath(); g.fill();
    if (T.tie) { g.fillStyle = T.tie; g.strokeStyle = '#1b1411'; g.lineWidth = 3; g.beginPath(); g.moveTo(L(-9), Yp(0.03)); g.lineTo(L(9), Yp(0.03)); g.lineTo(L(12), Yp(vDepth + (T.tieLong ?? 0.32))); g.lineTo(L(0), Yp(vDepth + (T.tieLong ?? 0.32) + 0.03)); g.lineTo(L(-12), Yp(vDepth + (T.tieLong ?? 0.32))); g.closePath(); g.fill(); g.stroke(); }
    if (T.cravat) { g.fillStyle = '#1d1a1c'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(L(0), Yp(0.05)); g.lineTo(L(-70), Yp(0.02)); g.lineTo(L(-40), Yp(0.2)); g.closePath(); g.moveTo(L(0), Yp(0.05)); g.lineTo(L(70), Yp(0.02)); g.lineTo(L(40), Yp(0.2)); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#f4f0e8'; g.fillRect(L(-3), Yp(0.06), 6, Yp(0.08)); }
    // collar points
    g.fillStyle = '#f7f3ec'; g.strokeStyle = '#1b1411'; g.lineWidth = 4;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(L(s * 4), Yp(0.0)); g.lineTo(L(s * 66), Yp(0.0)); g.lineTo(L(s * 40), Yp(0.12)); g.lineTo(L(s * 6), Yp(0.05)); g.closePath(); g.fill(); g.stroke(); }
    if (T.placket) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(L(0), Yp(0.12)); g.lineTo(L(0), Hh); g.stroke(); g.fillStyle = shade(T.color, -0.25); for (let y = 0.2; y < 0.95; y += 0.14) { g.beginPath(); g.arc(L(0), Yp(y), 7, 0, TAU); g.fill(); } }
    if (T.zip) { g.strokeStyle = '#2a241c'; g.lineWidth = 6; g.beginPath(); g.moveTo(L(0), Yp(0.08)); g.lineTo(L(0), Hh); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]); }
    if (T.pockets) { g.strokeStyle = '#1b1411'; g.lineWidth = 4; for (const sd of [-1, 1]) { const x0 = L(sd * 112) - 56, y0 = Yp(T.pocketY ?? 0.2); g.fillStyle = shade(T.color, -0.04); g.fillRect(x0, y0, 112, Yp(0.2)); g.strokeRect(x0, y0, 112, Yp(0.2)); g.fillStyle = shade(T.color, -0.1); g.beginPath(); g.moveTo(x0 - 4, y0 - 4); g.lineTo(x0 + 116, y0 - 4); g.lineTo(x0 + 116, y0 + Yp(0.07)); g.lineTo(x0 + 56, y0 + Yp(0.09)); g.lineTo(x0 - 4, y0 + Yp(0.07)); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(x0 + 56, y0 + Yp(0.065), 7, 0, TAU); g.fill(); g.stroke(); } }
    if (T.kind === 'shirt') { if (T.belt) { const y = Yp(T.belt); g.fillStyle = T.beltColor ?? '#6a5434'; g.fillRect(0, y, W, 24); g.strokeStyle = '#1b1411'; g.lineWidth = 3; g.strokeRect(-4, y, W + 8, 24); g.fillStyle = '#d8c27a'; g.fillRect(L(-16), y - 3, 32, 30); g.strokeRect(L(-16), y - 3, 32, 30); } return; }
    // lapels
    const lap = T.lapel ?? shade(T.color, -0.08);
    g.fillStyle = lap; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(L(s * 70), 0); g.lineTo(L(s * 125), Yp(0.04)); g.lineTo(L(s * 92), Yp(vDepth * 0.45)); g.lineTo(L(s * 108), Yp(vDepth * 0.55)); g.lineTo(L(0), Yp(vDepth + 0.02)); g.closePath(); g.fill(); g.stroke(); }
    // buttons
    g.fillStyle = shade(T.color, -0.22);
    const bt = T.buttons ?? 2, dbl = T.double;
    for (let i = 0; i < bt; i++) { const y = Yp(vDepth + 0.08 + i * 0.1); for (const s of dbl ? [-1, 1] : [0]) { g.beginPath(); g.arc(L(s * 42 + (dbl ? 0 : 0)), y, 10, 0, TAU); g.fill(); g.stroke(); } }
    if (T.belt) { const y = Yp(T.belt); g.fillStyle = '#1e1c1e'; g.fillRect(0, y, W, 26); g.strokeStyle = '#000'; g.strokeRect(-4, y, W + 8, 26); g.fillStyle = '#d9c9a0'; g.beginPath(); g.moveTo(L(0), y - 4); g.lineTo(L(14), y + 13); g.lineTo(L(0), y + 30); g.lineTo(L(-14), y + 13); g.closePath(); g.fill(); g.stroke(); }
    if (T.pocket) { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(L(s * 60), Yp(0.72)); g.lineTo(L(s * 140), Yp(0.72)); g.stroke(); } }
    if (T.vest) { g.fillStyle = T.vest; g.fillRect(L(-1), Yp(0.1), 0, 0); }
    if (T.hem) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Yp(T.hem), W, Hh); }
  });
}

// ---------- the character
export class Peg {
  constructor(spec) {
    this.spec = spec = { skin: '#f2d9b8', scale: 1, ...spec }; const s = spec;
    this.root = new THREE.Group(); this.root.name = s.name ?? 'peg';
    const legLen = s.legLen ?? 0.8, top = s.top, th = top.h ?? 0.62, tr = top.r ?? 0.165;
    this.legLen = legLen;
    this.hips = G(this.root, 0, legLen, 0); // body pivot (bow/lean)
    // torso
    const tmat = std({ map: garment(s, th), roughness: 0.95 });
    const long = top.kind === 'coat' || top.kind === 'dress';
    const r0 = top.r0 ?? (long ? tr * 1.32 : tr * 0.96), drop = long ? (top.drop ?? 0.45) : 0.06, bulge = top.bulge ?? (long ? 0.0 : 0.012);
    const h = th + drop;
    this.torso = mk(lathe(pill(r0, tr, h, 0.035, 0.06, bulge), 44), tmat, this.hips, 0, -drop, 0);
    this.torsoH = th; this.torsoR = tr;
    // optional coat hem colour band, belt etc are painted. Neck/collar ring
    // head
    const H = s.headH ?? 0.37, W = s.headW ?? 0.3; this.headH = H; this.headW = W;
    this.neck = G(this.hips, 0, th - 0.015, 0);
    this.head = G(this.neck, 0, 0, 0);
    const prof = []; const N = 48;
    for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * Math.PI; prof.push([W / 2 * Math.cos(a) * (1 + 0.07 * Math.sin(a)), H / 2 + H / 2 * Math.sin(a)]); }
    // the face is painted into the head's own texture (no decal shell, so it can never z-fight at a distance)
    this.headTex = ctex(2048, 1024, (g, w, hh) => { g.fillStyle = s.skin; g.fillRect(0, 0, w, hh); });
    this.faceCanvas = { g: document.createElement('canvas').getContext('2d') }; this.faceCanvas.g.canvas.width = this.faceCanvas.g.canvas.height = 1024;
    this.headMesh = mk(lathe(prof, 64), std({ map: this.headTex, roughness: 0.85 }), this.head, 0, 0, 0, 1);
    // ears
    for (const sd of [-1, 1]) { const e = mk(new THREE.SphereGeometry(0.035, 16, 12), std({ color: s.skin, roughness: 0.85 }), this.head, sd * W * 0.5, H * 0.52, -0.005, 0.7); e.scale.set(0.45, 1, 0.75); }
    // beard: a white shell over the lower face with hatching
    if (s.beard) {
      const bp = []; const b0 = -Math.PI / 2 + 0.02, b1 = -0.66;
      for (let i = 0; i <= 20; i++) { const a = b0 + (i / 20) * (b1 - b0); bp.push([W / 2 * Math.cos(a) * (1 + 0.07 * Math.sin(a)) * 1.06 + 0.002, H / 2 + H / 2 * Math.sin(a) * 1.03]); }
      const bt = ctex(512, 256, (g, w, hh) => { g.fillStyle = s.beard; g.fillRect(0, 0, w, hh); g.strokeStyle = 'rgba(110,110,120,.55)'; g.lineWidth = 3; const R = rng(5); for (let i = 0; i < 60; i++) { const x = R() * w, y = R() * hh; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 8, y + 18 + R() * 16); g.stroke(); } });
      this.beard = mk(lathe(bp, 40, -1.55, 3.1), std({ map: bt, roughness: 0.95, side: THREE.DoubleSide }), this.head, 0, 0, 0.004, 0.8);
    }
    // hair
    if (s.hair) this.hairMesh = this.buildHair(s.hair, H, W);
    if (s.hat) this.hat = hat(s, this.head, H, W);
    if (s.headset) { // headphones: two ear cups joined by a band over the crown (over a hat if there is one)
      const hm = std({ color: s.headset, roughness: 0.5 }), hs = G(this.head, 0, H * 0.5, 0), top = s.hat ? H * (s.hatY ?? 0.9) - H * 0.5 + 0.09 : H * 0.52;
      for (const sd of [-1, 1]) { const c = mk(new THREE.CylinderGeometry(0.06, 0.06, 0.045, 20), hm, hs, sd * (W * 0.5 + 0.022), 0, -0.005, 0.8); c.rotation.z = Math.PI / 2; }
      const b = mk(new THREE.TorusGeometry(W * 0.53, 0.013, 6, 24, Math.PI), hm, hs, 0, 0, -0.01, 0.6); b.scale.y = top / (W * 0.53); this.headsetMesh = hs;
    }
    // arms
    const sleeve = std({ map: ctex(256, 256, (g, w, hh) => fabric(g, w, hh, s.sleeve ?? top.color, { pattern: top.pattern === 'plaid' ? 'plaid' : top.pattern, seed: 4, plaid: top.plaid, fleck: s.fleck ?? 0.22 })), roughness: 0.95 });
    const skinM = std({ color: s.skin, roughness: 0.85 });
    this.arms = {};
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const sh = G(this.hips, sx * (tr + 0.006), th - 0.075, 0); const ua = s.armLen ?? 0.3;
      stick(s.armR ?? 0.019, ua, sleeve, sh); const el = G(sh, 0, -ua, 0); stick((s.armR ?? 0.019) * 0.95, ua * 0.95, sleeve, el, 0.9);
      const hand = G(el, 0, -ua * 0.95, 0);
      const hp = []; for (let i = 0; i <= 12; i++) { const t = i / 12; hp.push([0.026 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) * (1 - 0.35 * t) + 0.001, -t * 0.085]); }
      mk(lathe(hp, 14), skinM, hand, 0, 0.01, 0, 0.5);
      this.arms[side] = { sh, el, hand, len: [ua, ua * 0.95 + 0.06], sx };
    }
    // legs
    const pants = std({ map: ctex(256, 256, (g, w, hh) => fabric(g, w, hh, s.legs ?? (top.kind === 'jacket' ? top.color : '#2a2a2e'), { pattern: s.legPattern ?? (top.pattern === 'plaid' && !s.legs ? 'plaid' : 'tweed'), seed: 6, plaid: top.plaid, fleck: s.fleck ?? 0.22 })), roughness: 0.95 });
    const shoe = std({ color: s.shoes ?? '#151314', roughness: 0.5 });
    this.legs = {};
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const hip = G(this.hips, sx * (s.legGap ?? 0.055), 0.02, 0); const l1 = legLen * 0.5, l2 = legLen * 0.5;
      stick(s.legR ?? 0.024, l1 + 0.02, pants, hip); const knee = G(hip, 0, -l1, 0); stick((s.legR ?? 0.024) * 0.92, l2 - 0.02, pants, knee, 0.9);
      const foot = G(knee, 0, -l2 + 0.012, 0); const f = mk(new THREE.SphereGeometry(0.05, 18, 10), shoe, foot, 0, 0, 0.025, 0.6); f.scale.set(0.55, 0.28, 1);
      this.legs[side] = { hip, knee, foot, len: [l1, l2], sx };
    }
    this.root.scale.setScalar(s.scale);
    this.root.traverse((o) => { if (o.isMesh && o.material?.isShaderMaterial) o.frustumCulled = false; });
    this.exprKey = ''; this.reset();
  }
  buildHair(hs, H, W) {
    const col = hs.color ?? '#7a4a2c', m = std({ map: ctex(512, 256, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.strokeStyle = shade(col, -0.07); g.lineWidth = 2; const R = rng(11); for (let i = 0; i < 40; i++) { const x = R() * w; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 14, h * 0.5, x + (R() - 0.5) * 30, h); g.stroke(); } }), roughness: 0.85 });
    const grp = G(this.head);
    const shell = (aTop, aLow, phi0, phiLen, k = 1.05) => { const p = []; for (let i = 0; i <= 20; i++) { const a = aLow + (i / 20) * (aTop - aLow); p.push([W / 2 * Math.cos(a) * (1 + 0.07 * Math.sin(a)) * k, H / 2 + H / 2 * Math.sin(a) * (k - 0.02 + 0.02)]); } return lathe(p, 40, phi0, phiLen); };
    if (hs.type === 'side' || hs.type === 'part') {
      // cap over the crown with a fringe that sweeps across the forehead
      mk(shell(Math.PI / 2, 0.78, 0, TAU, 1.05), m, grp, 0, 0.004, -0.004, 0.9); // crown, hairline high on the forehead
      mk(shell(0.85, 0.02, Math.PI * 0.5 - 0.35, Math.PI + 0.7, 1.045), m, grp, 0, 0, -0.004, 0.9); // back and sides down to ear level
      const tuft = mk(new THREE.SphereGeometry(0.07, 20, 12), m, grp, -W * 0.12, H * 0.9, W * 0.2, 0.9); tuft.scale.set(1.5, 0.55, 0.9); tuft.rotation.set(0.5, 0, 0.3);
    } else if (hs.type === 'white') { // old man's white side hair (under the hat)
      mk(shell(0.9, -0.05, Math.PI * 0.5 + 0.25, Math.PI * 1.0 - 0.5, 1.05), m, grp, 0, 0, -0.004, 0.9);
    } else if (hs.type === 'bob') {
      mk(shell(Math.PI / 2, -0.35, Math.PI * 0.5 + 0.55, Math.PI - 1.1, 1.12), m, grp, 0, 0, -0.01, 1);
      mk(shell(Math.PI / 2, 0.55, 0, TAU, 1.06), m, grp, 0, 0, -0.004, 1);
    } else if (hs.type === 'bun') {
      mk(shell(Math.PI / 2, 0.45, 0, TAU, 1.05), m, grp, 0, 0, -0.004, 0.9);
      mk(new THREE.SphereGeometry(0.06, 16, 12), m, grp, 0, H * 0.95, -W * 0.38, 0.9);
    } else if (hs.type === 'bowl') { // a full fringe across the forehead, sides down to the ears (worn under a cap)
      mk(shell(Math.PI / 2, 0.7, 0, TAU, 1.05), m, grp, 0, 0.004, -0.004, 0.9);
      mk(shell(0.9, hs.low ?? 0.36, -1.25, 2.5, 1.06), m, grp, 0, 0, 0, 0.9);
      mk(shell(0.9, -0.05, 1.05, TAU - 2.1, 1.05), m, grp, 0, 0, -0.004, 0.9);
    } else if (hs.type === 'short') {
      mk(shell(Math.PI / 2, 0.5, 0, TAU, 1.04), m, grp, 0, 0, -0.006, 0.9);
    }
    return grp;
  }
  // rest pose: arms hang a little away from the body
  reset() {
    if (!this.exprKey) this.face("neutral"); // never show a blank head
    this.root.visible = true; this.hips.position.set(0, this.legLen, 0); this.hips.rotation.set(0, 0, 0); this.neck.rotation.set(0, 0, 0); this.head.rotation.set(0, 0, 0);
    for (const k in this.arms) { const a = this.arms[k]; a.sh.rotation.set(0.02, 0, a.sx * 0.1); a.el.rotation.set(-0.08, 0, 0); a.hand.rotation.set(0, 0, 0); }
    for (const k in this.legs) { const l = this.legs[k]; l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); l.foot.rotation.set(0, 0, 0); }
    this.extras?.forEach((e) => (e.visible = false));
    return this;
  }
  at(x, z, yaw = 0, y = 0) { this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0); return this; }
  // body lean forward (bow) and side tilt
  bow(a, side = 0) { this.hips.rotation.x = a; this.hips.rotation.z = side; return this; }
  // knee bend: thighs forward, shins back, hips drop so the feet stay planted (k 0..1)
  crouch(k) { if (!k) return this; const a = k * 0.42; for (const s of ['L', 'R']) { const l = this.legs[s]; l.hip.rotation.x -= a; l.knee.rotation.x += 2 * a; l.foot.rotation.x -= a; } this.hips.position.y -= this.legLen * (1 - Math.cos(a)); return this; }
  look(yaw = 0, pitch = 0, roll = 0) { this.head.rotation.set(-pitch, yaw, roll, 'YXZ'); return this; }
  breathe(t, k = 1) { this.hips.scale.set(1, 1 + Math.sin(t * 2.2) * 0.008 * k, 1); return this; }
  // simple walk cycle: phase in cycles
  walk(phase, k = 1) {
    const p = phase * TAU, sw = 0.45 * k;
    this.legs.L.hip.rotation.x = Math.sin(p) * sw; this.legs.R.hip.rotation.x = -Math.sin(p) * sw;
    this.legs.L.knee.rotation.x = Math.max(0, -Math.cos(p)) * 0.7 * k; this.legs.R.knee.rotation.x = Math.max(0, Math.cos(p)) * 0.7 * k;
    this.legs.L.foot.rotation.x = -this.legs.L.hip.rotation.x * 0.5; this.legs.R.foot.rotation.x = -this.legs.R.hip.rotation.x * 0.5;
    this.arms.L.sh.rotation.x = -Math.sin(p) * 0.35 * k; this.arms.R.sh.rotation.x = Math.sin(p) * 0.35 * k;
    this.hips.position.y = this.legLen - (1 - Math.abs(Math.cos(p))) * 0.025 * k - 0.01 * k; this.hips.rotation.z = Math.sin(p) * 0.03 * k;
    return this;
  }
  // arm by angles: forward raise (x), sideways raise (z), elbow bend
  arm(side, fwd, out = 0, elbow = 0, twist = 0) { const a = this.arms[side]; a.sh.rotation.set(-fwd, twist, a.sx * (0.1 + out)); a.el.rotation.set(-elbow, 0, 0); return this; }
  // two-bone IK: put the hand tip at a world point; the elbow bends towards `pole` (world direction)
  reach(side, target, pole = V(0, -1, -1), k = 1) {
    const a = this.arms[side]; this.root.updateMatrixWorld(true);
    const s = a.sh.getWorldPosition(V()), sc = this.root.scale.x, l1 = a.len[0] * sc, l2 = a.len[1] * sc;
    const d = target.clone().sub(s); const L = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const p = pole.clone().normalize(); p.addScaledVector(d, -p.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    const elbow = s.clone().addScaledVector(d, x).addScaledVector(p, y), hand = s.clone().addScaledVector(d, L);
    const rest = [a.sh.rotation.clone(), a.el.rotation.clone()];
    const aimBone = (bone, from, to) => { // rotate bone so its -Y axis points from->to
      bone.rotation.set(0, 0, 0); bone.updateMatrixWorld(true); const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      const dirW = to.clone().sub(from).normalize(); const dirL = dirW.applyQuaternion(pq.clone().invert());
      bone.quaternion.setFromUnitVectors(V(0, -1, 0), dirL); bone.updateMatrixWorld(true);
    };
    aimBone(a.sh, s, elbow); aimBone(a.el, elbow, hand);
    if (k < 1) { const q1 = new THREE.Quaternion().setFromEuler(rest[0]), q2 = new THREE.Quaternion().setFromEuler(rest[1]); a.sh.quaternion.copy(q1.slerp(a.sh.quaternion, k)); a.el.quaternion.copy(q2.slerp(a.el.quaternion, k)); }
    return this;
  }
  handPos(side, out = V()) { this.root.updateMatrixWorld(true); return this.arms[side].hand.localToWorld(out.set(0, -0.04, 0)); }
  headPos(out = V()) { this.root.updateMatrixWorld(true); return this.head.localToWorld(out.set(0, this.headH * 0.55, 0)); }
  // set the face: name from EXPR or an object; look = [x, y] in -1..1; blink 0..1
  face(e = 'neutral', look = [0, 0], blink = 0) {
    const ex = typeof e === 'string' ? EXPR[e] : e; const key = JSON.stringify([ex, look.map((v) => Math.round(v * 20)), blink > 0.5]);
    if (key === this.exprKey) return this; this.exprKey = key;
    drawFace(this.faceCanvas.g, 1024, ex, this.spec, look, blink);
    // composite: the face square covers phi ±FACE_LON around the front (u = 0.5) and profile angle -1..1 rad (of ±π/2)
    const g = this.headTex.g ?? (this.headTex.g = this.headTex.image.getContext('2d')), W = 2048, Hh = 1024, fw = W * (2 * FACE_LON) / TAU, fh = Hh * 2 / Math.PI;
    g.fillStyle = this.spec.skin; g.fillRect(0, 0, W, Hh);
    if (this.spec.beard) { // the beard is painted on the lower face (so mouth and moustache sit on top of it); a shell gives the chin its bulk
      const x0 = W / 2 - W * 1.5 / TAU, x1 = W / 2 + W * 1.5 / TAU, yT = Hh * (1 - (Math.PI / 2 - 0.2) / Math.PI), R = rng(9);
      g.fillStyle = this.spec.beard; g.beginPath(); g.moveTo(x0, Hh); g.lineTo(x0, yT + 40); g.quadraticCurveTo(W / 2, yT - 30, x1, yT + 40); g.lineTo(x1, Hh); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(110,110,120,.55)'; g.lineWidth = 3; for (let i = 0; i < 90; i++) { const x = x0 + R() * (x1 - x0), y = yT + 30 + R() * (Hh - yT - 30); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 8, y + 16 + R() * 14); g.stroke(); }
    }
    g.drawImage(this.faceCanvas.g.canvas, W / 2 - fw / 2, Hh / 2 - fh / 2, fw, fh); this.headTex.needsUpdate = true; return this;
  }
}

// blink helper: returns 1 during a 0.12 s blink every few seconds (deterministic per seed)
export const blinkAt = (t, seed = 0) => { const p = (t + seed * 1.37) % 3.7; return p > 3.55 ? 1 : 0; };
