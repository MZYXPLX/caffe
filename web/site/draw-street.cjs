// Draws static/street.svg from the app's own café drawings (design/source/cafes.js). Run it again only
// when those change:  node web/site/draw-street.cjs
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const T = { bg: '#090C10', surface: '#161C22', inner: '#242C31', line: '#384048', text: '#F3F5F6', muted: '#8B96A0', pink: '#FF7ABF', cyan: '#74E4DF', grey: '#5C6670', action: '#962D4F' };
const f = (n) => Math.round(n * 10) / 10;
const pts = (a) => a.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const C = require(path.join(root, 'design/source/cafes.js'))({ T, f, pts, mix });
// The lot of one drawing is 35 by 17.5 a unit; the street grid uses the same slope.
const W = 640, H = 470, K = 1.5;
const at = (x, y) => [320 + (x - y) * 52.5, 60 + (x + y) * 26.25];
const poly = (a, fill) => `<polygon points="${pts(a)}" fill="${fill}"/>`;
const quad = (x0, y0, x1, y1, fill) => poly([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], fill);
let s = '';
// Two streets each way, darker than any building, with a kerb and a dashed middle.
const street = (o, k) => { const r = o === 'x' ? (a, b, c, d, z) => quad(a, b, c, d, z) : (a, b, c, d, z) => quad(b, a, d, c, z);
  s += r(-4, k - 0.42, 14, k + 0.42, '#10161B') ;
};
[2.6, 6.4].forEach((k) => { street('x', k); street('y', k); });
[2.6, 6.4].forEach((k) => { for (let u = -4; u < 14; u += 0.8) { if ([2.6, 6.4].some((c) => Math.abs(u + 0.2 - c) < 0.75)) continue; s += quad(u, k - 0.025, u + 0.4, k + 0.025, '#1C242B') + quad(k - 0.025, u, k + 0.025, u + 0.4, '#1C242B'); } });
const put = (id, paint, x, y, closed) => { const [cx, cy] = at(x, y);
  // The one gradient the design allows: soft light on the ground under a café that is open.
  if (!closed) s += `<ellipse cx="${f(cx)}" cy="${f(cy + 8)}" rx="86" ry="40" fill="url(#light)"/>`;
  s += `<g transform="translate(${f(cx - 50 * K)} ${f(cy - 78 * K)}) scale(${K})">${C.draw(id, '#DDE3E7', closed, paint)}</g>`; };
[['round', 'denim', 1, 1], ['cottage', 'brick', 4.5, 1.0], ['booth', 'olive', 1.0, 4.5, true], ['corner', 'mustard', 4.5, 4.5], ['garden', 'bottle', 8.1, 4.4], ['van', 'cream', 4.4, 8.1]]
  .sort((a, b) => a[2] + a[3] - b[2] - b[3]).forEach((a) => put(...a));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><radialGradient id="light"><stop offset="0" stop-color="#F3F5F6" stop-opacity="0.16"/><stop offset="1" stop-color="#F3F5F6" stop-opacity="0"/></radialGradient></defs>${s}</svg>\n`;
fs.writeFileSync(path.join(root, 'web/site/static/street.svg'), svg); console.log(svg.length);
