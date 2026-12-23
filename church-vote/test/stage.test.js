'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.join(__dirname, '..');
const wait = async (ok, what) => { for (let i = 0; i < 100; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`timed out: ${what}`); };

test('puts winners on the confidence monitor, even if ProPresenter is late', async (t) => {
  const kids = [];
  const run = (file, args, env) => { const c = spawn('node', [path.join(root, file), ...args], { env: { ...process.env, ...env } }); kids.push(c); return c; };
  const got = [];
  let failing = true;
  const pro = http.createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; }).on('end', () => {
      if (failing) { res.writeHead(500); return res.end(); }
      got.push([req.method, req.url, b && JSON.parse(b)]);
      res.writeHead(204); res.end();
    });
  });
  await new Promise((r) => pro.listen(0, '127.0.0.1', r));
  t.after(() => { kids.forEach((k) => k.kill()); pro.close(); });

  const server = run('server.js', [], { PORT: '0', OPERATOR_PIN: 'x', PUBLIC_URL: '', STATE_FILE: path.join(os.tmpdir(), `stage-${process.pid}-${Date.now()}.json`), SONGS_FILE: path.join(root, 'songs.json') });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  await wait(() => /:(\d+)\/screen/.test(out), 'server start');
  const site = `http://127.0.0.1:${/:(\d+)\/screen/.exec(out)[1]}`;
  const control = async (body) => { const r = await fetch(`${site}/control`, { method: 'POST', headers: { 'X-Pin': 'x' }, body: JSON.stringify(body) }); assert.equal(r.status, 200, body.action); };

  run('stage.js', [`127.0.0.1:${pro.address().port}`, site], { RETRY_MS: '100' });
  await new Promise((r) => setTimeout(r, 600));
  assert.deepEqual(got, [], 'opening it sends nothing');

  await control({ action: 'open', phase: 'lobby', round: 0 });
  await control({ action: 'pick', choice: 1, phase: 'open', round: 0 });
  await new Promise((r) => setTimeout(r, 500));
  failing = false;
  await wait(() => got.length === 1, 'winner after ProPresenter comes back');
  assert.deepEqual(got[0], ['PUT', '/v1/stage/message', 'NEXT: Friend of God']);

  await control({ action: 'open', phase: 'locked', round: 0 });
  await wait(() => got.length === 2, 'clear');
  assert.deepEqual(got[1], ['DELETE', '/v1/stage/message', '']);

  for (let r = 1; r < 5; r++) {
    await control({ action: 'lock', phase: 'open', round: r });
    if (r < 4) await control({ action: 'open', phase: 'locked', round: r });
  }
  await control({ action: 'closing', phase: 'locked', round: 4 });
  await wait(() => got.at(-1)[2] === 'LAST SONG: Amazing Grace', 'closer');
});

test('phones follow the slide ProPresenter is showing', async (t) => {
  const kids = [];
  const run = (file, args, env) => { const c = spawn('node', [path.join(root, file), ...args], { env: { ...process.env, ...env } }); kids.push(c); return c; };
  let slide = { index: 0, name: '16-amazing-grace' }, up = true;
  const pro = http.createServer((req, res) => {
    if (!up) { res.writeHead(500); return res.end(); }
    res.end(JSON.stringify({ presentation_index: slide && { index: slide.index, presentation_id: { name: slide.name, uuid: 'x', index: 0 } } }));
  });
  await new Promise((r) => pro.listen(0, '127.0.0.1', r));
  t.after(() => { kids.forEach((k) => k.kill()); pro.close(); });
  const server = run('server.js', [], { PORT: '0', OPERATOR_PIN: 'x', PUBLIC_URL: '', LYRIC_MS: '1500', STATE_FILE: path.join(os.tmpdir(), `lyric-${process.pid}-${Date.now()}.json`), SONGS_FILE: path.join(root, 'songs.json') });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  await wait(() => /:(\d+)\/screen/.test(out), 'server start');
  const site = `http://127.0.0.1:${/:(\d+)\/screen/.exec(out)[1]}`;
  const lyric = async () => {
    const r = await fetch(`${site}/events`), reader = r.body.getReader();
    let s = '';
    while (!/data: .*\n\n/.test(s)) s += Buffer.from((await reader.read()).value).toString();
    await reader.cancel();
    return JSON.parse(/data: (.*)\n\n/.exec(s)[1]).lyric;
  };

  const bad = await fetch(`${site}/control`, { method: 'POST', headers: { 'X-Pin': 'no' }, body: JSON.stringify({ action: 'lyric', lyric: { now: 'hi' } }) });
  assert.equal(bad.status, 401, 'needs the PIN');

  run('stage.js', [`127.0.0.1:${pro.address().port}`, site], { RETRY_MS: '100', OPERATOR_PIN: 'x' });
  await wait(async () => (await lyric())?.next.startsWith('Amazing grace!'), 'title slide');
  assert.deepEqual([(await lyric()).title, (await lyric()).now], ['Amazing Grace', '']);
  slide = { index: 8, name: 'Amazing Grace' };
  await wait(async () => (await lyric())?.now === 'And grace will lead me home.', 'last line');
  slide = { index: 9, name: 'Amazing Grace' };
  await wait(async () => (await lyric())?.end, 'blank slide');
  slide = { index: 1, name: 'Friend of God' };
  await wait(async () => (await lyric()) === null, 'stand-in words never reach phones');
  slide = { index: 1, name: 'Amazing Grace' };
  await wait(async () => (await lyric())?.now, 'back on');
  up = false;
  await wait(async () => (await lyric()) === null, 'words come down when ProPresenter is gone');
});
