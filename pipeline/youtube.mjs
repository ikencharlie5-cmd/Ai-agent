// YouTube posting + stats through Composio (see composio.mjs).
//   node pipeline/youtube.mjs post-text videos/<slug> → post.txt (title/description/tags) for posting by hand
//   node pipeline/youtube.mjs upload videos/<slug>   → posts final.mp4 publicly, saves id/url in meta.json
//   node pipeline/youtube.mjs stats                  → refreshes stats for every posted video
//   node pipeline/youtube.mjs banner <image.png>     → sets the channel banner
//   node pipeline/youtube.mjs channel                → prints the connected channel
// Big files can't go straight through MCP, so the video is sent in ~1.4MB pieces into
// Composio's sandbox, uploaded to their file store there, then handed to YOUTUBE_UPLOAD_VIDEO.
import { thumbnail } from './thumbnail.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tool } from './composio.mjs';

const CHUNK = 1_400_000;
const cfg = JSON.parse(fs.readFileSync('config/channel.json', 'utf8'));

async function py(code, step = 'RUNNING') {
  const r = await tool('COMPOSIO_REMOTE_WORKBENCH', { code_to_execute: code, thought: step, current_step: step });
  const d = r.data || {};
  if (d.error) throw new Error(`workbench: ${String(d.error).slice(0, 800)}\n${String(d.stdout || '').slice(-800)}`);
  return String(d.stdout || '');
}
// App tools run through Composio's executor; returns that tool's own result.
async function app(slug, args) {
  const r = await tool('COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: slug, arguments: args }],
    sync_response_to_workbench: false, thought: slug, current_step: slug });
  const res = (r.data?.results || [])[0] || {};
  if (process.env.YT_DEBUG) console.log(JSON.stringify(r, null, 1).slice(0, 3000));
  const out = res.response || res;
  if (out.successful === false || res.error) throw new Error(`${slug}: ${JSON.stringify(res.error || out.error || out).slice(0, 800)}`);
  return out;
}
const lastJson = (out) => JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('@@')).pop().slice(2));

// Sends a local file into the sandbox, returns a Composio s3key for it.
async function sendFile(file, name) {
  const buf = fs.readFileSync(file);
  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  const dest = `/home/user/up/${name}`;
  await py(`import os\nos.makedirs('/home/user/up', exist_ok=True)\nopen('${dest}','wb').close()\nprint('ok')`, 'PREPARE');
  const n = Math.ceil(buf.length / CHUNK);
  for (let i = 0; i < n; i++) {
    const b64 = buf.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64');
    for (let tries = 0; ; tries++) {
      try {
        // write at a fixed offset so a retried piece can't be appended twice
        await py(`import base64\nf=open('${dest}','r+b')\nf.seek(${i * CHUNK})\nf.write(base64.b64decode('${b64}'))\nf.close()\nprint('ok')`, 'UPLOAD_CHUNK');
        break;
      } catch (e) { if (tries >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * (tries + 1))); }
    }
    process.stdout.write(`\r  sent ${i + 1}/${n}`);
  }
  process.stdout.write('\n');
  const out = await py(`import hashlib, os, json
p='${dest}'
h=hashlib.md5(open(p,'rb').read()).hexdigest()
if h!='${md5}': raise SystemExit('checksum mismatch %s size %d' % (h, os.path.getsize(p)))
r,err=upload_local_file(p)
print('@@'+json.dumps({'s3key': r.get('s3key') if r else None, 'err': str(err)}))`, 'STORE_FILE');
  const j = lastJson(out);
  if (!j.s3key) throw new Error(`upload_local_file failed: ${j.err}`);
  return j.s3key;
}

function uploadCopy(dir) {
  const src = path.join(dir, 'final.mp4');
  if (!fs.existsSync(src)) throw new Error(`${src} missing — render first`);
  if (fs.statSync(src).size < 40e6) return src;
  const out = path.join(dir, 'upload.mp4'); // git-ignored by *.mp4
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
    console.log('  compressing a copy for upload…');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-preset', 'medium', '-crf', '27',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
  }
  return out;
}

// Manual posting: writes videos/<slug>/post.txt with the title, description and tags to paste into YouTube Studio.
async function postText(dir) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  let title = story.title.trim();
  if (title.length > 70) title = title.slice(0, 69).replace(/\s+\S*$/, '') + '…';
  const desc = [story.description || story.hook, story.moral, '', cfg.youtube.description_footer].filter((x) => x !== undefined).join('\n');
  const tags = [...new Set([...cfg.youtube.default_tags, ...(story.tags || [])])];
  const thumbText = await thumbnail(dir);
  const txt = `THUMBNAIL\nthumbnail.jpg (text: ${thumbText})\n\nTITLE\n${title}\n\nDESCRIPTION\n${desc}\n\nTAGS\n${tags.join(', ')}\n\nAUDIENCE\nNo, it's not made for kids (general audience)\n`;
  fs.writeFileSync(path.join(dir, 'post.txt'), txt);
  console.log(txt);
}

async function upload(dir) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const metaPath = path.join(dir, 'meta.json');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  if (meta.youtube_id) { console.log(`already posted: ${meta.url}`); return; }
  let title = story.title.trim();
  if (title.length > 70) title = title.slice(0, 69).replace(/\s+\S*$/, '') + '…';
  const desc = [story.description || story.hook, story.moral, '', cfg.youtube.description_footer].filter((x) => x !== undefined).join('\n');
  const tags = [...new Set([...cfg.youtube.default_tags, ...(story.tags || [])])];
  const file = uploadCopy(dir);
  console.log(`uploading ${story.slug} (${(fs.statSync(file).size / 1e6).toFixed(1)}MB)`);
  const s3key = await sendFile(file, `${story.slug}.mp4`);
  // YOUTUBE_UPLOAD_VIDEO handed YouTube a broken file ("Processing abandoned" on 002/003), so use the multipart tool
  const args = { title, description: desc, tags, categoryId: '24', privacyStatus: 'public',
    videoFile: { name: `${story.slug}.mp4`, mimetype: 'video/mp4', s3key } };
  const r = await app('YOUTUBE_MULTIPART_UPLOAD_VIDEO', args);
  const d = r.data || r;
  const id = d.id || d.response_data?.id || d.video?.id || d.videoId;
  if (!id) throw new Error(`no video id in response: ${JSON.stringify(r).slice(0, 800)}`);
  Object.assign(meta, { status: 'posted', youtube_id: id, url: `https://youtube.com/shorts/${id}`,
    posted_at: new Date().toISOString(), title_posted: title });
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
  // don't call it posted until YouTube has actually processed it
  const st = await waitProcessed(id);
  meta.upload_status = st;
  if (st !== 'processed') { meta.status = 'upload_failed'; fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
    throw new Error(`YouTube could not process ${id} (status ${st})`); }
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
  console.log(`posted + processed: ${meta.url}`);
}

async function waitProcessed(id) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 15000));
    const r = await app('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: [id], parts: ['status', 'processingDetails'] });
    const it = (r.data?.items || [])[0];
    const st = it?.status?.uploadStatus, ps = it?.processingDetails?.processingStatus;
    process.stdout.write(`\r  YouTube: ${st} / ${ps || '-'}   `);
    if (st === 'processed' || ps === 'succeeded') { process.stdout.write('\n'); return 'processed'; }
    if (['failed', 'rejected', 'deleted'].includes(st) || ps === 'failed' || ps === 'terminated') { process.stdout.write('\n'); return `${st}/${ps}`; }
  }
  return 'timeout';
}

// Videos Charlie uploads by hand: find them on the channel by title and save their ids in meta.json.
async function linkManual(dirs) {
  const todo = dirs.map((d) => [d, JSON.parse(fs.readFileSync(path.join(d, 'meta.json'), 'utf8'))]).filter(([, m]) => !m.youtube_id);
  if (!todo.length) return;
  const r = await app('YOUTUBE_LIST_CHANNEL_VIDEOS', { mine: true, part: 'snippet', maxResults: 50 });
  const items = r.data?.items || [];
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  for (const [d, m] of todo) {
    const t = norm(JSON.parse(fs.readFileSync(path.join(d, 'story.json'), 'utf8')).title);
    const hit = items.find((it) => norm(it.snippet?.title) === t);
    const id = hit?.snippet?.resourceId?.videoId || hit?.contentDetails?.videoId;
    if (!id) continue;
    Object.assign(m, { status: 'posted', youtube_id: id, url: `https://youtube.com/shorts/${id}`, posted_at: hit.snippet.publishedAt, title_posted: hit.snippet.title });
    fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify(m, null, 1));
    console.log(`linked ${path.basename(d)} → ${m.url}`);
  }
}

async function stats() {
  const dirs = fs.readdirSync('videos').map((s) => path.join('videos', s)).filter((d) => fs.existsSync(path.join(d, 'meta.json')));
  await linkManual(dirs);
  const posted = dirs.map((d) => [d, JSON.parse(fs.readFileSync(path.join(d, 'meta.json'), 'utf8'))]).filter(([, m]) => m.youtube_id);
  if (!posted.length) { console.log('no posted videos'); return; }
  const r = await app('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: posted.map(([, m]) => m.youtube_id), parts: ['statistics', 'status', 'contentDetails'] });
  const items = (r.data?.items || r.data?.response_data?.items || []);
  for (const [d, m] of posted) {
    const it = items.find((x) => x.id === m.youtube_id);
    if (!it) { console.log(`${d}: not found (deleted?)`); continue; }
    const s = it.statistics || {};
    m.stats = { ...m.stats, views: +(s.viewCount || 0), likes: +(s.likeCount || 0), comments: +(s.commentCount || 0), checked_at: new Date().toISOString() };
    m.privacy_posted = it.status?.privacyStatus || m.privacy_posted;
    fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify(m, null, 1));
    console.log(`${path.basename(d)}: ${m.stats.views} views, ${m.stats.likes} likes, ${m.stats.comments} comments (${m.privacy_posted})`);
  }
}

async function channel() {
  const r = await app('YOUTUBE_LIST_CHANNELS', { part: 'snippet,statistics,brandingSettings', mine: true });
  const it = (r.data?.items || r.data?.response_data?.items || [])[0];
  console.log(JSON.stringify(it ? { id: it.id, title: it.snippet?.title, stats: it.statistics, branding: it.brandingSettings } : r, null, 1).slice(0, 3000));
  return it;
}

async function banner(file) {
  const s3key = await sendFile(file, path.basename(file));
  const r = await app('YOUTUBE_UPLOAD_CHANNEL_BANNER', { bannerFile: { name: path.basename(file), mimetype: file.endsWith('.png') ? 'image/png' : 'image/jpeg', s3key } });
  const d = r.data || {};
  const url = d.url || d.response_data?.url;
  if (!url) throw new Error(`no banner url: ${JSON.stringify(r).slice(0, 600)}`);
  const ch = await channel();
  const bs = ch.brandingSettings || {};
  await app('YOUTUBE_UPDATE_CHANNEL', { id: ch.id, part: 'brandingSettings',
    brandingSettings: { ...bs, channel: { ...(bs.channel || {}), title: bs.channel?.title || ch.snippet?.title }, image: { bannerExternalUrl: url } } });
  console.log('banner set');
}


// Top videos of another channel (public data) for research: views, length, title.
async function research(handle) {
  const items = (r) => r.data?.items || r.data?.response_data?.items || [];
  const c = await app('YOUTUBE_GET_CHANNEL_ID_BY_HANDLE', { channel_handle: handle });
  const cid = c.data?.channel_id || c.data?.id || items(c)[0]?.id;
  if (!cid) throw new Error(`no channel id: ${JSON.stringify(c).slice(0, 400)}`);
  const ids = []; let page;
  for (let i = 0; i < 4; i++) {
    const r = await app('YOUTUBE_LIST_CHANNEL_VIDEOS', { channelId: cid, part: 'snippet', maxResults: 50, ...(page ? { pageToken: page } : {}) });
    for (const it of items(r)) { const id = it.id?.videoId || it.snippet?.resourceId?.videoId || (typeof it.id === 'string' ? it.id : null); if (id) ids.push(id); }
    page = r.data?.nextPageToken || r.data?.response_data?.nextPageToken; if (!page) break;
  }
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await app('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: ids.slice(i, i + 50), parts: ['snippet', 'statistics', 'contentDetails'] });
    for (const v of items(r)) {
      const d = v.contentDetails?.duration || ''; const m = d.match(/(?:(\d+)M)?(?:(\d+)S)?$/) || [];
      out.push({ id: v.id, title: v.snippet?.title, published: v.snippet?.publishedAt?.slice(0, 10), secs: (+m[1] || 0) * 60 + (+m[2] || 0),
        views: +v.statistics?.viewCount || 0, likes: +v.statistics?.likeCount || 0, comments: +v.statistics?.commentCount || 0 });
    }
  }
  out.sort((a, b) => b.views - a.views);
  console.log(JSON.stringify({ channel: cid, count: out.length, videos: out }, null, 1));
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'upload') await upload(arg);
  else if (cmd === 'post-text') await postText(arg);
  else if (cmd === 'stats') await stats();
  else if (cmd === 'channel') await channel();
  else if (cmd === 'banner') await banner(arg);
  else if (cmd === 'research') await research(arg);
  else console.log('usage: node pipeline/youtube.mjs upload videos/<slug> | stats | channel | banner <img>');
} catch (e) {
  if (/quota/i.test(e.message)) { console.error('YouTube API quota is used up for today — try again tomorrow (nothing was changed).'); process.exit(2); }
  console.error(e.message); process.exit(1);
}
