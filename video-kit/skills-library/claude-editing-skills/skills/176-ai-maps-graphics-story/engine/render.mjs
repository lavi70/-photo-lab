// render.mjs <reel folder> <work folder> <mode> [args]: draws the reel in headless Chrome.
//   video [scale] [from] [to]  -> <work>/picture.mp4 (silent) and <work>/cues.json (sound cues for mix.py)
//   still t1,t2,...  [scale]   -> <work>/still_<t>.jpg
//   names                      -> prints every country name in the map data
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = path.dirname(fileURLToPath(import.meta.url));
const [reel, work, mode = 'video', a1, a2, a3] = process.argv.slice(2);
if (!reel || !work) { console.log('usage: node render.mjs <reel folder> <work folder> video|still|names [args]'); process.exit(1); }
const roots = { '/lib/': path.join(here, 'lib'), '/data/': path.join(here, 'data'), '/reel/': path.resolve(reel), '/work/': path.resolve(work) };
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const r = Object.keys(roots).find((k) => u.startsWith(k));
  const f = r && path.join(roots[r], u.slice(r.length)); if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--disable-web-security', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('page:', m.text()); });
  await page.goto(`http://127.0.0.1:${port}/lib/page.html`);
  await page.waitForFunction(() => window.ready || window.error, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.error); if (err) throw new Error(err);
  const dur = await page.evaluate(() => window.duration);
  const grab = async (t, q = .93) => Buffer.from((await page.evaluate(([t, q]) => { window.draw(t); return document.getElementById('c').toDataURL('image/jpeg', q); }, [t, q])).split(',')[1], 'base64');
  if (mode === 'names') console.log((await page.evaluate(() => window.names)) ?? 'names: open map.js');
  else if (mode === 'still') { const sc = +(a2 ?? 1); for (const t of a1.split(',').map(Number)) { let b = await grab(t); fs.writeFileSync(path.join(work, `still_${t}.jpg`), b); } console.log('stills', a1); }
  else {
    const scale = +(a1 ?? 1), from = +(a2 ?? 0), to = +(a3 ?? dur), fps = 30, n = Math.round((to - from) * fps), out = path.join(work, from === 0 && a3 === undefined ? 'picture.mp4' : `part_${from}_${to}.mp4`);
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${Math.round(1080 * scale / 2) * 2}:-2,format=yuv420p`, '-c:v', 'libx264', '-crf', scale < 1 ? '26' : '20', '-preset', scale < 1 ? 'veryfast' : 'medium', '-maxrate', '14M', '-bufsize', '28M', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < n; i++) { const b = await grab(from + i / fps, scale < 1 ? .8 : .93); if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r)); if (i % 150 === 0) console.log(`frame ${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
    fs.writeFileSync(path.join(work, 'cues.json'), JSON.stringify({ duration: dur, cues: await page.evaluate(() => window.cues) }, null, 1));
    console.log('wrote', out, `${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
} finally { await browser.close(); server.close(); }
