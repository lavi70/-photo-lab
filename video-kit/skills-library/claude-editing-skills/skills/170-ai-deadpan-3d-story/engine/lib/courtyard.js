// A sunny old-town courtyard (early 1900s Berlin feel): warm plaster facades with sage shutters, stone arches and
// door frames, window boxes with red flowers, climbing ivy, cobbles with a sand patch and straw, barrels, lamp posts,
// rope barrier posts and easel chalkboards. Static parts are merged per material to keep draw calls low.
import { THREE, V, rng, clamp, lerp } from '/lib/engine.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawGlyphs } from '/lib/glyphs.js';

const TAU = Math.PI * 2;
export const PAL = { plaster: '#efc596', plaster2: '#e8b984', stone: '#ecd6ae', stoneLine: '#c9a97a', shutter: '#9fb08c', door: '#7f9762', frame: '#f4efe6', wood: '#a35f33', woodDark: '#6e3d20', cobble: '#c9ad9f', gap: '#5b4a46', sand: '#ebcb9c', straw: '#e2b950', ivy: '#2f5a2b', leaf: '#4f8a3a', flower: '#e23a2e', iron: '#25211f', board: '#2c2a27', rope: '#e0caa0' };

export function ctex(w, h, draw, rep, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); return t; }
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };

// ---------- textures
function speck(g, w, h, n, a, R, size = 3) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,250,240' : '60,30,10'},${R() * a})`; const s = 1 + R() * size; g.fillRect(R() * w, R() * h, s, s); } }
function mottle(g, w, h, n, a, R, col = '120,70,30') { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = 40 + R() * 160, G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, `rgba(${R() > 0.45 ? '255,240,220' : col},${R() * a})`); G.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = G; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }
export function textures() {
  const R = rng(7), T = {};
  T.plaster = ctex(1024, 1024, (g, w, h) => { g.fillStyle = PAL.plaster; g.fillRect(0, 0, w, h); mottle(g, w, h, 60, 0.18, R); speck(g, w, h, 9000, 0.06, R, 2); g.strokeStyle = 'rgba(120,80,50,.25)'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (R() - 0.5) * 40; y += R() * 30; g.lineTo(x, y); } g.stroke(); } });
  T.stone = ctex(1024, 1024, (g, w, h) => { g.fillStyle = PAL.stone; g.fillRect(0, 0, w, h); const rows = 16; for (let r = 0; r < rows; r++) { let x = -R() * 120; while (x < w) { const bw = 90 + R() * 110; g.fillStyle = shade(PAL.stone, (R() - 0.5) * 0.06); g.fillRect(x + 3, r * h / rows + 3, bw - 6, h / rows - 6); x += bw; } } speck(g, w, h, 8000, 0.08, R, 2); g.strokeStyle = 'rgba(150,115,75,.6)'; g.lineWidth = 3; for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * h / rows); g.lineTo(w, r * h / rows); g.stroke(); } });
  T.block = ctex(512, 512, (g, w, h) => { g.fillStyle = PAL.stone; g.fillRect(0, 0, w, h); mottle(g, w, h, 12, 0.12, R); speck(g, w, h, 4000, 0.08, R, 2); g.strokeStyle = 'rgba(150,115,75,.55)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
  T.brick = ctex(512, 512, (g, w, h) => { g.fillStyle = '#e4cfa4'; g.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 6; c++) { g.fillStyle = shade('#ead7b0', (R() - 0.5) * 0.08); g.fillRect(c * 100 + (r % 2) * 50 + 3, r * 32 + 3, 94, 26); } });
  T.redbrick = ctex(512, 512, (g, w, h) => { g.fillStyle = '#7a3a2a'; g.fillRect(0, 0, w, h); for (let r = 0; r < 24; r++) for (let c = -1; c < 7; c++) { g.fillStyle = shade('#b0503a', (R() - 0.5) * 0.12); g.fillRect(c * 80 + (r % 2) * 40 + 3, r * 21.3 + 2, 74, 17); } }, [2, 2]);
  T.shutter = ctex(256, 512, (g, w, h) => { g.fillStyle = PAL.shutter; g.fillRect(0, 0, w, h); for (let y = 30; y < h - 30; y += 18) { g.fillStyle = 'rgba(40,60,40,.28)'; g.fillRect(22, y + 10, w - 44, 6); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(22, y, w - 44, 4); } g.strokeStyle = shade(PAL.shutter, -0.15); g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); g.beginPath(); g.moveTo(12, h / 2); g.lineTo(w - 12, h / 2); g.stroke(); });
  T.glass = ctex(256, 512, (g, w, h) => { const G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#e9f0f2'); G.addColorStop(0.5, '#f7e6c8'); G.addColorStop(0.52, '#8b5a3a'); G.addColorStop(1, '#5e3a24'); g.fillStyle = G; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(w * 0.1, 0); g.lineTo(w * 0.45, 0); g.lineTo(w * 0.05, h * 0.45); g.lineTo(0, h * 0.4); g.fill(); });
  T.wood = ctex(256, 512, (g, w, h) => { g.fillStyle = PAL.wood; g.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '255,200,150' : '70,30,10'},${0.08 + R() * 0.14})`; g.lineWidth = 1 + R() * 3; const x = R() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (R() - 0.5) * 20, h * 0.3, x + (R() - 0.5) * 20, h * 0.7, x + (R() - 0.5) * 10, h); g.stroke(); } });
  T.leaf = ctex(512, 512, (g, w, h) => { g.fillStyle = '#1d3a1a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const x = R() * w, y = R() * h, s = 9 + R() * 14, a = R() * TAU; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = shade(R() > 0.45 ? PAL.leaf : PAL.ivy, (R() - 0.35) * 0.2); g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.75, -s * 0.1, 0, s * 0.75); g.quadraticCurveTo(-s * 0.75, -s * 0.1, 0, -s); g.fill(); g.strokeStyle = 'rgba(15,35,12,.55)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -s * 0.8); g.lineTo(0, s * 0.55); g.stroke(); g.fillStyle = 'rgba(220,255,170,.12)'; g.beginPath(); g.ellipse(-s * 0.2, -s * 0.25, s * 0.22, s * 0.4, 0.3, 0, TAU); g.fill(); g.restore(); }
    // dark seams along the facet edges so each clump reads as a faceted leafy solid
    g.strokeStyle = 'rgba(8,22,8,.55)'; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w * 0.06, h * 0.92); g.lineTo(w * 0.94, h * 0.92); g.lineTo(w * 0.5, h * 0.08); g.closePath(); g.stroke(); });
  // cobbles: rounded stones in running rows; colour map + bump map from the same layout
  const stones = []; { const rows = 14, cols = 9; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const off = (r % 2) * 0.5; stones.push({ x: (c + off + (R() - 0.5) * 0.12) / cols, y: (r + 0.5 + (R() - 0.5) * 0.1) / rows, w: (0.82 + R() * 0.14) / cols, h: (0.78 + R() * 0.12) / rows, l: (R() - 0.5) * 0.12, hue: R() }); } }
  const drawStones = (g, w, h, bump) => { g.fillStyle = bump ? '#000' : PAL.gap; g.fillRect(0, 0, w, h); if (!bump) { for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(80,110,60,${R() * 0.35})`; g.fillRect(R() * w, R() * h, 3 + R() * 6, 2 + R() * 4); } }
    for (const s of stones) for (const dx of [-1, 0, 1]) { const x = (s.x + dx) * w, y = s.y * h, sw = s.w * w, sh = s.h * h;
      if (bump) { const G = g.createRadialGradient(x, y - sh * 0.1, 1, x, y, Math.max(sw, sh) * 0.6); G.addColorStop(0, '#fff'); G.addColorStop(0.7, '#bbb'); G.addColorStop(1, '#333'); g.fillStyle = G; }
      else { const base = new THREE.Color(PAL.cobble).offsetHSL((s.hue - 0.5) * 0.06, (s.hue - 0.5) * 0.08, s.l); const G = g.createLinearGradient(x, y - sh / 2, x, y + sh / 2); G.addColorStop(0, '#' + base.clone().offsetHSL(0, 0, 0.08).getHexString()); G.addColorStop(1, '#' + base.clone().offsetHSL(0, 0, -0.06).getHexString()); g.fillStyle = G; }
      g.beginPath(); g.roundRect(x - sw / 2, y - sh / 2, sw, sh, Math.min(sw, sh) * 0.45); g.fill(); } };
  T.cobble = ctex(1024, 1024, (g, w, h) => drawStones(g, w, h, false), [13, 13]);
  T.cobbleBump = ctex(1024, 1024, (g, w, h) => drawStones(g, w, h, true), [13, 13], false);
  T.sand = ctex(1024, 1024, (g, w, h) => { g.fillStyle = PAL.sand; g.fillRect(0, 0, w, h); mottle(g, w, h, 40, 0.1, R, '170,120,70'); speck(g, w, h, 20000, 0.1, R, 2); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(150,110,80,.18)'; g.beginPath(); g.arc(R() * w, R() * h, 3 + R() * 6, 0, TAU); g.fill(); } }, [4, 4]);
  return T;
}

// ---------- geometry accumulator: merge everything static per material
class Builder {
  constructor() { this.parts = new Map(); }
  add(geo, mat, m4) { const g = geo.clone(); if (m4) g.applyMatrix4(m4); g.deleteAttribute?.('uv1'); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const k = mat.uuid; if (!this.parts.has(k)) this.parts.set(k, { mat, geos: [] }); this.parts.get(k).geos.push(g.index ? g.toNonIndexed() : g); }
  build(parent, shadow = true) { for (const { mat, geos } of this.parts.values()) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); } this.parts.clear(); }
}
const M4 = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
// box geometry with UVs in world units (so tiled textures keep their scale)
function wbox(w, h, d, scale = 1) { const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const [a, b] = ax > 0.5 ? [d, h] : ay > 0.5 ? [w, d] : [w, h]; uv.setXY(i, uv.getX(i) * a / scale, uv.getY(i) * b / scale); } return g; }

// ---------- a faceted leafy clump: a jittered icosahedron, flat shaded, every facet mapped to the leafy triangle of T.leaf
const clumpCache = new Map();
export function leafClump(r = 1, seed = 1) {
  const k = r.toFixed(3) + '|' + (seed % 12); if (clumpCache.has(k)) return clumpCache.get(k);
  const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, Rr = rng(seed % 12 + 1), jit = new Map();
  for (let i = 0; i < P.count; i++) { const key = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(); if (!jit.has(key)) jit.set(key, 0.82 + Rr() * 0.3); const j = jit.get(key) * r; P.setXYZ(i, P.getX(i) * j, P.getY(i) * j * 0.95, P.getZ(i) * j); }
  const uv = g.attributes.uv, C = [[0.06, 0.08], [0.94, 0.08], [0.5, 0.92]]; for (let f = 0; f < P.count / 3; f++) { const o = f % 3; for (let v = 0; v < 3; v++) uv.setXY(f * 3 + v, ...C[(v + o) % 3]); }
  g.computeVertexNormals(); clumpCache.set(k, g); return g;
}

// ---------- the set
export function buildCourtyard(scene, opt = {}) {
  const T = textures(), R = rng(21), root = new THREE.Group(); root.name = 'courtyard'; scene.add(root);
  const mats = {
    plaster: std({ map: T.plaster, roughness: 0.95 }), stone: std({ map: T.stone }), block: std({ map: T.block }), brick: std({ map: T.brick }), redbrick: std({ map: T.redbrick }),
    trim: std({ color: '#f2e3c6' }), frame: std({ color: PAL.frame, roughness: 0.6 }), glass: std({ map: T.glass, roughness: 0.15, metalness: 0.1, emissive: '#3a2a18', emissiveIntensity: 0.15 }),
    shutter: std({ map: T.shutter, roughness: 0.8 }), door: std({ color: PAL.door, roughness: 0.7 }), doorDark: std({ color: shade(PAL.door, -0.1), roughness: 0.7 }), wood: std({ map: T.wood, roughness: 0.8 }), woodDark: std({ color: PAL.woodDark, roughness: 0.8 }),
    leaf: std({ map: T.leaf, roughness: 0.85, flatShading: true }), flower: std({ color: PAL.flower, roughness: 0.6 }), flower2: std({ color: '#f07a8a', roughness: 0.6 }), iron: std({ color: PAL.iron, roughness: 0.45, metalness: 0.5 }),
    passage: std({ color: '#d9b388', roughness: 1 }), passageFar: std({ color: '#f6dcb4', emissive: '#ffe7c0', emissiveIntensity: 0.12 }), lampGlass: std({ color: '#fff6e2', emissive: '#fff0cc', emissiveIntensity: 0.25, roughness: 0.2 }),
    hoop: std({ color: '#55565c', roughness: 0.4, metalness: 0.6 }), beam: std({ color: '#4b2e1c', roughness: 0.8 }), white: std({ color: '#efe4cc' }),
  };
  const B = new Builder(), extras = [];
  // ground: cobbles everywhere, a sand patch in the middle with a soft edge, straw bits
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), std({ map: T.cobble, bumpMap: T.cobbleBump, bumpScale: 2.2, roughness: 0.85 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);
  const sandA = opt.sand ?? { x: 0, z: -0.5, rx: 4.6, rz: 3.6 };
  const alpha = ctex(512, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const G = g.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.5); G.addColorStop(0, '#fff'); G.addColorStop(0.75, '#ddd'); G.addColorStop(1, '#000'); g.fillStyle = G; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const a = R() * TAU, r = w * (0.36 + R() * 0.14); g.fillStyle = R() > 0.5 ? '#fff' : '#000'; g.beginPath(); g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 4 + R() * 10, 0, TAU); g.fill(); } }, null, false);
  const sandM = std({ map: T.sand, alphaMap: alpha, transparent: true, roughness: 1, depthWrite: false });
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(sandA.rx * 2, sandA.rz * 2), sandM); sand.rotation.x = -Math.PI / 2; sand.position.set(sandA.x, 0.004, sandA.z); sand.receiveShadow = true; sand.renderOrder = 1; root.add(sand);
  T.sand.repeat.set(sandA.rx / 2, sandA.rz / 2);
  { const geo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5); geo.rotateZ(Math.PI / 2); const strawM = std({ color: '#f0c55a', emissive: '#5a3a00', emissiveIntensity: 0.25, roughness: 0.6 }); const n = 140, ims = new THREE.InstancedMesh(geo, strawM, n); const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 1.15; const x = sandA.x + Math.cos(a) * sandA.rx * r, z = sandA.z + Math.sin(a) * sandA.rz * r; ims.setMatrixAt(i, M4(x, 0.006, z, R() * TAU, 0.12 + R() * 0.3, 1, 1)); } ims.receiveShadow = true; root.add(ims); }

  // ---- facade parts (local frame: wall face at z = 0 facing +z, x along the wall, y up)
  const W = (geo, mat, m) => B.add(geo, mat, m);
  function windowUnit(F, x, y, { box = true, shutters = true, w = 1.1, h = 1.55, open = 0 } = {}) {
    // glass + white frame + mullions
    W(new THREE.PlaneGeometry(w, h), mats.glass, F.clone().multiply(M4(x, y + h / 2, 0.03)));
    const fr = 0.07; for (const [a, b, xx, yy] of [[w + 2 * fr, fr, 0, -fr / 2], [w + 2 * fr, fr, 0, h + fr / 2], [fr, h, -w / 2 - fr / 2, h / 2], [fr, h, w / 2 + fr / 2, h / 2], [0.045, h, 0, h / 2], [w, 0.04, 0, h * 0.36], [w, 0.04, 0, h * 0.68]]) W(new THREE.BoxGeometry(a, b, 0.08), mats.frame, F.clone().multiply(M4(x + xx, y + yy, 0.06)));
    W(wbox(w + 0.36, 0.08, 0.26), mats.trim, F.clone().multiply(M4(x, y - 0.12, 0.13))); // sill
    W(wbox(w + 0.5, 0.3, 0.14, 1.2), mats.brick, F.clone().multiply(M4(x, y + h + 0.24, 0.07))); // header
    W(wbox(w + 0.62, 0.07, 0.2), mats.trim, F.clone().multiply(M4(x, y + h + 0.42, 0.1)));
    W(wbox(0.26, 0.24, 0.1), mats.brick, F.clone().multiply(M4(x, y + h + 0.5, 0.05)));
    if (shutters) for (const s of [-1, 1]) { const sw = w * 0.52, g = new THREE.PlaneGeometry(sw, h + 0.1); W(new THREE.BoxGeometry(sw, h + 0.1, 0.04), mats.shutter, F.clone().multiply(M4(x + s * (w / 2 + 0.1 + sw / 2), y + h / 2, 0.05))); }
    if (box) flowerBox(F, x, y - 0.12, w + 0.2);
  }
  function flowerBox(F, x, y, w) {
    W(wbox(w, 0.22, 0.24, 0.5), mats.wood, F.clone().multiply(M4(x, y - 0.24, 0.3)));
    for (const s of [-0.3, 0.3]) W(new THREE.BoxGeometry(0.04, 0.2, 0.2), mats.woodDark, F.clone().multiply(M4(x + s * w, y - 0.35, 0.22)));
    const n = Math.round(w * 6); for (let i = 0; i < n; i++) { const px = x - w / 2 + 0.08 + (i / (n - 1)) * (w - 0.16), r = 0.08 + R() * 0.05; W(leafClump(r, 3 + i), mats.leaf, F.clone().multiply(M4(px, y - 0.05 + R() * 0.05, 0.3 + (R() - 0.5) * 0.08, R() * 3, 1.2, 0.8, 1))); if (R() < 0.75) W(new THREE.IcosahedronGeometry(0.035 + R() * 0.02, 1), R() < 0.8 ? mats.flower : mats.flower2, F.clone().multiply(M4(px + (R() - 0.5) * 0.1, y + 0.05 + R() * 0.05, 0.36 + R() * 0.05))); }
  }
  function door(F, x, w = 1.5, h = 2.6) {
    W(new THREE.BoxGeometry(w, h, 0.08), mats.door, F.clone().multiply(M4(x, h / 2 + 0.3, 0.02)));
    for (const s of [-1, 1]) for (const [yy, hh] of [[0.55, 0.9], [1.65, 1.0]]) W(new THREE.BoxGeometry(w / 2 - 0.2, hh, 0.04), mats.doorDark, F.clone().multiply(M4(x + s * w / 4, 0.3 + yy + hh / 2 - 0.25, 0.07)));
    W(new THREE.BoxGeometry(0.03, h, 0.1), mats.doorDark, F.clone().multiply(M4(x, h / 2 + 0.3, 0.05)));
    W(new THREE.SphereGeometry(0.035, 10, 8), std({ color: '#d4a640', metalness: 0.8, roughness: 0.3 }), F.clone().multiply(M4(x + 0.12, 1.4, 0.12)));
    for (const s of [-1, 1]) W(wbox(0.32, h + 0.35, 0.22, 1.2), mats.brick, F.clone().multiply(M4(x + s * (w / 2 + 0.16), (h + 0.35) / 2 + 0.3, 0.1)));
    W(wbox(w + 0.9, 0.32, 0.26, 1.2), mats.brick, F.clone().multiply(M4(x, h + 0.3 + 0.36, 0.12))); W(wbox(w + 1.1, 0.08, 0.32), mats.trim, F.clone().multiply(M4(x, h + 0.3 + 0.56, 0.15)));
    for (let i = 0; i < 2; i++) W(wbox(w + 1.2 - i * 0.3, 0.15, 0.9 - i * 0.35, 1), mats.stone, F.clone().multiply(M4(x, 0.075 + i * 0.15, 0.45 - i * 0.17)));
  }
  // facade: wall with optional arch hole, plinth, string course, cornice, windows; cfg.items: [{t:'arch'|'door'|'win', x}]
  function facade(F, wlen, cfg) {
    const H = cfg.h ?? 11, base = 0.75;
    const sh = new THREE.Shape(); sh.moveTo(-wlen / 2, 0); sh.lineTo(wlen / 2, 0); sh.lineTo(wlen / 2, H); sh.lineTo(-wlen / 2, H); sh.closePath();
    for (const it of cfg.items) if (it.t === 'arch') { const aw = it.w ?? 2.8, ah = it.h ?? 3.4, p = new THREE.Path(); p.moveTo(it.x - aw / 2, 0); p.lineTo(it.x - aw / 2, ah - aw / 2); p.absarc(it.x, ah - aw / 2, aw / 2, Math.PI, 0, true); p.lineTo(it.x + aw / 2, 0); p.closePath(); sh.holes.push(p); }
    const wall = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 24 }); wall.translate(0, 0, -0.5); { const uv = wall.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); }
    W(wall, mats.plaster, F);
    // plinth (stone) except under arches and doors
    W(wbox(wlen, base, 0.12, 1.5), mats.stone, F.clone().multiply(M4(0, base / 2, 0.06)));
    W(wbox(wlen, 0.12, 0.2), mats.trim, F.clone().multiply(M4(0, 4.15, 0.1))); W(wbox(wlen, 0.08, 0.14), mats.trim, F.clone().multiply(M4(0, 4.33, 0.07)));
    W(wbox(wlen, 0.35, 0.4), mats.trim, F.clone().multiply(M4(0, H - 0.2, 0.2)));
    // quoins at the ends
    if (cfg.quoins) for (const s of [-1, 1]) for (let i = 0; i < 18; i++) W(wbox(i % 2 ? 0.5 : 0.8, 0.5, 0.08, 1), mats.block, F.clone().multiply(M4(s * (wlen / 2 - (i % 2 ? 0.25 : 0.4)), 0.25 + i * 0.55 + 0.3, 0.04)));
    for (const it of cfg.items) {
      if (it.t === 'arch') {
        const aw = it.w ?? 2.8, ah = it.h ?? 3.4, rr = aw / 2, cy = ah - rr, n = 13;
        for (let i = 0; i < n; i++) { const a = Math.PI - (i + 0.5) * Math.PI / n; W(wbox(0.5, 0.36, 0.14, 1), mats.block, F.clone().multiply(M4(it.x + Math.cos(a) * (rr + 0.25), cy + Math.sin(a) * (rr + 0.25), 0.07, 0, 1, 1, 1, 0, a - Math.PI / 2))); }
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) W(wbox(i % 2 ? 0.42 : 0.6, 0.55, 0.14, 1), mats.block, F.clone().multiply(M4(it.x + s * (rr + (i % 2 ? 0.21 : 0.3)), 0.28 + i * 0.58, 0.07)));
        // passage: the arch outline extruded back into the wall (side surfaces only), with a bright far end
        const L = it.depth ?? 6, ap = new THREE.Shape(); ap.moveTo(-aw / 2, 0); ap.lineTo(-aw / 2, cy); ap.absarc(0, cy, rr, Math.PI, 0, true); ap.lineTo(aw / 2, 0); ap.closePath();
        const tun = new THREE.ExtrudeGeometry(ap, { depth: L, bevelEnabled: false, curveSegments: 24 }); tun.translate(it.x, 0, -0.5 - L);
        const tm = new THREE.Mesh(tun, [new THREE.MeshBasicMaterial({ visible: false }), std({ color: '#dcb58a', roughness: 1, side: THREE.BackSide })]); tm.applyMatrix4(F); tm.receiveShadow = true; extras.push(tm);
        W(new THREE.PlaneGeometry(L * 0 + aw, L), std({ map: T.cobble, color: '#d8c0b0' }), F.clone().multiply(M4(it.x, 0.01, -0.5 - L / 2, 0, 1, 1, 1, -Math.PI / 2)));
        W(new THREE.PlaneGeometry(aw, ah), mats.passageFar, F.clone().multiply(M4(it.x, ah / 2, -0.5 - L)));
        // the far courtyard seen through: a window and flower box on the far wall
        W(new THREE.PlaneGeometry(0.7, 0.9), mats.glass, F.clone().multiply(M4(it.x, ah * 0.6, -0.49 - L)));
        W(new THREE.BoxGeometry(0.9, 0.15, 0.15), mats.wood, F.clone().multiply(M4(it.x, ah * 0.6 - 0.55, -0.45 - L)));
        for (let i = 0; i < 5; i++) W(new THREE.IcosahedronGeometry(0.07, 1), i % 2 ? mats.flower : mats.leaf, F.clone().multiply(M4(it.x - 0.36 + i * 0.18, ah * 0.6 - 0.42, -0.42 - L)));
        // stairs inside
        if (it.stairs) for (let i = 0; i < 5; i++) W(wbox(aw - 0.1, 0.16, 0.35, 1), mats.stone, F.clone().multiply(M4(it.x, 0.08 + i * 0.16, -0.5 - L * 0.55 - i * 0.35)));
      }
      if (it.t === 'door') door(F, it.x, it.w, it.h);
      if (it.t === 'win') windowUnit(F, it.x, it.y ?? 1.5, it);
      if (it.t === 'gwin') windowUnit(F, it.x, 1.45, { ...it, box: it.box ?? true });
    }
    // upper floors: two rows of windows
    for (const x of cfg.upper ?? []) { windowUnit(F, x, 5.1, { box: R() < 0.85 }); windowUnit(F, x, 8.2, { box: R() < 0.55 }); }
  }
  // ---- ivy: a wandering column of leafy clumps
  const ivyM = new THREE.Matrix4();
  function ivy(F, x0, h, seed = 1, spread = 1) {
    const Ri = rng(seed); let x = x0; const out = [];
    for (let y = 0.35; y < h; y += 0.36) { x += (Ri() - 0.5) * 0.3 * spread; const n = 1 + Math.floor(Ri() * 2.2 * spread); for (let k = 0; k < n; k++) { const r = 0.27 + Ri() * 0.18 * (y < h * 0.7 ? 1.2 : 0.8); out.push(F.clone().multiply(M4(x + (k - (n - 1) / 2) * 0.62 + (Ri() - 0.5) * 0.35 * spread, y + (Ri() - 0.5) * 0.15, 0.22 + Ri() * 0.25, Ri() * 6, r * 1.1, r * 1.15, r * 0.8, Ri() * 3))); } }
    // stray clumps that float off the main column like the reference
    for (let i = 0; i < 12 * spread; i++) { const y = 0.6 + Ri() * h, r = 0.17 + Ri() * 0.12; out.push(F.clone().multiply(M4(x0 + (Ri() - 0.5) * 3.4 * spread, y, 0.24 + Ri() * 0.2, Ri() * 6, r * 1.1, r * 1.15, r * 0.85, Ri() * 3))); }
    return out;
  }
  const ivyMats = []; const clumpGeo = leafClump(1, 9);
  // ---- layout: courtyard x in [-10, 10], z in [-9, 9]
  const north = M4(0, 0, -9), east = M4(10, 0, 0, -Math.PI / 2), west = M4(-10, 0, 0, Math.PI / 2), south = M4(0, 0, 9, Math.PI);
  facade(north, 21, { quoins: false, items: [{ t: 'arch', x: -0.5, w: 2.9, h: 3.6, depth: 7, stairs: true }, { t: 'gwin', x: -4.2 }, { t: 'gwin', x: 3.6 }, { t: 'gwin', x: 7.4 }, { t: 'gwin', x: -7.8 }], upper: [-7.8, -4.2, -0.5, 3.6, 7.4] });
  facade(east, 19, { quoins: true, items: [{ t: 'door', x: -2.2 }, { t: 'gwin', x: 1.6 }, { t: 'gwin', x: -6.2 }, { t: 'gwin', x: 5.2 }], upper: [-6.2, -2.2, 1.6, 5.2] });
  facade(west, 19, { quoins: true, items: [{ t: 'arch', x: 1.0, w: 2.6, h: 3.3, depth: 6 }, { t: 'gwin', x: -3.0 }, { t: 'door', x: -6.6 }, { t: 'gwin', x: 5.2 }], upper: [-6.6, -3.0, 1.0, 5.2] });
  facade(south, 21, { quoins: false, items: [{ t: 'door', x: 1.2 }, { t: 'gwin', x: -2.6 }, { t: 'gwin', x: 5.0 }, { t: 'arch', x: -7.0, w: 2.6, h: 3.3, depth: 5 }], upper: [-7.0, -2.6, 1.2, 5.0, 8.2] });
  const ivyAll = [...ivy(north, 2.0, 10.5, 3, 1.1), ...ivy(east, 4.0, 8, 5, 0.9), ...ivy(west, -1.4, 9, 7, 0.9), ...ivy(south, -4.5, 9, 9, 1.0), ...ivy(north, -9.6, 6, 11, 0.6)];
  { const ims = new THREE.InstancedMesh(clumpGeo, mats.leaf, ivyAll.length); ivyAll.forEach((m, i) => ims.setMatrixAt(i, m)); ims.castShadow = ims.receiveShadow = true; root.add(ims); root.ivy = ims; }
  B.build(root); for (const m of extras) root.add(m);

  // ---- props (separate objects so shots can move or hide them)
  const props = {};
  props.barrel = (x, z, flowers = true) => { const g = new THREE.Group(); const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.06, t * 0.85)); } const b = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), mats.wood); b.castShadow = b.receiveShadow = true; g.add(b);
    for (const y of [0.12, 0.42, 0.73]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.345 - Math.abs(y - 0.42) * 0.12, 0.012, 6, 32), mats.hoop); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); }
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.31, 24), mats.woodDark); top.rotation.x = -Math.PI / 2; top.position.y = 0.84; g.add(top);
    if (flowers) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = i ? 0.18 : 0; const l = new THREE.Mesh(leafClump(0.13 + R() * 0.05, 40 + i), mats.leaf); l.position.set(Math.cos(a) * r, 0.92 + R() * 0.1, Math.sin(a) * r); l.castShadow = true; g.add(l); if (i % 2 === 0) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), mats.flower); f.position.set(Math.cos(a) * (r + 0.06), 1.04 + R() * 0.06, Math.sin(a) * (r + 0.06)); g.add(f); } }
    g.position.set(x, 0, z); root.add(g); return g; };
  props.lamp = (x, z) => { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 3.4, 12), mats.iron); p.position.y = 1.7; g.add(p); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.4, 12), mats.iron); b.position.y = 0.2; g.add(b);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.45, 4), mats.lampGlass); cage.position.y = 3.65; cage.rotation.y = Math.PI / 4; g.add(cage); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 4), mats.iron); cap.position.y = 3.98; cap.rotation.y = Math.PI / 4; g.add(cap); const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mats.iron); k.position.y = 4.12; g.add(k);
    for (let i = 0; i < 4; i++) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.47, 0.025), mats.iron); const a = (i / 4) * TAU + Math.PI / 4; e.position.set(Math.cos(a) * 0.16, 3.65, Math.sin(a) * 0.16); g.add(e); }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), mats.iron); arm.position.y = 3.1; g.add(arm);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); root.add(g); return g; };
  props.bench = (x, z, ry = 0) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(wbox(1.6, 0.05, 0.12, 0.5), mats.wood); s.position.set(0, 0.45, i * 0.14 - 0.14); g.add(s); } for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(wbox(1.6, 0.12, 0.04, 0.5), mats.wood); s.position.set(0, 0.62 + i * 0.16, -0.24); g.add(s); } for (const sx of [-0.7, 0.7]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), mats.woodDark); l.position.set(sx, 0.45, -0.24); g.add(l); const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), mats.woodDark); l2.position.set(sx, 0.22, 0.12); g.add(l2); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g); return g; };
  // rope barrier: posts with dark caps + sagging rope between consecutive points
  props.rope = (pts) => { const g = new THREE.Group(); const postM = mats.wood, capM = std({ color: '#3a3438', roughness: 0.5, metalness: 0.3 }), ropeM = std({ color: PAL.rope, roughness: 0.9 });
    for (const [x, z] of pts) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.95, 16), postM); p.position.set(x, 0.5, z); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.07, 18), capM); c.position.set(x, 0.99, z); const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 18), capM); c2.position.set(x, 1.04, z); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 20), postM); b.position.set(x, 0.025, z); g.add(p, c, c2, b); }
    for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], cps = []; for (let k = 0; k <= 12; k++) { const t = k / 12; cps.push(V(lerp(x0, x1, t), 0.86 - Math.sin(t * Math.PI) * 0.16, lerp(z0, z1, t))); } const r = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cps), 24, 0.03, 8), ropeM); g.add(r); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); root.add(g); return g; };
  // a potted tree (wooden tub, trunk, faceted leafy crown) and low bushes: foreground leaves for the camera to pass through
  props.tree = (x, z, { h = 2.2, r = 0.75, seed = 3 } = {}) => { const g = new THREE.Group(), Rt = rng(seed);
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.6, 20), mats.wood); tub.position.y = 0.3; g.add(tub); for (const y of [0.12, 0.48]) { const hp = new THREE.Mesh(new THREE.TorusGeometry(0.4 - y * 0.1 + 0.02, 0.012, 6, 32), mats.hoop); hp.rotation.x = Math.PI / 2; hp.position.y = y; g.add(hp); }
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.39, 20), std({ color: '#4a3020' })); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.58; g.add(soil);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, h * 0.7, 8), mats.beam); tr.position.y = 0.58 + h * 0.35; g.add(tr);
    const cy = 0.58 + h * 0.7; for (let i = 0; i < 16; i++) { const a = Rt() * TAU, rr = Math.sqrt(Rt()) * r * 0.75, s = r * (0.36 + Rt() * 0.22); const l = new THREE.Mesh(leafClump(s, seed * 31 + i), mats.leaf); l.position.set(Math.cos(a) * rr, cy + (Rt() - 0.3) * r * 0.9, Math.sin(a) * rr); l.rotation.set(Rt() * 3, Rt() * 3, 0); g.add(l); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); root.add(g); return g; };
  props.bush = (x, z, r = 0.5, seed = 5) => { const g = new THREE.Group(), Rb = rng(seed); for (let i = 0; i < 7; i++) { const a = Rb() * TAU, rr = Rb() * r * 0.6, s = r * (0.4 + Rb() * 0.25); const l = new THREE.Mesh(leafClump(s, seed * 17 + i), mats.leaf); l.position.set(Math.cos(a) * rr, s * 0.8 + Rb() * r * 0.5, Math.sin(a) * rr); l.castShadow = l.receiveShadow = true; g.add(l); if (i % 2 === 0) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), mats.flower); f.position.copy(l.position).add(V(0, s * 0.7, s * 0.4)); g.add(f); } } g.position.set(x, 0, z); root.add(g); return g; };
  props.mats = mats; props.T = T; props.root = root; props.leafClump = leafClump;
  return props;
}

// ---------- easel chalkboard with a writable surface (chalk text drawn by a callback)
export function easel(mats) {
  const g = new THREE.Group(), W = 1.25, H = 0.9, bottom = 0.95;
  const wood = mats.wood, leg = (x, z, h, rx, rz) => { const m = new THREE.Mesh(wbox(0.07, h, 0.05, 0.4), wood); m.geometry.translate(0, h / 2, 0); m.position.set(x, 0, z); m.rotation.set(rx, 0, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  leg(-0.5, 0.05, 2.15, -0.06, -0.08); leg(0.5, 0.05, 2.15, -0.06, 0.08); leg(0, -0.55, 2.05, 0.28, 0);
  const frame = new THREE.Mesh(wbox(W + 0.12, H + 0.12, 0.05, 0.4), wood); frame.position.set(0, bottom + H / 2, 0.11); frame.castShadow = frame.receiveShadow = true; g.add(frame);
  const tray = new THREE.Mesh(wbox(W + 0.25, 0.04, 0.12, 0.4), wood); tray.position.set(0, bottom - 0.08, 0.15); tray.castShadow = true; g.add(tray);
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), std({ color: '#f4f1ea' })); c.rotation.z = Math.PI / 2; c.position.set(-0.25 + i * 0.13, bottom - 0.05, 0.17); g.add(c); }
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 740; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), std({ map: tex, roughness: 0.95 })); board.position.set(0, bottom + H / 2, 0.14); board.receiveShadow = true; g.add(board);
  const base = (gg, w, h) => { const R = rng(31); gg.fillStyle = PAL.board; gg.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = R() * w, y = R() * h, r = 60 + R() * 140, G = gg.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, 'rgba(230,220,200,.07)'); G.addColorStop(1, 'rgba(0,0,0,0)'); gg.fillStyle = G; gg.fillRect(x - r, y - r, r * 2, r * 2); } };
  const ctx = cv.getContext('2d'); let last = null;
  // text: a sum like "3+2"; reveal 0..1 draws it stroke by stroke, left to right
  // erase 0..1 wipes the text away from left to right, leaving a faint chalk haze
  g.write = (text, reveal = 1, erase = 0) => { const key = text + '|' + Math.round(reveal * 60) + '|' + Math.round(erase * 40); if (key === last) return; last = key; base(ctx, 1024, 740);
    if (text) drawGlyphs(ctx, text, 512, 360, 360, 'chalk', reveal);
    if (erase > 0) { const x = erase * 1100 - 60; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, 740); ctx.clip(); base(ctx, 1024, 740); ctx.fillStyle = 'rgba(235,230,220,.07)'; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.ellipse(140 + i * 70, 360 + Math.sin(i * 2.3) * 90, 120, 60, 0.3, 0, 6.3); ctx.fill(); } ctx.restore(); }
    tex.needsUpdate = true; };
  g.write(''); g.board = board; return g;
}
