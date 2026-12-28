// Sanatan Bhakti Live YouTube encoder (adapted from AI Civilization encoder).
// Captures the bundled ?live=1 devotional page in headless Chrome (CDP screencast) and pipes
// frames to ffmpeg -> RTMP YouTube. Stream key comes ONLY from env
// YOUTUBE_STREAM_KEY and is never logged (ffmpeg stderr is redacted).
// Cycle: LIVE_MINS streaming, REST_MINS stopped, repeat. Auto-restart on crash.
// DRY_RUN=1 writes an MP4 file instead of RTMP (no key needed).
'use strict';
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer-core');

const env = process.env;
const CFG = {
  url: env.LIVE_URL || '', // empty = serve bundled local-page (default)
  width: +(env.WIDTH || 1280), height: +(env.HEIGHT || 720), fps: +(env.FPS || 24),
  liveMins: +(env.LIVE_MINS || 60), restMins: +(env.REST_MINS || 15),
  dryRun: env.DRY_RUN === '1', drySeconds: +(env.DRY_SECONDS || 10),
  outputFile: env.OUTPUT_FILE || path.join(__dirname, 'dry-run.mp4'),
  rtmpBase: env.RTMP_URL || 'rtmp://a.rtmp.youtube.com/live2',
  key: env.YOUTUBE_STREAM_KEY || '',
  healthPort: +(env.HEALTH_PORT || env.PORT || 8790),
  videoBitrate: env.VIDEO_BITRATE || '2500k',
  // Voice: multi-language narration rotation over generated ambient music.
  // Default: auto-discover voice/lang-<code>.mp3 in rotation order below;
  // VOICE_FILES overrides. VOICE_GAP_SEC = music-only gap between clips.
  voiceGapSec: +(env.VOICE_GAP_SEC || 90),
  voiceEverySec: +(env.VOICE_EVERY_SEC || 0), // optional fixed slot override
  voiceStartSec: +(env.VOICE_START_SEC || 5),
  voiceDir: env.VOICE_DIR || '',
  voiceFiles: (env.VOICE_FILES || '').split(',').map(s => s.trim()).filter(Boolean),
  voiceOrder: 'hi en bn ta te mr kn es fr ar zh ja ko pt id th tr vi nl de it'.split(' '),
};
const state = { phase: 'starting', startedAt: new Date().toISOString(), frames: 0,
  restarts: 0, cycle: 0, lastError: null, keyConfigured: !!CFG.key, dryRun: CFG.dryRun,
  music: '18 vocal bhakti songs (17 Pixabay + 1 original; see musicCredits)', musicTracks: 18, musicLoopSeconds: 4156, vocalChant: true, musicCredits: ["Mahadev Hindi Bhajan 'Jata Me Ganga' Quality AI Vocals by ribhavagrawal via Pixabay (ID 560981)", "Hanuman Sankat Nashak by bhavbhaktioriginal via Pixabay (ID 467046)", "Telugu Venkateswara Bhajan by poorartistt via Pixabay (ID 585876)", "Bengali Krishna Kirtan by poorartistt via Pixabay (ID 585865)", "Maharashtrian Vitthal Abhang by poorartistt via Pixabay (ID 585851)", "Ganpati Mera Saarthi by poorartistt via Pixabay (ID 565973)", "Parvat Ki Khamoshi by poorartistt via Pixabay (ID 565976)", "Radhe Radhe Ambient Bhajan by poorartistt via Pixabay (ID 585866)", "Sankat Me Hanuman by poorartistt via Pixabay (ID 565965)", "Kanha Ki Bansuri by poorartistt via Pixabay (ID 585862)", "Shri Hari Aao by poorartistt via Pixabay (ID 574583)", "Vedanti Bhakti Bhajan by vedantibhakti via Pixabay (ID 313424)", "Jai Hanuman Sang Hanuman Chalisa Bhajan by ribhavagrawal via Pixabay (ID 584345)", "Veer Hanuman Bhajan by poorartistt via Pixabay (ID 585853)", "Ganpati Bappa Bhajan by poorartistt via Pixabay (ID 585859)", "Khatu Shyam Jay Hindi Bhajan by ribhavagrawal via Pixabay (ID 584346)", "Jagannath Rath Yatra Hindi Bhajan by poorartistt via Pixabay (ID 585874)", "Maa Durga Vandana (original synthesized mantra chant) by Sanatan Bhakti Live (original)"], voiceConfigured: false, voiceFiles: [],
  voiceEverySec: CFG.voiceEverySec, voiceLanguages: [] };
const log = (...a) => console.log(new Date().toISOString(), ...a);
const redact = s => CFG.key ? String(s).split(CFG.key).join('[KEY]') : String(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (env.CHROME_PATH) return env.CHROME_PATH;
  const roots = [path.join(__dirname, 'chrome-headless-shell'), '/usr/bin'];
  for (const root of roots) {
    try {
      const stack = [root];
      while (stack.length) {
        const d = stack.pop();
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) stack.push(p);
          else if (/^(chrome-headless-shell|chrome|chromium)$/.test(e.name)) return p;
        }
      }
    } catch {}
  }
  return null;
}

async function launchPage() {
  const exe = findChrome();
  if (!exe) throw new Error('Chrome not found. Run: npx @puppeteer/browsers install chrome-headless-shell@stable  (or set CHROME_PATH)');
  const proxy = env.HTTPS_PROXY || env.https_proxy || '';
  const proxyArg = proxy ? ['--proxy-server=' + proxy.replace(/\/\/[^@]*@/, '//')] : [];
  const browser = await puppeteer.launch({ executablePath: exe, headless: true,
    args: [...proxyArg, '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader',
      '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
      `--window-size=${CFG.width},${CFG.height}`] });
  const page = await browser.newPage();
  if (proxy) { try { const u = new URL(proxy);
    if (u.username) await page.authenticate({ username: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password) }); } catch {} }
  await page.setViewport({ width: CFG.width, height: CFG.height });
  const url = CFG.url + (CFG.url.includes('?') ? '&' : '?') +
    `liveMins=${CFG.liveMins}&restMins=${CFG.restMins}`;
  log('opening', url.replace(/key=[^&]*/i, 'key=[KEY]'));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(10000); // world + overlay settle (ads/analytics may hang, ignore)
  return { browser, page };
}

function findVoiceFiles() {
  const dirs = [CFG.voiceDir, path.join(__dirname, 'voice'),
    ].filter(Boolean);
  const names = CFG.voiceFiles.length ? CFG.voiceFiles
    : [...CFG.voiceOrder.map(c => `lang-${c}.mp3`),
       'narration-sample-hi.mp3', 'narration-sample-like-hi.mp3'];
  const found = [];
  for (const name of names) {
    const hit = dirs.map(d => path.join(d, name)).find(p => fs.existsSync(p));
    if (hit) found.push(hit);
    else if (CFG.voiceFiles.length) log('voice file missing, skipping:', name);
  }
  // If language clips exist, rotate only those (samples are Hindi fallback).
  const langClips = found.filter(f => /lang-[a-z]{2}\.mp3$/.test(path.basename(f)));
  return langClips.length ? langClips : found;
}

function probeDuration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const d = parseFloat(r.stdout);
  return Number.isFinite(d) && d > 0 ? d : 20;
}

// Build one narration cycle WAV: language clips rotate, each followed by
// VOICE_GAP_SEC of music-only (slot = longest clip + gap; VOICE_EVERY_SEC
// can force a fixed slot).
// (first clip at VOICE_START_SEC), silence elsewhere. ffmpeg loops this file
// forever (-stream_loop -1), so voice returns every few minutes with no
// extra process. Returns null when no voice files exist -> music-only.
let voiceCycleFile = null, voiceCycleBuilt = false;
function buildVoiceCycle() {
  if (voiceCycleBuilt) return voiceCycleFile;
  voiceCycleBuilt = true;
  const files = findVoiceFiles();
  if (!files.length) { log('no voice files found - music only'); return null; }
  const durations = files.map(probeDuration);
  const slot = Math.max(CFG.voiceEverySec || 0,
    Math.max(...durations) + CFG.voiceGapSec);
  const cycleSec = slot * files.length;
  state.voiceEverySec = Math.round(cycleSec);
  const inputs = [], filters = [];
  files.forEach((f, i) => {
    inputs.push('-i', f);
    const delayMs = Math.round((CFG.voiceStartSec + i * slot) * 1000);
    filters.push(`[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,` +
      `adelay=${delayMs}|${delayMs}[v${i}]`);
  });
  const mixIns = files.map((_, i) => `[v${i}]`).join('');
  filters.push(`${mixIns}amix=inputs=${files.length}:duration=longest:dropout_transition=0:normalize=0,` +
    `apad,atrim=0:${cycleSec.toFixed(2)}[voice]`);
  const out = path.join(os.tmpdir(), 'sanatan-voice-cycle.wav');
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...inputs,
    '-filter_complex', filters.join(';'), '-map', '[voice]',
    '-c:a', 'pcm_s16le', '-ar', '22050', '-ac', '1', '-y', out], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(out)) {
    log('voice cycle build failed, music only:', String(r.stderr || '').slice(0, 200));
    return null;
  }
  voiceCycleFile = out;
  state.voiceConfigured = true;
  state.voiceFiles = files.map(f => path.basename(f));
  state.voiceLanguages = state.voiceFiles
    .map(n => (n.match(/lang-([a-z]{2})\.mp3/) || [])[1]).filter(Boolean);
  log('voice ready:', state.voiceFiles.join(', '),
    '- cycle', Math.round(cycleSec), 's, first clip at', CFG.voiceStartSec, 's');
  return out;
}

function startFfmpeg() {
  // Audio: generated ambient pad (original sine chords, copyright-free) with
  // multi-language narration rotation looped over it; music ducks under voice via
  // sidechain compression. Missing voice files -> music-only fallback.
  const voiceFile = buildVoiceCycle();
  const fmt = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';
  // Music: separate track files via concat playlist (music/playlist.txt,
  // each file small enough for GitHub upload) when present; MUSIC_FILE or
  // the single joined playlist file overrides/falls back.
  const playlist = env.MUSIC_PLAYLIST || path.join(__dirname, 'music', 'playlist.txt');
  const musicFile = env.MUSIC_FILE || path.join(__dirname, 'music', 'bhakti-18-songs.ogg');
  const usePlaylist = !env.MUSIC_FILE && fs.existsSync(playlist);
  let graph = '[1:a]volume=0.9,' + fmt;
  const args = ['-hide_banner', '-loglevel', 'warning',
    '-use_wallclock_as_timestamps', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-stream_loop', '-1',
    ...(usePlaylist ? ['-f', 'concat', '-safe', '0', '-i', playlist] : ['-i', musicFile])];
  if (voiceFile) {
    args.push('-stream_loop', '-1', '-i', voiceFile);
    graph += '[music];[2:a]' + fmt + ',volume=1.5,asplit=2[voice][voice_sc];' +
      '[music][voice_sc]sidechaincompress=threshold=0.02:ratio=10:attack=150:release=900[ducked];' +
      '[ducked][voice]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,' +
      'alimiter=limit=0.95[a]';
  } else {
    graph += '[a]';
  }
  args.push('-filter_complex', graph, '-map', '0:v', '-map', '[a]',
    '-r', String(CFG.fps), '-vf', `scale=${CFG.width}:${CFG.height},format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', CFG.videoBitrate,
    '-maxrate', CFG.videoBitrate, '-bufsize', '5000k', '-g', String(CFG.fps * 2),
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100');
  if (CFG.dryRun) args.push('-t', String(CFG.drySeconds), '-movflags', '+faststart', '-y', CFG.outputFile);
  else args.push('-f', 'flv', `${CFG.rtmpBase}/${CFG.key}`);
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  ff.stderr.on('data', d => { const s = redact(d).trim(); if (s) log('[ffmpeg]', s.slice(0, 300));
    if (/Broken pipe|Connection reset|Input\/output error/i.test(s)) {
      state.lastError = 'ffmpeg broken pipe (auto-restart)';
      try { ff.kill('SIGKILL'); } catch {}
    } });
  ff.stdin.on('error', () => {});
  return ff;
}

async function streamOnce(seconds) {
  const { browser, page } = await launchPage();
  const ff = startFfmpeg();
  let ffDone = false;
  ff.on('exit', code => { ffDone = true; if (code) state.lastError = 'ffmpeg exit ' + code; });
  const client = await page.createCDPSession();
  let lastFrameAt = Date.now();
  client.on('Page.screencastFrame', async ev => {
    state.frames++; lastFrameAt = Date.now(); state.lastFrameAt = new Date(lastFrameAt).toISOString();
    try { ff.stdin.write(Buffer.from(ev.data, 'base64')); } catch {}
    try { await client.send('Page.screencastFrameAck', { sessionId: ev.sessionId }); } catch {}
  });
  await client.send('Page.startScreencast',
    { format: 'jpeg', quality: 72, maxWidth: CFG.width, maxHeight: CFG.height, everyNthFrame: 1 });
  state.phase = CFG.dryRun ? 'dry-run' : 'live';
  log(state.phase, 'for', seconds, 'seconds');
  const t0 = Date.now();
  const freezeMs = +(env.FREEZE_RESTART_SEC || 60) * 1000;
  while ((Date.now() - t0) / 1000 < seconds && !ffDone) {
    await sleep(500);
    // Freeze watchdog: frame band = page/Chrome atka. Khud restart,
    // haath se Railway restart na karna pade.
    if (!CFG.dryRun && Date.now() - lastFrameAt > freezeMs) {
      state.lastError = 'freeze watchdog: no frames ' + (freezeMs / 1000) + 's (auto-restart)';
      log(state.lastError);
      try { ff.kill('SIGKILL'); } catch {}
      break;
    }
  }
  try { await client.send('Page.stopScreencast'); } catch {}
  try { ff.stdin.end(); } catch {}
  await Promise.race([new Promise(r => ff.on('exit', r)), sleep(8000).then(() => ff.kill('SIGKILL'))]);
  await browser.close().catch(() => {});
  if (!CFG.dryRun && state.lastError &&
      /ffmpeg exit|broken pipe|freeze watchdog/i.test(state.lastError)) {
    throw new Error(state.lastError);
  }
}

function serveLocalPage() { // optional: stream bundled copy, no external page fetch
  const root = path.join(__dirname, 'local-page');
  http.createServer((req, res) => {
    const f = path.join(root, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); }
      else { res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d); } });
  }).listen(8791);
  CFG.url = 'http://127.0.0.1:8791/?live=1';
  log('serving bundled sanatan local-page on :8791');
}

async function main() {
  if (env.SERVE_LOCAL !== '0' && !CFG.url) serveLocalPage();
  http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: state.phase === 'live' || state.phase === 'dry-run' || state.phase === 'rest',
        ...state, uptimeSec: Math.round(process.uptime()) }));
    } else { res.writeHead(404); res.end(); }
  }).listen(CFG.healthPort, () => log('health on :' + CFG.healthPort + '/health'));

  if (!CFG.dryRun && !CFG.key) {
    console.error('YOUTUBE_STREAM_KEY env is not set. Refusing to stream. Use DRY_RUN=1 to test.');
    process.exit(2);
  }
  if (CFG.dryRun) { await streamOnce(CFG.drySeconds + 4); state.phase = 'done'; log('dry-run file:', CFG.outputFile); process.exit(0); }

  let backoff = 5000;
  for (;;) { // 1h live / 15m rest loop, restart on crash
    try {
      state.cycle++;
      await streamOnce(CFG.liveMins * 60);
      backoff = 5000;
      state.phase = 'rest';
      log('rest', CFG.restMins, 'minutes');
      await sleep(CFG.restMins * 60 * 1000);
    } catch (e) {
      state.restarts++; state.lastError = redact(e.message || e); state.phase = 'restarting';
      log('error:', state.lastError, '- retry in', backoff / 1000, 's');
      await sleep(backoff); backoff = Math.min(backoff * 2, 120000);
    }
  }
}
main().catch(e => { console.error(redact(e.stack || e)); process.exit(1); });
