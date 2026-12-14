// Effects for reel3d: soft cloud puffs (instanced), a growing mushroom cloud, rising smoke columns, flame billboards,
// glowing embers that cool, and a full-screen overlay pass (white-out, explosion starburst). Every effect is a pure
// function of time: call update(...) with story time each frame.
import { THREE, V, clamp, lerp, rng } from '/lib/engine.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const TAU = Math.PI * 2;
const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const NOISE = `
  float fxh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float fxn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(fxh(i),fxh(i+vec3(1,0,0)),f.x),mix(fxh(i+vec3(0,1,0)),fxh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fxh(i+vec3(0,0,1)),fxh(i+vec3(1,0,1)),f.x),mix(fxh(i+vec3(0,1,1)),fxh(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fxf(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*fxn(p);p*=2.03;a*=.5;}return s;}`;

// ---------- a lumpy puff: icosphere with low-frequency bumps (shared geometry)
const puffGeos = {};
export function puffGeometry(seed = 1, detail = 3) {
  const k = seed + '|' + detail; if (puffGeos[k]) return puffGeos[k];
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, R = rng(seed), C = Array.from({ length: 7 }, () => [V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), 0.12 + R() * 0.16]);
  const v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let r = 1; for (const [d, a] of C) r += a * Math.max(0, v.dot(d)) ** 3; P.setXYZ(i, v.x * r, v.y * r * 0.92, v.z * r); }
  g.computeVertexNormals(); return (puffGeos[k] = g);
}
// material for puffs: per-instance colour (instanceColor) and per-instance glow (aGlow, emissive orange), soft wrap light
export function puffMaterial(o = {}) {
  const { glow, ...rest } = o; const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, ...rest });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlowCol = { value: new THREE.Color(o.glow ?? '#ff8a3a') };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow; vOP=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uGlowCol; varying float vGlow; varying vec3 vOP;${NOISE}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat pn=fxf(vOP*2.3); diffuseColor.rgb*=.86+.28*pn;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uGlowCol*vGlow*(.55+.9*fxf(vOP*3.1));');
  };
  return m;
}
// an instanced set of puffs; set(i, pos, scale, color, glow) then commit()
export class Puffs {
  constructor(n, mat, seed = 1, detail = 3) {
    const g = puffGeometry(seed, detail).clone(); this.glow = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aGlow', this.glow);
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.n = n; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.c = new THREE.Color();
  }
  set(i, p, s, col = '#ffffff', glow = 0, rot = 0, sy = 1) { this.e.set(rot * 0.7, rot, rot * 0.3); this.q.setFromEuler(this.e); this.m4.compose(p, this.q, V(s, s * sy, s)); this.mesh.setMatrixAt(i, this.m4); this.c.set(col); this.mesh.setColorAt(i, this.c); this.glow.setX(i, glow); }
  hide(i) { this.m4.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m4); }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.glow.needsUpdate = true; }
}

// ---------- a cumulus cloud (static cluster of puffs) for skies seen from above
export function cumulus(parent, x, y, z, size = 1, seed = 1, mat) {
  const R = rng(seed), n = 9 + Math.floor(R() * 6), P = new Puffs(n, mat ?? puffMaterial({ color: '#ffffff' }), seed % 5 + 1, 2);
  for (let i = 0; i < n; i++) { const a = R() * TAU, r = R() * 1.4, h = R() * 0.6; P.set(i, V(Math.cos(a) * r, h + 0.3 - r * 0.2, Math.sin(a) * r * 0.7).multiplyScalar(size), size * (0.55 + R() * 0.5) * (1 - r * 0.25), R() > 0.6 ? '#fbf7f2' : '#ffffff', 0, R() * 6, 0.8); }
  P.commit(); P.mesh.position.set(x, y, z); parent.add(P.mesh); return P;
}

// ---------- the mushroom cloud: stem, cap (a rolling torus with a dome), skirt ring, base surge. Unit height = 1 at full growth.
// update(g, t): g = growth 0..1 (fireball at the ground -> full cloud), t = time for the slow internal roll
export class Mushroom {
  constructor({ seed = 3, scale = 1, warm = '#f6e2c0', glow = '#ff9a45', fresh = 1, base = 1 } = {}) {
    this.baseK = base;
    this.group = new THREE.Group(); this.group.scale.setScalar(scale); const R = rng(seed);
    this.items = [];
    // cap torus: rings of puffs around a circle
    for (let i = 0; i < 130; i++) this.items.push({ k: 'cap', a: (i / 130) * TAU + R() * 0.1, u: R(), v: R() * TAU, s: 0.6 + R() * 0.5, r: R() * 6 });
    for (let i = 0; i < 26; i++) this.items.push({ k: 'dome', a: R() * TAU, u: Math.sqrt(R()), s: 0.6 + R() * 0.5, r: R() * 6 });
    for (let i = 0; i < 90; i++) this.items.push({ k: 'stem', a: R() * TAU, u: i / 90 + R() * 0.02, s: 0.7 + R() * 0.5, r: R() * 6 });
    for (let i = 0; i < 22; i++) this.items.push({ k: 'skirt', a: (i / 22) * TAU + R() * 0.2, u: R(), s: 0.6 + R() * 0.4, r: R() * 6 });
    for (let i = 0; i < 34; i++) this.items.push({ k: 'base', a: R() * TAU, u: Math.sqrt(R()), s: 0.6 + R() * 0.6, r: R() * 6 });
    this.puffs = new Puffs(this.items.length, puffMaterial({ glow }), seed % 5 + 1, 3); this.group.add(this.puffs.mesh);
    this.warm = new THREE.Color(warm); this.fresh = fresh;
  }
  update(g, t = 0) {
    const G = sm(g), H = lerp(0.08, 0.78, Math.pow(G, 0.8)), capR = lerp(0.07, 0.22, G), tube = lerp(0.05, 0.1, G), stemR = lerp(0.03, 0.045, G);
    const hot = this.fresh * (1 - sm(g * 1.6)), c = new THREE.Color(), P = this.puffs, roll = t * 0.25;
    this.items.forEach((it, i) => {
      let p, s, col = this.warm.clone(), glow = 0;
      if (it.k === 'cap') { const v = it.v + roll; const rr = capR + Math.cos(v) * tube; p = V(Math.cos(it.a) * rr, H + Math.sin(v) * tube * 0.8, Math.sin(it.a) * rr); s = tube * 0.62 * it.s; const under = clamp(-Math.sin(v)); col.lerp(c.set('#e7b07a'), under * 0.45); glow = hot * (0.6 + under); }
      else if (it.k === 'dome') { const rr = it.u * capR * 0.95; p = V(Math.cos(it.a) * rr, H + tube * 0.75 + (1 - it.u * it.u) * tube * 0.7, Math.sin(it.a) * rr); s = tube * 0.8 * it.s; glow = hot * 0.5; }
      else if (it.k === 'stem') { const y = it.u * H, w = stemR * (1 + 0.6 * (1 - it.u) ** 3) * (0.9 + 0.2 * Math.sin(it.a * 3 + t)); p = V(Math.cos(it.a + t * 0.3) * w * 0.4, y, Math.sin(it.a + t * 0.3) * w * 0.4); s = w * 1.05 * it.s; col.lerp(c.set('#f9eedd'), 0.3); glow = hot * (1 - it.u) * 1.4; }
      else if (it.k === 'skirt') { const y = H * 0.55, rr = stemR * 2.6 + it.u * 0.015; p = V(Math.cos(it.a) * rr, y + (it.u - 0.5) * 0.01, Math.sin(it.a) * rr); s = 0.022 * it.s * G; col.set('#fffaf2'); }
      else { const rr = it.u * lerp(0.05, 0.2, G) * this.baseK; p = V(Math.cos(it.a) * rr, 0.01 + (1 - it.u) * 0.03 * G, Math.sin(it.a) * rr); s = lerp(0.03, 0.05, G) * it.s * (1 - it.u * 0.4) * this.baseK; col.lerp(c.set('#d9c2a0'), 0.4); glow = hot * (1 - it.u); }
      P.set(i, p, s, col, glow, it.r + t * 0.05);
    });
    P.commit(); return this;
  }
}

// ---------- smoke column: puffs rising from a base, drifting with the wind, growing and fading lighter as they rise
export class SmokeColumn {
  constructor({ n = 46, height = 60, width = 14, wind = V(1, 0, 0.3), rate = 0.07, seed = 1, dark = '#1d1a19', light = '#5a5450', base = 3 } = {}) {
    Object.assign(this, { n, height, width, wind, rate, dark: new THREE.Color(dark), light: new THREE.Color(light), base });
    this.R = rng(seed); this.ph = Array.from({ length: n }, (_, i) => [i / n, this.R(), this.R() * TAU, 0.7 + this.R() * 0.6]);
    this.puffs = new Puffs(n, puffMaterial({ glow: '#ff6a20', roughness: 1 }), seed % 5 + 1, 2); this.group = new THREE.Group(); this.group.add(this.puffs.mesh);
  }
  update(t, k = 1, fireGlow = 1) {
    const c = new THREE.Color();
    this.ph.forEach(([o, r, a, s0], i) => {
      const u = ((t * this.rate + o) % 1 + 1) % 1, y = u * this.height, lat = Math.pow(u, 1.4);
      const p = V(Math.cos(a) * this.base * (0.3 + u) * r, y, Math.sin(a) * this.base * (0.3 + u) * r).addScaledVector(this.wind, lat * this.height * 0.6);
      const s = (this.base * 0.7 + u * this.width) * s0 * (u < 0.06 ? u / 0.06 : 1) * k;
      c.copy(this.dark).lerp(this.light, u * 0.8); this.puffs.set(i, p, s, c, fireGlow * Math.max(0, 1 - u * 6) * 1.2, a + t * 0.1);
    });
    this.puffs.commit(); return this;
  }
}

// ---------- flames: camera-facing billboards with a scrolling noise shader (additive)
const flameMat = (seed) => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uK: { value: 1 }, uSeed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 vU; uniform float uT,uK,uSeed; ${NOISE}
    void main(){ vec2 p=vU; float n=fxf(vec3(p.x*3.+uSeed, p.y*2.6-uT*2.4, uT*.6+uSeed));
      float w=(1.-p.y)*.5+.04; float d=abs(p.x-.5+ (n-.5)*.28*p.y)/w; float body=smoothstep(1.,.25,d)*smoothstep(1.,.15,p.y+ (n-.5)*.55)*smoothstep(0.,.12,p.y);
      float core=smoothstep(.55,.0,d)*smoothstep(.75,.1,p.y);
      vec3 c=mix(vec3(1.,.22,.04), vec3(1.,.62,.16), body); c=mix(c, vec3(1.,.95,.7), core*.8);
      float a=body*uK; gl_FragColor=vec4(c*a*1.6, a); }`,
});
export class Fire {
  constructor({ n = 5, size = 4, spread = 3, seed = 1, light = true, lightPower = 1 } = {}) {
    this.group = new THREE.Group(); const R = rng(seed); this.items = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.6).translate(0, 0.8, 0), flameMat(R() * 50)); m.renderOrder = 3; const x = (R() - 0.5) * spread, z = (R() - 0.5) * spread, s = size * (0.6 + R() * 0.6); m.position.set(x, 0, z); m.scale.setScalar(s); this.group.add(m); this.items.push({ m, s, ph: R() * 9 }); }
    if (light) { this.light = new THREE.PointLight('#ff8a3a', 0, size * 9, 1.6); this.light.position.set(0, size * 0.7, 0); this.group.add(this.light); this.lightPower = lightPower; }
  }
  update(t, k, camera) {
    this.group.visible = k > 0.001;
    for (const it of this.items) { it.m.material.uniforms.uT.value = t + it.ph; it.m.material.uniforms.uK.value = k; it.m.scale.setScalar(it.s * (0.85 + 0.15 * Math.sin(t * 7 + it.ph)) * (0.4 + 0.6 * k));
      if (camera) { const wp = it.m.getWorldPosition(V()); it.m.lookAt(camera.position.x, wp.y, camera.position.z); } }
    if (this.light) this.light.intensity = k * this.lightPower * this.items[0].s * 60 * (0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3));
    return this;
  }
}

// ---------- embers: faceted lumps with a hot crack pattern; aHeat per instance (1 = glowing, 0 = cold black)
export function emberMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#2a1f1c', roughness: 0.85, metalness: 0.05, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat; varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat=aHeat; vOP=position+vec3(float(gl_InstanceID)*7.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vHeat; varying vec3 vOP;${NOISE}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat cr=fxf(vOP*5.); float hot=smoothstep(.62-.25*vHeat,.75,cr+vHeat*.35)*vHeat; diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.55,.08,.05), smoothstep(.0,.4,vHeat)*.6*(1.-hot));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(vec3(1.,.25,.03),vec3(1.,.75,.35),hot)*hot*3.2*vHeat + vec3(.6,.06,.02)*vHeat*vHeat*.5;');
  };
  return m;
}
export class Embers {
  constructor(n = 60, seed = 4) {
    const g = new THREE.DodecahedronGeometry(1, 0), P = g.attributes.position, R = rng(seed);
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * (0.8 + R() * 0.4), P.getY(i) * (0.55 + R() * 0.3), P.getZ(i) * (0.8 + R() * 0.4));
    g.computeVertexNormals(); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aHeat', this.heat);
    this.mesh = new THREE.InstancedMesh(g, emberMaterial(), n); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.n = n; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  set(i, p, s, rot, heat) { this.q.setFromEuler(rot); this.m4.compose(p, this.q, V(s, s, s)); this.mesh.setMatrixAt(i, this.m4); this.heat.setX(i, heat); }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; this.heat.needsUpdate = true; }
}

// ---------- full-screen overlay: white-out, a radial explosion starburst, a warm flash tint
export function overlayPass() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uWhite: { value: 0 }, uBurst: { value: 0 }, uBT: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uAsp: { value: 9 / 16 }, uWhiteCol: { value: new THREE.Color('#fff8ea') } },
    vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float uWhite,uBurst,uBT,uAsp; uniform vec2 uC; uniform vec3 uWhiteCol; ${NOISE}
      void main(){ vec3 c=texture2D(tDiffuse,u).rgb;
        if(uBurst>0.){ vec2 d=(u-uC)*vec2(1.,1./uAsp); float r=length(d), a=atan(d.y,d.x);
          float s1=fxn(vec3(a*9.,uBT*.7,1.)), s2=fxn(vec3(a*23.,uBT*1.3,4.)), streak=pow(s1*.65+s2*.45,3.)*1.7;
          float core=exp(-r*(2.2-uBT*1.2)); float ring=smoothstep(.06,.0,abs(r-(.15+uBT*.9)))*.6;
          vec3 hot=mix(vec3(.85,.22,.08), vec3(1.,.88,.62), clamp(core*1.6+streak*.4,0.,1.));
          float m=clamp(core*1.4+streak*smoothstep(.0,.35,r)*(1.-smoothstep(.9,1.6,r))+ring,0.,1.);
          vec3 b=mix(vec3(.98,.55,.3), hot, m); b=mix(b, vec3(1.,.97,.9), smoothstep(.5,.95,core+streak*.25));
          c=mix(c, b, uBurst); }
        c=mix(c, uWhiteCol, uWhite); gl_FragColor=vec4(c,1.);} `,
  });
}
