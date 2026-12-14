// A 1945 Pacific island bomber base and the world around it (procedural, metres):
// sky dome (day/dusk/night with stars), coral-sand island ground with scrub (shader, no tiling), the sea, a long runway with
// edge lights, an apron with yellow guide lines and parked bombers, Quonset huts, palm groves, an open-sided hangar shed,
// floodlight towers, a film camera on a tripod, tables, jeeps, drums, crates; and a far-away green countryside with a
// river and a coast (seen from bomber altitude).
import { THREE, V, clamp, lerp, rng } from '/lib/engine.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, puffMaterial, Puffs } from '/lib/fx.js';

const TAU = Math.PI * 2;
function ctex(w, h, draw, rep, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); return t; }
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const M = (geo, mat, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent?.add(m); return m; };
const M4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s));
const merge = (list) => mergeGeometries(list.map(([g, m]) => { const c = (g.index ? g.toNonIndexed() : g.clone()); if (m) c.applyMatrix4(m); if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); for (const a of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(a)) c.deleteAttribute(a); return c; }));

// ---------- sky dome: follows the camera; gradient + sun glow + stars
export function skyDome(radius = 9000) {
  const mat = new THREE.ShaderMaterial({ depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: { uTop: { value: new THREE.Color('#2f6fd0') }, uHor: { value: new THREE.Color('#bcd8f0') }, uBot: { value: new THREE.Color('#9ab8d8') }, uSun: { value: V(0.3, 0.4, -1).normalize() }, uSunCol: { value: new THREE.Color('#fff2d0') }, uSunK: { value: 0.4 }, uStars: { value: 0 }, uHorK: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHor,uBot,uSun,uSunCol; uniform float uSunK,uStars,uHorK; ${NOISE}
      void main(){ float y=vD.y; vec3 c=y>0.?mix(uHor,uTop,pow(clamp(y,0.,1.),.55*uHorK)):mix(uHor,uBot,clamp(-y*6.,0.,1.));
        float s=max(dot(vD,uSun),0.); c+=uSunCol*(pow(s,9.)*.45+pow(s,180.)*2.5)*uSunK;
        if(uStars>0.&&y>0.){ vec3 q=vD*420.; vec3 i=floor(q); float h=fxh(i); float st=step(.9965,h)*smoothstep(.5,.0,length(fract(q)-.5)); c+=vec3(st)*uStars*(.6+.8*fxh(i+3.)); }
        gl_FragColor=vec4(c,1.);} ` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}

// ---------- island ground (shader colour from world position: sand, coral, scrub patches, tyre tracks)
function groundMaterial(o = {}) {
  const m = std({ color: '#ffffff', roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSand = { value: new THREE.Color(o.sand ?? '#d9c7a1') }; sh.uniforms.uScrub = { value: new THREE.Color(o.scrub ?? '#5f7a3c') }; sh.uniforms.uDark = { value: new THREE.Color(o.dark ?? '#9d8f73') };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 uSand,uScrub,uDark;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 p=vW.xz; float big=fxf(vec3(p*.0025,1.)), mid=fxf(vec3(p*.03,2.)), fine=fxn(vec3(p*1.7,3.)), grain=fxn(vec3(p*9.,5.));
        float scrub=smoothstep(.55,.72,big*.6+mid*.55)*(1.-smoothstep(220.,90.,abs(p.y+60.)) )+smoothstep(.62,.8,mid*.8+fine*.3)*.6;
        vec3 c=mix(uSand,uDark,smoothstep(.35,.75,big)*.55); c*=.9+.16*fine+.08*grain;
        c=mix(c,uScrub*(.75+.5*fine),clamp(scrub,0.,1.)*.85);
        diffuseColor.rgb*=c;`);
  };
  return m;
}
// runway / apron concrete texture
const concreteTex = (base, lines) => ctex(1024, 1024, (g, w, h) => { const R = rng(3); g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,255,245' : '60,55,45'},${R() * 0.08})`; const s = 2 + R() * 8; g.fillRect(R() * w, R() * h, s, s); } for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(60,55,45,${R() * 0.07})`; g.beginPath(); g.ellipse(R() * w, R() * h, 40 + R() * 120, 10 + R() * 40, R() * 3, 0, TAU); g.fill(); } g.strokeStyle = 'rgba(70,65,55,.35)'; g.lineWidth = 2; for (let y = 0; y < h; y += h / 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } if (lines) lines(g, w, h); });

// ---------- palms: curved trunk + drooping fronds, merged per variant, instanced in groves
const frondTex = () => ctex(256, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#5a4a20'; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke(); for (let y = 30; y < h - 10; y += 16) { const L = (w / 2 - 6) * Math.sin(Math.PI * (1 - y / h) * 0.95 + 0.1); for (const s of [-1, 1]) { g.strokeStyle = y % 32 ? '#3f6e2c' : '#4f8436'; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * 0.6, y + 8, w / 2 + s * L, y + 34); g.stroke(); } } });
let PALM = null;
export function palmGeoms() {
  if (PALM) return PALM; const R = rng(17), trunkM = std({ map: ctex(128, 512, (g, w, h) => { g.fillStyle = '#7d6a4f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { g.fillStyle = 'rgba(40,30,20,.45)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(255,240,210,.12)'; g.fillRect(0, y + 5, w, 3); } }), roughness: 0.95 });
  const frondM = new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
  const variants = [];
  for (let v = 0; v < 3; v++) {
    const H = 9 + v * 2.2, lean = 0.12 + v * 0.06, pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(Math.sin(t * 1.3) * H * lean, t * H, 0)); }
    const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.22, 8); const pos = trunk.attributes.position; for (let i = 0; i < pos.count; i++) { /* taper */ }
    const top = pts[10], fronds = [];
    for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + R() * 0.3, L = 4.2 + R() * 1.4, droop = 0.5 + R() * 0.5, seg = 8, P = [], UV = [], I = [];
      for (let i = 0; i <= seg; i++) { const t = i / seg, r = t * L, y = Math.sin(t * Math.PI * 0.55) * 1.2 - t * t * droop * 3.2, wdt = 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05)); const c = V(Math.cos(a) * r, y, Math.sin(a) * r), side = V(-Math.sin(a), 0.25, Math.cos(a)).normalize().multiplyScalar(wdt / 2);
        P.push(...c.clone().sub(side).toArray(), ...c.clone().add(side).toArray()); UV.push(0, 1 - t, 1, 1 - t); if (i < seg) { const b = i * 2; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); fg.setIndex(I); fg.computeVertexNormals(); fg.translate(top.x, top.y - 0.1, top.z); fronds.push([fg]); }
    const nuts = new THREE.SphereGeometry(0.45, 10, 8); nuts.translate(top.x, top.y - 0.35, top.z);
    variants.push({ trunk: merge([[trunk], [nuts]]), fronds: merge(fronds), H });
  }
  return (PALM = { variants, trunkM, frondM });
}
export function palmGrove(parent, spots) { // spots: [[x, z, ry, s]]
  const P = palmGeoms(), groups = [[], [], []]; spots.forEach((s, i) => groups[i % 3].push(s));
  groups.forEach((list, v) => { if (!list.length) return; for (const [geo, mat] of [[P.variants[v].trunk, P.trunkM], [P.variants[v].fronds, P.frondM]]) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, z, ry, s], i) => m.setMatrixAt(i, M4(x, 0, z, ry, s))); m.castShadow = true; m.receiveShadow = true; parent.add(m); } });
}

// ---------- the base. RUNWAY along x at z = 0 (x -1300 .. 1300), apron north (z -150 .. -330), hangar at HANGAR
export const BASE = { runway: { x0: -1300, x1: 1300, w: 60 }, apronZ: [-150, -330], hangar: V(-180, 0, -300), parking: V(40, 0, -200) };
export function buildBase(scene, { Bomber, bomberMats } = {}) {
  const root = new THREE.Group(); scene.add(root); const R = rng(41), out = { root, lights: [] };
  // island + sea
  const ground = M(new THREE.CircleGeometry(4200, 96), groundMaterial(), root, 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; out.ground = ground;
  const sea = M(new THREE.PlaneGeometry(90000, 90000), std({ color: '#1f5d8c', roughness: 0.25, metalness: 0.1 }), root, 0, -2.5, 0, false); sea.rotation.x = -Math.PI / 2; out.sea = sea;
  const beach = M(new THREE.RingGeometry(4200, 4330, 96), std({ color: '#efe2c2', roughness: 0.9 }), root, 0, -0.3, 0, false); beach.rotation.x = -Math.PI / 2;
  // runway
  const rw = BASE.runway, rwTex = concreteTex('#bfb7a6', (g, w, h) => { g.fillStyle = 'rgba(245,245,240,.85)'; for (let x = 0; x < w; x += 128) g.fillRect(x + 20, h / 2 - 5, 64, 10); g.fillStyle = 'rgba(40,36,30,.18)'; g.fillRect(0, h * 0.38, w, h * 0.24); }); rwTex.repeat.set(26, 1);
  out.flats = [];
  const runway = M(new THREE.PlaneGeometry(rw.x1 - rw.x0, rw.w), std({ map: rwTex, roughness: 0.9 }), root, 0, 0.03, 0, false); runway.rotation.x = -Math.PI / 2; out.flats.push(runway);
  for (const sx of [rw.x0 + 30, rw.x1 - 30]) for (let k = -4; k <= 4; k++) { const st = M(new THREE.PlaneGeometry(22, 2.2), std({ color: '#f1efe8' }), root, sx, 0.05, k * 5.5, false); st.rotation.x = -Math.PI / 2; }
  // taxiway + apron
  const apTex = concreteTex('#cdbf9f', (g, w, h) => { g.strokeStyle = 'rgba(214,170,40,.9)'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, h * 0.3); g.lineTo(w, h * 0.3); g.moveTo(w * 0.5, 0); g.lineTo(w * 0.5, h); g.stroke(); }); apTex.repeat.set(16, 4);
  const apron = M(new THREE.PlaneGeometry(900, 180), std({ map: apTex, roughness: 0.92 }), root, 0, 0.04, -240, false); apron.rotation.x = -Math.PI / 2; out.flats.push(apron);
  const taxi = M(new THREE.PlaneGeometry(2500, 26), std({ map: rwTex.clone(), roughness: 0.9 }), root, 0, 0.035, -95, false); taxi.rotation.x = -Math.PI / 2; out.flats.push(taxi);
  for (const x of [-1150, 1150, -300, 300]) { const c = M(new THREE.PlaneGeometry(24, 110), std({ map: apTex, roughness: 0.9 }), root, x, 0.032, -45, false); c.rotation.x = -Math.PI / 2; }
  // runway / taxi lights: little fixtures + glowing points (sizeAttenuation sprites)
  const lp = [], lc = [], col = (c) => new THREE.Color(c);
  for (let x = rw.x0; x <= rw.x1; x += 30) for (const z of [-rw.w / 2 - 2, rw.w / 2 + 2]) { lp.push(x, 0.6, z); const c = col(Math.abs(x - rw.x1) < 300 ? '#ffd07a' : '#fff3d8'); lc.push(c.r, c.g, c.b); }
  for (const z of [-24, -12, 0, 12, 24]) { lp.push(rw.x0 - 8, 0.6, z); const c = col('#5aff7a'); lc.push(c.r, c.g, c.b); lp.push(rw.x1 + 8, 0.6, z); const d = col('#ff5a4a'); lc.push(d.r, d.g, d.b); }
  for (let x = -1200; x <= 1200; x += 40) for (const z of [-95 - 15, -95 + 15]) { lp.push(x, 0.5, z); const c = col('#6aa8ff'); lc.push(c.r, c.g, c.b); }
  const glow = ctex(64, 64, (g) => { const G = g.createRadialGradient(32, 32, 0, 32, 32, 32); G.addColorStop(0, 'rgba(255,255,255,1)'); G.addColorStop(0.25, 'rgba(255,255,255,.55)'); G.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = G; g.fillRect(0, 0, 64, 64); });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  out.runLights = new THREE.Points(pg, new THREE.PointsMaterial({ size: 4.5, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false })); out.runLights.renderOrder = 2; root.add(out.runLights);
  { const fx = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 0.55, 8), std({ color: '#333' }), lp.length / 3); for (let i = 0; i < lp.length / 3; i++) fx.setMatrixAt(i, M4(lp[i * 3], 0.27, lp[i * 3 + 2])); root.add(fx); }
  out.glowTex = glow;
  // parked bombers on the apron hardstands (low detail), the hero spot left free
  out.parked = [];
  if (Bomber) { const spots = [[-330, -255, 0.2], [-250, -265, 0.15], [-90, -250, -0.1], [130, -260, 0.05], [210, -255, -0.15], [300, -262, 0.1], [380, -250, -0.05], [-410, -250, 0.3], [470, -255, 0.0], [-170, -175, 0.4], [260, -180, -0.35]];
    for (const [x, z, ry] of spots) { const b = new Bomber({ mats: bomberMats }); b.root.position.set(x, 0, z); b.root.rotation.y = Math.PI + ry; b.update({ rpm: 0 }); root.add(b.root); out.parked.push(b); } }
  // Quonset huts and sheds north of the apron
  const hutM = std({ color: '#8e8f86', roughness: 0.6, metalness: 0.35, map: ctex(256, 256, (g, w, h) => { g.fillStyle = '#9a9b92'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 3; for (let x = 0; x < w; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }, [4, 1]) });
  const hutG = new THREE.CylinderGeometry(5, 5, 18, 20, 1, false, -Math.PI / 2, Math.PI); hutG.rotateZ(Math.PI / 2); const huts = new THREE.InstancedMesh(hutG, hutM, 26);
  for (let i = 0; i < 26; i++) huts.setMatrixAt(i, M4(-560 + (i % 13) * 90 + R() * 20, 0, -400 - Math.floor(i / 13) * 40 - R() * 10, Math.PI / 2 + (R() - 0.5) * 0.1)); huts.castShadow = true; huts.receiveShadow = true; root.add(huts);
  // palms: groves around the apron and the hangar, a line along the taxiway edge
  const spots = []; for (let i = 0; i < 150; i++) { const a = R() * TAU, r = 380 + R() * 900; spots.push([Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.55 - 380, R() * TAU, 0.8 + R() * 0.5]); }
  for (let i = 0; i < 18; i++) spots.push([BASE.hangar.x - 40 + R() * 80, BASE.hangar.z - 22 - R() * 30, R() * TAU, 0.85 + R() * 0.3]);
  for (let i = 0; i < 6; i++) spots.push([BASE.hangar.x - 36 + i * 13 + R() * 4, BASE.hangar.z + 26 + R() * 10, R() * TAU, 0.9 + R() * 0.25]);
  palmGrove(root, spots.filter(([x, z]) => Math.abs(z) > 70 && !(z < -140 && z > -340 && Math.abs(x) < 470)));
  // scrub bushes: instanced low green puffs
  { const bm = puffMaterial({ color: '#ffffff', roughness: 1 }), P = new Puffs(500, bm, 2, 1); let i = 0; while (i < 500) { const x = (R() - 0.5) * 3200, z = (R() - 0.5) * 2400; if (Math.abs(z) < 50 || (z < -80 && z > -340 && Math.abs(x) < 480)) continue; P.set(i++, V(x, 0.3, z), 1.2 + R() * 2.2, R() > 0.5 ? '#4f6b33' : '#6b7d40', 0, R() * 6, 0.5); } P.commit(); root.add(P.mesh); }
  return out;
}

// ---------- the open-sided hangar shed (at BASE.hangar, opening facing +z towards the apron)
export function hangarShed(parent, at = BASE.hangar) {
  const g = new THREE.Group(); g.position.copy(at); parent.add(g); const W = 22, D = 14, H = 6.2;
  const steel = std({ color: '#2f3136', roughness: 0.55, metalness: 0.5 }), roofTex = ctex(512, 512, (c, w, h) => { for (let x = 0; x < w; x += 16) { const G = c.createLinearGradient(x, 0, x + 16, 0); G.addColorStop(0, '#6b6a66'); G.addColorStop(0.5, '#a8a59d'); G.addColorStop(1, '#5d5c58'); c.fillStyle = G; c.fillRect(x, 0, 16, h); } }, [10, 4]);
  const roof = M(new THREE.PlaneGeometry(W + 3, D + 3), std({ map: roofTex, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }), g, 0, H, 0); roof.rotation.x = Math.PI / 2 + 0.04;
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const z of [-D / 2, D / 2]) M(new THREE.BoxGeometry(0.28, H, 0.28), steel, g, x, H / 2, z);
  for (const z of [-D / 2, 0, D / 2]) M(new THREE.BoxGeometry(W + 1, 0.35, 0.22), steel, g, 0, H - 0.25, z);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) { M(new THREE.BoxGeometry(0.22, 0.4, D + 1), steel, g, x, H - 0.3, 0); for (const s of [-1, 1]) { const br = M(new THREE.BoxGeometry(0.1, 0.1, 3.2), steel, g, x, H - 1.2, s * (D / 2 - 1.1)); br.rotation.x = s * 0.7; } }
  // back wall (corrugated) with a door, side wall half height
  const wallTex = roofTex.clone(); wallTex.repeat.set(12, 2); const wall = M(new THREE.PlaneGeometry(W, H), std({ map: wallTex, color: '#c9c3b6', roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }), g, 0, H / 2, -D / 2 - 0.1);
  const floor = M(new THREE.PlaneGeometry(W + 2, D + 2), std({ map: concreteTex('#b9b4a8'), roughness: 0.9 }), g, 0, 0.06, 0, false); floor.rotation.x = -Math.PI / 2;
  const paint = M(new THREE.PlaneGeometry(6, 4.5), std({ color: '#3b6fd0', roughness: 0.7 }), g, -6.5, 0.07, 2.6, false); paint.rotation.x = -Math.PI / 2;
  // hanging lamp with a green enamel shade (lit at night)
  const lamp = new THREE.Group(); lamp.position.set(1.2, H - 0.1, 0.5); g.add(lamp); M(new THREE.CylinderGeometry(0.01, 0.01, 1.6, 4), steel, lamp, 0, -0.8, 0);
  const shade = M(new THREE.ConeGeometry(0.55, 0.32, 24, 1, true), std({ color: '#3f7a52', roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }), lamp, 0, -1.7, 0); const bulb = M(new THREE.SphereGeometry(0.1, 12, 8), std({ color: '#fff3d0', emissive: '#fff0c0', emissiveIntensity: 0 }), lamp, 0, -1.85, 0, false);
  const light = new THREE.PointLight('#ffd9a0', 0, 18, 1.4); light.position.set(0, -1.95, 0); lamp.add(light); g.lamp = { light, bulb };
  // workbench, crates, drums, a tool board
  const wood = std({ color: '#8a6a44', roughness: 0.85 }); M(new THREE.BoxGeometry(3, 0.1, 0.9), wood, g, 6, 0.95, -5.6); for (const x of [4.7, 7.3]) for (const z of [-5.2, -6]) M(new THREE.BoxGeometry(0.08, 0.95, 0.08), wood, g, x, 0.47, z);
  for (const [x, z, s] of [[8.5, -4.5, 1], [9.3, -3.6, 0.8], [-9.2, -5.4, 1.1], [-8.2, -5.6, 0.7]]) M(new THREE.BoxGeometry(s, s * 0.8, s), std({ color: '#7d6a45', roughness: 0.9 }), g, x, s * 0.4, z);
  for (const [x, z] of [[9.6, 4.6], [10.1, 3.7], [-10, 4.2]]) M(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16), std({ color: '#5e6b3a', roughness: 0.6, metalness: 0.3 }), g, x, 0.45, z);
  return g;
}
// a bomb cradle (steel frame on timber blocks)
export function cradle() { const g = new THREE.Group(), wood = std({ color: '#6e5233', roughness: 0.9 }), steel = std({ color: '#3a3c40', roughness: 0.5, metalness: 0.5 }); for (const z of [-0.9, 0.9]) { M(new THREE.BoxGeometry(1.0, 0.25, 0.35), wood, g, 0, 0.125, z); M(new THREE.BoxGeometry(0.9, 0.35, 0.12), steel, g, 0, 0.42, z); } M(new THREE.BoxGeometry(0.12, 0.12, 2.2), steel, g, 0.38, 0.3, 0); M(new THREE.BoxGeometry(0.12, 0.12, 2.2), steel, g, -0.38, 0.3, 0); return g; }
// floodlight tower: pole and a lamp head that switches on
export function floodlight(parent, x, z, aim, H = 7) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g); const steel = std({ color: '#2c2e33', roughness: 0.5, metalness: 0.5 });
  for (const s of [-1, 1]) { const l = M(new THREE.CylinderGeometry(0.06, 0.08, H, 6), steel, g, s * 0.4, H / 2, 0); l.rotation.z = s * 0.06; }
  const head = new THREE.Group(); head.position.set(0, H, 0); g.add(head); head.lookAt(aim.clone().sub(g.position).add(V(0, -H, 0)).add(g.position).setY(aim.y));
  const lensM = std({ color: '#fff7e0', emissive: '#fff2d0', emissiveIntensity: 0 }); for (const dx of [-0.5, 0.5]) for (const dy of [-0.3, 0.3]) { M(new THREE.CylinderGeometry(0.28, 0.32, 0.4, 16).rotateX(Math.PI / 2), steel, head, dx, dy, 0); const ln = M(new THREE.CircleGeometry(0.26, 16), lensM, head, dx, dy, 0.21, false); }
  const spot = new THREE.SpotLight('#fff0d8', 0, 90, 0.7, 0.55, 1.2); spot.position.copy(head.position); g.add(spot); spot.target.position.copy(aim.clone().sub(g.position)); g.add(spot.target); spot.castShadow = false;
  g.set = (k) => { lensM.emissiveIntensity = k * 3; spot.intensity = k * 45; }; return g;
}
export function filmCamera() { const g = new THREE.Group(), blk = std({ color: '#1c1d20', roughness: 0.45, metalness: 0.4 }); for (const a of [0, 2.1, 4.2]) { const l = M(new THREE.CylinderGeometry(0.02, 0.025, 1.5, 6), std({ color: '#6a5a40' }), g, Math.sin(a) * 0.3, 0.7, Math.cos(a) * 0.3); l.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); }
  M(new THREE.BoxGeometry(0.32, 0.36, 0.5), blk, g, 0, 1.6, 0); for (const z of [-0.15, 0.15]) { const r = M(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 20), blk, g, 0, 1.92, z); r.rotation.z = Math.PI / 2; } M(new THREE.CylinderGeometry(0.07, 0.09, 0.25, 16).rotateX(Math.PI / 2), blk, g, 0, 1.6, 0.36); return g; }
export function table() { const g = new THREE.Group(), m = std({ color: '#2d2c2a', roughness: 0.6, metalness: 0.3 }); M(new THREE.BoxGeometry(1.0, 0.04, 0.6), m, g, 0, 0.74, 0); for (const x of [-0.45, 0.45]) for (const z of [-0.25, 0.25]) M(new THREE.CylinderGeometry(0.015, 0.015, 0.74, 6), m, g, x, 0.37, z); return g; }
export function jeep(color = '#4c5a35') { const g = new THREE.Group(), m = std({ color, roughness: 0.6 }), t = std({ color: '#151515' }); M(new THREE.BoxGeometry(1.5, 0.7, 3.2), m, g, 0, 0.75, 0); M(new THREE.BoxGeometry(1.4, 0.06, 0.5), std({ color: '#9ab', transparent: true, opacity: 0.5 }), g, 0, 1.35, 0.6); for (const x of [-0.72, 0.72]) for (const z of [-1.1, 1.1]) { const w = M(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 14), t, g, x, 0.36, z); w.rotation.z = Math.PI / 2; } const hl = std({ color: '#fff', emissive: '#fff4d0', emissiveIntensity: 3 }); for (const x of [-0.5, 0.5]) M(new THREE.SphereGeometry(0.09, 8, 6), hl, g, x, 0.85, 1.62, false); return g; }

// ---------- far away: green countryside with a river, a delta town and a coast (for the views from bomber altitude)
export function buildCountry(scene, at = V(0, 0, 0), size = 60000, o = {}) { // o.outer: colour beyond the mapped square (sea by default)
  const g = new THREE.Group(); g.position.copy(at); scene.add(g); const R = rng(8);
  const tex = ctex(2048, 2048, (c, w, h) => { c.fillStyle = '#55783a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = R() * w, y = R() * h * 0.78, s = 10 + R() * 50; c.fillStyle = ['#6a8a42', '#4c6e33', '#7a9a4c', '#5f7f3c', '#8a9a55', '#3e5f2e'][Math.floor(R() * 6)]; c.save(); c.translate(x, y); c.rotate(R() * 3); c.fillRect(-s / 2, -s / 3, s, s * 0.66); c.restore(); }
    for (let i = 0; i < 160; i++) { const x = R() * w, y = R() * h * 0.75, r = 40 + R() * 140; const G = c.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, 'rgba(36,62,30,.8)'); G.addColorStop(1, 'rgba(36,62,30,0)'); c.fillStyle = G; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // sea along the bottom (south), a coastline with a delta
    c.fillStyle = '#2a6a9a'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * 0.8 + Math.sin(x * 0.006) * 40 + Math.sin(x * 0.021) * 14); c.lineTo(w, h); c.fill();
    c.fillStyle = 'rgba(250,240,215,.5)'; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * 0.8 + Math.sin(x * 0.006) * 40 + Math.sin(x * 0.021) * 14 - 6); c.lineTo(w, h * 0.8 - 30); c.lineTo(0, h * 0.8 - 30); c.fill();
    // the river: a winding band from the north down to the delta
    c.strokeStyle = '#7fb3c9'; c.lineCap = 'round'; for (const [lw, a] of [[30, 0.35], [16, 1]]) { c.lineWidth = lw; c.globalAlpha = a; c.beginPath(); let x = w * 0.45, y = 0; c.moveTo(x, y); while (y < h * 0.82) { y += 24; x += Math.sin(y * 0.012) * 28 + Math.sin(y * 0.0031) * 18; c.lineTo(x, y); } c.stroke(); } c.globalAlpha = 1;
    // town grid in the delta
    for (let i = 0; i < 900; i++) { const x = w * 0.42 + (R() - 0.5) * 300, y = h * 0.72 + (R() - 0.5) * 120; c.fillStyle = R() > 0.5 ? '#b9ab90' : '#8d8273'; c.fillRect(x, y, 4 + R() * 6, 4 + R() * 6); }
  });
  const ground = M(new THREE.PlaneGeometry(size, size), std({ map: tex, roughness: 1 }), g, 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; ground.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${NOISE}`).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.82+.3*fxf(vec3(vW.xz*.004,1.))+.08*fxn(vec3(vW.xz*.05,2.));'); };
  const sea = M(new THREE.PlaneGeometry(size * 4, size * 4), std({ color: o.outer ?? '#2a6a9a', roughness: 0.85 }), g, 0, -80, 0, false); sea.rotation.x = -Math.PI / 2;
  // cumulus field
  const cm = puffMaterial({ color: '#ffffff' }), n = 420, P = new Puffs(n, cm, 3, 2); let i = 0;
  for (let c = 0; c < 60 && i < n; c++) { const cx = (R() - 0.5) * size * 0.8, cz = (R() - 0.5) * size * 0.8, s = 220 + R() * 380, k = 5 + Math.floor(R() * 4); for (let j = 0; j < k && i < n; j++) { const a = R() * TAU, r = R() * s * 1.4; P.set(i++, V(cx + Math.cos(a) * r, 1500 + R() * s * 0.6, cz + Math.sin(a) * r * 0.7), s * (0.5 + R() * 0.5), '#ffffff', 0, R() * 6, 0.75); } }
  for (; i < n; i++) P.hide(i); P.commit(); g.add(P.mesh); g.clouds = P;
  // the city sits where the river meets the coast: world position of the delta
  g.city = V(at.x + (0.42 - 0.5) * size, at.y, at.z + (0.72 - 0.5) * size);
  return g;
}
