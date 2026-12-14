// A 1940s four-engine heavy bomber (B-29 class), built procedurally in real metres.
// Local frame: +z = forward (nose), +y = up, +x = port (left). Origin = ground under the wing root, wheels down.
// Hero version: glazed nose with frames, cockpit (two seats, panel, yokes), crew compartment (navigator desk, radio desk),
// forward bomb bay (ring frames, catwalk, rails, red lamp, hatch), spinning props, retractable gear, X-ray skin mode.
// Low version (background planes): exterior only, merged per material.
import { THREE, V, clamp, lerp, rng } from '/lib/engine.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
export const AX = 3.05; // fuselage axis height above the ground (wheels down)
export const FR = 1.45; // fuselage radius
// fuselage radius along z (tail z=-15.2 .. nose tip z=15.4); the tail sweeps up
const PROFILE = [[-15.2, 0.32], [-14.4, 0.48], [-12.5, 0.72], [-10, 1.0], [-7.5, 1.3], [-5.5, 1.43], [-4, FR], [11.6, FR], [12.6, 1.42], [13.4, 1.33], [14.1, 1.14], [14.7, 0.86], [15.1, 0.5], [15.32, 0.18], [15.4, 0.0]];
export const radiusAt = (z) => { for (let i = 0; i < PROFILE.length - 1; i++) { const [z0, r0] = PROFILE[i], [z1, r1] = PROFILE[i + 1]; if (z >= z0 && z <= z1) return lerp(r0, r1, (z - z0) / (z1 - z0)); } return 0; };
export const lift = (z) => (z < -5 ? Math.pow((-5 - z) / 10.2, 1.6) * 1.05 : 0); // tail upsweep
export const NOSE_GLASS = 12.25; // glazing starts here

function ctex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, ...o });

// a body of revolution around the z axis: rings at z with radius fn, angle 0 = top. Returns geometry with uv (u around, v = z)
function revolve(zs, rad, seg = 48, a0 = 0, a1 = TAU, dy = () => 0) {
  const pos = [], uv = [], idx = []; const n = zs.length;
  for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) { const a = a0 + (a1 - a0) * j / seg, r = rad(zs[i]); pos.push(Math.sin(a) * r, Math.cos(a) * r + dy(zs[i]), zs[i]); uv.push(j / seg, (zs[i] + 16) / 32); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; if (zs[n - 1] > zs[0]) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// loft a list of closed 2D sections; each section: { pts: [[a,b]...], at: (a,b) -> Vector3 }
function loft(sections, closeEnds = true) {
  const pos = [], uv = [], idx = [], m = sections[0].pts.length;
  sections.forEach((s, i) => s.pts.forEach(([a, b], j) => { const p = s.at(a, b); pos.push(p.x, p.y, p.z); uv.push(j / (m - 1), i / (sections.length - 1)); }));
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, A = i * m + j, B = i * m + j2, C = (i + 1) * m + j, D = (i + 1) * m + j2; idx.push(A, C, B, B, C, D); }
  if (closeEnds) for (const i of [0, sections.length - 1]) { const c = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < m; j++) { cx += pos[(i * m + j) * 3]; cy += pos[(i * m + j) * 3 + 1]; cz += pos[(i * m + j) * 3 + 2]; } pos.push(cx / m, cy / m, cz / m); uv.push(0.5, 0.5); for (let j = 0; j < m; j++) { const j2 = (j + 1) % m; if (i === 0) idx.push(c, i * m + j, i * m + j2); else idx.push(c, i * m + j2, i * m + j); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a symmetric airfoil outline (chord 1, thickness t), points from trailing edge over the top and back under
const airfoil = (t = 0.14, n = 14) => { const up = [], lo = []; for (let i = 0; i <= n; i++) { const x = 1 - Math.pow(i / n, 1.6), y = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4); up.push([x, y]); } for (let i = n - 1; i > 0; i--) { const [x, y] = up[i]; lo.push([x, -y]); } return up.concat(lo); };

// ---------- textures (shared)
let TX = null;
function textures() {
  if (TX) return TX; const R = rng(29); TX = {};
  TX.skin = ctex(2048, 1024, (g, w, h) => {
    const G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#cfd3d8'); G.addColorStop(0.5, '#dde0e3'); G.addColorStop(1, '#c4c8ce'); g.fillStyle = G; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,255,255' : '90,95,105'},${R() * 0.08})`; g.fillRect(R() * w, R() * h, 40 + R() * 300, 20 + R() * 120); }
    g.strokeStyle = 'rgba(70,75,85,.45)'; g.lineWidth = 2; for (let y = 0; y < h; y += h / 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x < w; x += w / 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = 'rgba(60,65,75,.35)'; for (let y = h / 52; y < h; y += h / 26) for (let x = 0; x < w; x += 9) g.fillRect(x, y - 1, 2, 2);
  });
  TX.skinBump = ctex(1024, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; for (let y = 0; y < h; y += h / 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let x = 0; x < w; x += w / 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }, false);
  TX.panel = ctex(512, 512, (g, w, h) => { g.fillStyle = '#9fb0c8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,255,255' : '40,50,70'},${R() * 0.07})`; g.fillRect(R() * w, R() * h, 60 + R() * 160, 30 + R() * 100); }
    g.strokeStyle = 'rgba(40,50,70,.55)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.fillStyle = 'rgba(30,40,60,.55)'; for (let x = 10; x < w; x += 22) { g.fillRect(x, 8, 3, 3); g.fillRect(x, h - 11, 3, 3); } for (let y = 10; y < h; y += 22) { g.fillRect(8, y, 3, 3); g.fillRect(w / 2 + 6, y, 3, 3); } });
  TX.grate = ctex(256, 256, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h); g.fillStyle = '#5d6a80'; for (let i = 0; i <= 16; i++) { g.fillRect(i * 16 - 2, 0, 4, h); g.fillRect(0, i * 16 - 2, w, 4); } });
  TX.instr = ctex(1024, 256, (g, w, h) => { g.fillStyle = '#23262b'; g.fillRect(0, 0, w, h); const dial = (x, y, r) => { g.fillStyle = '#0d0f12'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#9aa1ab'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#e8e6df'; g.lineWidth = 2; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75); g.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); g.stroke(); } const a = R() * TAU; g.strokeStyle = '#f2f0e6'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); g.stroke(); };
    for (let i = 0; i < 9; i++) dial(70 + i * 110, 80, 40); for (let i = 0; i < 11; i++) dial(55 + i * 92, 190, 30); for (let i = 0; i < 8; i++) { g.fillStyle = ['#46e07a', '#f2c94c', '#ff5b4f'][i % 3]; g.beginPath(); g.arc(420 + i * 26, 135, 6, 0, TAU); g.fill(); } });
  TX.marks = ctex(2048, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); });
  return TX;
}

// a USAAF-style star-and-bar insignia texture
const insignia = () => ctex(512, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1f2e5e'; g.beginPath(); g.arc(256, 128, 100, 0, TAU); g.fill(); g.fillRect(96, 92, 320, 72); g.fillStyle = '#f3f2ee'; g.fillRect(110, 104, 292, 48); g.fillStyle = '#1f2e5e'; g.beginPath(); g.arc(256, 128, 86, 0, TAU); g.fill(); g.fillStyle = '#f3f2ee'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 : 84; g.lineTo(256 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill(); g.fillStyle = '#c1272d'; g.fillRect(110, 122, 292, 12); g.fillStyle = '#f3f2ee'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 : 84; g.lineTo(256 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill(); });
const decal = (tex, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
const textTex = (txt, font, col = '#121418', W = 1024, H = 256) => ctex(W, H, (g) => { g.clearRect(0, 0, W, H); g.fillStyle = col; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2); });

export function bomberMaterials() {
  const T = textures();
  return {
    skin: std({ map: T.skin, bumpMap: T.skinBump, bumpScale: 0.6, roughness: 0.38, metalness: 0.55, color: '#ffffff', envMapIntensity: 1.0 }),
    dark: std({ color: '#2b2f35', roughness: 0.5, metalness: 0.3 }),
    prop: std({ color: '#1d1f22', roughness: 0.45, metalness: 0.2 }),
    tip: std({ color: '#e8c63a', roughness: 0.5 }),
    tyre: std({ color: '#151515', roughness: 0.9 }),
    hub: std({ color: '#b9bec4', roughness: 0.35, metalness: 0.6 }),
    strut: std({ color: '#c8ccd0', roughness: 0.3, metalness: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe6ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.7 }),
    frame: std({ color: '#555a62', roughness: 0.4, metalness: 0.45 }),
    interior: std({ map: T.panel, color: '#ffffff', roughness: 0.75, metalness: 0.15, side: THREE.BackSide }),
    rib: std({ color: '#3f5f9e', roughness: 0.55, metalness: 0.3 }),
    rail: std({ color: '#5a6f99', roughness: 0.45, metalness: 0.5 }),
    grate: new THREE.MeshStandardMaterial({ map: T.grate, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4, color: '#ffffff' }),
    seat: std({ color: '#5a4a36', roughness: 0.8 }),
    desk: std({ color: '#7a6a4a', roughness: 0.7 }),
    instr: std({ map: T.instr, roughness: 0.5, emissive: '#ffffff', emissiveMap: T.instr, emissiveIntensity: 0.15 }),
    lampRed: std({ color: '#ff4a3a', emissive: '#ff3a2a', emissiveIntensity: 2.5 }),
    lampGreen: std({ color: '#6aff7a', emissive: '#3aff5a', emissiveIntensity: 2.2 }),
    lampWhite: std({ color: '#fff4dc', emissive: '#fff0d0', emissiveIntensity: 4 }),
    xray: new THREE.MeshStandardMaterial({ color: '#4aa0ff', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, emissive: '#2a6ad8', emissiveIntensity: 0.35 }),
    xrib: new THREE.MeshBasicMaterial({ color: '#f2f7ff', transparent: true, opacity: 0.9 }),
  };
}

const M = (geo, mat, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent?.add(m); return m; };
const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };

// ---------- the exterior pieces (used by both versions)
function exterior(mt, add, opt = {}) {
  // fuselage (metal part ends where the glazing starts)
  const zs = []; for (let z = -15.2; z <= NOSE_GLASS + 1e-6; z += 0.25) zs.push(+z.toFixed(3));
  add('skin', revolve(zs, radiusAt, 56, 0, TAU, (z) => AX + lift(z)));
  // wings: root at the fuselage side, leading edge z = 4.6 at the root, swept slightly, dihedral 4.5 deg
  const wingSec = (x, chord, le, thick) => ({ pts: airfoil(thick), at: (a, b) => V(x, AX - 0.35 + Math.abs(x) * 0.075 + b * chord, le - a * chord) });
  for (const s of [1, -1]) {
    const secs = [wingSec(s * 1.1, 5.6, 4.6, 0.16), wingSec(s * 8.5, 4.3, 3.95, 0.14), wingSec(s * 18.5, 2.6, 2.6, 0.12), wingSec(s * 21.4, 1.6, 2.0, 0.11)];
    add('skin', loft(s > 0 ? secs : secs.slice().reverse()));
  }
  // horizontal tail and fin
  for (const s of [1, -1]) { const hs = (x, ch, le) => ({ pts: airfoil(0.11), at: (a, b) => V(x, AX + 0.55 + b * ch, le - a * ch) }); const secs = [hs(s * 0.4, 4.2, -10.6), hs(s * 4, 3.2, -11.6), hs(s * 6.6, 1.7, -12.6)]; add('skin', loft(s > 0 ? secs : secs.slice().reverse())); }
  { const fs = (y, ch, le) => ({ pts: airfoil(0.1), at: (a, b) => V(b * ch * 0.9, y, le - a * ch) }); add('skin', loft([fs(AX + 0.5, 6.4, -8.2), fs(AX + 3.5, 4.6, -10.7), fs(AX + 6.0, 3.0, -12.4), fs(AX + 6.35, 2.2, -12.8)])); }
  // engine nacelles + cowl rings
  for (const x of [4.15, -4.15, 8.4, -8.4]) {
    const y = AX - 0.35 + Math.abs(x) * 0.075 - 0.05, z0 = Math.abs(x) < 5 ? 4.4 : 3.85, nz = []; for (let z = -2.4; z <= 3.5; z += 0.25) nz.push(z);
    const nr = (z) => (z > 2.9 ? lerp(0.78, 0.6, (z - 2.9) / 0.6) : z < -1 ? lerp(0.62, 0.25, (-1 - z) / 1.4) : 0.8);
    const g = revolve(nz, nr, 28, 0, TAU, (z) => (z < 0 ? z * 0.05 : 0)); g.translate(x, y, z0); add('skin', g);
    const ring = new THREE.TorusGeometry(0.66, 0.08, 10, 28); ring.translate(x, y, z0 + 3.45); add('dark', ring);
    const face = new THREE.CircleGeometry(0.62, 24); face.translate(x, y, z0 + 3.48); add('dark', face);
    for (let k = 0; k < 2; k++) { const ex = new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8); ex.rotateX(Math.PI / 2); ex.translate(x + (k ? 0.45 : -0.45), y - 0.5, z0 + 1.2); add('dark', ex); }
  }
  // gun turrets (small domes) and sighting blisters
  for (const [z, top] of [[9.2, 1], [-1.8, 1], [7.4, -1], [-4.5, -1]]) { const d = new THREE.SphereGeometry(0.5, 20, 10, 0, TAU, 0, Math.PI / 2); if (top < 0) d.rotateX(Math.PI); d.translate(0, AX + top * (FR - 0.05), z); add('skin', d); const gun = new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6); gun.rotateX(Math.PI / 2); gun.translate(0.12, AX + top * (FR + 0.25), z + 0.7); add('dark', gun); const gun2 = gun.clone(); gun2.translate(-0.24, 0, 0); add('dark', gun2); }
  for (const s of [1, -1]) { const b = new THREE.SphereGeometry(0.42, 18, 10, 0, TAU, 0, Math.PI / 2); b.rotateZ(-s * Math.PI / 2); b.translate(s * FR * 0.92, AX + 0.35, -5.6); add('glassD', b); }
  // portholes along the sides
  for (const s of [1, -1]) for (const z of [-3.2, -6.6, 10.2]) { const c = new THREE.CircleGeometry(0.16, 16); c.rotateY(s * Math.PI / 2); c.translate(s * (FR + 0.005), AX + 0.25, z); add('dark', c); }
}

// glazed nose: clear glass shell + a white frame grid (rings and meridians)
function glazedNose(mt, parent) {
  const g = G(parent); const zs = []; for (let z = NOSE_GLASS; z <= 15.4; z += 0.08) zs.push(z);
  const glass = M(revolve(zs, (z) => radiusAt(z) + 0.004, 48, 0, TAU, () => AX), mt.glass, g); glass.castShadow = false; glass.renderOrder = 4;
  const tube = (pts, r = 0.028) => { const c = new THREE.CatmullRomCurve3(pts); return M(new THREE.TubeGeometry(c, Math.max(8, pts.length * 3), r, 6, false), mt.frame, g); };
  for (const z of [12.25, 12.95, 13.6, 14.15, 14.62, 14.98, 15.25]) { const r = radiusAt(z) + 0.012, pts = []; for (let k = 0; k <= 48; k++) { const a = k / 48 * TAU; pts.push(V(Math.sin(a) * r, AX + Math.cos(a) * r, z)); } tube(pts, z > 15.2 ? 0.011 : 0.015); }
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, pts = []; for (let z = NOSE_GLASS; z <= 15.36; z += 0.15) { const r = radiusAt(z) + 0.012; pts.push(V(Math.sin(a) * r, AX + Math.cos(a) * r, z)); } tube(pts, 0.013); }
  g.glass = glass; return g;
}

// ---------- props and gear
function propeller(mt) {
  const p = new THREE.Group(); const hub = M(new THREE.SphereGeometry(0.32, 20, 12, 0, TAU, 0, Math.PI / 2), mt.dark, p); hub.rotation.x = Math.PI / 2; hub.scale.set(1, 1.6, 1);
  const blades = new THREE.Group(); p.add(blades);
  for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.rotation.z = i * Math.PI / 2; blades.add(b); const sh = new THREE.Shape(); sh.moveTo(-0.11, 0.2); sh.quadraticCurveTo(-0.2, 1.4, -0.12, 2.35); sh.quadraticCurveTo(0, 2.5, 0.12, 2.35); sh.quadraticCurveTo(0.2, 1.3, 0.11, 0.2); sh.closePath();
    const bl = M(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), mt.prop, b); bl.rotation.y = 0.35; const tip = M(new THREE.BoxGeometry(0.2, 0.18, 0.04), mt.tip, b, 0, 2.32, 0.01); tip.rotation.y = 0.35; }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.45, 48), new THREE.MeshBasicMaterial({ color: '#2a2c30', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); disc.renderOrder = 5; p.add(disc);
  p.blades = blades; p.disc = disc; return p;
}
function wheel(mt, r, w) { const g = new THREE.Group(); const t = M(new THREE.TorusGeometry(r * 0.72, r * 0.28, 12, 28), mt.tyre, g); t.rotation.y = Math.PI / 2; t.scale.z = w / (r * 0.56); const h = M(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.9, 20), mt.hub, g); h.rotation.z = Math.PI / 2; return g; }

export class Bomber {
  // opt: { hero: true } builds the interior, nose glass, crew stations; { name } paints the nose name
  constructor(opt = {}) {
    const mt = this.mt = opt.mats ?? bomberMaterials(); this.root = new THREE.Group(); this.body = G(this.root); // body pivots for pitch/roll
    const parts = new Map(), add = (k, geo) => { if (!parts.has(k)) parts.set(k, []); parts.get(k).push(geo.index ? geo.toNonIndexed() : geo); };
    exterior(mt, add);
    mt.glassD ??= new THREE.MeshStandardMaterial({ color: '#203040', roughness: 0.1, metalness: 0.3 });
    this.skinMeshes = [];
    for (const [k, geos] of parts) { const m = M(mergeGeometries(geos.map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); if (!g.attributes.normal) g.computeVertexNormals(); return g; })), mt[k], this.body); if (k === 'skin') this.skinMeshes.push(m); }
    // props
    this.props = []; for (const x of [4.15, -4.15, 8.4, -8.4]) { const y = AX - 0.35 + Math.abs(x) * 0.075 - 0.05, z0 = Math.abs(x) < 5 ? 4.4 : 3.85; const p = propeller(mt); p.position.set(x, y, z0 + 3.62); this.body.add(p); this.props.push(p); }
    // gear: mains under the inboard nacelles, nose gear
    this.gear = [];
    for (const x of [4.15, -4.15]) { const g = G(this.body, x, AX - 0.9, 1.3); const st = M(new THREE.CylinderGeometry(0.09, 0.11, AX - 1.55, 10), mt.strut, g, 0, -(AX - 1.55) / 2, 0); const w1 = wheel(mt, 0.72, 0.36); w1.position.set(0.3, -(AX - 0.9) + 0.72, 0); const w2 = wheel(mt, 0.72, 0.36); w2.position.set(-0.3, -(AX - 0.9) + 0.72, 0); g.add(w1, w2); g.wheels = [w1, w2]; this.gear.push(g); }
    { const g = G(this.body, 0, AX - 1.2, 10.4); M(new THREE.CylinderGeometry(0.07, 0.08, AX - 1.65, 10), mt.strut, g, 0, -(AX - 1.65) / 2, 0); const w1 = wheel(mt, 0.45, 0.22), w2 = wheel(mt, 0.45, 0.22); w1.position.set(0.16, -(AX - 1.2) + 0.45, 0); w2.position.set(-0.16, -(AX - 1.2) + 0.45, 0); g.add(w1, w2); g.wheels = [w1, w2]; this.gear.push(g); }
    // markings: star insignia on both sides aft, number on the nose, tail letter
    const ins = insignia(); for (const s of [1, -1]) { const d = decal(ins, 2.3, 1.15); d.position.set(s * (FR + 0.02), AX + 0.1, -7.0); d.rotation.y = s * Math.PI / 2; d.scale.x = 1; this.body.add(d); }
    const wi = decal(ins, 2.6, 1.3); wi.rotation.x = -Math.PI / 2; wi.position.set(15.2, AX - 0.35 + 15.2 * 0.075 + 0.2, 1.7); this.body.add(wi);
    for (const s of [1, -1]) { const n = decal(textTex(opt.number ?? '82', 'bold 200px Arial', '#14171c'), 1.4, 0.35); n.position.set(s * (radiusAt(10.9) + 0.02), AX - 0.55, 10.9); n.rotation.y = s * Math.PI / 2; this.body.add(n);
      if (opt.name) { const nm = decal(textTex(opt.name, 'italic bold 120px Arial', '#14171c', 1024, 160), 1.9, 0.3); nm.position.set(s * (radiusAt(10.2) + 0.02), AX + 0.55, 10.4); nm.rotation.y = s * Math.PI / 2; this.body.add(nm); }
      const R_ = decal(ctex(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.strokeStyle = '#14171c'; g.lineWidth = 20; g.beginPath(); g.arc(128, 128, 100, 0, TAU); g.stroke(); g.fillStyle = '#14171c'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('R', 128, 136); }), 1.6, 1.6); R_.position.set(s * 0.31, AX + 3.6, -10.9); R_.rotation.y = s * Math.PI / 2; this.body.add(R_); }
    // X-ray ribs: white rings and a few stringers drawn when the skin turns to glass
    this.xribs = G(this.body); this.xribs.visible = false;
    for (let z = -12; z <= 12.2; z += 1.1) { const r = radiusAt(z) + 0.01, rg = M(new THREE.TorusGeometry(r, 0.022, 6, 56), mt.xrib, this.xribs, 0, AX + lift(z), z, false); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, pts = []; for (let z = -12; z <= 12.2; z += 0.6) { const r = radiusAt(z) + 0.012; pts.push(V(Math.sin(a) * r, AX + lift(z) + Math.cos(a) * r, z)); } M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.014, 5, false), mt.xrib, this.xribs, 0, 0, 0, false); }
    if (opt.hero) this.buildHero(); else this.nose = glazedNose(mt, this.body);
    this.root.traverse((o) => { if (o.isMesh) o.frustumCulled = !opt.hero ? true : false; });
  }
  buildHero() {
    const mt = this.mt, b = this.body; this.nose = glazedNose(mt, b);
    // interior shell (seen from inside): cockpit + crew compartment z 7.2..12.2, bomb bay z 0.4..7.0
    this.inside = G(b);
    const zs = []; for (let z = 0.2; z <= NOSE_GLASS; z += 0.2) zs.push(z);
    const shell = M(revolve(zs, (z) => radiusAt(z) - 0.06, 40, 0, TAU, () => AX), mt.interior, this.inside); shell.material.side = THREE.BackSide; this.shell = shell;
    // ring frames and stringers in the bomb bay and crew area
    for (let z = 0.6; z < 12; z += 0.62) { const r = radiusAt(z) - 0.08; const f = M(new THREE.TorusGeometry(r, 0.045, 6, 44), mt.rib, this.inside, 0, AX, z, false); f.scale.z = 1.8; }
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.3, s = M(new THREE.BoxGeometry(0.05, 0.05, 11.6), mt.rib, this.inside, Math.sin(a) * (FR - 0.1), AX + Math.cos(a) * (FR - 0.1), 6.0, false); s.rotation.z = -a; }
    // bomb bay (z 0.6 .. 7.0): catwalk on the starboard side (-x), rails, a bulkhead with a round hatch at the forward end
    const bay = this.bay = G(this.inside); const cw = M(new THREE.PlaneGeometry(0.62, 6.4), mt.grate, bay, -0.62, AX - 0.78, 3.8, false); cw.rotation.x = -Math.PI / 2; cw.material.map.repeat.set(2, 18);
    for (const x of [-0.31, -0.93]) M(new THREE.BoxGeometry(0.06, 0.06, 6.4), mt.rail, bay, x, AX - 0.8, 3.8, false);
    for (const x of [-0.3, -0.95]) { M(new THREE.CylinderGeometry(0.025, 0.025, 6.4, 8).rotateX(Math.PI / 2), mt.rail, bay, x, AX + 0.05, 3.8, false); for (let z = 1.0; z < 7; z += 1.1) M(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6), mt.rail, bay, x, AX - 0.38, z, false); }
    // bomb shackle beam overhead (the bomb hangs under it at x = +0.38)
    M(new THREE.BoxGeometry(0.25, 0.2, 5.6), mt.rail, bay, 0.38, AX + 1.05, 3.8, false); for (const z of [2.6, 5.0]) M(new THREE.BoxGeometry(0.08, 0.55, 0.08), mt.rail, bay, 0.38, AX + 0.75, z, false);
    // bay doors (closed, seen from inside as a darker floor)
    const doors = M(new THREE.PlaneGeometry(1.9, 6.4), std({ color: '#2b3a5c', roughness: 0.7, metalness: 0.3 }), bay, 0.2, AX - 1.2, 3.8, false); doors.rotation.x = -Math.PI / 2;
    // forward bulkhead with a round pressure hatch, aft bulkhead
    for (const [z, s] of [[7.05, -1], [0.55, 1]]) { const bh = M(new THREE.CircleGeometry(FR - 0.06, 40), std({ map: textures().panel, color: '#c5d0e6', roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide }), bay, 0, AX, z, false); bh.rotation.y = s > 0 ? 0 : Math.PI;
      const hr = M(new THREE.TorusGeometry(0.42, 0.06, 10, 32), mt.rail, bay, -0.1, AX + 0.15, z - s * 0.03, false); const hd = M(new THREE.CircleGeometry(0.4, 28), std({ color: '#3a5a9c', roughness: 0.4, metalness: 0.5 }), bay, -0.1, AX + 0.15, z - s * 0.04, false); hd.rotation.y = bh.rotation.y; const wh = M(new THREE.TorusGeometry(0.14, 0.02, 6, 20), mt.strut, bay, -0.1, AX + 0.15, z - s * 0.08, false); }
    // lamps: a red work lamp over the bay, small white lamps along the catwalk
    this.redLamp = M(new THREE.SphereGeometry(0.07, 12, 8), mt.lampRed, bay, -0.2, AX + 1.25, 6.4, false); this.redLight = new THREE.PointLight('#ff5a48', 6, 5, 1.6); this.redLight.position.set(-0.2, AX + 1.1, 6.3); bay.add(this.redLight);
    this.bayLight = new THREE.PointLight('#c8dcff', 5, 7, 1.4); this.bayLight.position.set(0.1, AX + 1.25, 1.4); bay.add(this.bayLight);
    for (let z = 1.2; z < 7; z += 1.4) M(new THREE.SphereGeometry(0.035, 8, 6), mt.lampWhite, bay, -1.05, AX - 0.6, z, false);
    // cockpit (z 11.2 .. 13.9): floor, two seats, yokes, panel, throttle pedestal; bombardier seat in the nose
    const ck = this.cockpit = G(this.inside); const floorY = AX - 0.95;
    const fl = M(new THREE.PlaneGeometry(2.4, 5.4), std({ color: '#3a3f49', roughness: 0.85 }), ck, 0, floorY, 10.6, false); fl.rotation.x = -Math.PI / 2;
    this.seats = {};
    for (const [k, x] of [['pilot', 0.48], ['copilot', -0.48]]) { const s = G(ck, x, floorY, 12.0); M(new THREE.BoxGeometry(0.5, 0.1, 0.5), mt.seat, s, 0, 0.45, 0); M(new THREE.BoxGeometry(0.5, 0.75, 0.1), mt.seat, s, 0, 0.85, -0.24); M(new THREE.CylinderGeometry(0.05, 0.07, 0.45, 8), mt.dark, s, 0, 0.22, 0); this.seats[k] = s;
      const y = G(ck, x, floorY + 0.95, 12.62); M(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), mt.dark, y, 0, -0.25, 0); const wh = M(new THREE.TorusGeometry(0.14, 0.022, 6, 20, Math.PI * 1.3), mt.dark, y, 0, 0.02, 0); wh.rotation.z = -Math.PI * 0.15 + Math.PI; }
    const panel = M(new THREE.BoxGeometry(1.9, 0.42, 0.08), mt.instr, ck, 0, floorY + 0.66, 12.95, false); panel.rotation.x = -0.25; M(new THREE.BoxGeometry(1.95, 0.08, 0.35), mt.dark, ck, 0, floorY + 0.89, 12.9, false);
    M(new THREE.BoxGeometry(0.28, 0.7, 0.6), mt.dark, ck, 0, floorY + 0.35, 12.55, false);
    this.seats.bomb = G(ck, 0, floorY + 0.15, 13.9); M(new THREE.BoxGeometry(0.45, 0.1, 0.45), mt.seat, this.seats.bomb, 0, 0.35, 0);
    // crew compartment (z 7.4..11): navigator desk (port, facing aft), radio desk (starboard), flight engineer panel behind the copilot
    const cr = this.crew = G(this.inside); this.seats.nav = G(cr, 0.55, floorY, 9.4); this.seats.radio = G(cr, -0.55, floorY, 8.2); this.seats.eng = G(cr, -0.55, floorY, 10.8);
    for (const k of ['nav', 'radio', 'eng']) { const s = this.seats[k]; M(new THREE.BoxGeometry(0.45, 0.1, 0.45), mt.seat, s, 0, 0.45, 0); M(new THREE.BoxGeometry(0.45, 0.6, 0.08), mt.seat, s, 0, 0.8, 0.22); }
    M(new THREE.BoxGeometry(0.75, 0.05, 0.7), mt.desk, cr, 0.85, floorY + 0.78, 9.0, false); M(new THREE.BoxGeometry(0.6, 0.02, 0.45), std({ color: '#efe6cf', roughness: 0.9 }), cr, 0.85, floorY + 0.81, 9.0, false);
    M(new THREE.BoxGeometry(0.7, 0.05, 0.6), mt.desk, cr, -0.85, floorY + 0.78, 7.8, false); M(new THREE.BoxGeometry(0.5, 0.35, 0.3), mt.instr, cr, -1.0, floorY + 1.0, 7.75, false);
    M(new THREE.BoxGeometry(0.6, 0.8, 0.08), mt.instr, cr, -0.85, floorY + 1.1, 11.25, false);
    // a bulkhead between crew compartment and bomb bay, with an open round hatch (the camera flies through it)
    this.cockLight = new THREE.PointLight('#ffe2b8', 3, 5, 1.5); this.cockLight.position.set(0, AX + 0.75, 12.85); cr.add(this.cockLight);
    this.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  }
  // world helpers
  local(x, y, z) { this.root.updateMatrixWorld(true); return this.body.localToWorld(V(x, y, z)); }
  seatPos(k) { this.root.updateMatrixWorld(true); return this.seats[k].getWorldPosition(V()); }
  // per frame: props (rpm 0..1), gear (0 = down, 1 = up), wheel roll (metres travelled), interior on/off, xray 0..1
  update({ t = 0, rpm = 0, gearUp = 0, roll = 0, interior = true, xray = 0, glassK = 1 } = {}) {
    for (const [i, p] of this.props.entries()) { const w = rpm * 22, a = t * w + i * 0.7; p.blades.rotation.z = rpm > 0.7 ? (t * 2.2 + i) : a; p.disc.material.opacity = clamp((rpm - 0.45) * 1.6) * 0.38; p.blades.visible = true; }
    for (const g of this.gear) { g.visible = gearUp < 0.98; g.rotation.x = -gearUp * 1.4; for (const w of g.wheels) w.rotation.x = roll / 0.7; }
    if (this.inside) this.inside.visible = interior && xray < 0.5;
    const xr = xray > 0.001; for (const m of this.skinMeshes) { if (xr && !m.userData.orig) m.userData.orig = m.material; m.material = xr ? this.mt.xray : m.userData.orig ?? m.material; }
    this.xribs.visible = xr; this.mt.xrib.opacity = clamp(xray * 1.5) * 0.9;
    this.mt.xray.opacity = lerp(0.9, 0.2, xray); this.mt.xray.emissiveIntensity = 0.35 + 0.4 * (1 - xray);
    if (this.nose?.glass) this.nose.glass.material.opacity = 0.07 * glassK;
  }
}
