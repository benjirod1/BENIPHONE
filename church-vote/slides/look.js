'use strict';
// The hymn book look: worn ink, smudges and crumpled paper. Used for slides and for the textures on the voting pages.
const fs = require('fs');
const path = require('path');
const font = (n) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '../public', n)).toString('base64')})`;

const css = `
@font-face{font-family:Gothic;src:${font('gothic.woff2')}}
@font-face{font-family:Book;src:${font('book.woff2')}}
@font-face{font-family:Book;font-style:italic;src:${font('book-italic.woff2')}}
*{margin:0;box-sizing:border-box}
body{width:1920px;height:1080px;overflow:hidden;position:relative;color:#292420;font-family:Book}
.fx{position:absolute;inset:0;width:100%;height:100%}
.now{filter:url(#ink)} .next{filter:url(#ink);opacity:.6} .past{filter:url(#smudge);opacity:.6}
.lines{position:absolute;left:170px;width:1580px;top:0;height:940px;display:flex;flex-direction:column;justify-content:center;font-family:Gothic;font-size:124px;line-height:1.22;letter-spacing:.012em}
.lines div{white-space:nowrap}
.title{position:absolute;left:170px;width:1580px;top:0;height:900px;display:flex;align-items:center;font-family:Gothic;font-size:300px;line-height:.92;text-wrap:balance}
.foot{position:absolute;left:170px;right:170px;bottom:70px;display:flex;justify-content:space-between;font-size:44px;font-style:italic}`;

const wear = `<feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed="9" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 -2.55" result="f"/><feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="2" seed="21" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 7 -4.4" result="w"/><feComposite in="f" in2="w" operator="in" result="holes"/>`;
const filters = `<svg width="0" height="0" style="position:absolute"><defs>
<filter id="ink" x="-5%" y="-15%" width="110%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" result="d"/><feGaussianBlur in="d" stdDeviation=".7" result="b"/>${wear}<feComposite in="b" in2="holes" operator="out"/></filter>
<filter id="wear" x="0" y="0" width="100%" height="100%">${wear}<feComposite in="SourceGraphic" in2="holes" operator="out"/></filter>
<filter id="smudge" x="-10%" y="-40%" width="120%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="3" seed="12" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="16" result="d"/><feGaussianBlur in="d" stdDeviation="9 1.6" result="b"/><feGaussianBlur in="SourceGraphic" stdDeviation="2" result="c"/><feComponentTransfer in="c" result="c2"><feFuncA type="linear" slope=".55"/></feComponentTransfer><feMerge><feMergeNode in="b"/><feMergeNode in="c2"/></feMerge></filter></defs></svg>`;

// Both pictures come from slides/paper.py.
const picture = (n, type) => `<img class="fx" src="data:${type};base64,${fs.readFileSync(path.join(__dirname, '../public', n)).toString('base64')}">`;
const paper = picture('paper.jpg', 'image/jpeg');
const creases = picture('creases.png', 'image/png');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
module.exports = { css, filters, paper, creases, esc };
