// video-kit/anim/runtime.js — deterministic message-animation runtime (MIT, part of video-kit).
// Every element is a pure function of time t, so frame N always renders the same.
// Coordinates: x,y are fractions of the frame (0..1). Sizes are in px of a 1080-wide frame (scaled by S).
(() => {
  const W = innerWidth, H = innerHeight, S = W / 1080;
  const stage = document.getElementById('stage'); let root = stage;
  const NS = 'http://www.w3.org/2000/svg';

  // ---------- easing ----------
  const E = {
    lin: p => p,
    in: p => p * p * p,
    out: p => 1 - Math.pow(1 - p, 3),
    inOut: p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
    back: p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    backBig: p => { const c1 = 3, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    elastic: p => p === 0 ? 0 : p === 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - .75) * (2 * Math.PI / 3)) + 1,
    bounce: p => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375; return n * (p -= 2.625 / d) * p + .984375; },
  };
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const prog = (lt, a, d) => cl((lt - a) / d);           // progress of a sub-phase starting at a, lasting d
  const lerp = (a, b, p) => a + (b - a) * p;
  // standard life envelope: in-phase, hold, out-phase (fade+scale)
  const outP = (lt, dur, o = .22) => cl((lt - (dur - o)) / o);
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const el = (tag, css = {}, parent = root, html) => {
    const e = document.createElement(tag); Object.assign(e.style, css); if (html != null) e.innerHTML = html; parent.appendChild(e); return e;
  };
  const svg = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e;
  };
  const fullSvg = () => { const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }); s.style.cssText = 'position:absolute;left:0;top:0;overflow:visible'; root.appendChild(s); return s; };
  const px = (fx, fy) => [fx * W, fy * H];
  const FONT = { heavy: "'SecularOne','Heebo',sans-serif", body: "'Heebo','Rubik',sans-serif", round: "'Rubik','Heebo',sans-serif" };
  const shadow = (c = 'rgba(0,0,0,.45)') => `0 ${6 * S}px ${18 * S}px ${c}`;
  const textStroke = (w = 8, c = '#000') => ({ WebkitTextStroke: `${w * S}px ${c}`, paintOrder: 'stroke fill' });

  // hand-drawn jitter for paths
  function wobblyCircle(cx, cy, rx, ry, seed = 3, turns = 1.12) {
    const r = rnd(seed), pts = [], n = 64;
    const a0 = -Math.PI * .65 + r() * .4;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 * turns, j = 1 + (r() - .5) * .045 + (i / n) * .06;
      pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j]);
    }
    return 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' L');
  }

  // ---------- element factories: (spec) -> update(lt) ----------
  const F = {};

  // ARROW: hand-drawn curved arrow that draws itself toward a target. {from:[x,y], to:[x,y], bend, color, width}
  F.arrow = s => {
    const g = fullSvg(), [x1, y1] = px(...s.from), [x2, y2] = px(...s.to);
    const bend = (s.bend ?? .25), mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
    const col = s.color || '#FFD60A', w = (s.width || 16) * S;
    const shaft = svg('path', { d: `M${x1},${y1} Q${mx},${my} ${x2},${y2}`, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', filter: 'url(#sh)' }, g);
    const ang = Math.atan2(y2 - my, x2 - mx), hl = 58 * S;
    const head = svg('path', { d: `M${x2 - Math.cos(ang - .5) * hl},${y2 - Math.sin(ang - .5) * hl} L${x2},${y2} L${x2 - Math.cos(ang + .5) * hl},${y2 - Math.sin(ang + .5) * hl}`, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    defs(g);
    const L = shaft.getTotalLength(), HL = head.getTotalLength();
    shaft.style.strokeDasharray = L; head.style.strokeDasharray = HL;
    return lt => {
      const p = E.out(prog(lt, 0, s.draw || .45)), ph = E.out(prog(lt, (s.draw || .45) * .85, .18));
      shaft.style.strokeDashoffset = L * (1 - p); head.style.strokeDashoffset = HL * (1 - ph);
      const nud = lt > .6 ? Math.sin((lt - .6) * 9) * 7 * S : 0;            // keep pointing: small nudge toward target
      g.style.transform = `translate(${Math.cos(ang) * nud}px,${Math.sin(ang) * nud}px)`;
      g.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // RING: marker circle drawn around a spot. {at:[x,y], r (fraction of W), ry, color, width}
  F.ring = s => {
    const g = fullSvg(); defs(g);
    const [cx, cy] = px(...s.at), rx = (s.r || .16) * W, ry = (s.ry || s.r || .16) * W;
    const p = svg('path', { d: wobblyCircle(cx, cy, rx, ry, s.seed || 7), fill: 'none', stroke: s.color || '#FF3B30', 'stroke-width': (s.width || 14) * S, 'stroke-linecap': 'round', filter: 'url(#sh)' }, g);
    const L = p.getTotalLength(); p.style.strokeDasharray = L;
    return lt => {
      p.style.strokeDashoffset = L * (1 - E.inOut(prog(lt, 0, s.draw || .5)));
      const pulse = lt > .6 ? 1 + Math.sin((lt - .6) * 7) * .025 : 1;
      g.style.transformOrigin = `${cx}px ${cy}px`; g.style.transform = `scale(${pulse})`;
      g.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // CHECK / CROSS: badge that pops and draws its mark. {at, size, color}
  const mark = kind => s => {
    const [cx, cy] = px(...s.at), R = (s.size || 120) * S / 2;
    const col = s.color || (kind === 'check' ? '#34C759' : '#FF3B30');
    const g = fullSvg(); defs(g);
    const grp = svg('g', {}, g);
    svg('circle', { cx, cy, r: R, fill: col, filter: 'url(#sh)' }, grp);
    const d = kind === 'check' ? `M${cx - R * .45},${cy + R * .02} L${cx - R * .1},${cy + R * .36} L${cx + R * .5},${cy - R * .34}`
      : `M${cx - R * .38},${cy - R * .38} L${cx + R * .38},${cy + R * .38} M${cx + R * .38},${cy - R * .38} L${cx - R * .38},${cy + R * .38}`;
    const m = svg('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': R * .2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, grp);
    const L = m.getTotalLength(); m.style.strokeDasharray = L;
    grp.style.transformOrigin = `${cx}px ${cy}px`;
    return lt => {
      const sc = E.backBig(prog(lt, 0, .32)) * (1 - outP(lt, s.dur) * .4);
      const shake = kind === 'cross' && lt > .3 && lt < .7 ? Math.sin(lt * 70) * 6 * S * (1 - prog(lt, .3, .4)) : 0;
      grp.style.transform = `translate(${shake}px,0) scale(${sc})`;
      m.style.strokeDashoffset = L * (1 - E.out(prog(lt, .18, .3)));
      g.style.opacity = 1 - outP(lt, s.dur);
    };
  };
  F.check = mark('check'); F.cross = mark('cross');

  // POP TEXT: kinetic words, one by one with bounce. {text, at, size, color, stroke, stagger, box, hl:[word indexes] , hlColor}
  F.pop = s => {
    const box = el('div', { position: 'absolute', left: '0', width: W + 'px', top: (s.at ? s.at[1] : .5) * H + 'px', transform: 'translateY(-50%)', textAlign: 'center', direction: 'rtl', padding: `0 ${60 * S}px`, boxSizing: 'border-box' });
    const words = s.text.split(/\s+/), size = (s.size || 96) * S, spans = [];
    const hl = new Set(s.hl || []);
    words.forEach((w, i) => {
      const sp = el('span', {
        display: 'inline-block', margin: `0 ${size * .12}px`, fontFamily: FONT[s.font || 'heavy'], fontSize: size + 'px', lineHeight: 1.15,
        color: hl.has(i) ? (s.hlColor || '#FFD60A') : (s.color || '#fff'), ...textStroke(s.stroke ?? 10), textShadow: shadow(),
        ...(s.box ? { background: s.box, padding: `${size * .05}px ${size * .22}px`, borderRadius: size * .2 + 'px', WebkitTextStroke: '0', textShadow: 'none' } : {})
      }, box, w);
      spans.push(sp);
    });
    const st = s.stagger ?? .11;
    return lt => {
      spans.forEach((sp, i) => {
        const p = prog(lt, i * st, .34), e = E.backBig(p);
        sp.style.opacity = p > 0 ? 1 : 0;
        sp.style.transform = `translateY(${(1 - e) * 60 * S}px) scale(${.4 + .6 * e}) rotate(${(1 - e) * (i % 2 ? 8 : -8)}deg)`;
      });
      const o = outP(lt, s.dur, .18); box.style.opacity = 1 - o; box.style.transform = `translateY(-50%) scale(${1 + o * .15})`;
    };
  };

  // HIGHLIGHT: text with a marker stroke swiping behind it. {text, at, size, color, marker}
  F.highlight = s => {
    const size = (s.size || 84) * S;
    const wrap = el('div', { position: 'absolute', left: '50%', top: s.at[1] * H + 'px', transform: 'translate(-50%,-50%)', direction: 'rtl', whiteSpace: 'nowrap' });
    const bar = el('div', { position: 'absolute', right: -size * .2 + 'px', top: '52%', height: '58%', background: s.marker || '#FFD60A', borderRadius: size * .12 + 'px', transform: 'rotate(-1.5deg)', transformOrigin: 'right center' }, wrap);
    el('div', { position: 'relative', fontFamily: FONT.heavy, fontSize: size + 'px', color: s.color || '#111', padding: `0 ${size * .1}px` }, wrap, s.text);
    return lt => {
      bar.style.width = `calc(${E.inOut(prog(lt, .12, .4)) * 100}% + ${size * .4}px)`; bar.style.top = '30%';
      wrap.style.opacity = (prog(lt, 0, .12)) * (1 - outP(lt, s.dur));
    };
  };

  // COUNTER: number counting up. {from, to, at, size, prefix, suffix, decimals, label, color}
  F.counter = s => {
    const size = (s.size || 190) * S;
    const wrap = el('div', { position: 'absolute', left: '0', width: W + 'px', top: s.at[1] * H + 'px', transform: 'translateY(-50%)', textAlign: 'center', direction: 'ltr' });
    const num = el('div', { fontFamily: FONT.heavy, fontSize: size + 'px', lineHeight: 1, color: s.color || '#fff', ...textStroke(12), textShadow: shadow() }, wrap);
    const lab = s.label ? el('div', { fontFamily: FONT.body, fontWeight: 800, fontSize: size * .3 + 'px', color: '#fff', direction: 'rtl', ...textStroke(7), marginTop: size * .05 + 'px' }, wrap, s.label) : null;
    const d = s.decimals || 0, cd = s.count || 1.1;
    return lt => {
      const p = E.out(prog(lt, .05, cd)), v = lerp(s.from ?? 0, s.to, p);
      num.textContent = (s.prefix || '') + v.toFixed(d) + (s.suffix || '');
      const land = p >= 1 ? 1 + .12 * Math.max(0, 1 - (lt - .05 - cd) * 5) : 1;
      num.style.transform = `scale(${E.back(prog(lt, 0, .25)) * land})`;
      if (lab) lab.style.opacity = prog(lt, .2, .3);
      wrap.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // TIMER: circular ring filling with seconds count. {secs, at, size, label, color}
  F.timer = s => {
    const [cx, cy] = px(...s.at), R = (s.size || 230) * S / 2, g = fullSvg(); defs(g);
    svg('circle', { cx, cy, r: R + 14 * S, fill: 'rgba(0,0,0,.55)' }, g);
    svg('circle', { cx, cy, r: R, fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 18 * S }, g);
    const arc = svg('circle', { cx, cy, r: R, fill: 'none', stroke: s.color || '#30D5FF', 'stroke-width': 18 * S, 'stroke-linecap': 'round', transform: `rotate(-90 ${cx} ${cy})` }, g);
    const C = 2 * Math.PI * R; arc.style.strokeDasharray = C;
    const t = svg('text', { x: cx, y: cy + R * .18, 'text-anchor': 'middle', 'font-family': 'SecularOne', 'font-size': R * .72, fill: '#fff' }, g);
    const lab = s.label ? svg('text', { x: cx, y: cy + R * .62, 'text-anchor': 'middle', 'font-family': 'Heebo', 'font-weight': 800, 'font-size': R * .24, fill: '#fff', direction: 'rtl' }, g) : null;
    if (lab) lab.textContent = s.label;
    const run = s.run || 1.4;
    return lt => {
      const p = E.inOut(prog(lt, .15, run)); arc.style.strokeDashoffset = C * (1 - p);
      t.textContent = Math.round(p * s.secs);
      g.style.transformOrigin = `${cx}px ${cy}px`; g.style.transform = `scale(${E.back(prog(lt, 0, .25))})`;
      g.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // PRICE SLAM: old price crossed, new price slams in. {old, now, at, cur, label}
  F.price = s => {
    const size = 150 * S * (s.scale || 1), cur = `<span style="font-family:Heebo;font-weight:900;font-size:.72em;margin-inline-start:.06em">${s.cur || '₪'}</span>`;
    const wrap = el('div', { position: 'absolute', left: 0, width: W + 'px', top: s.at[1] * H + 'px', transform: 'translateY(-50%)', textAlign: 'center' });
    const old = el('div', { position: 'relative', display: 'inline-block', fontFamily: FONT.heavy, fontSize: size * .5 + 'px', color: '#fff', opacity: .85, ...textStroke(6) }, wrap, s.old + cur);
    const strike = el('div', { position: 'absolute', left: '-8%', top: '50%', height: size * .06 + 'px', background: '#FF3B30', borderRadius: '9px', transform: 'rotate(-12deg)' }, old);
    el('br', {}, wrap);
    const nw = el('div', { display: 'inline-block', fontFamily: FONT.heavy, fontSize: size + 'px', lineHeight: 1.05, color: '#FFD60A', ...textStroke(12), textShadow: shadow() }, wrap, s.now + cur);
    if (s.label) el('br', {}, wrap);
    const lab = s.label ? el('div', { fontFamily: FONT.body, fontWeight: 900, fontSize: size * .26 + 'px', color: '#111', background: '#fff', display: 'inline-block', padding: `${size * .03}px ${size * .14}px`, borderRadius: size * .1 + 'px', direction: 'rtl', marginTop: size * .04 + 'px' }, wrap, s.label) : null;
    return lt => {
      old.style.opacity = prog(lt, 0, .15) * .85;
      strike.style.width = E.out(prog(lt, .25, .22)) * 116 + '%';
      const p = prog(lt, .5, .28), e = E.backBig(p);
      nw.style.opacity = p > 0 ? 1 : 0; nw.style.transform = `scale(${lerp(2.4, 1, e)}) rotate(${lerp(-10, -3, e)}deg)`;
      const sh = lt > .78 && lt < 1.05 ? Math.sin(lt * 90) * 10 * S * (1 - prog(lt, .78, .27)) : 0;
      wrap.style.transform = `translate(${sh}px,-50%)`;
      if (lab) lab.style.opacity = prog(lt, .9, .2);
      wrap.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // STAMP: rotated rubber stamp. {text, at, color}
  F.stamp = s => {
    const size = (s.size || 88) * S, col = s.color || '#FF3B30';
    const st = el('div', { position: 'absolute', left: s.at[0] * W + 'px', top: s.at[1] * H + 'px', fontFamily: FONT.heavy, fontSize: size + 'px', color: col, border: `${size * .09}px solid ${col}`, borderRadius: size * .2 + 'px', padding: `${size * .02}px ${size * .3}px`, direction: 'rtl', whiteSpace: 'nowrap', background: 'rgba(255,255,255,.88)' }, root, s.text);
    return lt => {
      const p = prog(lt, 0, .2), e = E.out(p);
      st.style.opacity = p > 0 ? (1 - outP(lt, s.dur)) : 0;
      st.style.transform = `translate(-50%,-50%) rotate(${s.rot ?? -12}deg) scale(${lerp(3, 1, e)})`;
    };
  };

  // CHIPS: stacked value chips sliding in (✓ benefit list). {items:[...], at, icon}
  F.chips = s => {
    const size = (s.size || 58) * S;
    const wrap = el('div', { position: 'absolute', right: (1 - s.at[0]) * W + 'px', top: s.at[1] * H + 'px', direction: 'rtl', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: size * .28 + 'px' });
    const chips = s.items.map(t => el('div', { fontFamily: FONT.body, fontWeight: 800, fontSize: size + 'px', color: '#111', background: '#fff', borderRadius: size + 'px', padding: `${size * .14}px ${size * .45}px ${size * .14}px ${size * .5}px`, boxShadow: shadow('rgba(0,0,0,.35)'), whiteSpace: 'nowrap' }, wrap, `<span style="color:${s.iconColor || '#34C759'}">${s.icon || '✔'}</span> ${t}`));
    const st = s.stagger ?? .28;
    return lt => {
      chips.forEach((c, i) => { const p = prog(lt, i * st, .35), e = E.back(p); c.style.opacity = p > 0 ? 1 : 0; c.style.transform = `translateX(${(1 - e) * 300 * S}px)`; });
      wrap.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // EMOJI: pop with wobble + optional particle burst. {char, at, size, burst}
  F.emoji = s => {
    const size = (s.size || 170) * S, [cx, cy] = px(...s.at);
    const e = el('div', { position: 'absolute', left: cx + 'px', top: cy + 'px', fontSize: size + 'px', lineHeight: 1, fontFamily: 'Noto Color Emoji' }, root, s.char);
    const parts = [], r = rnd(s.seed || 11), n = s.burst ?? 10;
    for (let i = 0; i < n; i++) parts.push({ d: el('div', { position: 'absolute', left: cx + 'px', top: cy + 'px', width: 16 * S + 'px', height: 16 * S + 'px', borderRadius: '50%', background: ['#FFD60A', '#FF3B30', '#30D5FF', '#fff'][i % 4] }), a: (i / n) * 6.283 + r() * .5, v: (220 + r() * 180) * S });
    return lt => {
      const p = prog(lt, 0, .35), sc = E.backBig(p) * (1 - outP(lt, s.dur));
      const wob = Math.sin(lt * 8) * 8 * Math.exp(-lt * 1.2);
      e.style.opacity = p > 0 ? 1 : 0; e.style.transform = `translate(-50%,-50%) scale(${sc}) rotate(${wob}deg)`;
      parts.forEach(q => { const pp = prog(lt, .08, .55), k = E.out(pp); q.d.style.opacity = pp > 0 && pp < 1 ? 1 - pp : 0; q.d.style.transform = `translate(${Math.cos(q.a) * q.v * k - 8 * S}px,${Math.sin(q.a) * q.v * k - 8 * S}px) scale(${1 - pp * .6})`; });
    };
  };

  // SPARKLE: twinkling stars around a spot (clean / shine moments). {at, r, count, color}
  F.sparkle = s => {
    const [cx, cy] = px(...s.at), R = (s.r || .2) * W, r = rnd(s.seed || 5), n = s.count || 7, stars = [];
    const g = fullSvg();
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = R * (.3 + r() * .8), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .8, z = (28 + r() * 40) * S;
      const p = svg('path', { d: `M0,${-z} C${z * .12},${-z * .12} ${z * .12},${-z * .12} ${z},0 C${z * .12},${z * .12} ${z * .12},${z * .12} 0,${z} C${-z * .12},${z * .12} ${-z * .12},${z * .12} ${-z},0 C${-z * .12},${-z * .12} ${-z * .12},${-z * .12} 0,${-z}Z`, fill: s.color || '#fff' }, g);
      p.style.filter = `drop-shadow(0 0 ${10 * S}px ${s.glow || '#fff'})`;
      stars.push({ p, x, y, off: r() * .6, sp: 2 + r() * 3 });
    }
    return lt => stars.forEach(q => {
      const k = Math.max(0, Math.sin((lt - q.off) * q.sp * Math.PI / 2)) * (lt > q.off ? 1 : 0) * (1 - outP(lt, s.dur));
      q.p.setAttribute('transform', `translate(${q.x},${q.y}) scale(${k}) rotate(${lt * 90})`);
    });
  };

  // BUBBLE: speech/thought bubble. {text, at, tail:'left'|'right', size}
  F.bubble = s => {
    const size = (s.size || 64) * S;
    const b = el('div', { position: 'absolute', left: s.at[0] * W + 'px', top: s.at[1] * H + 'px', maxWidth: W * .7 + 'px', fontFamily: FONT.body, fontWeight: 800, fontSize: size + 'px', color: '#111', background: '#fff', borderRadius: size * .55 + 'px', padding: `${size * .3}px ${size * .5}px`, direction: 'rtl', textAlign: 'center', boxShadow: shadow('rgba(0,0,0,.35)') }, root, s.text);
    el('div', { position: 'absolute', bottom: -size * .38 + 'px', [s.tail === 'right' ? 'right' : 'left']: size * .7 + 'px', width: 0, height: 0, borderLeft: `${size * .3}px solid transparent`, borderRight: `${size * .3}px solid transparent`, borderTop: `${size * .45}px solid #fff` }, b);
    return lt => { const p = prog(lt, 0, .3); b.style.opacity = p > 0 ? 1 - outP(lt, s.dur) : 0; b.style.transform = `translate(-50%,-50%) scale(${E.backBig(p)})`; b.style.transformOrigin = s.tail === 'right' ? '80% 120%' : '20% 120%'; };
  };

  // CTA: pulsing button + tapping finger. {text, at, sub, color}
  F.cta = s => {
    const size = (s.size || 74) * S;
    const wrap = el('div', { position: 'absolute', left: '50%', top: s.at[1] * H + 'px', transform: 'translate(-50%,-50%)', textAlign: 'center', direction: 'rtl' });
    const btn = el('div', { display: 'inline-block', fontFamily: FONT.heavy, fontSize: size + 'px', color: '#111', background: s.color || '#FFD60A', borderRadius: size + 'px', padding: `${size * .2}px ${size * .8}px`, boxShadow: `0 0 0 0 rgba(255,214,10,.7), ${shadow()}`, whiteSpace: 'nowrap' }, wrap, s.text);
    const sub = s.sub ? el('div', { fontFamily: FONT.body, fontWeight: 800, fontSize: size * .55 + 'px', color: '#fff', marginTop: size * .25 + 'px', ...textStroke(5) }, wrap, s.sub) : null;
    const hand = el('div', { position: 'absolute', right: -size * .2 + 'px', bottom: -size * 1.1 + 'px', fontSize: size * 1.3 + 'px', fontFamily: 'Noto Color Emoji' }, wrap, '👆');
    return lt => {
      const p = E.backBig(prog(lt, 0, .35)), beat = lt > .4 ? (lt - .4) % .8 : 0;
      const pulse = 1 + .06 * Math.max(0, Math.sin(beat / .8 * Math.PI)), ring = (beat / .8);
      btn.style.transform = `scale(${pulse})`;
      btn.style.boxShadow = `0 0 0 ${ring * 40 * S}px rgba(255,214,10,${.6 * (1 - ring)}), ${shadow()}`;
      hand.style.transform = `translate(0,${-Math.max(0, Math.sin(beat / .8 * Math.PI)) * 30 * S}px)`; hand.style.opacity = prog(lt, .4, .2);
      if (sub) sub.style.opacity = prog(lt, .3, .3);
      wrap.style.transform = `translate(-50%,-50%) scale(${p})`; wrap.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // LABEL BAR: top headline strip (POV / text hook). {text, at, bg, color}
  F.bar = s => {
    const size = (s.size || 68) * S;
    const b = el('div', { position: 'absolute', left: '50%', top: (s.at ? s.at[1] : .12) * H + 'px', width: W * (s.width || .9) + 'px', boxSizing: 'border-box', fontFamily: FONT.body, fontWeight: 900, fontSize: size + 'px', lineHeight: 1.2, color: s.color || '#111', background: s.bg || '#fff', padding: `${size * .28}px ${size * .4}px`, borderRadius: size * .25 + 'px', direction: 'rtl', textAlign: 'center', boxShadow: shadow('rgba(0,0,0,.3)') }, root, s.text);
    return lt => { const p = E.out(prog(lt, 0, .3)); b.style.clipPath = `inset(0 0 0 ${(1 - p) * 100}%)`; b.style.transform = `translate(-50%,-50%)`; b.style.opacity = 1 - outP(lt, s.dur); };
  };

  // BEFORE/AFTER labels with a sweeping divider. {split:0.5, before, after}
  F.ba = s => {
    const size = 60 * S, x = (s.split || .5) * W;
    const line = el('div', { position: 'absolute', left: x - 4 * S + 'px', top: 0, width: 8 * S + 'px', height: H + 'px', background: '#fff', boxShadow: shadow() });
    const tag = (txt, side, col) => el('div', { position: 'absolute', top: (s.y || .1) * H + 'px', [side]: W * .04 + 'px', fontFamily: FONT.heavy, fontSize: size + 'px', color: '#fff', background: col, padding: `${size * .1}px ${size * .4}px`, borderRadius: size * .3 + 'px' }, root, txt);
    const a = tag(s.before || 'לפני', 'left', '#FF3B30'), b = tag(s.after || 'אחרי', 'right', '#34C759');
    return lt => {
      const p = E.inOut(prog(lt, 0, .45)); line.style.transform = `scaleY(${p})`; line.style.transformOrigin = 'top';
      a.style.opacity = b.style.opacity = prog(lt, .3, .2) * (1 - outP(lt, s.dur));
      line.style.opacity = 1 - outP(lt, s.dur);
    };
  };

  // SWIPE/CHEVRONS pointing down (to the link/CTA). {at}
  F.chev = s => {
    const [cx, cy] = px(...s.at), z = (s.size || 60) * S, g = fullSvg(), cs = [];
    for (let i = 0; i < 3; i++) cs.push(svg('path', { d: `M${cx - z},${cy + i * z * .8} L${cx},${cy + z * .7 + i * z * .8} L${cx + z},${cy + i * z * .8}`, fill: 'none', stroke: s.color || '#FFD60A', 'stroke-width': 14 * S, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g));
    return lt => cs.forEach((c, i) => c.style.opacity = Math.max(0, Math.sin((lt * 2.2 - i * .25) * Math.PI)) * (1 - outP(lt, s.dur)));
  };

  // ZOOM-LENS frame (pair with ffmpeg crop/zoom on the same spot). {at, r}
  F.lens = s => {
    const [cx, cy] = px(...s.at), R = (s.r || .18) * W, g = fullSvg(); defs(g);
    const c = svg('circle', { cx, cy, r: R, fill: 'none', stroke: '#fff', 'stroke-width': 12 * S, filter: 'url(#sh)' }, g);
    const h = svg('line', { x1: cx + R * .72, y1: cy + R * .72, x2: cx + R * 1.35, y2: cy + R * 1.35, stroke: '#fff', 'stroke-width': 30 * S, 'stroke-linecap': 'round' }, g);
    return lt => { const p = E.backBig(prog(lt, 0, .3)); g.style.transformOrigin = `${cx}px ${cy}px`; g.style.transform = `scale(${p})`; g.style.opacity = 1 - outP(lt, s.dur); };
  };

  // CAP: word-exact caption, DR-ad style — whole line pops in, white with thick black outline, *keyword* in yellow.
  // {text:'לילד *גשר*', at:[.5,.70], size, font:'Rubik'|'Heebo', weight, kw:'#FFD000', stroke}
  F.cap = s => {
    const size = (s.size || 76) * S;
    const html = s.text.replace(/\*([^*]+)\*/g, `<span style="color:${s.kw || '#FFD000'}">$1</span>`);
    const b = el('div', { position: 'absolute', left: '50%', top: (s.at ? s.at[1] : .7) * H + 'px', whiteSpace: 'nowrap', direction: 'rtl',
      fontFamily: s.font || 'Rubik', fontWeight: s.weight || 900, fontSize: size + 'px', lineHeight: 1, color: s.color || '#fff',
      WebkitTextStroke: `${(s.stroke ?? 13) * S}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${4 * S}px ${8 * S}px rgba(0,0,0,.45)` }, root, html);
    return lt => {
      const p = prog(lt, 0, s.popDur || .14), e = 1 - Math.pow(1 - p, 3);
      b.style.transform = `translate(-50%,-50%) scale(${(s.pop === false ? 1 : .6 + .4 * e)})`;
      b.style.opacity = s.fade === false ? 1 : (1 - outP(lt, s.dur, .06));
    };
  };

  // PILL: modern Hebrew caption — white rounded box, bold black text, *keyword* in red (trailing , . ! ? take the keyword colour).
  // Place it beside the subject, not on it (vary `at` per phrase, e.g. [.5,.63] / [.3,.5] / [.7,.78]).
  // {text:'כשהקטן שלי *חולה*,', at:[.5,.63], size (60=default at 1080 wide), kw:'#D61833', bg:'#fff', color:'#111', radius}
  F.pill = s => {
    const size = (s.size || 60) * S;
    const html = s.text.replace(/\*([^*]+)\*([,.:;!?]*)/g, `<span style="color:${s.kw || '#D61833'}">$1$2</span>`);
    const b = el('div', { position: 'absolute', left: (s.at ? s.at[0] : .5) * W + 'px', top: (s.at ? s.at[1] : .63) * H + 'px', whiteSpace: 'nowrap', direction: 'rtl',
      fontFamily: s.font || 'Heebo', fontWeight: s.weight || 800, fontSize: size + 'px', lineHeight: 1, color: s.color || '#111', background: s.bg || '#fff',
      padding: `${.29 * size}px ${.45 * size}px`, borderRadius: (s.radius ?? .38) * size + 'px', boxShadow: `0 ${3 * S}px ${14 * S}px rgba(0,0,0,.18)` }, root, html);
    return lt => {
      const p = prog(lt, 0, s.popDur || .12), e = 1 - Math.pow(1 - p, 3);
      b.style.transform = `translate(-50%,-50%) scale(${s.pop === false ? 1 : .82 + .18 * e})`;
      b.style.opacity = s.fade === false ? 1 : (1 - outP(lt, s.dur, .05));
    };
  };

  // FLASH: full-frame color flash (on reveals / beat drops). {color, peak}
  F.flash = s => {
    const f = el('div', { position: 'absolute', inset: 0, background: s.color || '#fff' });
    return lt => { f.style.opacity = (s.peak || .9) * (lt < .06 ? lt / .06 : Math.exp(-(lt - .06) * 9)); };
  };

  // VIGNETTE / DIM: darken the frame to focus attention (behind text). {amount}
  F.dim = s => {
    const f = el('div', { position: 'absolute', inset: 0, background: `radial-gradient(ellipse at ${(s.at ? s.at[0] : .5) * 100}% ${(s.at ? s.at[1] : .5) * 100}%, rgba(0,0,0,0) 25%, rgba(0,0,0,${s.amount || .6}) 80%)` });
    return lt => { f.style.opacity = prog(lt, 0, .25) * (1 - outP(lt, s.dur, .3)); };
  };

  let FID = 0;
  function defs(g) {
    const id = 'sh' + (++FID); g.dataset.sh = `url(#${id})`;
    const d = svg('defs', {}, g), f = svg('filter', { id, x: '-20%', y: '-20%', width: '140%', height: '140%' }, d);
    svg('feDropShadow', { dx: 0, dy: 4 * S, stdDeviation: 6 * S, 'flood-color': '#000', 'flood-opacity': .5 }, f);
    // svg() calls before defs() may have used the placeholder: point them at this svg's own filter
    g.querySelectorAll('[filter="url(#sh)"]').forEach(e => e.setAttribute('filter', g.dataset.sh));
  }

  // ---------- timeline ----------
  const items = [];
  window.__build = spec => {
    for (const it of spec.items) {
      const f = F[it.type]; if (!f) throw new Error('unknown type ' + it.type);
      it.dur = it.dur ?? 1.6;
      const layer = el('div', { position: 'absolute', inset: 0, display: 'none' }, stage);
      const upd = withRoot(layer, () => f(it));
      layer.querySelectorAll('svg').forEach(g => g.dataset.sh && g.querySelectorAll('[filter="url(#sh)"]').forEach(e => e.setAttribute('filter', g.dataset.sh)));
      items.push({ it, layer, upd });
    }
    return Object.keys(F);
  };
  function withRoot(layer, fn) { root = layer; try { return fn(); } finally { root = stage; } }
  window.__seek = t => {
    let any = 0;
    for (const { it, layer, upd } of items) {
      const lt = t - it.t, on = lt >= 0 && lt <= it.dur;
      layer.style.display = on ? 'block' : 'none';
      if (on) { upd(lt); any = 1; }
    }
    return any;
  };
  window.__types = Object.keys(F);
})();
