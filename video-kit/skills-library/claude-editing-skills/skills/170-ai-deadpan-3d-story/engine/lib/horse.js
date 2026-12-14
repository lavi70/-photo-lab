// A rigged horse (Microsoft Rocketbox Horse_Brown_01, MIT) recoloured chestnut, with a procedural bridle,
// optional blinkers and procedural motion: idle breathing, nod, head turn, hoof tap and a walk cycle.
import { THREE, V, clamp, ease, lerp } from '/lib/engine.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const TAU = Math.PI * 2, _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V();
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

export class Horse {
  static async load({ coat = ['#3a1d0c', '#8c4521', '#bd6a33', '#e6a46c'], mane = ['#3a1208', '#8a3518', '#c2602f'], scale = 1 } = {}) {
    const h = new Horse(); h.root = new THREE.Group(); h.root.name = 'horse';
    const o = await new FBXLoader().loadAsync('/assets/Horse_Brown_01/model.fbx'); o.scale.setScalar(0.01 * scale); h.model = o; h.root.add(o);
    // recolour the bay texture into a chestnut: luminance -> coat gradient; the black mane/tail -> a darker red
    const img = await new THREE.ImageLoader().loadAsync('/assets/Horse_Brown_01/horse_brown_color.jpg');
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    const grad = (cols, x) => { const cc = cols.map((k) => new THREE.Color(k)); x = clamp(x); const i = Math.min(cc.length - 2, Math.floor(x * (cc.length - 1))), f = x * (cc.length - 1) - i; return cc[i].clone().lerp(cc[i + 1], f); };
    // sample levels first
    let lo = 1, hi = 0; for (let i = 0; i < p.length; i += 4 * 97) { const l = (0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255; lo = Math.min(lo, l); hi = Math.max(hi, l); }
    const LUT = [], MLUT = []; for (let i = 0; i < 256; i++) { const x = i / 255; LUT.push(grad(coat, 0.3 + 0.7 * Math.pow(clamp((x - 0.04) / 0.4), 0.9))); MLUT.push(grad(mane, Math.pow(clamp(x / 0.3), 0.9))); }
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], gg = p[i + 1], b = p[i + 2], l = (0.3 * r + 0.59 * gg + 0.11 * b) | 0, sat = (Math.max(r, gg, b) - Math.min(r, gg, b)) / 255;
      const isMane = b >= r * 0.92 && l < 90 && l > 3; const col = isMane ? MLUT[l] : LUT[l];
      p[i] = col.r * 255; p[i + 1] = col.g * 255; p[i + 2] = col.b * 255;
    }
    g.putImageData(d, 0, 0); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const bump = await new THREE.TextureLoader().loadAsync('/assets/Horse_Brown_01/horse_brown_bump.jpg');
    h.bones = {}; h.meshes = [];
    o.traverse((n) => {
      if (n.isBone) h.bones[n.name.replace(/^horse_/, '')] = n;
      if (n.isMesh) { n.castShadow = n.receiveShadow = true; n.frustumCulled = false; h.meshes.push(n); n.material = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.55, metalness: 0 }); h.mat = n.material; }
    });
    h.bind = {}; for (const k in h.bones) h.bind[k] = { p: h.bones[k].position.clone(), q: h.bones[k].quaternion.clone() };
    h.root.updateMatrixWorld(true);
    h.tack(); return h;
  }
  // head-local frame helpers (at bind pose)
  hpos(name, out = V()) { return this.bones[name].getWorldPosition(out); }
  // bridle: noseband, cheek straps, browband, throat latch and brass rings, parented to the head bone
  tack() {
    const head = this.bones.Head, mesh = this.meshes[0], geo = mesh.geometry, P = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const B = mesh.skeleton.bones, hi = B.indexOf(head);
    const inv = head.matrixWorld.clone().invert(), v = V(), pts = [];
    mesh.updateMatrixWorld(true);
    for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); if (w > 0.85) { v.fromBufferAttribute(P, i); mesh.localToWorld(v); pts.push(v.clone()); } }
    // world-space head frame at bind pose: forward = to the nose tip, up = world up projected
    const hp = this.hpos('Head'); let tip = hp.clone(), far = 0; for (const p of pts) { const d = p.distanceTo(hp); if (d > far && p.y < hp.y) { far = d; tip = p; } }
    const fwd = tip.clone().sub(hp).normalize(), side = V(1, 0, 0), up = fwd.clone().cross(side).normalize();
    this.headFrame = { hp, fwd, up, side, len: far };
    const leather = new THREE.MeshStandardMaterial({ color: '#33190c', roughness: 0.6 }), brass = new THREE.MeshStandardMaterial({ color: '#c99a3e', roughness: 0.3, metalness: 0.85 });
    const grp = new THREE.Group(); this.bridle = grp;
    // loop around the head at fraction f along the head axis
    const loop = (f, grow = 1.08, w = 0.016) => {
      const c = hp.clone().addScaledVector(fwd, far * f), ring = [];
      const N = 28; for (let k = 0; k < N; k++) { const a = (k / N) * TAU, dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); let best = 0; for (const p of pts) { const q = p.clone().sub(c); if (Math.abs(q.dot(fwd)) > 0.03) continue; const r = q.dot(dir); const off = q.clone().addScaledVector(dir, -r).length(); if (off < 0.03 && r > best) best = r; } ring.push(c.clone().addScaledVector(dir, best * grow + 0.004)); }
      const curve = new THREE.CatmullRomCurve3(ring, true); const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, w, 6, true), leather); m.castShadow = true; grp.add(m); return ring;
    };
    const nose = loop(0.72, 1.05, 0.014), brow = loop(0.12, 1.05, 0.012);
    // cheek straps: from the noseband side to the browband side, both sides
    for (const s of [0, 14]) { const a = nose[s], b = brow[s]; const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).addScaledVector(s ? side.clone().negate() : side, 0.006), b]), 16, 0.012, 6), leather); m.castShadow = true; grp.add(m);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 20), brass); r.position.copy(a); r.lookAt(a.clone().add(s ? side.clone().negate() : side)); grp.add(r);
      const r2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 16), brass); r2.position.copy(b); r2.quaternion.setFromUnitVectors(V(0, 1, 0), s ? side.clone().negate() : side); grp.add(r2); }
    // the bit ring under the chin
    const chin = nose[21]; const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 20), brass); ring.position.copy(chin); grp.add(ring);
    // blinkers: curved leather cups (rounded plate, rolled rim, brass rivet, strap to the browband) beside each eye
    this.blinkers = new THREE.Group(); this.eyes = {}; this.eyeBalls = new THREE.Group(); grp.add(this.eyeBalls);
    const cupOut = new THREE.MeshStandardMaterial({ color: '#4a2814', roughness: 0.55 }), cupIn = new THREE.MeshStandardMaterial({ color: '#24140c', roughness: 0.75 }), rimM = new THREE.MeshStandardMaterial({ color: '#8b5630', roughness: 0.45 });
    const rr = (w, h, r) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); sh.lineTo(w / 2, h / 2 - r); sh.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); sh.lineTo(-w / 2 + r, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); sh.lineTo(-w / 2, -h / 2 + r); sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return sh; };
    const BW = 0.17, BH = 0.13, bend = 2.2, bendZ = (x, y) => -bend * (x * x * 0.8 + y * y * 0.35);
    const bent = (geo) => { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + bendZ(P.getX(i), P.getY(i))); geo.computeVertexNormals(); return geo; };
    // eye texture: brown iris, horizontal pupil, catch light
    const ec = document.createElement('canvas'); ec.width = ec.height = 256; { const g = ec.getContext('2d'); g.fillStyle = '#2a140a'; g.fillRect(0, 0, 256, 256); const G = g.createRadialGradient(128, 128, 10, 128, 128, 118); G.addColorStop(0, '#1a0c06'); G.addColorStop(0.35, '#5a2e14'); G.addColorStop(0.7, '#7a4220'); G.addColorStop(0.92, '#3a1c0c'); G.addColorStop(1, '#1a0c06'); g.fillStyle = G; g.beginPath(); g.arc(128, 128, 118, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(160,100,50,.25)'; g.lineWidth = 2; for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU; g.beginPath(); g.moveTo(128 + Math.cos(a) * 40, 128 + Math.sin(a) * 30); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); }
      g.fillStyle = '#080402'; g.beginPath(); g.ellipse(128, 132, 62, 30, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(160, 92, 14, 11, -0.4, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(96, 160, 7, 0, TAU); g.fill(); }
    const eyeMap = new THREE.CanvasTexture(ec); eyeMap.colorSpace = THREE.SRGBColorSpace;
    const eyeM = new THREE.MeshPhysicalMaterial({ map: eyeMap, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }), lidM = new THREE.MeshStandardMaterial({ color: '#5a2510', roughness: 0.6 });
    for (const s of [1, -1]) {
      const c0 = hp.clone().addScaledVector(fwd, far * (this.eyeF ?? 0.3));
      let e = c0.clone(), bx = -1e9; for (const p of pts) { const q = p.clone().sub(c0); if (Math.abs(q.dot(fwd)) < 0.035 && q.dot(up) > -0.02 && s * p.x > bx) { bx = s * p.x; e = p.clone(); } }
      e.addScaledVector(fwd, 0.04).addScaledVector(up, 0.045).addScaledVector(side, -s * 0.012); // onto the model's own (painted) eye, a little in front of the widest point
      this.eyes[s > 0 ? 'L' : 'R'] = e.clone();
      const out = side.clone().multiplyScalar(s), X = fwd.clone().multiplyScalar(-s), basis = new THREE.Matrix4().makeBasis(X, up, out);
      // the eye: a flattened glossy dome looking out and a little forward, ringed by a darker lid
      const ER = 0.035, eg = new THREE.SphereGeometry(ER, 32, 16); eg.scale(1, 0.8, 0.5); { const P = eg.attributes.position, uv = eg.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, 0.5 + P.getX(i) / (2 * ER), 0.5 + P.getY(i) / (1.6 * ER)); }
      const eye = new THREE.Mesh(eg, eyeM); const ep = e.clone().addScaledVector(out, -0.004).addScaledVector(up, 0.004);
      const eb = new THREE.Group(); eb.position.copy(ep); eb.quaternion.setFromRotationMatrix(basis); eb.rotateY(-0.35 * s); eb.add(eye);
      const lid = new THREE.Mesh(new THREE.TorusGeometry(ER * 1.02, ER * 0.2, 10, 32), lidM); lid.scale.set(1, 0.8, 0.6); eb.add(lid);
      const top = new THREE.Mesh(new THREE.TorusGeometry(ER * 1.05, ER * 0.28, 10, 24, Math.PI * 0.9), lidM); top.rotation.z = Math.PI * 0.05; top.scale.set(1, 0.85, 0.7); top.position.y = ER * 0.04; eb.add(top);
      this.eyeBalls.add(eb);
      // the cup
      const cup = new THREE.Group(); cup.position.copy(e).addScaledVector(out, 0.058).addScaledVector(fwd, -0.1).addScaledVector(up, 0.02); // behind the eye: it blocks the view back, the eye still shows in front cup.quaternion.setFromRotationMatrix(basis); cup.rotateY(0.18 * s);
      const plate = new THREE.Mesh(bent(new THREE.ExtrudeGeometry(rr(BW, BH, 0.035), { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 })), [cupOut, cupOut]); plate.castShadow = true; cup.add(plate);
      const inner = new THREE.Mesh(bent(new THREE.ShapeGeometry(rr(BW - 0.012, BH - 0.012, 0.03), 6)), cupIn); inner.position.z = -0.0045; inner.rotation.y = Math.PI; inner.scale.x = -1; cup.add(inner);
      const rimPts = rr(BW, BH, 0.035).getSpacedPoints(48).map((p) => V(p.x, p.y, bendZ(p.x, p.y) + 0.006));
      const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 96, 0.0065, 6, true), rimM); rim.castShadow = true; cup.add(rim);
      const rv = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 14), brass); rv.rotation.x = Math.PI / 2; rv.position.set(-s * 0, BH / 2 - 0.025, bendZ(0, BH / 2 - 0.025) + 0.014); cup.add(rv);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.006), rimM); strap.position.set(0, BH / 2 + 0.035, bendZ(0, BH / 2) - 0.004); strap.rotation.x = -0.25; cup.add(strap);
      this.blinkers.add(cup);
    }
    grp.add(this.blinkers); this.blinkers.visible = false;
    // re-parent from world space into the head bone
    head.updateMatrixWorld(true); const hinv = head.matrixWorld.clone().invert();
    for (const ch of [...grp.children]) ch.applyMatrix4(hinv);
    head.add(grp); this._hinv = hinv;
  }
  reset() { for (const k in this.bind) { this.bones[k].position.copy(this.bind[k].p); this.bones[k].quaternion.copy(this.bind[k].q); } this.root.updateMatrixWorld(true); return this; }
  // rotate a bone around an axis given in the horse's own frame (x = horse's left, y up, z forward)
  rot(name, axis, ang) {
    const b = this.bones[name]; if (!b || !ang) return this;
    const aw = axis.clone().applyQuaternion(this.root.getWorldQuaternion(_q)).normalize();
    b.parent.getWorldQuaternion(_q2); const ql = new THREE.Quaternion().setFromAxisAngle(aw, ang);
    b.quaternion.premultiply(_q2.clone().invert().multiply(ql).multiply(_q2)); b.updateMatrixWorld(true); return this;
  }
  at(x, z, yaw = 0, y = 0) { this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0); this.root.updateMatrixWorld(true); return this; }
  // pose for this frame. o: { t, nod (0..1 head lowered), yaw, pitch, tap (phase in taps, front right), tapL, walk (phase), walkK, ears, tail }
  pose(o = {}) {
    this.reset(); const t = o.t ?? 0, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
    // breathing and weight shifts
    this.rot('Spine1', X, Math.sin(t * 1.7) * 0.006);
    // walk: diagonal pairs, four-beat
    if (o.walk !== undefined) {
      const k = o.walkK ?? 1, ph = o.walk * TAU;
      const leg = (thigh, calf, foot, off, front) => {
        const p = ph + off, swing = Math.sin(p), lift = Math.max(0, Math.cos(p));
        if (front) { this.rot(thigh, X, -swing * 0.32 * k); this.rot(calf, X, lift * 0.75 * k); this.rot(foot, X, -lift * 0.5 * k); }
        else { this.rot(thigh, X, -swing * 0.3 * k); this.rot(calf, X, -lift * 0.6 * k); this.rot(foot, X, lift * 0.55 * k); }
      };
      leg('L_UpperArm', 'L_Forearm', 'L_Hand', 0, true); leg('R_UpperArm', 'R_Forearm', 'R_Hand', Math.PI, true);
      leg('L_Thigh', 'L_Calf', 'L_Foot', Math.PI * 0.5, false); leg('R_Thigh', 'R_Calf', 'R_Foot', Math.PI * 1.5, false);
      this.rot('Neck', X, Math.sin(ph * 2) * 0.03 * k); this.bones.Pelvis.position.y += 0; // head bob
    }
    // hoof tap: lift the front leg, strike the ground once per phase unit
    const tap = (name, ph, k = 1) => {
      if (ph === undefined || ph === null) return; const f = ((ph % 1) + 1) % 1; const up = Math.sin(Math.PI * smooth(f / 0.55)) * (f < 0.55 ? 1 : 0); // up then strike at 0.55
      const s = name === 'R' ? 'R' : 'L';
      this.rot(`${s}_UpperArm`, X, -up * 0.55 * k); this.rot(`${s}_Forearm`, X, up * 1.25 * k); this.rot(`${s}_Hand`, X, up * 0.25 * k);
    };
    tap('R', o.tap, o.tapK ?? 1); tap('L', o.tapL, o.tapK ?? 1);
    // neck and head: nod lowers the head, yaw turns it, pitch raises it
    const nod = o.nod ?? 0, yaw = o.yaw ?? 0, pitch = o.pitch ?? 0;
    this.rot('Neck', X, nod * 0.25 - pitch * 0.3); this.rot('Neck1', X, nod * 0.2 - pitch * 0.2); this.rot('Neck2', X, nod * 0.15); this.rot('Head', X, nod * 0.25 - pitch * 0.2);
    this.rot('Neck', Y, yaw * 0.35); this.rot('Neck1', Y, yaw * 0.3); this.rot('Neck2', Y, yaw * 0.2); this.rot('Head', Y, yaw * 0.2 + (o.roll ?? 0) * 0);
    if (o.roll) this.rot('Head', Z, o.roll);
    // ears and tail
    const ear = o.ears ?? Math.sin(t * 0.9) * 0.15; this.rot('Ear_L', X, -ear); this.rot('Ear_R', X, -ear * 0.7 + Math.sin(t * 1.3 + 1) * 0.08);
    this.rot('Tail', X, -1.2); this.rot('Tail1', X, -0.2); this.rot('Tail2', X, -0.1);
    const tl = o.tail ?? Math.sin(t * 1.1) * 0.12; this.rot('Tail', Y, tl * 0.5); this.rot('Tail1', Y, tl * 0.7); this.rot('Tail2', Y, tl);
    this.root.updateMatrixWorld(true); return this;
  }
  headPos(out = V()) { return this.bones.Head.localToWorld(out.set(0, 0, 0)); }
  // a point given in bind-pose world space, carried along by the head bone
  onHead(pBind, out = V()) { this.bones.Head.updateMatrixWorld(true); return out.copy(pBind).applyMatrix4(this._hinv).applyMatrix4(this.bones.Head.matrixWorld); }
  eyePos(side = 'L', out = V()) { return this.onHead(this.eyes[side], out); }
  nosePos(out = V()) { const f = this.headFrame; return this.onHead(f.hp.clone().addScaledVector(f.fwd, f.len * 0.9), out); }
}
