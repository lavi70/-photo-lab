#!/usr/bin/env node
// video-kit/anim/anim.mjs — render message animations (arrows, rings, checks, counters, prices, kinetic text…)
// as a transparent overlay and composite them onto a video. MIT.
//
//   node anim.mjs types                              list element types
//   node anim.mjs render spec.json out.mov           transparent overlay (qtrle/argb .mov, or .webm vp9 alpha)
//   node anim.mjs compose base.mp4 spec.json out.mp4 overlay + camera fx (punch/shake) onto a video, keeps audio
//   node anim.mjs still spec.json t out.png           one frame (quick look)
//   options: --scale 0.5 (fast preview)  --w 1080 --h 1920 --fps 30 --dur N
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// playwright: local install, or the global one (NODE_PATH) — ESM imports ignore NODE_PATH, so resolve via require
const { chromium } = createRequire(import.meta.url)('playwright');
const argv = process.argv.slice(2);
const opt = {}; const pos = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]); }

function probe(f) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', f]).toString());
  const v = j.streams.find(s => s.codec_type === 'video'); const [a, b] = v.r_frame_rate.split('/').map(Number);
  return { w: v.width, h: v.height, fps: Math.round(a / b * 100) / 100, dur: +j.format.duration, audio: j.streams.some(s => s.codec_type === 'audio') };
}

function pageHtml() {
  const font = (n, f) => `@font-face{font-family:'${n}';src:url('file://${path.join(HERE, 'fonts', f)}');font-weight:100 900;}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${font('Heebo', 'Heebo.ttf')}${font('Rubik', 'Rubik.ttf')}${font('SecularOne', 'SecularOne.ttf')}
html,body{margin:0;background:transparent;overflow:hidden}#stage{position:absolute;inset:0;overflow:hidden}
</style></head><body><div id="stage"></div>
<div style="position:absolute;opacity:0;font-family:Heebo;font-weight:900">א<span style="font-family:SecularOne">א</span><span style="font-family:Rubik">א</span>😀</div>
<script>${fs.readFileSync(path.join(HERE, 'runtime.js'), 'utf8')}</script></body></html>`;
}

async function openPage(w, h) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const tmp = path.join(HERE, '.page.html'); fs.writeFileSync(tmp, pageHtml());
  await page.goto('file://' + tmp); await page.evaluate(() => document.fonts.ready); fs.unlinkSync(tmp);
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  return { browser, page };
}

async function renderOverlay(spec, out, { w, h, fps, dur }) {
  const sc = +(opt.scale || 1); w = Math.round(w * sc / 2) * 2; h = Math.round(h * sc / 2) * 2;
  const { browser, page } = await openPage(w, h);
  await page.evaluate(s => window.__build(s), spec);
  const n = Math.round(dur * fps);
  const webm = out.endsWith('.webm');
  const enc = webm ? ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-deadline', 'realtime', '-cpu-used', '8']
    : ['-c:v', 'qtrle', '-pix_fmt', 'argb'];
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', ...enc, out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => c ? rej(new Error('ffmpeg ' + c)) : res()));
  await page.evaluate(() => window.__seek(-99));
  const blank = await page.screenshot({ omitBackground: true, type: 'png' });
  const t0 = Date.now(); let drawn = 0;
  for (let i = 0; i < n; i++) {
    const any = await page.evaluate(t => window.__seek(t), i / fps);
    const buf = any ? (drawn++, await page.screenshot({ omitBackground: true, type: 'png' })) : blank;
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await done; await browser.close();
  console.error(`overlay ${out}: ${n} frames (${drawn} drawn) ${w}x${h}@${fps} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// camera fx as a zoompan expression: punch = quick zoom-in then settle, shake = decaying jitter
function cameraFilter(fx, { w, h, fps }) {
  if (!fx || !fx.length) return null;
  const z = [], sx = [], sy = [];
  for (const f of fx) {
    const t = f.t, d = f.dur ?? (f.type === 'shake' ? .35 : .5), a = f.amount ?? (f.type === 'shake' ? 18 : .12);
    const win = `between(it,${t},${t + d})`;
    if (f.type === 'punch') z.push(`${win}*${a}*(1-(it-${t})/${d})*(1-(it-${t})/${d})`);
    if (f.type === 'push') z.push(`${win}*${a}*((it-${t})/${d})+gt(it,${t + d})*lt(it,${t + d + (f.hold ?? 0)})*${a}`);
    if (f.type === 'shake') { sx.push(`${win}*${a}*sin((it-${t})*67)*(1-(it-${t})/${d})`); sy.push(`${win}*${a}*cos((it-${t})*53)*(1-(it-${t})/${d})`); }
  }
  const ZE = `1.04+${z.join('+') || 0}`; // 1.04 base so shake never shows edges
  // upscale x2 first so zoompan's integer crop offsets stay smooth; shake px are doubled to match
  const X = `iw/2-(iw/zoom/2)+2*(${sx.join('+') || 0})`, Y = `ih/2-(ih/zoom/2)+2*(${sy.join('+') || 0})`;
  return `scale=${w * 2}:${h * 2}:flags=bicubic,zoompan=z='${ZE}':x='${X}':y='${Y}':d=1:s=${w}x${h}:fps=${fps}`;
}

const readSpec = f => JSON.parse(fs.readFileSync(f, 'utf8'));

const cmd = pos[0];
if (cmd === 'types') {
  const { browser, page } = await openPage(200, 200); console.log((await page.evaluate(() => window.__types)).join(' ')); await browser.close();
} else if (cmd === 'render') {
  const spec = readSpec(pos[1]);
  const dur = +(opt.dur || spec.dur || Math.max(...spec.items.map(i => i.t + (i.dur ?? 1.6))));
  await renderOverlay(spec, pos[2], { w: +(opt.w || spec.w || 1080), h: +(opt.h || spec.h || 1920), fps: +(opt.fps || spec.fps || 30), dur });
} else if (cmd === 'still') {
  const spec = readSpec(pos[1]); const w = +(opt.w || spec.w || 1080), h = +(opt.h || spec.h || 1920);
  const { browser, page } = await openPage(w, h);
  await page.evaluate(s => window.__build(s), spec); await page.evaluate(t => window.__seek(t), +pos[2]);
  await page.screenshot({ path: pos[3], omitBackground: true }); await browser.close();
} else if (cmd === 'compose') {
  const [, base, specF, out] = pos; const spec = readSpec(specF); const P = probe(base);
  const fps = +(opt.fps || P.fps), w = P.w, h = P.h, dur = P.dur;
  const ov = out.replace(/\.\w+$/, '') + '.overlay.mov';
  await renderOverlay(spec, ov, { w, h, fps, dur });
  const cam = cameraFilter(spec.fx, { w, h, fps });
  const vf = `[0:v]${cam ? cam + ',' : ''}format=yuv420p,setsar=1[b];[1:v]scale=${w}:${h},format=argb[o];[b][o]overlay=0:0:format=auto:shortest=0,format=yuv420p[v]`;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', base, '-i', ov, '-filter_complex', vf, '-map', '[v]', ...(P.audio ? ['-map', '0:a', '-c:a', 'aac', '-b:a', '192k'] : []),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-r', String(fps), '-t', String(dur), '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (!opt.keep) fs.unlinkSync(ov);
  console.error('wrote', out);
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 10).join('\n'));
}
