// Hand-drawn single-stroke digits and signs (SVG paths in a 100 x 140 box), for chalk boards and number cards.
import { THREE } from '/lib/engine.js';
export const GLYPH = {
  '0': 'M50 12 C18 12 14 60 16 80 C18 112 34 130 52 128 C80 126 86 92 84 66 C82 34 72 12 50 12 Z',
  '1': 'M30 36 L58 12 L58 130',
  '2': 'M20 40 C22 16 46 8 62 14 C84 22 84 48 70 66 C56 84 34 104 18 128 L86 128',
  '3': 'M22 24 C40 6 78 10 78 36 C78 56 58 64 44 66 C64 66 84 78 84 98 C84 126 44 136 18 116',
  '4': 'M66 130 L66 12 L14 92 L90 92',
  '5': 'M80 14 L32 14 L26 62 C46 52 82 54 84 88 C86 122 50 136 20 118',
  '6': 'M74 18 C44 8 20 40 18 80 C16 116 40 132 58 128 C80 124 86 100 80 84 C72 64 40 62 22 84',
  '7': 'M16 16 L86 16 L40 130',
  '8': 'M50 66 C22 60 20 14 50 12 C80 12 78 60 50 66 C16 72 16 128 50 128 C86 128 84 72 50 66 Z',
  '9': 'M80 50 C80 20 60 10 46 12 C24 14 16 38 22 52 C30 70 64 70 80 50 L76 130',
  '+': 'M50 40 L50 108 M18 74 L82 74',
  '=': 'M18 58 L82 58 M18 92 L82 92',
  '?': 'M24 38 C24 8 80 6 80 38 C80 62 50 62 50 92 M50 120 L50 124',
};
// draw a string of glyphs centred at (cx, cy) with glyph height h; style: 'chalk' | 'card'
export function drawGlyphs(g, text, cx, cy, h, style = 'chalk', reveal = 1) {
  const s = h / 140, adv = 92 * s, gap = 14 * s, W = text.length * adv + (text.length - 1) * gap; let x = cx - W / 2;
  const chars = text.split(''), n = chars.length; g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  chars.forEach((ch, i) => {
    const k = Math.max(0, Math.min(1, reveal * n - i)); if (k <= 0 || !GLYPH[ch]) { x += adv + gap; return; }
    const p = new Path2D(GLYPH[ch]); g.save(); g.translate(x + (adv - 100 * s) / 2, cy - h / 2); g.scale(s, s);
    if (k < 1) { g.setLineDash([400 * k, 2000]); }
    if (style === 'chalk') { g.strokeStyle = 'rgba(246,244,236,.96)'; g.lineWidth = 13; g.stroke(p); g.strokeStyle = 'rgba(48,46,42,.6)'; g.lineWidth = 5; g.stroke(p); }
    else { g.strokeStyle = '#17131a'; g.lineWidth = 19; g.stroke(p); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 5; g.translate(-2, -2); g.stroke(p); }
    g.restore(); x += adv + gap;
  });
  g.restore();
}
// a number card: white board with a bold digit on the front, plain back
export function numberCard(w = 0.3, h = 0.4) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 512; const g = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), plain = new THREE.MeshStandardMaterial({ color: '#f1efe9', roughness: 0.85 }), edge = new THREE.MeshStandardMaterial({ color: '#d9d5cc' });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.008), [edge, edge, edge, edge, front, plain]); m.castShadow = true; m.receiveShadow = true;
  let cur = null; m.set = (txt) => { if (txt === cur) return m; cur = txt; g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 384, 512); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 440, 384, 72); if (txt) drawGlyphs(g, txt, 192, 236, 330, 'card'); t.needsUpdate = true; return m; };
  m.set(''); return m;
}
// a floating comic mark (question mark, sparkle, sweat, exclamation) as a sprite
export function mark(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#17131a'; g.fillStyle = '#17131a'; g.lineWidth = 14;
  if (kind === '?') { g.save(); g.translate(78, 40); g.scale(1.1, 1.1); g.stroke(new Path2D(GLYPH['?'])); g.restore(); }
  if (kind === '!') { g.beginPath(); g.moveTo(128, 40); g.lineTo(128, 160); g.stroke(); g.beginPath(); g.arc(128, 205, 10, 0, 7); g.fill(); }
  if (kind === 'spark') { g.lineWidth = 8; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(128, 128); g.quadraticCurveTo(128 + Math.cos(a + 0.78) * 14, 128 + Math.sin(a + 0.78) * 14, 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80); g.moveTo(128, 128); g.quadraticCurveTo(128 + Math.cos(a - 0.78) * 14, 128 + Math.sin(a - 0.78) * 14, 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80); } g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  if (kind === 'sweat') { g.fillStyle = '#bfe6ff'; g.lineWidth = 8; const p = new Path2D('M128 40 C150 100 176 130 160 170 C148 200 108 200 96 170 C80 130 106 100 128 40 Z'); g.fill(p); g.stroke(p); }
  if (kind === 'lines') { g.lineWidth = 10; for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(128 + Math.sin(a) * 60, 200 - Math.cos(a) * 60); g.lineTo(128 + Math.sin(a) * 110, 200 - Math.cos(a) * 110); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true })); s.scale.setScalar(0.16); s.renderOrder = 5; return s;
}
