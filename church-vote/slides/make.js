'use strict';
// Turns lyrics into line-by-line slide pictures plus a cue sheet.  node slides/make.js [--textures]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { css, filters, paper, dust, esc } = require('./look.js');

const show = JSON.parse(fs.readFileSync(path.join(__dirname, '../songs.json'), 'utf8'));
const OUT = path.join(__dirname, 'out');
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const songs = [...(show.opener ? [show.opener] : []), ...show.rounds.flatMap((r) => r.songs.map((title) => ({ title, era: r.era }))), { era: '', ...show.closer }];

// Lyric files: one line per sung line, a blank line starts a new page, "@credit ..." prints on the title slide.
function lyrics(title) {
  for (const dir of ['lyrics', 'sample-lyrics']) {
    const f = path.join(__dirname, dir, slug(title) + '.txt');
    if (!fs.existsSync(f)) continue;
    const rows = fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim());
    return {
      standIn: rows.includes('# stand-in'),
      credit: rows.find((l) => l.startsWith('@credit '))?.slice(8) || '',
      pages: rows.filter((l) => !/^[#@]/.test(l)).join('\n').split(/\n{2,}/).map((p) => p.split('\n').filter(Boolean)).filter((p) => p.length),
    };
  }
  return null;
}
const page = (bg, body) => `<style>${css}</style><body>${filters}${bg}${body}</body>`;
const foot = (a, b) => `<div class="foot now"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;

(async () => {
  const browser = await chromium.launch();
  const newTab = () => browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const first = await newTab();
  const shoot = async (html, file, opts = {}, tab = first) => {
    await tab.setContent(html);
    await tab.evaluate(async () => {
      await Promise.all([...document.fonts].map((f) => f.load()));
      // Shrink long lines or titles until they fit.
      for (const box of document.querySelectorAll('.lines,.title')) {
        let size = parseFloat(getComputedStyle(box).fontSize);
        const wide = () => [box, ...box.children].some((n) => n.scrollWidth > 1582) || box.scrollHeight > box.clientHeight + 2;
        while (size > 60 && wide()) box.style.fontSize = (size -= 2) + 'px';
      }
    });
    await tab.screenshot({ path: file, ...opts });
  };

  if (process.argv.includes('--textures')) {
    const pub = path.join(__dirname, '../public');
    await shoot(page(paper, ''), path.join(pub, 'paper.jpg'), { type: 'jpeg', quality: 78 });
    await shoot(page('', dust()), path.join(pub, 'dust.png'), { omitBackground: true });
    await shoot(page('', '<div class="fx" style="background:#000;width:1024px;height:1024px;filter:url(#wear)"></div>'), path.join(pub, 'wear.png'), { omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
    return browser.close();
  }

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  await shoot(page(paper, ''), path.join(OUT, 'bg.png'));
  const bg = `<img class="fx" src="data:image/png;base64,${fs.readFileSync(path.join(OUT, 'bg.png')).toString('base64')}">`;
  fs.rmSync(path.join(OUT, 'bg.png'));
  const top = dust(), cues = [['Song', 'Era', 'Slide', 'File', 'Words']], missing = [], standIns = [], jobs = [];

  for (const [n, song] of songs.entries()) {
    const l = lyrics(song.title);
    if (!l) { missing.push(song.title); continue; }
    if (l.standIn) standIns.push(song.title);
    const dir = `${String(n + 1).padStart(2, '0')}-${slug(song.title)}`;
    fs.mkdirSync(path.join(OUT, dir));
    const right = l.standIn ? 'STAND-IN WORDS' : song.era || '';
    let i = 0;
    const slide = async (body, words) => {
      const file = `${dir}/${String(++i).padStart(2, '0')}.jpg`;
      jobs.push([page(bg, body + top), path.join(OUT, file), { type: 'jpeg', quality: 90 }]);
      cues.push([song.title, song.era || '', i, file, words]);
    };
    await slide(`<div class="title now"><span>${esc(song.title)}</span></div>${foot(l.credit || song.era || '', l.credit ? song.era || '' : right)}`, '(title, during count-in)');
    for (const lines of l.pages) for (const cur of lines.keys()) {
      await slide(`<div class="lines">${lines.map((t, k) => `<div class="${k < cur ? 'past' : k === cur ? 'now' : 'next'}">${esc(t)}</div>`).join('')}</div>${foot(song.title, right)}`, lines[cur]);
    }
    await slide('', '(blank paper, while the pad holds)');
  }
  const tabs = [first, ...await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) - 1 }, newTab))];
  await Promise.all(tabs.map(async (tab) => { for (let j; (j = jobs.shift());) await shoot(...j, tab); }));
  fs.writeFileSync(path.join(OUT, 'cue-sheet.csv'), '\ufeff' + cues.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n'));
  await browser.close();
  console.log(`${cues.length - 1} slides for ${songs.length - missing.length} songs in ${OUT}`);
  if (standIns.length) console.log(`Still using stand-in words: ${standIns.join(', ')}`);
  if (missing.length) { console.log(`NO LYRICS FOUND: ${missing.join(', ')}`); process.exitCode = 1; }
})();
