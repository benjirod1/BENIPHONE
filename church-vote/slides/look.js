'use strict';
// The hymn book look: worn ink, smudges, paper and dust. Used for slides and for the textures on the voting pages.
const fs = require('fs');
const path = require('path');
const font = (n) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '../public', n)).toString('base64')})`;

const css = `
@font-face{font-family:Gothic;src:${font('gothic.woff2')}}
@font-face{font-family:Book;src:${font('book.woff2')}}
@font-face{font-family:Book;font-style:italic;src:${font('book-italic.woff2')}}
*{margin:0;box-sizing:border-box}
body{width:1920px;height:1080px;overflow:hidden;position:relative;color:#1c1713;font-family:Book}
.fx{position:absolute;inset:0;width:100%;height:100%}
.now{filter:url(#ink)} .next{filter:url(#ink);opacity:.6} .past{filter:url(#smudge);opacity:.6}
.lines{position:absolute;left:170px;width:1580px;top:0;height:940px;display:flex;flex-direction:column;justify-content:center;font-size:112px;line-height:1.32}
.lines div{white-space:nowrap}
.title{position:absolute;left:170px;width:1580px;top:0;height:900px;display:flex;align-items:center;font-family:Gothic;font-size:300px;line-height:.92;text-wrap:balance}
.foot{position:absolute;left:170px;right:170px;bottom:70px;display:flex;justify-content:space-between;font-size:44px;font-style:italic}`;

const wear = `<feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed="9" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 -2.55" result="f"/><feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="2" seed="21" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 7 -3.2" result="w"/><feComposite in="f" in2="w" operator="in" result="holes"/>`;
const filters = `<svg width="0" height="0" style="position:absolute"><defs>
<filter id="ink" x="-5%" y="-15%" width="110%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" result="d"/><feGaussianBlur in="d" stdDeviation=".7" result="b"/>${wear}<feComposite in="b" in2="holes" operator="out"/></filter>
<filter id="wear" x="0" y="0" width="100%" height="100%">${wear}<feComposite in="SourceGraphic" in2="holes" operator="out"/></filter>
<filter id="smudge" x="-10%" y="-40%" width="120%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="3" seed="12" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="16" result="d"/><feGaussianBlur in="d" stdDeviation="9 1.6" result="b"/><feGaussianBlur in="SourceGraphic" stdDeviation="2" result="c"/><feComponentTransfer in="c" result="c2"><feFuncA type="linear" slope=".55"/></feComponentTransfer><feMerge><feMergeNode in="b"/><feMergeNode in="c2"/></feMerge></filter>
<filter id="stain"><feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="5" seed="3"/><feColorMatrix values="0 0 0 0 .38 0 0 0 0 .25 0 0 0 0 .1 .9 0 0 0 -.4"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 .2 0 0 0 0 .14 0 0 0 0 .08 0 0 .55 0 -.16"/></filter></defs></svg>`;

const paper = `<svg class="fx" style="background:#e6dcc6"><g opacity=".55"><rect width="100%" height="100%" filter="url(#stain)"/><rect width="100%" height="100%" filter="url(#grain)"/></g></svg>`;

function dust() {
  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dark = '#2a1d12', light = '#fffaf0';
  let s = '';
  for (let i = 0; i < 420; i++) s += `<ellipse cx="${R() * 1920}" cy="${R() * 1080}" rx="${0.5 + R() ** 4 * 5}" ry="${0.5 + R() ** 4 * 3}" fill="${R() < 0.6 ? dark : light}" opacity="${0.15 + R() * 0.5}"/>`;
  for (let i = 0; i < 18; i++) { const a = (R() - 0.5) * 50, b = 60 + R() * 420; s += `<path d="M${R() * 1920} ${R() * 1080}q${a} ${b / 2} ${a * 1.3 + R() * 14} ${b}" stroke="${light}" stroke-width="${0.6 + R() * 1.6}" fill="none" opacity="${0.25 + R() * 0.45}"/>`; }
  for (let i = 0; i < 6; i++) s += `<path d="M${R() * 1920} ${R() * 1080}c${R() * 60 - 30} ${R() * 40} ${R() * 60} ${R() * -50} ${R() * 70 - 20} ${R() * 50}" stroke="${dark}" stroke-width="1.3" fill="none" opacity=".45"/>`;
  return `<svg class="fx" viewBox="0 0 1920 1080"><defs><radialGradient id="v" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2b1605" stop-opacity=".42"/></radialGradient></defs>${s}<rect width="1920" height="1080" fill="url(#v)"/></svg>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
module.exports = { css, filters, paper, dust, esc };
