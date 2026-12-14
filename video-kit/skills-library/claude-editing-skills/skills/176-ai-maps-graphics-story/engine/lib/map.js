// map.js: the map shorts renderer. A satellite-style Mercator world map (NASA Blue Marble layers) with a flying camera, country
// and region highlights, labels, tags and overlay graphics. Every frame is a pure function of time t (seconds): draw(t).
// Story files (reels/<slug>/story.js) only describe WHAT happens WHEN; this file decides how it looks.
/* global d3, topojson */
const W = 1080, H = 1920, TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);           // in-out cubic
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }; // overshoot pop
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const FONT = '"Inter", "Liberation Sans", Arial, sans-serif';
export const uX = (lon) => (lon + 180) / 360;
export const uY = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;

export async function makeMap(canvas, { data, story, words, lines }) {
  const g = canvas.getContext('2d');
  const topo = await (await fetch(`${data}/countries-50m.json`)).json();
  const geos = topo.objects.countries.geometries;
  const feats = topojson.feature(topo, topo.objects.countries).features;
  const byName = new Map(); feats.forEach((f, i) => { f.geo = geos[i]; byName.set(f.properties.name, f); });
  const find = (n) => { const f = byName.get(n) ?? byName.get(ALIAS[n]); if (!f) throw new Error(`no country called "${n}" in the map data`); return f; };
  const borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
  const layers = await (await fetch(`${data}/layers.json`)).json();
  const imgs = {}; await Promise.all(Object.entries(layers).map(([k, L]) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { imgs[k] = im; ok(); }; im.onerror = no; im.src = `${data}/${L.file}`; })));
  // largest polygon's centroid = where a country's name goes (France without its islands, Norway without Svalbard)
  const anchor = (f) => { if (f.anchor) return f.anchor; let best = f.geometry, a = 0; if (f.geometry.type === 'MultiPolygon') for (const p of f.geometry.coordinates) { const s = { type: 'Polygon', coordinates: p }, ar = d3.geoArea(s); if (ar > a) { a = ar; best = s; } } return (f.anchor = d3.geoCentroid(best)); };

  // ---- story: everything with times, resolved once
  const S = story;
  const cams = (S.cam ?? []).map((c) => ({ dur: 1.3, ...c }));
  const regions = (S.regions ?? []).map((r, i) => {
    const fs = r.countries.map(find); const labels = (r.labels ?? []).map((l) => (Array.isArray(l) ? { name: l[0], at: l[1], lon: l[2], lat: l[3] } : l));
    const popAt = new Map(); for (const l of labels) if (l.pop !== false && byName.has(l.name) && !popAt.has(l.name)) popAt.set(l.name, l.at);
    const outline = topojson.merge(topo, fs.map((f) => f.geo));
    return { i, fill: .74, ...r, fs, labels, popAt, outline };
  });
  const fx = (S.fx ?? []).map((f) => ({ end: f.at + 2.5, ...f }));
  const cues = []; // sound cues for the mixer: {t, type}
  for (const c of cams) if (c.dur > .5 && !c.cut) cues.push({ t: c.at, type: c.blur ? 'whoosh' : 'swish' });
  for (const r of regions) { cues.push({ t: r.at, type: 'pop' }); r.labels.forEach((l) => cues.push({ t: l.at, type: 'tick' })); if (r.tag) cues.push({ t: r.tag.at ?? r.at + .3, type: 'tag' }); }
  for (const f of fx) cues.push({ t: f.at, type: f.sound ?? SOUND[f.type] ?? 'pop' });

  // ---- camera: [x, y, w] in map units (x, y 0..1; w = map width shown across the screen)
  const camAt = (t) => {
    const key = (c) => [uX(c.lon), uY(c.lat), c.span / 360];
    let cur = key(cams[0]), lastEnd = 0, drift = cams[0].drift ?? 1;
    for (let i = 1; i < cams.length; i++) {
      const c = cams[i]; if (t < c.at) break;
      const nxt = key(c), k = c.cut ? 1 : clamp((t - c.at) / c.dur);
      const from = applyDrift(cur, c.at - lastEnd, drift);
      cur = k >= 1 ? nxt : (c.fly ? d3.interpolateZoom(from, nxt)(ease(k)) : from.map((v, j) => (j === 2 ? Math.exp(lerp(Math.log(v), Math.log(nxt[2]), ease(k))) : lerp(v, nxt[j], ease(k)))));
      if (k < 1) return { c: cur, moving: true, k, cam: c };
      lastEnd = c.at + (c.cut ? 0 : c.dur); drift = c.drift ?? 1;
    }
    return { c: applyDrift(cur, t - lastEnd, drift), moving: false };
  };
  const applyDrift = (c, dt, d) => [c[0] + dt * .0004 * d, c[1], c[2] * Math.pow(1 - .022 * d, Math.max(0, dt))]; // slow push in + pan: never still

  let cx, cy, cw, sc; // current camera
  const sx = (ux) => W / 2 + (ux - cx) * sc, sy = (uy) => H / 2 + (uy - cy) * sc;
  const P = (lon, lat) => [sx(uX(lon)), sy(uY(lat))];
  const proj = d3.geoMercator(), path = d3.geoPath(proj, g);

  function basemap() {
    g.fillStyle = '#163f4a'; g.fillRect(0, 0, W, H);
    for (const [k, L] of Object.entries(layers)) {
      if (k !== 'base' && cw > .45) continue;                              // regional layers only when zoomed in
      const x0 = sx(L.x0), x1 = sx(L.x1), y0 = sy(L.y0), y1 = sy(L.y1);
      if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) continue;
      g.globalAlpha = k === 'base' ? 1 : clamp((.45 - cw) / .1); const im = imgs[k];
      // draw only the visible part of the image (big images: avoids drawing outside the canvas)
      const ix0 = clamp((0 - x0) / (x1 - x0)), ix1 = clamp((W - x0) / (x1 - x0)), iy0 = clamp((0 - y0) / (y1 - y0)), iy1 = clamp((H - y0) / (y1 - y0));
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      g.drawImage(im, ix0 * im.width, iy0 * im.height, (ix1 - ix0) * im.width, (iy1 - iy0) * im.height, x0 + ix0 * (x1 - x0), y0 + iy0 * (y1 - y0), (ix1 - ix0) * (x1 - x0), (iy1 - iy0) * (y1 - y0));
      // wrap the world sideways for wide views
      if (k === 'base') for (const off of [-1, 1]) { const ox = off * sc; if (x0 + ox < W && x1 + ox > 0) g.drawImage(im, x0 + ox, y0, x1 - x0, y1 - y0); }
    }
    g.globalAlpha = 1;
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); path(borders); g.stroke();
  }

  function regionDraw(r, t) {
    const a0 = clamp((t - r.at) / .25), out = r.until ? 1 - clamp((t - r.until) / .4) : 1; if (a0 <= 0 || out <= 0) return;
    const col = d3.color(r.color);
    for (const f of r.fs) {
      const at = r.popAt.get(f.properties.name) ?? r.at, k = clamp((t - at) / .45); if (k <= 0) continue;
      const white = 1 - clamp((t - at - .18) / .35);                     // flash white, then the region colour
      const s = .9 + .1 * back(clamp(k * 1.4)), [ax, ay] = P(...anchor(f));
      g.save(); g.translate(ax, ay); g.scale(s, s); g.translate(-ax, -ay);
      g.beginPath(); path(f);
      g.globalAlpha = out * (r.fill * clamp(k * 3)); g.fillStyle = r.color; g.fill();
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = out * .55; g.fillStyle = col.brighter(.6); g.fill(); g.globalCompositeOperation = 'source-over';
      if (white > 0) { g.globalAlpha = out * white * .92; g.fillStyle = '#fff'; g.fill(); }
      g.globalAlpha = out * .55; g.lineWidth = 1.4; g.strokeStyle = col.brighter(1.2); g.stroke();
      g.restore();
    }
    // the region's outer edge: bright line with a soft dark shadow (lifts it off the map)
    g.save(); g.globalAlpha = out * a0; g.beginPath(); path(r.outline);
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 22; g.lineWidth = 3.2; g.strokeStyle = col.brighter(1.6); g.stroke(); g.restore();
  }

  const text = (s, x, y, { size = 30, weight = 800, color = '#fff', align = 'center', alpha = 1, scale = 1, shadow = .75, stroke = 0, strokeColor = '#000' } = {}) => {
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.scale(scale, scale); g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = stroke; g.strokeStyle = strokeColor; g.strokeText(s, 0, 0); }
    g.shadowColor = `rgba(0,0,0,${shadow})`; g.shadowBlur = size * .35; g.shadowOffsetY = size * .06; g.fillStyle = color; g.fillText(s, 0, 0); g.restore();
  };
  const labelSize = () => clamp(25 / Math.pow(cw / .1, .45), 20, 40);

  function labels(r, t) {
    const out = r.until ? 1 - clamp((t - r.until) / .4) : 1; if (out <= 0) return;
    for (const l of r.labels) {
      const k = clamp((t - l.at) / .3); if (k <= 0 || (l.until && t > l.until)) continue;
      const [lon, lat] = l.lon !== undefined ? [l.lon, l.lat] : anchor(find(l.name));
      const [x, y] = P(lon, lat); text(l.text ?? l.name, x, y, { size: (l.size ?? 1) * labelSize(), alpha: out * clamp(k * 2), scale: back(k), weight: 700 });
    }
    const tg = r.tag; if (!tg) return; const ta = tg.at ?? r.at + .3, k = clamp((t - ta) / .3); if (k <= 0) return;
    const [x, y] = tg.x !== undefined ? [tg.x * W, tg.y * H] : P(tg.lon, tg.lat); const size = tg.size ?? 30;
    g.save(); g.globalAlpha = out; g.translate(x, y); g.scale(back(k), back(k)); g.font = `800 ${size}px ${FONT}`; const w = g.measureText(tg.text).width + size * .7;
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.fillStyle = r.color; roundRect(-w / 2, -size * .72, w, size * 1.44, 6); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = tg.ink ?? '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tg.text, 0, size * .04); g.restore();
  }
  const roundRect = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  // ---- overlay graphics
  const FX = {
    title(f, t, k, o) { // big word that zooms out of the screen and settles (the "Asia" / "Middle East" title)
      const s = f.from === 'big' ? lerp(3.2, 1, easeOut(clamp(k * 2.2))) : back(clamp(k * 2.2));
      text(f.text, (f.x ?? .5) * W, (f.y ?? .42) * H, { size: f.size ?? 120, color: f.color ?? '#fff', scale: s, alpha: o, stroke: f.stroke ?? 0, strokeColor: f.strokeColor ?? '#000', shadow: .8 });
    },
    question(f, t, k, o) { const [x, y] = f.lon !== undefined ? P(f.lon, f.lat) : [(f.x ?? .5) * W, (f.y ?? .5) * H]; text('?', x, y + Math.sin(t * 5) * 6, { size: f.size ?? 260, color: f.color ?? '#f29a1f', scale: back(clamp(k * 2.5)), alpha: o, shadow: .7 }); },
    slice(f, t, k, o) { // white cut lines across the screen, drawn fast, with a flash
      g.save(); g.globalAlpha = o; g.strokeStyle = '#fff'; g.lineWidth = 5; g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 16;
      f.lines.forEach(([x1, y1, x2, y2], i) => { const q = easeOut(clamp((t - f.at - i * .18) / .3)); if (q <= 0) return; g.beginPath(); g.moveTo(x1 * W, y1 * H); g.lineTo(lerp(x1, x2, q) * W, lerp(y1, y2, q) * H); g.stroke(); });
      g.restore();
    },
    people(f, t, k, o) { // little person icons popping up all over a region
      if (!f.pts) { const R = rng(f.seed ?? 7), fs = f.countries.map(find), pts = []; let n = 0;
        while (pts.length < (f.n ?? 50) && n++ < 20000) { const lon = lerp(f.bbox[0], f.bbox[2], R()), lat = lerp(f.bbox[1], f.bbox[3], R()); if (fs.some((c) => d3.geoContains(c, [lon, lat]))) pts.push([lon, lat, R()]); }
        f.pts = pts.sort((a, b) => a[2] - b[2]); }
      f.pts.forEach(([lon, lat], i) => { const q = clamp((t - f.at - i * (f.spread ?? 1.6) / f.pts.length) / .25); if (q <= 0) return; const [x, y] = P(lon, lat); person(x, y, (f.size ?? 34) * back(q), o); });
      if (f.text) text(f.text, (f.x ?? .5) * W, (f.y ?? .3) * H, { size: 64, scale: back(clamp(k * 2)), alpha: o, color: '#fff' });
    },
    counter(f, t, k, o) { const v = lerp(f.from ?? 0, f.value, easeOut(clamp((t - f.at) / (f.count ?? 1.2)))); const s = (f.format ?? ((x) => Math.round(x).toLocaleString('en-US')))(v) + (f.suffix ?? '');
      const [x, y] = f.lon !== undefined ? P(f.lon, f.lat) : [(f.x ?? .5) * W, (f.y ?? .4) * H];
      text(s, x, y, { size: f.size ?? 150, color: f.color ?? '#fff', scale: back(clamp(k * 2.2)), alpha: o });
      if (f.label) text(f.label, x, y + (f.size ?? 150) * .75, { size: (f.size ?? 150) * .34, alpha: o * clamp(k * 3), weight: 700 }); },
    circle(f, t, k, o) { const [x, y] = P(f.lon, f.lat), r = Math.abs(P(f.lon + f.r, f.lat)[0] - x), q = easeOut(clamp((t - f.at) / .5));
      g.save(); g.globalAlpha = o; g.strokeStyle = f.color ?? '#fff'; g.lineWidth = 6; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12; g.beginPath(); g.arc(x, y, r * (1.15 - .15 * q), -Math.PI / 2, -Math.PI / 2 + TAU * q); g.stroke(); g.restore();
      if (f.text) text(f.text, x, y + r + 40, { size: 34, alpha: o * clamp(q * 2) }); },
    arrow(f, t, k, o) { const [x1, y1] = P(...f.from), [x2, y2] = P(...f.to), q = easeOut(clamp((t - f.at) / .6)), bend = f.bend ?? .3;
      const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend; const pt = (u) => [lerp(lerp(x1, mx, u), lerp(mx, x2, u), u), lerp(lerp(y1, my, u), lerp(my, y2, u), u)];
      g.save(); g.globalAlpha = o; g.strokeStyle = f.color ?? '#fff'; g.fillStyle = f.color ?? '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12;
      g.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = pt((i / 30) * q); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      if (q > .05) { const [ax, ay] = pt(q), [bx, by] = pt(Math.max(0, q - .04)), an = Math.atan2(ay - by, ax - bx); g.translate(ax, ay); g.rotate(an); g.beginPath(); g.moveTo(16, 0); g.lineTo(-18, -18); g.lineTo(-18, 18); g.closePath(); g.fill(); }
      g.restore(); },
    eyes(f, t, k, o) { const [x, y] = f.lon !== undefined ? P(f.lon, f.lat) : [(f.x ?? .5) * W, (f.y ?? .5) * H], s = (f.size ?? 70) * back(clamp(k * 2.5)), look = Math.sin((t - f.at) * 2.4) * .45;
      g.save(); g.globalAlpha = o; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14;
      for (const dx of [-.55, .55]) { g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = s * .07; g.beginPath(); g.ellipse(x + dx * s, y, s * .48, s * .62, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = '#111'; g.beginPath(); g.ellipse(x + dx * s + look * s * .3, y + s * .1, s * .2, s * .26, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + dx * s + look * s * .3 + s * .07, y + s * .02, s * .06, 0, TAU); g.fill(); }
      g.restore(); },
    clouds(f, t, k, o) { // fly through clouds (a transition), optional words in them
      const R = rng(f.seed ?? 3), q = clamp((t - f.at) / (f.end - f.at)); g.save();
      for (let i = 0; i < 26; i++) { const ang = R() * TAU, d = R(), z = (d + q * 1.6) % 1.6, sc2 = .4 + z * 2.2, r = (120 + R() * 220) * sc2;
        const x = W / 2 + Math.cos(ang) * z * W * .8, y = H / 2 + Math.sin(ang) * z * H * .6, a = o * clamp(Math.sin(Math.PI * q) * 1.6) * clamp(1.6 - z) * .85;
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.6, `rgba(240,244,248,${a * .6})`); gr.addColorStop(1, 'rgba(240,244,248,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      g.restore(); (f.words ?? []).forEach((w, i) => { const qq = clamp((t - f.at - .3 - i * .35) / .4); if (qq > 0) text(w, W * (.38 + i * .24), H * (.42 + i * .04), { size: 70, alpha: o * qq, scale: back(qq), shadow: .6 }); });
    },
    tag(f, t, k, o) { // a coloured name tag pinned to a place (or a screen point x, y in 0..1)
      const [x, y] = f.lon !== undefined ? P(f.lon, f.lat) : [f.x * W, f.y * H], size = f.size ?? 34, q = back(clamp(k * 3 * (f.end - f.at) / .9));
      g.save(); g.globalAlpha = o; g.translate(x, y); g.scale(q, q); g.font = `800 ${size}px ${FONT}`; const w = g.measureText(f.text).width + size * .7;
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.fillStyle = f.color ?? '#222'; roundRect(-w / 2, -size * .72, w, size * 1.44, 6); g.fill();
      g.shadowColor = 'transparent'; g.fillStyle = f.ink ?? '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.text, 0, size * .04); g.restore(); },
    flash(f, t, k, o) { g.fillStyle = `rgba(255,255,255,${(1 - clamp((t - f.at) / .35)) * .85})`; g.fillRect(0, 0, W, H); },
    chart(f, t, k, o) { chart(f, t, k, o); },
    image(f, t, k, o) { f.draw(g, { t, k, o, P, W, H, text, back, clamp }); },  // custom drawing from a story
  };

  function person(x, y, s, o) { g.save(); g.globalAlpha = o; g.translate(x, y); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.fillStyle = '#fff';
    g.beginPath(); g.arc(0, -s * .62, s * .17, 0, TAU); g.fill(); roundRect(-s * .2, -s * .42, s * .4, s * .46, s * .1); g.fill(); g.fillRect(-s * .18, 0, s * .15, s * .42); g.fillRect(s * .03, 0, s * .15, s * .42); g.restore(); }

  // ranking chart on a blue grid board, each row with the shape of its own countries
  function chart(f, t, k, o) {
    const slide = easeOut(clamp(k * 3)); g.save(); g.globalAlpha = o; g.translate(0, (1 - slide) * H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a6fb5'); bg.addColorStop(1, '#174f8e'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; for (let x = 0; x < W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    if (f.title) text(f.title, W / 2, 230, { size: 58, alpha: clamp(k * 4) });
    const n = f.items.length, rowH = Math.min(230, 1350 / n), top = 380 + (f.scroll ? -Math.max(0, (t - f.at - 1) * f.scroll) : 0);
    f.items.forEach((it, i) => {
      const q = clamp((t - f.at - .3 - i * (f.step ?? .28)) / .35); if (q <= 0) return; const y = top + i * rowH, hi = it.hi && Math.sin((t - f.at) * 6) > -0.2;
      g.save(); g.translate((1 - easeOut(q)) * -W * .5, 0);
      text(`${i + 1}.`, 120, y, { size: 56, align: 'right' });
      text(it.label, 150, y - 14, { size: 60, color: hi ? '#ffffff' : '#ffe23d', align: 'left' });
      text(it.value, 150, y + 40, { size: 32, weight: 700, align: 'left', alpha: .95 });
      const cs = it.countries ? it.countries.map(find) : it.continent ? continent(it.continent) : null; if (cs) shape(cs, W - 250, y, rowH * .85, null);
      g.restore();
    });
    g.restore();
  }
  // rough continent membership from each country's main position (good enough for small icons)
  const ASIA_W = new Set(['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Bahrain', 'Kuwait', 'Iraq', 'Iran', 'Syria', 'Jordan', 'Israel', 'Palestine', 'Lebanon', 'Cyprus', 'N. Cyprus', 'Turkey', 'Georgia', 'Armenia', 'Azerbaijan']);
  function continent(c) { if (continent[c]) return continent[c]; const out = feats.filter((f) => { const n = f.properties.name, [lon, lat] = anchor(f); if (n === 'Antarctica' || n === 'Fr. S. Antarctic Lands') return c === 'Antarctica';
      const eu = (lon > -25 && lon < 45 && lat > 35 && lat < 72 && !ASIA_W.has(n)) || n === 'Russia', af = lon > -20 && lon < 52 && lat > -36 && lat < 37.6 && !ASIA_W.has(n),
        na = lon < -50 && lat > 7, sa = lon < -33 && lat <= 13 && lat > -57 && !['Panama', 'Costa Rica', 'Nicaragua', 'Honduras', 'El Salvador', 'Guatemala', 'Belize'].includes(n) && lon > -82, oc = lon > 110 && lat < -1 && n !== 'Indonesia' && n !== 'Timor-Leste' || lon > 140 && lat < 10 || lon < -140, as = lon > 25 && lon < 150 && lat > -11;
      const r = eu ? 'Europe' : af ? 'Africa' : sa ? 'South America' : na || ['Panama', 'Costa Rica', 'Nicaragua', 'Honduras', 'El Salvador', 'Guatemala', 'Belize'].includes(n) ? 'North America' : oc ? 'Oceania' : as ? 'Asia' : 'other'; return r === c; });
    return (continent[c] = out); }
  function shape(fs, x, y, size, tint) { // a group of countries drawn as a small satellite-textured island
    const fc = { type: 'FeatureCollection', features: fs }, mid = d3.geoCentroid(fc), pr = d3.geoMercator().rotate([-mid[0], 0]).fitExtent([[x - size * .8, y - size / 2], [x + size * .8, y + size / 2]], fc), pa = d3.geoPath(pr, g);
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 18; g.shadowOffsetY = 8; g.beginPath(); pa(fc); g.fillStyle = tint ?? '#8fae5e'; g.fill(); g.shadowColor = 'transparent';
    g.clip(); const L = layers.base, im = imgs.base, k = pr.scale() * TAU, [xc, yc] = pr([mid[0], 0]);   // texture it with the world basemap (repeated sideways: no seam)
    g.globalAlpha = tint ? .45 : 1; const dx = xc + (L.x0 - uX(mid[0])) * k, dy = yc - (pr.scale() * Math.PI) * (1 - 2 * L.y0), dw = (L.x1 - L.x0) * k, dh = (L.y1 - L.y0) * k;
    for (const o of [-k, 0, k]) g.drawImage(im, dx + o, dy, dw, dh); g.restore();
  }

  // ---- captions: short groups of the spoken words, low in the frame
  const caps = []; if (S.captions !== false && words?.length) { let cur = [];
    for (const w of words) { cur.push(w); const end = /[.,!?;:]$/.test(w.w) || cur.length >= (S.capWords ?? 3); if (end) { caps.push(cur); cur = []; } }
    if (cur.length) caps.push(cur); }
  function captions(t, y = S.capY ?? .705) {
    const c = caps.find((c, i) => t >= c[0].s && t < (caps[i + 1]?.[0].s ?? c[c.length - 1].e + .4) && t < c[c.length - 1].e + .6); if (!c) return;
    const s = c.map((w) => w.w).join(' ').replace(/[.,;:]$/, ''); text(s, W / 2, H * y, { size: S.capSize ?? 44, weight: 600, shadow: .95, alpha: clamp((t - c[0].s) / .08) });
  }

  function whoosh(amount) { // radial zoom blur of the current frame
    if (amount <= 0) return; const cp = whoosh.c ?? (whoosh.c = Object.assign(document.createElement('canvas'), { width: W, height: H })); cp.getContext('2d').drawImage(canvas, 0, 0);
    for (let i = 1; i <= 6; i++) { const s = 1 + amount * .045 * i; g.globalAlpha = .2; g.drawImage(cp, W / 2 - (W * s) / 2, H / 2 - (H * s) / 2, W * s, H * s); } g.globalAlpha = 1;
  }

  function draw(t) {
    const cam = camAt(t); [cx, cy, cw] = cam.c; sc = W / cw;
    proj.scale(sc / TAU).translate([W / 2 + (.5 - cx) * sc, H / 2 + (.5 - cy) * sc]);
    basemap();
    for (const r of regions) regionDraw(r, t);
    for (const r of regions) labels(r, t);
    const later = [];
    for (const f of fx) { const k = (t - f.at) / Math.max(.01, f.end - f.at); if (t < f.at || t > f.end + (f.out ?? .3)) continue; const o = 1 - clamp((t - f.end) / (f.out ?? .3)); (f.top ? later : []).push([f, k, o]); if (!f.top) FX[f.type](f, t, k, o); }
    if (cam.moving && cam.cam.blur) whoosh(Math.sin(Math.PI * cam.k) * 1.2);
    for (const [f, k, o] of later) FX[f.type](f, t, k, o);
    const vg = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    captions(t, fx.some((f) => f.type === 'chart' && t >= f.at && t <= f.end + .3) ? .9 : undefined);
  }
  return { draw, cues, duration: S.duration, names: [...byName.keys()] };
}

const SOUND = { tag: 'tag', title: 'boom', question: 'pop', slice: 'slice', people: 'bubbles', counter: 'count', circle: 'swish', arrow: 'swish', eyes: 'boing', clouds: 'whoosh', flash: 'whoosh', chart: 'whoosh' };
// country names that differ in the map data (Natural Earth short names)
const ALIAS = { 'Bosnia and Herzegovina': 'Bosnia and Herz.', 'North Macedonia': 'Macedonia', 'Czech Republic': 'Czechia', 'Vatican City': 'Vatican', 'United States': 'United States of America', 'Dominican Republic': 'Dominican Rep.', 'Central African Republic': 'Central African Rep.', 'South Sudan': 'S. Sudan', 'DR Congo': 'Dem. Rep. Congo', 'Ivory Coast': "Côte d'Ivoire", 'Eswatini': 'eSwatini', 'Northern Cyprus': 'N. Cyprus', 'Western Sahara': 'W. Sahara', 'Solomon Islands': 'Solomon Is.', 'Equatorial Guinea': 'Eq. Guinea' };
