'use strict';
// Reads lyric files for the slide builder and the phones, so both use the same lines in the same order.
// One line per sung line, a blank line starts a new page, "@credit ..." prints on the title slide.
const fs = require('fs');
const path = require('path');

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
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
module.exports = { slug, lyrics };
