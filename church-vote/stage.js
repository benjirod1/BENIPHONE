'use strict';
const { slug, lyrics } = require('./slides/lyrics.js');
// Shows the winning song on ProPresenter's confidence monitor as a stage message. Lyrics stay up as usual.
// With the operator PIN it also follows ProPresenter's slides and puts each line on everyone's phone.
//   node stage.js <ProPresenter address:port> [voting site]      add --test to show one message and stop
const args = process.argv.slice(2).filter((a) => a !== '--test');
const test = process.argv.includes('--test');
const clean = (s) => (/^https?:\/\//.test(s) ? s : `http://${s}`).replace(/\/+$/, '');
if (!args[0]) {
  console.error('Add the address ProPresenter shows under Settings, Network. Example: node stage.js 192.168.1.50:1025');
  process.exit(1);
}
const PRO = clean(args[0]);
const SITE = clean(args[1] || 'https://freedom-life-songs.onrender.com');
const RETRY = Number(process.env.RETRY_MS || 3000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => console.log(`${new Date().toLocaleTimeString()}  ${s}`);

function messageFor(s) {
  if (s.phase === 'locked') return `NEXT: ${s.songs[s.winner].title}${s.key ? ` (${s.key})` : ''}`;
  if (s.phase === 'closing') return `LAST SONG: ${s.closer.title}${s.closer.key ? ` (${s.closer.key})` : ''}`;
  return '';
}

async function send(message) {
  const r = await fetch(`${PRO}/v1/stage/message`, {
    method: message ? 'PUT' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: message ? JSON.stringify(message) : undefined,
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error(`ProPresenter answered ${r.status}`);
}

// Starts at '' so opening this never clears a message someone else put up.
let want = '', shown = '', busy = false, complained = false;
async function deliver() {
  if (busy) return;
  busy = true;
  while (shown !== want) {
    const next = want;
    try {
      await send(next);
      shown = next; complained = false;
      log(next ? `On the confidence monitor: ${next}` : 'Message cleared');
    } catch (e) {
      if (!complained) log(`Can't reach ProPresenter at ${PRO}, still trying. ${e.cause?.code || e.message}`);
      complained = true;
      await sleep(RETRY);
    }
  }
  busy = false;
}

async function watch() {
  for (;;) {
    // The site sends a keep-alive every 15 seconds, so 40 quiet seconds means the connection is dead.
    const stop = new AbortController();
    let quiet;
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), 40000); };
    try {
      alive();
      const r = await fetch(`${SITE}/events`, { signal: stop.signal });
      if (!r.ok) throw new Error(`answered ${r.status}`);
      log(`Watching votes at ${SITE}`);
      let text = '';
      const decoder = new TextDecoder();
      for await (const chunk of r.body) {
        alive();
        text += decoder.decode(chunk, { stream: true });
        const events = text.split('\n\n');
        text = events.pop();
        for (const e of events) if (e.startsWith('data: ')) { want = messageFor(JSON.parse(e.slice(6))); deliver(); }
      }
    } catch (e) { log(`Lost the voting site, reconnecting. ${e.cause?.code || e.message}`); }
    clearTimeout(quiet);
    await sleep(RETRY);
  }
}

// Slides are built in this order: title, one per line, blank paper. ProPresenter counts them from 0.
function lineAt(name, index) {
  const song = lyrics(name.replace(/^\d+[-_ ]+/, '')); // imported folders are named like "16-amazing-grace"
  if (!song || song.standIn) return { why: song ? 'only stand-in words' : 'no lyrics file' };
  const lines = song.pages.flat();
  const title = name.replace(/^\d+[-_ ]+/, '').replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return { lyric: { id: `${slug(name)}/${index}`, title, now: lines[index - 1] || '', next: lines[index] || '', end: index > lines.length } };
}

async function follow(pin) {
  const post = (lyric) => fetch(`${SITE}/control`, { method: 'POST', headers: { 'X-Pin': pin }, body: JSON.stringify({ action: 'lyric', lyric }), signal: AbortSignal.timeout(4000) });
  let last = null, sentAt = 0, song = '', trouble = '';
  const say = (s) => { if (s !== trouble) { trouble = s; if (s) log(s); } };
  for (;;) {
    try {
      const r = await fetch(`${PRO}/v1/presentation/slide_index`, { signal: AbortSignal.timeout(3000) });
      if (!r.ok) throw new Error(`ProPresenter answered ${r.status}`);
      const body = await r.json();
      const at = body.presentation_index || body.presentation;
      const name = at?.presentation_id?.name || '';
      const { lyric = null, why } = name ? lineAt(name, at.index) : {};
      if (name !== song) { song = name; if (name) log(lyric ? `Phones are following: ${lyric.title}` : `Nothing on phones for "${name}": ${why}`); }
      const key = JSON.stringify(lyric);
      // Repeat now and then, so a restarted site gets the line back.
      if (key !== last || (lyric && Date.now() - sentAt > 8000)) {
        const s = await post(lyric);
        if (s.status === 401) return log('Wrong PIN, so phones will not show lyrics. Start again with the right one.');
        if (!s.ok) throw new Error(`the voting site answered ${s.status}`);
        last = key; sentAt = Date.now();
      }
      say('');
    } catch (e) { say(`Lyrics are paused, still trying. ${e.cause?.code || e.message}`); await sleep(RETRY); }
    await sleep(200);
  }
}

function askPin() {
  if (process.env.OPERATOR_PIN || !process.stdin.isTTY) return Promise.resolve(process.env.OPERATOR_PIN || '');
  return new Promise((done) => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
    rl.question('Operator PIN, to put lyrics on phones (or press Return to skip): ', (a) => { rl.close(); console.log(''); done(a.trim()); });
    rl._writeToOutput = () => {}; // don't show the PIN
  });
}

if (test) {
  send('TEST: the voting link works').then(
    () => console.log('Sent. Check the confidence monitor, then clear the message in ProPresenter.'),
    (e) => { console.error(`Could not reach ProPresenter at ${PRO}. ${e.cause?.code || e.message}`); process.exitCode = 1; });
} else askPin().then((pin) => { watch(); if (pin) follow(pin); else log('Lyrics on phones are off.'); });
