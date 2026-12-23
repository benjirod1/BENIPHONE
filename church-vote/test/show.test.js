'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const PORT = 39517, base = `http://127.0.0.1:${PORT}`;
const stateFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vote-')), 'state.json');
let proc;
const start = () => new Promise((ok) => {
  proc = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, OPERATOR_PIN: '4321', STATE_FILE: stateFile } });
  proc.stdout.once('data', ok);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function look() {
  const r = await fetch(base + '/events');
  let s = '';
  for await (const c of r.body) { s += Buffer.from(c); const m = /data: (.*)\n\n/.exec(s); if (m) { return JSON.parse(m[1]); } }
}
const phone = async () => (await fetch(base + '/')).headers.get('set-cookie').split(';')[0];
const vote = async (cookie, round, choice) => (await fetch(base + '/vote', { method: 'POST', headers: { cookie }, body: JSON.stringify({ round, choice }) })).status;
async function ctl(action, extra = {}, pin = '4321') {
  const s = await look();
  return (await fetch(base + '/control', { method: 'POST', headers: { 'x-pin': pin }, body: JSON.stringify({ action, phase: s.phase, round: s.round, ...extra }) })).status;
}

test('runs a whole show', async (t) => {
  await start();
  t.after(() => proc.kill());
  const phones = await Promise.all(Array.from({ length: 100 }, phone));

  assert.equal(await vote(phones[0], 0, 0), 409, 'no votes in the lobby');
  assert.equal(await ctl('open', {}, 'nope'), 401);
  assert.equal(await ctl('open'), 200);
  assert.equal(await ctl('open', { phase: 'lobby' }), 409, 'double tap does not skip');

  const codes = await Promise.all(phones.map((c, i) => vote(c, 0, i < 60 ? 1 : 2)));
  assert.ok(codes.every((c) => c === 200));
  await vote(phones[0], 0, 2);
  let s = await look();
  assert.deepEqual(s.songs.map((x) => x.votes), [0, 59, 41], 'changing a vote moves it');
  assert.equal(await vote(phones[0], 0, 9), 400);

  assert.equal(await ctl('countdown', { seconds: 1 }), 200);
  await sleep(1200);
  s = await look();
  assert.equal(s.phase, 'locked'); assert.equal(s.winner, 1);
  assert.equal(await vote(phones[0], 0, 2), 409, 'late vote refused');

  await sleep(400);
  proc.kill(); await new Promise((r) => proc.once('exit', r));
  await start();
  assert.equal((await look()).winner, 1, 'survives a restart');

  await ctl('open');
  assert.equal((await look()).now.title, '10,000 Reasons');
  await vote(phones[0], 1, 1); await vote(phones[1], 1, 2);
  await ctl('lock');
  assert.equal((await look()).winner, 1, 'tie without the default goes to first listed');
  await ctl('open'); await ctl('lock');
  assert.equal((await look()).winner, 0, 'no votes falls back to the default');
  await ctl('pick', { choice: 2 });
  assert.equal((await look()).winner, 2, 'operator can override');
  await ctl('open'); await ctl('lock');
  assert.equal(await ctl('open'), 409, 'no fifth vote');
  assert.equal(await ctl('closing'), 200);
  assert.equal(await ctl('thanks'), 200);
  assert.equal(await ctl('reset'), 200);
  assert.equal((await look()).phase, 'lobby');
});
