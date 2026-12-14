// Dev tool: [CAST='[{look},...]'] node pipeline/charsheet.mjs out.png ["action:turn,..."] [cellWidth] → a sheet of every cartoon hairstyle × pose, to check the 2D character art fast.
import puppeteer from 'puppeteer';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = '/home/user/Ai-agent';
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.error(e.message)); p.on('console', (m) => console.log(m.text()));
await p.evaluateOnNewDocument((c, w, ph, cast) => { if (c) window.COLS = c; window.CWD = w; window.PHASE = ph; if (cast) window.CAST = cast; }, process.argv[3] || '', +(process.argv[4] || 200), !!process.env.PHASE, process.env.CAST ? JSON.parse(process.env.CAST) : null);
await p.goto(`http://localhost:${srv.address().port}/pipeline/scene/charsheet.html`); await p.waitForFunction('window.done');
const url = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'));
fs.writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64')); await b.close(); srv.close();
