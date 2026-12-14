// A gun-type atomic bomb (1945 style), procedural, in metres. Local frame: axis along z, nose at +z, origin at the centre.
// Exterior: olive drab body, blunt nose, box tail fin with cross fins, suspension lugs, a row of three safety-plug sockets
// (plugs swap green -> red), a rear breech plate that unscrews, and four silk powder bags that slide in.
// Cutaway: a glass shell showing the barrel, the projectile (stacked rings) and the target, plus the propellant glow.
import { THREE, V, clamp, lerp, rng } from '/lib/engine.js';
import { NOISE } from '/lib/fx.js';

const TAU = Math.PI * 2;
export const BOMB = { len: 3.05, r: 0.36, z0: -1.55, z1: 1.5 };
const prof = [[-1.55, 0.2], [-1.4, 0.24], [-1.05, 0.33], [-0.92, 0.355], [1.12, 0.355], [1.3, 0.33], [1.42, 0.27], [1.48, 0.17], [1.5, 0.0]];
const rAt = (z) => { for (let i = 0; i < prof.length - 1; i++) { const [a, ra] = prof[i], [b, rb] = prof[i + 1]; if (z >= a && z <= b) return lerp(ra, rb, (z - a) / (b - a)); } return 0; };
function ctex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.25, ...o });
const M = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent?.add(m); return m; };
// body of revolution around z (lathe around y, then rotated)
const revZ = (pts, seg = 40) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(1e-4, r), z)), seg); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g; };

export class GunBomb {
  constructor() {
    const R = rng(45);
    this.root = new THREE.Group(); this.outer = new THREE.Group(); this.root.add(this.outer);
    const olive = ctex(1024, 512, (g, w, h) => { g.fillStyle = '#6f6c3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,250,200' : '30,30,10'},${R() * 0.07})`; g.fillRect(R() * w, R() * h, 30 + R() * 200, 10 + R() * 60); }
      g.strokeStyle = 'rgba(30,30,15,.55)'; g.lineWidth = 3; for (const y of [0.18, 0.42, 0.66, 0.86]) { g.beginPath(); g.moveTo(0, y * h); g.lineTo(w, y * h); g.stroke(); g.fillStyle = 'rgba(25,25,12,.6)'; for (let x = 6; x < w; x += 24) g.fillRect(x, y * h - 8, 4, 4); }
      g.fillStyle = 'rgba(230,225,190,.55)'; g.font = 'bold 22px monospace'; g.fillText('L-11  NO. 1   HANDLE WITH CARE', w * 0.52, h * 0.56); g.fillText('TOP', w * 0.03, h * 0.5); });
    this.mat = { body: std({ map: olive, roughness: 0.5, metalness: 0.35 }), dark: std({ color: '#2a2a24', roughness: 0.5, metalness: 0.5 }), steel: std({ color: '#b7bcc2', roughness: 0.28, metalness: 0.85 }),
      fin: std({ map: olive, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide }), silk: std({ color: '#f4f0e6', roughness: 0.95, metalness: 0 }),
      green: std({ color: '#3ce060', emissive: '#22c040', emissiveIntensity: 0.6, roughness: 0.35 }), red: std({ color: '#e0302a', emissive: '#c01a12', emissiveIntensity: 0.4, roughness: 0.35 }) };
    const bp = []; for (let z = -1.55; z <= 1.5; z += 0.02) bp.push([z, rAt(z)]); this.body = M(revZ(bp, 48), this.mat.body, this.outer);
    // suspension lugs on top
    for (const z of [-0.35, 0.55]) { const l = M(new THREE.TorusGeometry(0.06, 0.018, 8, 16), this.mat.dark, this.outer, 0, 0.37, z); l.rotation.y = Math.PI / 2; }
    // box tail: four plates forming a square shroud, cross fins inside; the starboard plate (-x) can be cut away
    this.tail = new THREE.Group(); this.outer.add(this.tail); const s = 0.4, L = 0.78, zc = -1.18;
    this.plates = [];
    for (const [x, y, rz] of [[0, s, 0], [0, -s, 0], [s, 0, Math.PI / 2], [-s, 0, Math.PI / 2]]) { const p = M(new THREE.BoxGeometry(2 * s + 0.02, 0.012, L), this.mat.fin, this.tail, x, y, zc); p.rotation.z = rz; this.plates.push(p); }
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, r0 = 0.25, r1 = s * 1.41, f = M(new THREE.BoxGeometry(r1 - r0, 0.01, L * 0.9), this.mat.fin, this.tail, Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, zc - 0.02); f.rotation.z = a; }
    // breech: a flanged ring on the tail cone end, and the plate that unscrews from it
    const ring = M(new THREE.TorusGeometry(0.175, 0.03, 12, 36), this.mat.steel, this.tail, 0, 0, -1.56);
    this.breech = new THREE.Group(); this.breech.position.set(0, 0, -1.57); this.tail.add(this.breech);
    M(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 36).rotateX(Math.PI / 2), this.mat.steel, this.breech);
    M(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 20).rotateX(Math.PI / 2), this.mat.steel, this.breech, 0, 0, -0.04);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; M(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 8).rotateX(Math.PI / 2), this.mat.dark, this.breech, Math.cos(a) * 0.14, Math.sin(a) * 0.14, -0.03); }
    this.bore = M(new THREE.CircleGeometry(0.11, 24), std({ color: '#0b0b0a', roughness: 1, metalness: 0 }), this.tail, 0, 0, -1.535); this.bore.rotation.y = Math.PI;
    // silk powder bags (puffy short cylinders)
    this.bags = []; for (let i = 0; i < 4; i++) { const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push([lerp(-0.08, 0.08, t), 0.085 * Math.pow(Math.sin(Math.PI * clamp(t * 1.1 - 0.05)), 0.35) + 0.002]); } const b = M(revZ(pts, 20), this.mat.silk, this.root); b.visible = false; this.bags.push(b); const tie = M(new THREE.TorusGeometry(0.06, 0.008, 6, 16), std({ color: '#c9b98a' }), b, 0, 0, 0.07); }
    // three safety-plug sockets on the port side (+x), upper flank; each plug: a knob with a cross grip
    this.plugs = [];
    for (let i = 0; i < 3; i++) { const z = 0.05 + i * 0.22, a = 0.55, px = Math.sin(a) * 0.36, py = Math.cos(a) * 0.36; const sock = new THREE.Group(); sock.position.set(px, py, z); sock.lookAt(px * 3, py * 3, z); this.outer.add(sock);
      M(new THREE.TorusGeometry(0.05, 0.016, 10, 24), this.mat.dark, sock, 0, 0, 0.005); const plug = new THREE.Group(); sock.add(plug);
      const knob = M(new THREE.CylinderGeometry(0.04, 0.042, 0.05, 20).rotateX(Math.PI / 2), this.mat.green, plug, 0, 0, 0.03); const g1 = M(new THREE.BoxGeometry(0.075, 0.02, 0.03), this.mat.green, plug, 0, 0, 0.065), g2 = M(new THREE.BoxGeometry(0.02, 0.075, 0.03), this.mat.green, plug, 0, 0, 0.065);
      plug.parts = [knob, g1, g2]; this.plugs.push({ sock, plug, color: 'green' }); }
    // ---------- cutaway (glass) version
    this.cut = new THREE.Group(); this.root.add(this.cut); this.cut.visible = false;
    const glass = new THREE.MeshStandardMaterial({ color: '#d8ecff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, emissive: '#5a8ad0', emissiveIntensity: 0.12 });
    glass.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.5); gl_FragColor.rgb+=vec3(.75,.88,1.)*fr*.45; gl_FragColor.a=clamp(gl_FragColor.a+fr*.55,0.,1.);'); };
    const gshell = M(revZ(bp, 48), glass, this.cut); gshell.castShadow = false; gshell.renderOrder = 6; this.glass = glass;
    const gtail = new THREE.Group(); this.cut.add(gtail); for (const [x, y, rz] of [[0, s, 0], [0, -s, 0], [s, 0, Math.PI / 2], [-s, 0, Math.PI / 2]]) { const p = M(new THREE.BoxGeometry(2 * s, 0.03, L), glass, gtail, x, y, zc); p.rotation.z = rz; p.castShadow = false; p.renderOrder = 6; }
    // barrel (glass tube with a steel tint), tamper block at the nose with the target inside
    const tubeM = new THREE.MeshStandardMaterial({ color: '#5d6c80', roughness: 0.25, metalness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); tubeM.onBeforeCompile = glass.onBeforeCompile;
    const barrel = M(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 32, 1, true).rotateX(Math.PI / 2), tubeM, this.cut, 0, 0, -0.25); barrel.renderOrder = 5; barrel.castShadow = false;
    const tamper = M(new THREE.CylinderGeometry(0.26, 0.26, 0.55, 36).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.35, metalness: 0.3, transparent: true, opacity: 0.55, depthWrite: false }), this.cut, 0, 0, 1.02); tamper.renderOrder = 4;
    this.ringMat = new THREE.MeshStandardMaterial({ color: '#7fd38e', roughness: 0.3, metalness: 0.4, emissive: '#2a8a44', emissiveIntensity: 0.2 });
    this.target = new THREE.Group(); this.cut.add(this.target); this.target.position.z = 1.0;
    M(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 24).rotateX(Math.PI / 2), std({ color: '#8f969e', roughness: 0.3, metalness: 0.8 }), this.target);
    this.proj = new THREE.Group(); this.cut.add(this.proj);
    for (let i = 0; i < 6; i++) { const r = M(new THREE.TorusGeometry(0.075, 0.022, 10, 32), this.ringMat, this.proj, 0, 0, i * 0.048); }
    M(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 24).rotateX(Math.PI / 2), std({ color: '#d5d9de', roughness: 0.3, metalness: 0.6 }), this.proj, 0, 0, -0.06);
    // propellant: bags behind the projectile and a hot gas glow that pushes it
    this.cutBags = []; for (let i = 0; i < 4; i++) { const b = this.bags[0].clone(); b.visible = true; b.material = this.mat.silk.clone(); b.material.emissive = new THREE.Color('#ff7a2a'); this.cut.add(b); this.cutBags.push(b); }
    this.gas = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1, 24, 1, true).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vP; uniform float uT,uK; ${NOISE} void main(){ float n=fxf(vec3(vP.xy*18., vP.z*6.-uT*8.)); float a=uK*(.55+.6*n); vec3 c=mix(vec3(1.,.35,.08),vec3(1.,.85,.5),n); gl_FragColor=vec4(c*a,a);} ` }));
    this.gas.renderOrder = 7; this.cut.add(this.gas);
    this.gasLight = new THREE.PointLight('#ff8a3a', 0, 3, 1.5); this.cut.add(this.gasLight);
  }
  setPlug(i, color, out = 0) { const p = this.plugs[i]; p.plug.position.z = out * 0.12; p.plug.visible = out < 0.99; if (p.color !== color) { p.color = color; for (const m of p.plug.parts) m.material = color === 'red' ? this.mat.red : this.mat.green; } }
  // unscrew: 0 = closed .. 1 = plate off and swung aside; bags: number of bags inserted (fractional = the next one sliding in)
  setBreech(unscrew = 0, bags = 0) {
    const u = clamp(unscrew); this.breech.rotation.z = -u * TAU * 1.5; this.breech.position.z = -1.57 - Math.max(0, u - 0.6) / 0.4 * 0.25; this.breech.position.x = Math.max(0, u - 0.85) / 0.15 * 0.32; this.breech.visible = u < 1;
    this.bore.visible = u > 0.55;
    this.bags.forEach((b, i) => { const k = clamp(bags - i); b.visible = bags > i && u >= 1; b.position.set(0, 0, lerp(-2.05, -1.42 + i * 0.165, Math.pow(k, 0.7))); b.rotation.set(0, 0, i * 0.7); if (k >= 1) b.visible = i === Math.floor(bags) - 1 || bags < 4.5; });
  }
  // cutaway: k = 0..1 (outer fades out, glass fades in), fire = 0..1 projectile travel, t = time
  setCut(k, fire = 0, t = 0) {
    this.cut.visible = k > 0.01; this.outer.visible = k < 0.99; this.glass.opacity = 0.1 * k; this.mat.body.transparent = k > 0.01; this.mat.body.opacity = 1 - k; this.mat.fin.transparent = k > 0.01; this.mat.fin.opacity = 1 - k;
    const pz = lerp(-1.0, 0.86, Math.pow(clamp(fire), 1.6)); this.proj.position.z = pz;
    this.cutBags.forEach((b, i) => { b.position.set(0, 0, -1.42 + i * 0.165); const burn = clamp(fire * 6 - i * 0.4); b.visible = burn < 1; b.material.emissiveIntensity = burn * 3; b.scale.setScalar(1 + burn * 0.25); });
    const g0 = -1.45, gl = Math.max(0.01, pz - 0.08 - g0); this.gas.scale.set(1, 1, gl); this.gas.position.z = g0 + gl / 2; this.gas.material.uniforms.uK.value = clamp(fire * 8) * (1 - clamp((fire - 0.95) * 20)) * 1.2 + (fire >= 1 ? 0 : 0); this.gas.material.uniforms.uT.value = t;
    this.gas.visible = fire > 0.001 && fire < 1; this.gasLight.intensity = this.gas.visible ? 1.5 : 0; this.gasLight.position.z = pz - 0.3;
  }
}
// the two uranium pieces on their own (the "apart / together" beat): a ring stack (projectile) and a solid cylinder (target)
export function uraniumPair() {
  const g = new THREE.Group(), steel = std({ color: '#c4c9cf', roughness: 0.22, metalness: 0.9 }), dark = std({ color: '#4a4f57', roughness: 0.35, metalness: 0.85 });
  const rings = new THREE.Group(); g.add(rings); for (let i = 0; i < 5; i++) { const r = M(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 48, 1, true), steel, rings, 0, i * 0.19, 0); const t = M(new THREE.RingGeometry(0.22, 0.5, 48), steel, rings, 0, i * 0.19 + 0.08, 0); t.rotation.x = -Math.PI / 2; const ib = M(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 32, 1, true), dark, rings, 0, i * 0.19, 0); ib.material = dark; const bt = M(new THREE.RingGeometry(0.22, 0.5, 48), steel, rings, 0, i * 0.19 - 0.08, 0); bt.rotation.x = Math.PI / 2; const gl = M(new THREE.TorusGeometry(0.5, 0.012, 6, 48), std({ color: '#f2f6fa', emissive: '#ffffff', emissiveIntensity: 0.4 }), rings, 0, i * 0.19 + 0.085, 0); gl.rotation.x = Math.PI / 2; }
  const plug = M(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 40), dark, g, 0, 1.6, 0); const cap = M(new THREE.CylinderGeometry(0.205, 0.205, 0.04, 40), steel, plug, 0, 0.47, 0);
  g.rings = rings; g.plug = plug; return g;
}
