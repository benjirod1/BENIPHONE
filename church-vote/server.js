'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const qrcode = require('./vendor/qrcode.js');

const show = JSON.parse(fs.readFileSync(process.env.SONGS_FILE || path.join(__dirname, 'songs.json'), 'utf8'));
const STATE_FILE = process.env.STATE_FILE || path.join(__dirname, 'state.json');
const PORT = Number(process.env.PORT ?? 3000);
const PIN = process.env.OPERATOR_PIN || String(crypto.randomInt(100000, 1000000));

// phase: lobby -> open <-> locked (once per round) -> closing -> thanks
const fresh = () => ({ phase: 'lobby', round: 0, endsAt: null, winners: [], votes: show.rounds.map(() => ({})) });
let state = fresh();
try {
  const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (saved.votes.length === show.rounds.length) state = saved;
} catch { /* first run */ }

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.writeFile(STATE_FILE, JSON.stringify(state), (e) => { if (e) console.error('Could not save state:', e.message); });
  }, 200);
}

function tally(r = state.round) {
  const counts = show.rounds[r].songs.map(() => 0);
  for (const c of Object.values(state.votes[r])) if (c in counts) counts[c]++;
  return counts;
}

// Ties go to the era's default song if it is among the leaders, otherwise the first listed.
function leader() {
  const counts = tally();
  const max = Math.max(...counts);
  const fallback = show.rounds[state.round].default || 0;
  return counts[fallback] === max ? fallback : counts.indexOf(max);
}

function nowPlaying() {
  if (state.phase === 'closing') return show.closer;
  if (state.phase === 'thanks') return null;
  if (state.round === 0) return show.opener || null; // no opener: the first vote picks song one
  const r = show.rounds[state.round - 1];
  return { era: r.era, title: r.songs[state.winners[state.round - 1]], key: r.key };
}

const clients = new Set();
const links = new Set(); // ids of Playback link pages that gave the PIN and are live
function view() {
  const r = show.rounds[state.round];
  const counts = tally();
  return {
    title: show.title, subtitle: show.subtitle, thanks: show.thanks, closer: show.closer,
    phase: state.phase, round: state.round, rounds: show.rounds.length, era: r.era, key: r.key,
    songs: r.songs.map((title, i) => ({ title, votes: counts[i] })),
    total: counts.reduce((a, b) => a + b, 0),
    winner: state.phase === 'locked' ? state.winners[state.round] : null,
    leader: leader(),
    now: nowPlaying(),
    lyric,
    remainingMs: state.endsAt ? Math.max(0, state.endsAt - Date.now()) : null,
    linked: [...clients].some((c) => links.has(c.link)),
    phones: new Set([...clients].filter((c) => c.voter).map((c) => c.voter)).size,
  };
}

// The line being sung, sent by stage.js. It repeats itself, so silence means that computer is gone and the words come down.
const LYRIC_MS = Number(process.env.LYRIC_MS || 25000);
let lyric = null, lyricTimer = null;
function setLyric(l) {
  const s = (v) => String(v ?? '').slice(0, 200);
  const next = l && typeof l === 'object' ? { id: s(l.id), title: s(l.title), now: s(l.now), next: s(l.next), end: !!l.end } : null;
  clearTimeout(lyricTimer);
  if (next) lyricTimer = setTimeout(() => setLyric(null), LYRIC_MS);
  if (JSON.stringify(next) === JSON.stringify(lyric)) return;
  lyric = next;
  const v = view(); // straight out: lyrics can't wait for the vote batching
  for (const c of clients) push(c, v);
}

let queued = null;
function broadcast() {
  if (queued) return;
  queued = setTimeout(() => {
    queued = null;
    const v = view();
    for (const c of clients) push(c, v);
  }, 150);
}
function push(c, v) {
  const mine = c.voter ? state.votes[state.round][c.voter] ?? null : null;
  c.res.write(`data: ${JSON.stringify({ ...v, mine })}\n\n`);
}

let lockTimer = null;
function schedule() {
  clearTimeout(lockTimer);
  if (state.phase === 'open' && state.endsAt) lockTimer = setTimeout(() => { lock(); changed(); }, Math.max(0, state.endsAt - Date.now()));
}
function lock(choice = leader()) {
  state.phase = 'locked';
  state.endsAt = null;
  state.winners[state.round] = choice;
}
function changed() { schedule(); save(); broadcast(); }

const actions = {
  open() {
    if (state.phase === 'locked' && state.round < show.rounds.length - 1) state.round++;
    else if (state.phase !== 'lobby') return false;
    state.phase = 'open';
    state.endsAt = null;
  },
  countdown({ seconds }) {
    if (state.phase !== 'open' || !(seconds > 0 && seconds <= 600)) return false;
    state.endsAt = Date.now() + seconds * 1000;
  },
  lock() { if (state.phase !== 'open') return false; lock(); },
  pick({ choice }) {
    if (!['open', 'locked'].includes(state.phase) || !Number.isInteger(choice) || !show.rounds[state.round].songs[choice]) return false;
    lock(choice);
  },
  reopen() {
    if (state.phase !== 'locked') return false;
    state.phase = 'open';
    state.winners.length = state.round;
  },
  closing() {
    if (state.phase !== 'locked' || state.round !== show.rounds.length - 1) return false;
    state.phase = 'closing';
  },
  thanks() { if (state.phase !== 'closing') return false; state.phase = 'thanks'; },
  reset() { state = fresh(); },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function pinOk(given) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(given), h(PIN));
}
function voterOf(req) {
  return /(?:^|;\s*)voter=([a-f0-9]{32})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || null;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (d) => { s += d; if (s.length > 2000) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { const b = JSON.parse(s || '{}'); resolve(b && typeof b === 'object' ? b : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function reply(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) return a.address;
  return null;
}
// The address phones should open. A QR code for "localhost" would be useless, so swap in the LAN address.
function publicUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  let host = req.headers.host || `localhost:${PORT}`;
  if (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) && lanAddress()) host = host.replace(/^[^:]+/, lanAddress());
  return `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`;
}

const files = {
  '/': ['vote.html', 'text/html; charset=utf-8'],
  '/screen': ['screen.html', 'text/html; charset=utf-8'],
  '/operator': ['operator.html', 'text/html; charset=utf-8'],
  '/link': ['link.html', 'text/html; charset=utf-8'],
  '/shared.css': ['shared.css', 'text/css; charset=utf-8'],
  '/live.js': ['live.js', 'text/javascript; charset=utf-8'],
  '/font.woff2': ['font.woff2', 'font/woff2'],
  '/gothic.woff2': ['gothic.woff2', 'font/woff2'],
  '/book.woff2': ['book.woff2', 'font/woff2'],
  '/book-italic.woff2': ['book-italic.woff2', 'font/woff2'],
  '/paper.jpg': ['paper.jpg', 'image/jpeg'],
  '/creases.png': ['creases.png', 'image/png'],
  '/wear.png': ['wear.png', 'image/png'],
};

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (req.method === 'GET' && files[p]) {
    const [file, type] = files[p];
    const headers = { 'Content-Type': type, 'Cache-Control': /\.(woff2|jpg|png)$/.test(p) ? 'max-age=86400' : 'no-cache' };
    if (p === '/' && !voterOf(req)) headers['Set-Cookie'] = `voter=${crypto.randomBytes(16).toString('hex')}; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax`;
    res.writeHead(200, headers);
    return fs.createReadStream(path.join(__dirname, 'public', file)).pipe(res);
  }
  if (req.method === 'GET' && p === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    const c = { res, voter: url.searchParams.has('phone') ? voterOf(req) : null, link: url.searchParams.get('link') };
    clients.add(c);
    req.on('close', () => { clients.delete(c); broadcast(); });
    push(c, view());
    return broadcast();
  }
  if (req.method === 'GET' && p === '/qr.svg') {
    const qr = qrcode(0, 'M');
    qr.addData(publicUrl(req));
    qr.make();
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    return res.end(qr.createSvgTag({ scalable: true, margin: 4 }));
  }
  if (req.method === 'GET' && p === '/songs') return reply(res, 200, show);
  if (req.method === 'GET' && p === '/address') return reply(res, 200, { url: publicUrl(req) });

  if (req.method === 'POST' && p === '/vote') {
    const voter = voterOf(req);
    if (!voter) return reply(res, 400, { error: 'Cookies are off. Turn them on to vote.' });
    const { round, choice } = await readBody(req);
    if (state.phase !== 'open' || round !== state.round) return reply(res, 409, { error: 'That vote just closed.' });
    if (!Number.isInteger(choice) || !show.rounds[round].songs[choice]) return reply(res, 400, { error: 'Unknown song.' });
    state.votes[round][voter] = choice;
    save(); broadcast();
    return reply(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/control') {
    if (!pinOk(req.headers['x-pin'] || '')) { await sleep(700); return reply(res, 401, { error: 'Wrong PIN.' }); }
    const body = await readBody(req);
    if (body.action === 'check') return reply(res, 200, { ok: true });
    if (body.action === 'link') {
      if (body.live) links.add(String(body.id)); else links.delete(String(body.id));
      broadcast();
      return reply(res, 200, { ok: true });
    }
    if (body.action === 'lyric') { setLyric(body.lyric); return reply(res, 200, { ok: true }); }
    if (!Object.hasOwn(actions, body.action)) return reply(res, 400, { error: 'Unknown action.' });
    // A double tap, or a tap on an out-of-date screen, must not skip a step.
    if (body.action !== 'reset' && (body.phase !== state.phase || body.round !== state.round)) return reply(res, 409, { error: 'The show already moved on. Check the screen and try again.' });
    if (actions[body.action](body) === false) return reply(res, 409, { error: 'That step is not available right now.' });
    changed();
    return reply(res, 200, { ok: true });
  }
  reply(res, 404, { error: 'Not found' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(() => { if (!res.headersSent) reply(res, 400, { error: 'Bad request' }); else res.end(); });
});
setInterval(() => { for (const c of clients) c.res.write(': keep-alive\n\n'); }, 15000).unref();
schedule();
server.listen(PORT, () => {
  const base = `http://${lanAddress() || 'localhost'}:${server.address().port}`;
  console.log(`Phones:      ${process.env.PUBLIC_URL || base}/\nBig screen:  ${base}/screen\nOperator:    ${base}/operator\nPlayback:    ${base}/link\nOperator PIN: ${PIN}`);
});
