// Lit block, finished states: the D57 scroll-up map (one café per row, 96px huts)
// set inside a dark neighbourhood. Static .dc.html boards.
// Usage: node gen.js <outDir>   (writes <outDir>/project/LitBlock*.dc.html and boards.json)
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.argv[2], 'project');
fs.mkdirSync(OUT, { recursive: true });

const T = { bg: '#090C10', surface: '#161C22', inner: '#242C31', line: '#384048', text: '#F3F5F6', muted: '#8B96A0', pink: '#FF7ABF', cyan: '#74E4DF', lime: '#DAF77F', grey: '#5C6670', action: '#962D4F' };
const TONE = { pink: T.pink, cyan: T.cyan, lime: T.lime };
const SANS = "'Atkinson Hyperlegible Next', system-ui, sans-serif";
const LORA = 'Lora, Georgia, serif';

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y) => (Math.imul(x + 1000, 73856093) ^ Math.imul(y + 1000, 19349663) ^ 0x9E3779B9) >>> 0;
const f = (n) => Math.round(n * 10) / 10;
const pts = (arr) => arr.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tw = (t, size, k) => t.length * size * (k || 0.52);

const CAFES = [
  { id: 'grove', icon: 'awning', shape: 'box', name: 'Grove Coffee', tone: 'pink', st: 'open', rank: 2, walk: '4 min', hours: 'Open until 6 pm', note: '2 more for your reward', cups: [4, 6], diamond: true },
  { id: 'juniper', icon: 'drum', shape: 'drum', name: 'Juniper', tone: 'cyan', st: 'open', rank: 4, walk: '7 min', hours: 'Open until 10 pm', note: '4.3 · #4 in Gulberg' },
  { id: 'lantern', icon: 'gable', shape: 'gable', name: 'Lantern', tone: 'pink', st: 'reward', rank: 3, walk: '9 min', hours: 'Open until 11 pm', note: 'Reward ready', cups: [8, 8] },
  { id: 'saltbox', icon: 'kiosk', shape: 'canopy', name: 'Saltbox', tone: 'cyan', st: 'closed', rank: 6, walk: '10 min', hours: 'Closed · opens 8 am', note: '4.1 · #6 in Gulberg' },
  { id: 'nightjar', icon: 'tower', shape: 'tower', name: 'Nightjar', tone: 'lime', st: 'open', rank: 5, walk: '12 min', hours: 'Open until 1 am', note: 'Counts toward your neighbourhoods challenge' },
  { id: 'oakline', icon: 'terrace', shape: 'tier', name: 'Oakline', tone: 'pink', st: 'open', rank: 1, walk: '14 min', hours: 'Open until 11 pm', note: '7 more for your reward', cups: [3, 10] },
  { id: 'fernhouse', icon: 'roastery', shape: 'gable', name: 'Fernhouse', tone: 'cyan', st: 'open', rank: 7, walk: '16 min', hours: 'Open until 9 pm', note: '4.0 · #7 in Gulberg' },
  { id: 'tiller', icon: 'block', shape: 'box', name: 'Tiller', tone: 'cyan', st: 'open', rank: 8, walk: '18 min', hours: 'Open until 10 pm', note: '3.9 · #8 in Gulberg' },
  { id: 'sable', icon: 'arcade', shape: 'drum', name: 'Sable', tone: 'lime', st: 'open', rank: 9, walk: '19 min', hours: 'Open until midnight', note: 'Counts toward your neighbourhoods challenge' },
  { id: 'marigold', icon: 'courtyard', shape: 'canopy', name: 'Marigold', tone: 'cyan', st: 'open', rank: 10, walk: '21 min', hours: 'Open until 9 pm', note: '3.8 · #10 in Gulberg' }
];

// ---------- the hut: six glass shapes on the same 96px lot, ground point at cx, cy ----------
// 'box' is the hut on the live canvas (Hut.dc.html). The others keep its plate, halo, ring,
// colours and states, and change only the building.
const K = 96 / 112;
const SHAPES = ['box', 'tower', 'canopy', 'gable', 'tier', 'drum'];
const SHAPE_NAME = { box: 'Box', tower: 'Tower', canopy: 'Canopy', gable: 'Gable', tier: 'Two floors', drum: 'Drum' };
function hut(cx, cy, c, o) {
  const cl = o.closed, shape = o.shape || 'box';
  const eo = cl ? 0.35 : 1, fl = cl ? 0.04 : 0.14, fr = cl ? 0.06 : 0.22, ft = cl ? 0.25 : 1;
  const Q = (x, y, z = 0) => [50 + (x - y) * 35, 62.5 + (x + y) * 17.5 - z];
  const poly = (p, fo) => `<polygon points="${pts(p)}" fill="${c}" fill-opacity="${fo}" stroke="${c}" stroke-opacity="${eo}" stroke-width="1.4" stroke-linejoin="round"/>`;
  const ln = (a, b) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
  // a glass prism on the footprint x0..x1, y0..y1, from height z0 to z1
  const prism = (x0, y0, x1, y1, z0, z1, top, n) => {
    let s = `<g stroke="${c}" stroke-width="1" opacity="${cl ? 0.12 : 0.3}" fill="none"><path d="${ln(Q(x0, y0, z1), Q(x0, y0, z0))}"/><polyline points="${pts([Q(x0, y1, z0), Q(x0, y0, z0), Q(x1, y0, z0)])}"/></g>`;
    s += poly([Q(x0, y1, z1), Q(x1, y1, z1), Q(x1, y1, z0), Q(x0, y1, z0)], fl);
    s += poly([Q(x1, y1, z1), Q(x1, y0, z1), Q(x1, y0, z0), Q(x1, y1, z0)], fr);
    if (!cl) {
      let d = '';
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 0.9);
        d += ln(Q(x0 + t * (x1 - x0), y1, z1 - 3), Q(x0 + t * (x1 - x0), y1, z0 + 3));
        d += ln(Q(x1, y0 + t * (y1 - y0), z1 - 3), Q(x1, y0 + t * (y1 - y0), z0 + 3));
      }
      s += `<path d="${d}" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>`;
    }
    if (top !== null) s += poly([Q(x0, y0, z1), Q(x1, y0, z1), Q(x1, y1, z1), Q(x0, y1, z1)], top);
    return s;
  };
  let body = '', icon = [50, 40];
  if (shape === 'tower') { body = prism(0.13, 0.13, 0.87, 0.87, 0, 58, ft, 2); icon = Q(0.5, 0.5, 58); }
  else if (shape === 'canopy') {
    body = prism(0.14, 0.14, 0.86, 0.86, 0, 32, null, 3);
    const a = -0.07, b = 1.07;
    body += poly([Q(a, b, 36), Q(b, b, 36), Q(b, b, 32), Q(a, b, 32)], cl ? 0.1 : 0.45) + poly([Q(b, b, 36), Q(b, a, 36), Q(b, a, 32), Q(b, b, 32)], cl ? 0.12 : 0.6) + poly([Q(a, a, 36), Q(b, a, 36), Q(b, b, 36), Q(a, b, 36)], ft);
    icon = Q(0.5, 0.5, 36);
  } else if (shape === 'gable') {
    body = prism(0, 0, 1, 1, 0, 26, null, 3);
    body += poly([Q(1, 0, 26), Q(1, 1, 26), Q(1, 0.5, 46)], fr) + poly([Q(0, 1, 26), Q(1, 1, 26), Q(1, 0.5, 46), Q(0, 0.5, 46)], ft);
    icon = [41.25, 48.4];
  } else if (shape === 'tier') {
    body = prism(0, 0, 1, 1, 0, 24, cl ? 0.1 : 0.34, 3) + prism(0.06, 0.06, 0.64, 0.64, 24, 46, ft, 2);
    icon = Q(0.35, 0.35, 46);
  } else if (shape === 'drum') {
    body = `<path d="M17 80A33 16.5 0 0 1 83 80" fill="none" stroke="${c}" stroke-width="1" opacity="${cl ? 0.12 : 0.3}"/>`
      + `<path d="M17 40V80A33 16.5 0 0 0 83 80V40" fill="${c}" fill-opacity="${cl ? 0.05 : 0.18}" stroke="${c}" stroke-opacity="${eo}" stroke-width="1.4" stroke-linejoin="round"/>`;
    if (!cl) {
      let d = '';
      [-62, -37, -12, 12, 37, 62].forEach((deg) => { const t = deg * Math.PI / 180, x = 50 + 33 * Math.sin(t), y = 16.5 * Math.cos(t); d += ln([x, 43 + y], [x, 77 + y]); });
      body += `<path d="${d}" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>`;
    }
    body += `<ellipse cx="50" cy="40" rx="33" ry="16.5" fill="${c}" fill-opacity="${ft}" stroke="${c}" stroke-opacity="${eo}" stroke-width="1.4"/>`;
  } else body = prism(0, 0, 1, 1, 0, 40, ft, 3);
  return `<g transform="translate(${f(cx - 50 * K)} ${f(cy - 88 * K)}) scale(${K.toFixed(4)})" opacity="${o.op}">`
    + (cl ? '' : `<ellipse cx="50" cy="90" rx="49" ry="19" fill="${c}" opacity="0.3" filter="url(#halo)"/>`)
    + `<polygon points="3,88 50,64.5 97,88 50,111.5" fill="#090C10" fill-opacity="0.55" stroke="${c}" stroke-opacity="${cl ? 0.25 : 0.7}" stroke-width="1.2" stroke-linejoin="round"/>`
    + (o.selected ? `<ellipse cx="50" cy="90" rx="53" ry="25" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="4 4"/>` : '')
    + body
    + `<g transform="translate(${f(icon[0] - 50)} ${f(icon[1] - 40)})" fill="none" stroke="#090C10" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="${cl ? 0.55 : 1}"><path d="M42 36.5h13v4.5a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z"/><path d="M55 38h1.5a2.3 2.3 0 0 1 0 4.6H55"/><path d="M45.5 30.5v2.5M48.5 29.5v3.5M51.5 30.5v2.5"/></g>`
    + (o.reward ? `<path d="M90 2l2.2 6.3 6.3 2.2-6.3 2.2L90 19l-2.2-6.3-6.3-2.2 6.3-2.2z" fill="#FF7ABF"/>` : '')
    + '</g>';
}

// ---------- café markers that are not glass: six styles on the same 96px lot ----------
const STYLES = ['solid', 'lights', 'awning', 'sign', 'cup', 'lot'];
const STYLE_NAME = { solid: 'Solid colour', lights: 'Lights on', awning: 'Awning', sign: 'Sign', cup: 'Cup', lot: 'Lit lot' };
const DIM = { box: [0, 1, 38], tower: [0.14, 0.86, 56], canopy: [0, 1, 26], gable: [0.08, 0.92, 32], tier: [0.04, 0.96, 46], drum: [0.12, 0.88, 50] };
const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function marker(style, cx, cy, c0, o) {
  const cl = o.closed, BG = '#090C10';
  const c = cl ? '#5C6670' : c0;
  const [a0, a1, h] = DIM[o.shape || 'box'];
  const Q = (x, y, z = 0) => [50 + (x - y) * 35, 62.5 + (x + y) * 17.5 - z];
  const P4 = (p, fill, extra) => `<polygon points="${pts(p)}" fill="${fill}"${extra || ''}/>`;
  const Lw = (u, z) => Q(a0 + u * (a1 - a0), a1, z);
  const Rw = (u, z) => Q(a1, a1 - u * (a1 - a0), z);
  const rect = (W, u0, u1, z0, z1, fill, extra) => P4([W(u0, z1), W(u1, z1), W(u1, z0), W(u0, z0)], fill, extra);
  const prism = (fl, fr, ft, st) => P4([Q(a0, a1, h), Q(a1, a1, h), Q(a1, a1), Q(a0, a1)], fl, st) + P4([Q(a1, a1, h), Q(a1, a0, h), Q(a1, a0), Q(a1, a1)], fr, st) + P4([Q(a0, a0, h), Q(a1, a0, h), Q(a1, a1, h), Q(a0, a1, h)], ft, st);
  const cup = (x, y, col, s, sw) => `<g transform="translate(${f(x)} ${f(y)}) scale(${s || 1}) translate(-49.5 -38.5)" fill="none" stroke="${col}" stroke-width="${sw || 1.6}" stroke-linecap="round" stroke-linejoin="round"><path d="M42 36.5h13v4.5a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z"/><path d="M55 38h1.5a2.3 2.3 0 0 1 0 4.6H55"/><path d="M45.5 30.5v2.5M48.5 29.5v3.5M51.5 30.5v2.5"/></g>`;
  const edge = ` stroke="${BG}" stroke-width="1" stroke-linejoin="round"`;
  const grey = ' stroke="#384048" stroke-width="1" stroke-linejoin="round"';
  const pad = '<polygon points="3,88 50,64.5 97,88 50,111.5" fill="#0E1318" stroke="#384048" stroke-opacity="0.8" stroke-width="1" stroke-linejoin="round"/>';
  const roofY = 80 - h;
  let body = '';
  if (style === 'solid') {
    // an opaque painted building: flat colour, darker on the sides
    body = pad + prism(mix(c, BG, 0.3), mix(c, BG, 0.55), c, edge)
      + rect(Lw, 0.6, 0.84, 0, 15, BG, ' opacity="0.8"') + rect(Lw, 0.14, 0.48, 7, 17, BG, ' opacity="0.8"') + rect(Rw, 0.2, 0.8, 7, 17, BG, ' opacity="0.8"')
      + (h > 44 ? rect(Lw, 0.14, 0.86, 26, 36, BG, ' opacity="0.8"') + rect(Rw, 0.14, 0.86, 26, 36, BG, ' opacity="0.8"') : '')
      + cup(50, roofY, BG);
  } else if (style === 'lights') {
    // a dark building like its neighbours, with its windows lit in the café's colour
    body = pad + prism('#1D252B', '#161C22', '#2A333B', grey);
    for (let z = 6; z + 8 <= h - 4; z += 13) for (let k = 0; k < 3; k++) {
      const u0 = 0.12 + k * 0.29;
      body += rect(Lw, u0, u0 + 0.18, z, z + 8, cl ? '#2B343C' : c) + rect(Rw, u0, u0 + 0.18, z, z + 8, cl ? '#242C31' : mix(c, BG, 0.25));
    }
    body += cup(50, roofY, cl ? '#5C6670' : c);
  } else if (style === 'awning') {
    // a dark shop with a striped awning in the café's colour and a lit window
    const zA = Math.min(h - 3, 25), n = 6;
    body = pad + prism('#242C31', '#161C22', '#2A333B', grey)
      + rect(Lw, 0.08, 0.56, 3, 15, cl ? '#161C22' : '#F3F5F6', cl ? '' : ' opacity="0.85"') + rect(Lw, 0.66, 0.9, 0, 15, cl ? '#161C22' : mix(c, BG, 0.35))
      + rect(Rw, 0.12, 0.88, 5, 15, cl ? '#161C22' : '#F3F5F6', cl ? '' : ' opacity="0.6"');
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 1) / n, fill = k % 2 ? (cl ? '#384048' : '#F3F5F6') : c;
      const oL = (u) => Q(a0 + u * (a1 - a0), a1 + 0.3, zA - 8), oR = (u) => Q(a1 + 0.3, a1 - u * (a1 - a0), zA - 8);
      body += P4([Rw(u0, zA), Rw(u1, zA), oR(u1), oR(u0)], k % 2 ? (cl ? '#2B343C' : mix('#F3F5F6', BG, 0.25)) : mix(c, BG, 0.25), edge);
      body += P4([Lw(u0, zA), Lw(u1, zA), oL(u1), oL(u0)], fill, edge);
    }
    body += cup(50, roofY, cl ? '#5C6670' : c);
  } else if (style === 'sign') {
    // no building: a flat sign on a post, facing the screen
    body = pad + `<ellipse cx="50" cy="88" rx="9" ry="4.5" fill="${cl ? '#242C31' : mix(c, BG, 0.5)}"/><path d="M50 88V56" stroke="${cl ? '#5C6670' : c}" stroke-width="2.5" stroke-linecap="round"/>`
      + `<rect x="26" y="10" width="48" height="48" rx="12" fill="${cl ? '#242C31' : c}"${cl ? grey : ''}/>` + cup(50, 35, cl ? '#8B96A0' : BG, 1.7, 1.3);
  } else if (style === 'cup') {
    // the café is a coffee cup standing on its lot
    body = pad + `<ellipse cx="50" cy="91" rx="37" ry="15" fill="${mix(c, BG, 0.62)}"/>`
      + `<path d="M80 54c16-2 18 16-3 22" fill="none" stroke="${mix(c, BG, 0.3)}" stroke-width="5.5" stroke-linecap="round"/>`
      + `<path d="M20 46L28 86A22 9.5 0 0 0 72 86L80 46Z" fill="${mix(c, BG, 0.18)}"/><path d="M50 59V95.5A22 9.5 0 0 0 72 86L80 46A30 13 0 0 1 50 59Z" fill="${BG}" opacity="0.25"/>`
      + `<ellipse cx="50" cy="46" rx="30" ry="13" fill="${c}"/><ellipse cx="50" cy="47" rx="24" ry="9.5" fill="${BG}" opacity="0.82"/>`
      + (cl ? '' : `<path d="M40 30c-4-5 4-8 0-13M50 28c-4-5 4-8 0-13M60 30c-4-5 4-8 0-13" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`);
  } else {
    // no building: the lot itself is lit, a raised tile with the cup on it
    body = P4([[3, 83], [50, 106.5], [50, 111.5], [3, 88]], cl ? '#161C22' : mix(c, BG, 0.4), cl ? grey : edge) + P4([[50, 106.5], [97, 83], [97, 88], [50, 111.5]], cl ? '#12181D' : mix(c, BG, 0.6), cl ? grey : edge)
      + P4([[3, 83], [50, 59.5], [97, 83], [50, 106.5]], cl ? '#242C31' : c, cl ? grey : edge) + cup(50, 83, cl ? '#8B96A0' : BG, 1.6, 1.3);
  }
  return `<g transform="translate(${f(cx - 50 * K)} ${f(cy - 88 * K)}) scale(${K.toFixed(4)})" opacity="${o.op}">`
    + body
    + (o.selected ? `<ellipse cx="50" cy="90" rx="53" ry="25" fill="none" stroke="${cl ? '#8B96A0' : c0}" stroke-width="1.6" stroke-dasharray="4 4"/>` : '')
    + (o.reward ? `<path d="M90 2l2.2 6.3 6.3 2.2-6.3 2.2L90 19l-2.2-6.3-6.3-2.2 6.3-2.2z" fill="#FF7ABF"/>` : '')
    + '</g>';
}

// ---------- the café icon set: twelve buildings in one family ----------
// Dark slate walls, one colour (pink your card, white other cafés, cyan challenge) and
// white light. Colour sits on the walls, the roof, the windows or an awning. Any mix can
// share one map: a café gets one icon when it is added, and its owner can change it.
const ICONS = ['block', 'tower', 'awning', 'gable', 'terrace', 'drum', 'kiosk', 'arcade', 'roastery', 'rooftop', 'container', 'courtyard'];
const ICON_NAME = { block: 'Block', tower: 'Tower', awning: 'Awning shop', gable: 'Gable', terrace: 'Terrace', drum: 'Drum', kiosk: 'Kiosk', arcade: 'Arcade', roastery: 'Roastery', rooftop: 'Rooftop', container: 'Container', courtyard: 'Courtyard' };
const CAFE8 = require('./cafes.js')({ T, f, pts, mix: (a, b, t) => mix(a, b, t) });
function icon(id, cx, cy, c0, o) {
  if (CAFE8.ORDER.includes(id)) return cafe8(id, cx, cy, c0, o);
  const cl = o.closed, BG = '#090C10';
  const c = cl ? '#5C6670' : c0;
  const Q = (x, y, z = 0) => [50 + (x - y) * 35, 62.5 + (x + y) * 17.5 - z];
  const P4 = (p, fill, extra) => `<polygon points="${pts(p)}" fill="${fill}"${extra || ''}/>`;
  const edge = ` stroke="${BG}" stroke-width="1" stroke-linejoin="round"`;
  const grey = ' stroke="#384048" stroke-width="1" stroke-linejoin="round"';
  const DL = '#242C31', DR = '#161C22', DT = '#2A333B';
  const SL = mix(c, BG, 0.3), SR = mix(c, BG, 0.55);
  const lit = cl ? '#2B343C' : c, litR = cl ? '#242C31' : mix(c, BG, 0.25);
  const wh = cl ? '#161C22' : '#F3F5F6', whR = cl ? '#12181D' : mix('#F3F5F6', BG, 0.25);
  const dk = ' opacity="0.8"';
  const box = (x0, y0, x1, y1, z0, z1) => {
    const b = { x0, y0, x1, y1, z0, z1, h: z1 - z0 };
    b.L = (u, z) => Q(x0 + u * (x1 - x0), y1, z0 + z);
    b.R = (u, z) => Q(x1, y1 - u * (y1 - y0), z0 + z);
    b.faces = (fl, fr, ft, st) => P4([b.L(0, b.h), b.L(1, b.h), b.L(1, 0), b.L(0, 0)], fl, st) + P4([b.R(0, b.h), b.R(1, b.h), b.R(1, 0), b.R(0, 0)], fr, st)
      + (ft ? P4([Q(x0, y0, z1), Q(x1, y0, z1), Q(x1, y1, z1), Q(x0, y1, z1)], ft, st) : '');
    b.rect = (W, u0, u1, za, zb, fill, extra) => P4([W(u0, zb), W(u1, zb), W(u1, za), W(u0, za)], fill, extra);
    b.wins = (za, zb, fl, fr) => { let s = ''; for (let k = 0; k < 3; k++) { const u0 = 0.12 + k * 0.29; s += b.rect(b.L, u0, u0 + 0.18, za, zb, fl) + b.rect(b.R, u0, u0 + 0.18, za, zb, fr); } return s; };
    b.top = () => Q((x0 + x1) / 2, (y0 + y1) / 2, z1);
    return b;
  };
  const cup = (p, col, s, sw) => `<g transform="translate(${f(p[0])} ${f(p[1])}) scale(${s || 1}) translate(-49.5 -38.5)" fill="none" stroke="${col}" stroke-width="${sw || 1.6}" stroke-linecap="round" stroke-linejoin="round"><path d="M42 36.5h13v4.5a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z"/><path d="M55 38h1.5a2.3 2.3 0 0 1 0 4.6H55"/><path d="M45.5 30.5v2.5M48.5 29.5v3.5M51.5 30.5v2.5"/></g>`;
  const awn = (b, zA, n) => {
    let s = '';
    const oL = (u) => Q(b.x0 + u * (b.x1 - b.x0), b.y1 + 0.3, b.z0 + zA - 8), oR = (u) => Q(b.x1 + 0.3, b.y1 - u * (b.y1 - b.y0), b.z0 + zA - 8);
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 1) / n;
      s += P4([b.R(u0, zA), b.R(u1, zA), oR(u1), oR(u0)], k % 2 ? (cl ? '#2B343C' : whR) : SR, edge) + P4([b.L(u0, zA), b.L(u1, zA), oL(u1), oL(u0)], k % 2 ? (cl ? '#384048' : wh) : c, edge);
    }
    return s;
  };
  const line = (a, b, col, w, extra) => `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"${extra || ''}/>`;
  const signCol = cl ? '#5C6670' : c;
  let s = '', b;
  if (id === 'block') {
    b = box(0, 0, 1, 1, 0, 38);
    s = b.faces(SL, SR, c, edge) + b.rect(b.L, 0.6, 0.84, 0, 15, BG, dk) + b.rect(b.L, 0.14, 0.48, 7, 17, BG, dk) + b.rect(b.R, 0.2, 0.8, 7, 17, BG, dk) + cup(b.top(), BG);
  } else if (id === 'tower') {
    b = box(0.14, 0.14, 0.86, 0.86, 0, 58);
    s = b.faces(DL, DR, DT, grey) + [6, 19, 32, 45].map((z) => b.wins(z, z + 8, lit, litR)).join('') + cup(b.top(), signCol);
  } else if (id === 'awning') {
    b = box(0, 0, 1, 1, 0, 36);
    s = b.faces(DL, DR, DT, grey) + b.rect(b.L, 0.08, 0.56, 3, 15, wh) + b.rect(b.L, 0.66, 0.9, 0, 15, cl ? '#161C22' : SL) + b.rect(b.R, 0.12, 0.88, 5, 15, whR) + awn(b, 25, 6) + cup(b.top(), signCol);
  } else if (id === 'gable') {
    b = box(0, 0, 1, 1, 0, 24);
    s = P4([b.L(0, 24), b.L(1, 24), b.L(1, 0), b.L(0, 0)], DL, grey) + P4([Q(1, 1), Q(1, 0), Q(1, 0, 24), Q(1, 0.5, 44), Q(1, 1, 24)], DR, grey)
      + b.rect(b.L, 0.12, 0.5, 5, 16, wh) + b.rect(b.L, 0.62, 0.86, 0, 15, cl ? '#161C22' : SL) + b.rect(b.R, 0.3, 0.7, 6, 16, whR);
    const roof = [Q(-0.03, 1.08, 21.5), Q(1.03, 1.08, 21.5), Q(1.03, 0.5, 44), Q(-0.03, 0.5, 44)];
    s += P4(roof, c, edge) + cup([roof.reduce((n, p) => n + p[0], 0) / 4, roof.reduce((n, p) => n + p[1], 0) / 4], BG);
  } else if (id === 'terrace') {
    b = box(0, 0, 1, 1, 0, 24);
    const up = box(0.06, 0.06, 0.62, 0.62, 24, 46);
    s = b.faces(DL, DR, DT, grey) + b.wins(7, 16, lit, litR) + up.faces(SL, SR, c, edge) + up.rect(up.L, 0.2, 0.8, 6, 15, BG, dk) + up.rect(up.R, 0.2, 0.8, 6, 15, BG, dk)
      + `<polyline points="${pts([Q(0, 1, 29), Q(1, 1, 29), Q(1, 0, 29)])}" fill="none" stroke="${lit}" stroke-width="1.2" stroke-linejoin="round"/>` + line(Q(0, 1, 24), Q(0, 1, 29), lit, 1.2) + line(Q(1, 1, 24), Q(1, 1, 29), lit, 1.2) + line(Q(1, 0, 24), Q(1, 0, 29), lit, 1.2)
      + cup(up.top(), BG);
  } else if (id === 'drum') {
    s = `<path d="M17 42V80A33 16.5 0 0 0 83 80V42Z" fill="${SL}"/><path d="M50 58.5V96.5A33 16.5 0 0 0 83 80V42A33 16.5 0 0 1 50 58.5Z" fill="${BG}" opacity="0.28"/>`
      + `<path d="M17 56A33 16.5 0 0 0 83 56V68A33 16.5 0 0 1 17 68Z" fill="${BG}" opacity="0.8"/><ellipse cx="50" cy="42" rx="33" ry="16.5" fill="${c}" stroke="${BG}" stroke-width="1"/>` + cup([50, 42], BG);
  } else if (id === 'kiosk') {
    b = box(0.22, 0.22, 0.78, 0.78, 0, 27);
    s = b.faces(DL, DR, null, grey) + b.rect(b.L, 0.15, 0.85, 10, 20, wh) + b.rect(b.R, 0.15, 0.85, 10, 20, whR);
    const a = -0.04, e = 1.04;
    s += P4([Q(a, e, 33), Q(e, e, 33), Q(e, e, 29), Q(a, e, 29)], SL, edge) + P4([Q(e, e, 33), Q(e, a, 33), Q(e, a, 29), Q(e, e, 29)], SR, edge);
    for (let k = 0; k < 6; k++) { const xa = a + k * (e - a) / 6, xb = a + (k + 1) * (e - a) / 6; s += P4([Q(xa, a, 33), Q(xb, a, 33), Q(xb, e, 33), Q(xa, e, 33)], k % 2 ? (cl ? '#384048' : wh) : c, edge); }
  } else if (id === 'arcade') {
    b = box(0, 0, 1, 1, 0, 36);
    s = b.faces(DL, DR, DT, grey);
    const arch = (W, u0, u1, fill) => { const uc = (u0 + u1) / 2, r = (u1 - u0) / 2, p = [W(u0, 0), W(u0, 11)]; for (let d = 150; d >= 30; d -= 30) p.push(W(uc + r * Math.cos(d * Math.PI / 180), 11 + 7 * Math.sin(d * Math.PI / 180))); p.push(W(u1, 11), W(u1, 0)); return P4(p, fill); };
    for (let k = 0; k < 3; k++) { const u0 = 0.08 + k * 0.3; s += arch(b.L, u0, u0 + 0.24, lit) + arch(b.R, u0, u0 + 0.24, litR) + b.rect(b.L, u0 + 0.05, u0 + 0.19, 24, 30, lit) + b.rect(b.R, u0 + 0.05, u0 + 0.19, 24, 30, litR); }
    s += cup(b.top(), signCol);
  } else if (id === 'roastery') {
    b = box(0, 0, 1, 1, 0, 22);
    s = P4([Q(1, 1), Q(1, 0), Q(1, 0, 22), Q(1, 1, 22)], DR, grey);
    for (let k = 0; k < 3; k++) { const xa = k / 3, xb = (k + 1) / 3; s += P4([Q(xa, 0, 34), Q(xb, 0, 22), Q(xb, 1, 22), Q(xa, 1, 34)], c, edge); }
    s += P4([Q(0, 1), Q(1, 1), Q(1, 1, 22), Q(2 / 3, 1, 34), Q(2 / 3, 1, 22), Q(1 / 3, 1, 34), Q(1 / 3, 1, 22), Q(0, 1, 34)], DL, grey)
      + b.rect(b.L, 0.12, 0.42, 0, 15, cl ? '#161C22' : SL) + b.rect(b.L, 0.54, 0.88, 6, 15, wh) + b.rect(b.R, 0.15, 0.85, 6, 15, whR);
  } else if (id === 'rooftop') {
    b = box(0, 0, 1, 1, 0, 30);
    s = b.faces(DL, DR, DT, grey) + b.wins(8, 18, lit, litR)
      + line([50, 50], [50, 34], cl ? '#5C6670' : '#F3F5F6', 1.4) + `<path d="M30 40L50 27L70 40A20 7 0 0 1 30 40Z" fill="${c}" stroke="${BG}" stroke-width="1" stroke-linejoin="round"/><path d="M50 27L70 40A20 7 0 0 1 50 47Z" fill="${BG}" opacity="0.25"/>`
      + `<polyline points="${pts([Q(0, 1, 35), Q(1, 1, 35), Q(1, 0, 35)])}" fill="none" stroke="${lit}" stroke-width="1.2" stroke-linejoin="round"/>` + line(Q(0, 1, 30), Q(0, 1, 35), lit, 1.2) + line(Q(1, 1, 30), Q(1, 1, 35), lit, 1.2) + line(Q(1, 0, 30), Q(1, 0, 35), lit, 1.2);
  } else if (id === 'container') {
    b = box(0, 0.2, 1, 0.8, 0, 26);
    s = b.faces(SL, SR, c, edge);
    for (let k = 1; k < 10; k++) s += line(b.L(k / 10, 2), b.L(k / 10, 24), BG, 1, ' opacity="0.3"');
    s += b.rect(b.R, 0.12, 0.88, 2, 22, BG, ' opacity="0.85"') + b.rect(b.R, 0.3, 0.7, 8, 16, whR) + cup(b.top(), BG);
  } else {
    const back = box(0, 0, 1, 0.45, 0, 30), side = box(0, 0.45, 0.45, 1, 0, 22);
    s = back.faces(DL, DR, c, edge) + back.rect(back.L, 0.52, 0.7, 8, 18, lit) + back.rect(back.L, 0.78, 0.96, 8, 18, lit) + back.rect(back.R, 0.25, 0.75, 8, 18, litR) + cup(back.top(), BG, 0.85)
      + side.faces(DL, DR, c, edge) + side.rect(side.L, 0.2, 0.8, 6, 15, lit) + side.rect(side.R, 0.3, 0.7, 0, 14, litR);
    const t = Q(0.8, 0.74), tb = Q(0.62, 0.88);
    s += `<ellipse cx="${f(tb[0])}" cy="${f(tb[1])}" rx="5" ry="2.5" fill="${lit}"/>` + line(t, [t[0], t[1] - 7], '#1F3A30', 1.2) + `<circle cx="${f(t[0])}" cy="${f(t[1] - 10)}" r="6" fill="#12211C" stroke="#1F3A30" stroke-width="1"/>`;
  }
  return `<g transform="translate(${f(cx - 50 * K)} ${f(cy - 88 * K)}) scale(${K.toFixed(4)})" opacity="${o.op}">`
    + '<polygon points="3,88 50,64.5 97,88 50,111.5" fill="#0E1318" stroke="#384048" stroke-opacity="0.8" stroke-width="1" stroke-linejoin="round"/>'
    + s
    + (o.selected ? `<ellipse cx="50" cy="90" rx="53" ry="25" fill="none" stroke="${cl ? '#8B96A0' : c0}" stroke-width="1.6" stroke-dasharray="4 4"/>` : '')
    + mods(id, o)
    + '</g>';
}

function cafe8(id, cx, cy, c0, o) {
  const s = CAFE8.draw(id, c0, o.closed, o.paint), at = `transform="translate(${f(cx - 50 * K)} ${f(cy - 88 * K)}) scale(${K.toFixed(4)})"`;
  // a flat dark copy underneath, so a dimmed café never shows the buildings behind it
  const under = +o.op < 1 ? `<g ${at} opacity="${(o.base === undefined ? 1 : o.base).toFixed(3)}"><polygon points="3,88 50,64.5 97,88 50,111.5" fill="#090C10"/>${s.replace(/(fill|stroke)="#[0-9A-Fa-f]{6}"/g, '$1="#090C10"').replace(/<[^>]* opacity="0\.[01]\d*"[^>]*\/>/g, '')}</g>` : '';
  return under + `<g ${at} opacity="${o.op}">`
    + '<polygon points="3,88 50,64.5 97,88 50,111.5" fill="#161C22" stroke="#384048" stroke-width="1" stroke-linejoin="round"/>' + s
    + (o.selected ? `<ellipse cx="50" cy="90" rx="53" ry="25" fill="none" stroke="${o.closed ? '#8B96A0' : c0}" stroke-width="1.6" stroke-dasharray="4 4"/>` : '')
    + mods(id, o) + '</g>';
}

// ---------- modifiers: what is true of a café right now, drawn on top of any icon ----------
// Two ways to show each: in the scene (a flag, a star, lights, people) or as a small badge.
const MODS = ['new', 'popular', 'top', 'busy', 'reward', 'event', 'closing'];
const MOD_NAME = { new: 'New', popular: 'Popular', top: 'Top rated', busy: 'Busy now', reward: 'Reward ready', event: 'Event tonight', closing: 'Closing soon' };
const MOD_RULE = { new: 'Fewer than 5 reviews, so no rank yet', popular: 'Most check-ins this month in its area', top: 'Top three in its neighbourhood ranking', busy: 'Many check-ins in the last hour', reward: 'You hold an unused reward here', event: 'A community event here tonight, always shown', closing: 'Closes in 30 minutes or less' };
const MOD_SCENE = { new: 'A flag on the roof', popular: 'String lights around the lot', top: 'A star on the roof', busy: 'People queueing on the pavement', reward: 'A pink spark above', event: "The community's mark, above the label", closing: 'An amber edge on the lot' };
const ANCH_R = { block: [85, 42], tower: [75.2, 22], awning: [85, 44], gable: [68.6, 45.3], terrace: [69.6, 28.4], drum: [83, 42], kiosk: [87.8, 47], arcade: [85, 44], roastery: [73.3, 40.2], rooftop: [85, 45], container: [78, 57.5], courtyard: [85, 50] };
const ANCH_L = { block: [15, 42], tower: [24.8, 22], awning: [15, 44], gable: [31.4, 26.7], terrace: [30.4, 28.4], drum: [17, 42], kiosk: [12.2, 47], arcade: [15, 44], roastery: [15, 46], rooftop: [15, 45], container: [22, 50.5], courtyard: [34.3, 40.4] };
Object.assign(ANCH_R, CAFE8.ANCH_R); Object.assign(ANCH_L, CAFE8.ANCH_L);
const AMBER = '#F2B66D';
function starPts(cx, cy, r) { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return pts(p); }
function modTile(kind, slot) {
  const x = slot ? -2 : 82, y = 2;
  const col = kind === 'reward' ? '#FF7ABF' : kind === 'closing' ? AMBER : kind === 'event' ? '#F3F5F6' : '#74E4DF';
  const g = {
    new: '<path d="M6.5 16V4.5M6.5 5h8l-2.2 2.8 2.2 2.8h-8"/>',
    popular: '<path d="M10 3.8c.6 3 4 4.2 4 8a4 4 0 0 1-8 0c0-1.8.9-2.8 1.8-3.8.1 1.4.8 2.1 1.5 2.3C9.9 8 9 6 10 3.8z"/>',
    top: `<polygon points="${starPts(10, 10.4, 6)}"/>`,
    busy: '<circle cx="8" cy="7.6" r="2.1"/><path d="M4.2 15.4c0-2.6 1.6-4.2 3.8-4.2s3.8 1.6 3.8 4.2"/><circle cx="13.8" cy="8.4" r="1.6"/><path d="M13.6 11.4c1.5.3 2.5 1.6 2.5 3.6"/>',
    reward: '<rect x="5" y="9" width="10" height="7" rx="1"/><path d="M4 6.8h12v2.2H4zM10 6.8V16M10 6.8C8.6 4 6 4.4 6.6 6.8M10 6.8c1.4-2.8 4-2.4 3.4 0"/>',
    event: '<rect x="4.8" y="5.4" width="10.4" height="10.2" rx="1.6"/><path d="M4.8 9h10.4M7.8 4v2.8M12.2 4v2.8"/>',
    closing: '<circle cx="10" cy="10" r="5.6"/><path d="M10 6.8V10l2.1 1.4"/>'
  }[kind];
  return `<g transform="translate(${x} ${y})"><rect x="0" y="0" width="20" height="20" rx="5" fill="#161C22" stroke="#384048" stroke-width="1"/><g fill="none" stroke="${col}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${g}</g></g>`;
}
function modScene(kind, id, slot) {
  const BG = '#090C10', W = '#F3F5F6', C = '#74E4DF';
  if (kind === 'new') { const [x, y] = ANCH_R[id]; return `<path d="M${f(x)} ${f(y)}V${f(y - 24)}" stroke="${W}" stroke-width="1.6" stroke-linecap="round"/><polygon points="${pts([[x, y - 24], [x + 17, y - 19], [x, y - 14]])}" fill="${C}" stroke="${BG}" stroke-width="1" stroke-linejoin="round"/>`; }
  if (kind === 'top') { const [x, y] = ANCH_L[id]; return `<path d="M${f(x)} ${f(y)}V${f(y - 9)}" stroke="${W}" stroke-width="1.4" stroke-linecap="round"/><polygon points="${starPts(x, y - 17, 10)}" fill="${C}" stroke="${BG}" stroke-width="1" stroke-linejoin="round"/>`; }
  if (kind === 'popular') {
    const posts = [[4, 88], [50, 111], [96, 88]], h = 15; let s = '';
    posts.forEach(([x, y]) => { s += `<path d="M${x} ${y}V${y - h}" stroke="#5C6670" stroke-width="1.2" stroke-linecap="round"/>`; });
    for (let k = 0; k < 2; k++) {
      const a = [posts[k][0], posts[k][1] - h], b = [posts[k + 1][0], posts[k + 1][1] - h], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 9];
      s += `<path d="M${a[0]} ${a[1]}Q${f(m[0])} ${f(m[1])} ${b[0]} ${b[1]}" fill="none" stroke="#5C6670" stroke-width="1"/>`;
      for (let j = 1; j <= 5; j++) { const t = j / 6, u = 1 - t; s += `<circle cx="${f(u * u * a[0] + 2 * u * t * m[0] + t * t * b[0])}" cy="${f(u * u * a[1] + 2 * u * t * m[1] + t * t * b[1] + 1.4)}" r="1.7" fill="${W}"/>`; }
    }
    return s;
  }
  if (kind === 'busy') { let s = ''; [[6, 93.5], [15.5, 98.3], [25, 103], [34.5, 107.8]].forEach(([x, y]) => { s += `<rect x="${f(x - 2.4)}" y="${f(y - 7.5)}" width="4.8" height="7.5" rx="2.2" fill="${W}" stroke="${BG}" stroke-width="1.4"/><circle cx="${x}" cy="${f(y - 10.4)}" r="2.6" fill="${W}" stroke="${BG}" stroke-width="1.4"/>`; }); return s; }
  if (kind === 'closing') return `<polyline points="3,88 50,111.5 97,88" fill="none" stroke="${AMBER}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const x = slot ? 18 : 82;
  if (kind === 'reward') return `<path d="M${x} 2l2.2 6.3 6.3 2.2-6.3 2.2L${x} 19l-2.2-6.3-6.3-2.2 6.3-2.2z" fill="#FF7ABF"/>`;
  return `<circle cx="${x}" cy="12" r="9.5" fill="${BG}" stroke="${W}" stroke-width="2.2"/><text x="${x}" y="15.2" text-anchor="middle" font-family="Lora, Georgia, serif" font-weight="500" font-size="8.5" fill="${W}">MN</text>`;
}
function mods(id, o) {
  const list = (o.reward ? ['reward'] : []).concat(o.mods || []).filter((k, i, a) => a.indexOf(k) === i).slice(0, 2);
  let fl = list.includes('new') ? 1 : 0;
  return list.map((k, i) => o.modStyle === 'badge' ? modTile(k, i) : modScene(k, id, (k === 'reward' || k === 'event') ? fl++ : 0)).join('');
}

// ---------- the map: cafés on the D57 rows, the neighbourhood drawn cell by cell ----------
// One cell is one 96 by 48 ground diamond of the live map's grid. A café takes a whole cell.
// Every other cell holds a building, trees or an empty lot, chosen from the cell's own
// number, so the neighbourhood is the same on every board and moves with the cafés.
function scene(o) {
  const { W, mapH, list, pos, F, ev = {}, noLoc = false, ls = 1, shapes = false, style = null, icons = false, look = false } = o;
  const n = W >= 384 ? 4 : 3;
  const left = Math.round((W - (n - 1) * 96) / 2);
  const pat = n === 4 ? [1, 2, 0, 3, 1, 2, 3, 0, 2, 1] : [1, 2, 0, 2, 1, 2, 0, 1, 2, 1];
  const ox = left, oy = F + 96 * pos - 24;
  let rm = null; // squeezes what stands on a lot beside a main road
  const P = (x, y, z = 0) => { if (rm) { x = rm.X + rm.x0 + (x - rm.X - 0.11) / 0.78 * (1 - rm.x0 - rm.x1); y = rm.Y + rm.y0 + (y - rm.Y - 0.11) / 0.78 * (1 - rm.y0 - rm.y1); } return [ox + (x - y) * 48, oy + (x + y) * 24 - z]; };
  // main roads: room for cars on the road and people on the pavement. None of these lines ever touches a café's lot,
  // in four columns or three. No trees, lamps or buildings stand on them.
  const RX = [3, -1, -10, -15], RY = [-6, -10, -16], ROAD = 0.21, WALK = 0.31, SIDE = 0.34;
  const cells = new Map();
  const key = (x, y) => x + ',' + y;
  list.forEach((c, i) => { const p = pat[i % 10]; cells.set(key(p - 2 * i, -p - 2 * i), Object.assign({}, c, { i })); });
  const has = (x, y) => cells.has(key(x, y));
  const focus = clamp(Math.round(pos), 0, Math.max(0, list.length - 1));
  const G = 0.11;

  let pads = '', lamps = '', walks = '', roads = '', dashes = '';
  const objs = [], labels = [], marks = [];
  const box = (x, y, w, d, h, R) => {
    const top = [P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)];
    const lf = [P(x, y + d), P(x + w, y + d), P(x + w, y + d, h), P(x, y + d, h)];
    const rf = [P(x + w, y), P(x + w, y + d), P(x + w, y + d, h), P(x + w, y, h)];
    let s = `<polygon points="${pts(lf)}" fill="#12181D" stroke="#262E35" stroke-width="0.8" stroke-linejoin="round"/><polygon points="${pts(rf)}" fill="#0E1317" stroke="#262E35" stroke-width="0.8" stroke-linejoin="round"/><polygon points="${pts(top)}" fill="#182026" stroke="#2A333B" stroke-width="0.8" stroke-linejoin="round"/>`;
    // a few lit windows, on floors 7px apart
    const floors = Math.floor((h - 6) / 7);
    const wn = floors > 0 ? Math.floor(R() * 3.2) : 0;
    for (let k = 0; k < wn; k++) {
      const z = 3 + Math.floor(R() * floors) * 7;
      const op = f(0.2 + R() * 0.3);
      if (R() < 0.62) {
        const u = 0.06 + Math.floor(R() * Math.max(1, (w - 0.16) / 0.11)) * 0.11;
        s += `<polygon points="${pts([P(x + u, y + d, z), P(x + u + 0.07, y + d, z), P(x + u + 0.07, y + d, z + 4.5), P(x + u, y + d, z + 4.5)])}" fill="#F3F5F6" opacity="${op}"/>`;
      } else {
        const u = 0.06 + Math.floor(R() * Math.max(1, (d - 0.16) / 0.11)) * 0.11;
        s += `<polygon points="${pts([P(x + w, y + u, z), P(x + w, y + u + 0.07, z), P(x + w, y + u + 0.07, z + 4.5), P(x + w, y + u, z + 4.5)])}" fill="#F3F5F6" opacity="${f(op * 0.7)}"/>`;
      }
    }
    return s;
  };
  const trees = (x, y, w, d, R, count) => {
    const t = [];
    for (let k = 0; k < count; k++) t.push([x + 0.1 + R() * (w - 0.2), y + 0.1 + R() * (d - 0.2), 4 + R() * 2.2]);
    t.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
    return t.map(([tx, ty, r]) => { const [sx, sy] = P(tx, ty); return `<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(sx)}" y2="${f(sy - 6)}" stroke="#1F3A30" stroke-width="1"/><circle cx="${f(sx)}" cy="${f(sy - 8)}" r="${f(r)}" fill="#12211C" stroke="#1F3A30" stroke-width="1"/>`; }).join('');
  };

  for (let X = -60; X <= 60; X++) for (let Y = -60; Y <= 60; Y++) {
    const [cx, cy] = P(X + 0.5, Y + 0.5);
    if (cx < -56 || cx > W + 56 || cy < -34 || cy > mapH + 90) continue;
    const fade = cy < 70 ? clamp((cy + 30) / 100, 0, 1) : 1;
    if (fade <= 0) continue;
    const fo = fade < 1 ? ` opacity="${fade.toFixed(2)}"` : '';
    const R = rng(hash(X, Y));
    const edge = { x0: RX.includes(X) ? SIDE : G, x1: RX.includes(X + 1) ? SIDE : G, y0: RY.includes(Y) ? SIDE : G, y1: RY.includes(Y + 1) ? SIDE : G };
    {
      const strip = (ax, half, col) => { const q = ax === 'x' ? [P(X - half, Y), P(X + half, Y), P(X + half, Y + 1), P(X - half, Y + 1)] : [P(X, Y - half), P(X + 1, Y - half), P(X + 1, Y + half), P(X, Y + half)]; const c = mix(col, T.bg, 1 - fade); return `<polygon points="${pts(q)}" fill="${c}" stroke="${c}" stroke-width="0.6"/>`; };
      const dash = (a, b) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#384048" stroke-width="1" opacity="${(0.95 * fade).toFixed(2)}"/>`;
      if (RX.includes(X)) { walks += strip('x', WALK, '#1A2128'); roads += strip('x', ROAD, '#0B0F14'); if (!RY.includes(Y)) dashes += dash(P(X, Y + 0.3), P(X, Y + 0.45)); if (!RY.includes(Y + 1)) dashes += dash(P(X, Y + 0.65), P(X, Y + 0.8)); }
      if (RY.includes(Y)) { walks += strip('y', WALK, '#1A2128'); roads += strip('y', ROAD, '#0B0F14'); if (!RX.includes(X)) dashes += dash(P(X + 0.3, Y), P(X + 0.45, Y)); if (!RX.includes(X + 1)) dashes += dash(P(X + 0.65, Y), P(X + 0.8, Y)); }
    }
    // street lamps on every other crossing: they fall on a side corner of each café's lot
    if (((X % 2) + 2) % 2 === 0 && ((Y % 2) + 2) % 2 === 1 && !RX.includes(X) && !RY.includes(Y)) {
      const [lx, ly] = P(X, Y);
      lamps += `<g${fo}><circle cx="${f(lx)}" cy="${f(ly)}" r="5" fill="#F3F5F6" opacity="0.07"/><circle cx="${f(lx)}" cy="${f(ly)}" r="1.1" fill="#F3F5F6" opacity="0.55"/></g>`;
    }
    const cafe = cells.get(key(X, Y));
    const pad = `<polygon points="${pts([P(X + edge.x0, Y + edge.y0), P(X + 1 - edge.x1, Y + edge.y0), P(X + 1 - edge.x1, Y + 1 - edge.y1), P(X + edge.x0, Y + 1 - edge.y1)])}" fill="#0E1318" stroke="#384048" stroke-opacity="0.55" stroke-width="1"${fo}/>`;
    if (cafe) {
      const d = cafe.i - pos;
      const dim = 1 - 0.5 * Math.min(1, Math.abs(d));
      const past = d < 0 ? Math.max(0, 1 + d * 1.4) : 1;
      const op = dim * past * fade;
      if (op <= 0.01 || cy > mapH - 14) { pads += pad; continue; }
      const isF = cafe.i === focus;
      const closed = cafe.st === 'closed';
      const col = closed ? T.muted : TONE[cafe.tone];
      const ho = { op: op.toFixed(3), base: past * fade, paint: cafe.paint, selected: isF, closed, reward: cafe.st === 'reward', shape: shapes ? cafe.shape : 'box', mods: cafe.mods, modStyle: o.modStyle };
      if (!o.ghost) objs.push({ z: X + Y, s: icons ? icon(cafe.icon, cx, cy, TONE[cafe.tone], ho) : style ? marker(style, cx, cy, TONE[cafe.tone], ho) : hut(cx, cy, TONE[cafe.tone], ho) });
      const e = ev[cafe.id];
      const extra = e && e.when ? e.when : (noLoc ? '' : cafe.walk);
      const text = closed ? cafe.name + ' · Closed' : (isF || !extra ? cafe.name : cafe.name + ' · ' + extra);
      const w = Math.round(tw(text, 13 * ls, 0.57) + 22 + ((look ? cafe.diamond || cafe.tone === 'lime' : cafe.diamond) ? 15 : 0));
      const lx = clamp(cx, 8 + w / 2, W - 8 - w / 2);
      const fill = isF && !closed;
      const chal = look ? (cafe.diamond || cafe.tone === 'lime') : cafe.diamond;
      const lop = look ? past * fade : op, lcol = look && !isF ? mix(col, T.bg, 0.18) : col;
      const dia = look && cafe.tone === 'lime' ? (fill ? T.bg : lcol) : T.lime;
      labels.push(`<span style="position: absolute; left: ${f(lx)}px; top: ${f(cy - 78)}px; transform: translate(-50%, -100%); white-space: nowrap; padding: 4px 10px; border: 1px solid ${closed ? T.line : lcol}; border-radius: 10px; background: ${fill ? col : T.bg}; color: ${fill ? T.bg : lcol}; font-size: ${f(13 * ls)}px; line-height: ${f(18 * ls)}px; font-weight: ${fill ? 600 : 400}; font-variant-numeric: tabular-nums; opacity: ${lop.toFixed(3)};">${chal ? `<span aria-hidden="true" style="display: inline-block; width: 7px; height: 7px; background: ${dia}; ${fill ? `border: 1px solid ${T.bg}; box-sizing: border-box; ` : ''}transform: rotate(45deg); margin-right: 8px; vertical-align: 1px;"></span>` : ''}${text}</span>`);
      if (e) {
        const rowW = e.marks.length * 32 + (e.marks.length - 1) * 4 + (e.more ? 36 : 0);
        const lt = cy - 78 - (18 * ls + 10);
        // no room above the label: the mark sits beside it, without a stem
        const beside = look && lt - 44 < 4;
        const mx = beside ? (lx + w / 2 + 6 + rowW <= W - 8 ? lx + w / 2 + 6 : lx - w / 2 - 6 - rowW) : clamp(cx - rowW / 2, 8, W - 8 - rowW);
        const top = beside ? lt + (18 * ls + 10) / 2 + 28 : lt;
        const mop = e.marks[0].dim ? 0.5 : 1, mb = e.tonight || look ? past * fade : op;
        if (!beside) marks.push(`<span aria-hidden="true" style="position: absolute; left: ${f(cx - 1)}px; top: ${f(top - 12)}px; width: 2px; height: 12px; background: ${T.text}; opacity: ${(mb * mop).toFixed(3)};"></span>`);
        if (e.more) marks.push(`<span role="img" aria-label="${e.more} more event${e.more > 1 ? 's' : ''} at ${cafe.name}" style="position: absolute; left: ${f(mx + e.marks.length * 36)}px; top: ${f(top - 44)}px; min-width: 32px; height: 32px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border-radius: 10px; background: ${T.inner}; color: ${T.text}; font-size: 13px; font-weight: 600; opacity: ${mb.toFixed(3)};">+${e.more}</span>`);
        e.marks.forEach((m, k) => marks.push(`<span role="img" aria-label="${m.aria}" style="position: absolute; left: ${f(mx + k * 36)}px; top: ${f(top - 44)}px; width: 32px; height: 32px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid ${T.text}; background: ${T.bg}; color: ${T.text}; font-family: ${LORA}; font-weight: 500; font-size: 12px; line-height: 1; letter-spacing: 0.5px; opacity: ${(mb * (m.dim ? 0.5 : 1)).toFixed(3)};">${m.initials}</span>`));
      }
      continue;
    }
    pads += pad;
    // keep the ground low in front of a café, and quiet right behind it
    const inFront = has(X - 1, Y) || has(X, Y - 1) || has(X - 1, Y - 1);
    const nearFront = has(X - 2, Y - 1) || has(X - 1, Y - 2);
    const behind = has(X + 1, Y) || has(X, Y + 1) || has(X + 1, Y + 1);
    const r = R();
    let s = '';
    rm = Object.assign({ X, Y }, edge);
    if (inFront) {
      // only a few trees, on the side of the lot away from the café
      const x0 = has(X - 1, Y) || has(X - 1, Y - 1) ? 0.5 : G, y0 = has(X, Y - 1) || has(X - 1, Y - 1) ? 0.5 : G;
      if (r < 0.7) s = trees(X + x0, Y + y0, 1 - G - x0, 1 - G - y0, R, 1 + Math.floor(R() * 2));
    } else if (r < 0.52) {
      // one building, smaller than its lot
      const w = 0.44 + R() * 0.22, d = 0.44 + R() * 0.22;
      const bx = X + G + 0.05 + R() * (1 - 2 * G - 0.1 - w), by = Y + G + 0.05 + R() * (1 - 2 * G - 0.1 - d);
      let h = 8 + R() * 16 + (R() > 0.85 ? 12 : 0);
      if (behind) h = Math.min(h, 14);
      if (nearFront) h = Math.min(h, 16);
      s = box(bx, by, w, d, h, R);
    } else if (r < 0.66) {
      const cap = behind ? 14 : nearFront ? 16 : 99;
      const h1 = Math.min(cap, 7 + R() * 16), h2 = Math.min(cap, 7 + R() * 16);
      s = R() < 0.5
        ? box(X + 0.17, Y + 0.2, 0.28, 0.58, h1, R) + box(X + 0.55, Y + 0.2, 0.28, 0.58, h2, R)
        : box(X + 0.2, Y + 0.17, 0.58, 0.28, h1, R) + box(X + 0.2, Y + 0.55, 0.58, 0.28, h2, R);
    } else if (r < 0.86) {
      s = trees(X + G, Y + G, 1 - 2 * G, 1 - 2 * G, R, 2 + Math.floor(R() * 3));
    }
    rm = null;
    if (s) objs.push({ z: X + Y, s: fade < 1 ? `<g${fo}>${s}</g>` : s });
  }
  objs.sort((a, b) => a.z - b.z);
  const svg = `<svg width="${W}" height="${f(mapH)}" viewBox="0 0 ${W} ${f(mapH)}" aria-hidden="true" style="position: absolute; left: 0; top: 0;"><defs><filter id="halo" x="-80%" y="-120%" width="260%" height="340%"><feGaussianBlur stdDeviation="14"/></filter></defs>${pads}${walks}${roads}${dashes}${lamps}${o.under || ''}${objs.map((q) => q.s).join('')}</svg>`;
  return { svg, labels: labels.join('\n') + '\n' + marks.join('\n'), focus, P, RX, RY, ROAD, WALK };
}

// ---------- chrome, as on the live canvas ----------
const ICON = (d, col, size) => `<svg width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink: 0;"><path d="${d}"/></svg>`;
function headerH(hs) { return 44 + 48 + 4 + 20 * hs + 12 + Math.max(48, 18 * hs + 20) + 8; }
function header(W, o) {
  const g = W <= 360 ? 16 : 20, hs = o.hs || 1;
  const chip = (t) => {
    const on = t === o.on;
    return `<button type="button" aria-pressed="${on}" style="min-height: 48px; flex-shrink: 0; padding: 0; border: 0; background: transparent; display: flex; align-items: center;"><span style="display: block; padding: 10px 12px; border-radius: 10px; background: ${on ? T.text : T.inner}; color: ${on ? T.bg : T.text}; font-size: ${f(13 * hs)}px; line-height: ${f(18 * hs)}px; font-weight: ${on ? 600 : 400}; white-space: nowrap;">${t}</span></button>`;
  };
  const ib = (label, d, col) => `<button type="button" aria-label="${label}" style="width: 48px; height: 48px; flex-shrink: 0; border: 0; background: transparent; border-radius: 16px; display: flex; align-items: center; justify-content: center;">${ICON(d, col || T.text)}</button>`;
  const locate = o.noLoc
    ? ib('Location is off. Turn on location', 'M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 2v3M12 19v3M2 12h3M19 12h3M4 4l16 16', T.muted)
    : ib('Back to the nearest café', 'M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 2v3M12 19v3M2 12h3M19 12h3');
  return `<header style="position: absolute; left: 0; top: 0; width: ${W}px; height: ${f(headerH(hs))}px; box-sizing: border-box; padding-top: 44px; background: ${T.bg}; display: flex; flex-direction: column;">
  <div style="height: 48px; flex-shrink: 0; padding: 0 8px 0 ${g}px; display: flex; align-items: center; justify-content: space-between;">
    <div style="display: flex; align-items: center; gap: 10px;">${ICON('M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2', T.text, 24)}<span style="font-size: ${f(18 * hs)}px; line-height: ${f(24 * hs)}px; white-space: nowrap;">Explore cafés</span></div>
    <div style="display: flex; align-items: center;">${ib(o.listLabel || 'Show as a ranked list', 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01')}${ib('Notifications', 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0')}</div>
  </div>
  <p style="margin: 4px ${g}px 0; font-size: ${f(14 * hs)}px; line-height: ${f(20 * hs)}px; color: ${T.muted}; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden;">${o.sub}</p>
  <div style="margin-top: 12px; padding: 0 8px 0 ${g}px; display: flex; align-items: center; gap: 8px;">
    <div style="flex: 1; min-width: 0; overflow: hidden; display: flex; gap: 8px;">${chip('Open now')}${chip('My cards')}${chip('Events')}</div>
    ${locate}
  </div>
</header>`;
}
function cups(have, total) {
  let s = '';
  for (let i = 0; i < total; i++) {
    const punched = i < have, next = i === have;
    const stroke = punched ? T.pink : next ? T.text : T.muted;
    s += `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${punched ? '' : `<path d="M3.75 10.5h12.5v6.5a3.25 3.25 0 0 1-3.25 3.25H7A3.25 3.25 0 0 1 3.75 17Z" fill="${T.grey}" stroke="none"/>`}<path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M17 8h1a4 4 0 1 1 0 8h-1"/></svg>`;
  }
  return `<span role="img" aria-label="${have} of ${total} punches" style="display: flex; gap: 3px; align-items: center; flex-shrink: 0;">${s}</span>`;
}
const cardOpen = (label, gap) => `<section aria-label="${label}" style="position: absolute; left: 16px; right: 16px; bottom: 100px; box-sizing: border-box; padding: 10px 20px 18px; background: ${T.surface}; border-radius: 24px; box-shadow: 0 -12px 32px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: ${gap}px;">
  <div style="align-self: center; width: 36px; height: 4px; border-radius: 2px; background: ${T.line}; margin-bottom: ${gap === 6 ? 8 : 0}px;"></div>`;
// the card for the café in focus; sc = { h: heading scale, b: body scale }
function cafeCard(c, meta, sc) {
  return cardOpen('Café in focus', 6) + `
  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px;">
    <h1 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: ${f(30 * sc.h)}px; line-height: ${f(36 * sc.h)}px;">${c.name}</h1>
    ${ICON('m18 15-6-6-6 6', T.text)}
  </div>
  <p style="margin: 0; font-size: ${f(14 * sc.b)}px; line-height: ${f(20 * sc.b)}px; color: ${T.muted}; font-variant-numeric: tabular-nums;">${meta}</p>
  <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px;">${c.cups ? cups(c.cups[0], c.cups[1]) : ''}<span style="font-size: ${f(13 * sc.b)}px; line-height: ${f(18 * sc.b)}px; font-weight: 600; color: ${TONE[c.tone]}; font-variant-numeric: tabular-nums;">${c.note}</span></div>
</section>`;
}
function cafeCardH(c, meta, W, sc) {
  const inner = W - 32 - 40;
  const nameH = Math.max(48, Math.ceil(tw(c.name, 30 * sc.h, 0.5) / (inner - 30)) * 36 * sc.h);
  const metaH = Math.ceil(tw(meta, 14 * sc.b, 0.5) / inner) * 20 * sc.b;
  const cupsW = c.cups ? c.cups[1] * 17 - 3 : 0;
  const noteW = tw(c.note, 13 * sc.b, 0.5);
  const noteLines = Math.ceil(noteW / inner);
  const oneRow = cupsW + (cupsW ? 10 : 0) + noteW <= inner;
  const noteH = oneRow ? Math.max(18 * sc.b, cupsW ? 14 : 0) : (cupsW ? 14 + 4 : 0) + noteLines * 18 * sc.b;
  return 10 + 4 + 8 + 6 + nameH + 6 + metaH + 6 + noteH + 18;
}
function tabbar(W) {
  const tabs = [
    ['Home', 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
    ['Explore', 'M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4zM9 4v13M15 6.5v13'],
    ['Communities', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'],
    ['Wallet', 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3v2a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M21 13v4'],
    ['Leaderboard', 'M9 21V9h6v12M3 21v-7h6M15 21v-4h6v4M2 21h20M12 3l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 5.1l2-.3z']
  ];
  return `<nav aria-label="Main" style="position: absolute; left: 0; bottom: 0; width: ${W}px; height: 84px; box-sizing: border-box; padding: 6px 4px 20px; background: ${T.surface}; border-top: 1px solid ${T.line}; display: flex;">`
    + tabs.map(([t, d]) => {
      const on = t === 'Explore';
      return `<a href="${{ Home: 'Home', Explore: 'LitBlock', Communities: 'Communities', Wallet: 'Wallet', Leaderboard: 'Club' }[t]}.dc.html" ${on ? 'aria-current="page" ' : ''}style="flex: 1; min-width: 0; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; text-decoration: none; border-radius: 16px;">${ICON(d, on ? T.text : T.muted, 24)}<span style="font-size: 12px; line-height: 16px; letter-spacing: -0.1px; white-space: nowrap; color: ${on ? T.text : T.muted}; font-weight: ${on ? 600 : 400};">${t}</span></a>`;
    }).join('') + '</nav>';
}
function page(title, W, H, inner) {
  let html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;500;600;700&family=Lora:wght@400;500;600&display=swap" rel="stylesheet">
<style>body{margin:0;background:${T.bg}}button{font:inherit;color:inherit;cursor:pointer}</style>
</helmet>
<div style="position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: ${T.bg}; color: ${T.text}; font-family: ${SANS};">
${inner}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${W},"height":${H}}}'>
class Component extends DCLogic {
  renderVals() { return {}; }
}
</script>
</body>
</html>
`;
  // The board format wants every non-void element closed explicitly.
  html = html.replace(/<([a-zA-Z][a-zA-Z0-9]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)\s*\/>/g, '<$1$2></$1>');
  return html;
}

// ---------- one Explore board ----------
function board(o) {
  const W = o.W || 390, H = o.H || 844;
  const hs = o.hs || 1, sc = o.sc || { h: 1, b: 1 };
  const hH = headerH(hs);
  const mapH = H - hH - 84;
  const list = o.list;
  const pos = o.focus || 0;
  const fc = list[pos];
  const noLoc = !!o.noLoc;
  const meta = fc ? (noLoc ? fc.hours + ' · #' + fc.rank + ' in Gulberg' : fc.walk + ' walk · ' + fc.hours) + ' · ' + (pos + 1) + ' of ' + list.length : '';
  let F, card = '';
  if (o.sheet) F = H - 388 - hH - 30;
  else if (o.card) { F = o.F; card = o.card; }
  else {
    const ch = cafeCardH(fc, meta, W, sc);
    F = Math.max(112 + (18 * (o.ls || 1) - 18), H - 100 - ch - 102 - hH);
    card = cafeCard(fc, meta, sc);
  }
  const sn = scene({ W, mapH, list, pos, F, ev: o.ev, noLoc, ls: o.ls || 1, shapes: !!o.shapes, style: o.style, icons: !!o.icons, look: !!o.look, modStyle: o.modStyle });
  const banner = noLoc ? `<div style="position: absolute; left: 16px; right: 16px; top: 8px; box-sizing: border-box; padding: 8px 8px 8px 16px; background: ${T.surface}; border: 1px solid ${T.line}; border-radius: 16px; display: flex; align-items: center; gap: 12px;">
    <span style="flex: 1; min-width: 0; font-size: 14px; line-height: 20px; color: ${T.muted};"><span style="color: ${T.text}; font-weight: 600;">Location is off.</span> Best ranked first, no walk times.</span>
    <button type="button" style="min-height: 48px; flex-shrink: 0; padding: 0 16px; border: 1px solid ${T.action}; border-radius: 16px; background: ${T.action}; color: #FFFFFF; font-size: 16px; font-weight: 600;">Turn on</button>
  </div>` : '';
  const map = `<div role="region" aria-label="${o.aria}" style="position: absolute; left: 0; top: ${f(hH)}px; width: ${W}px; height: ${f(mapH)}px; overflow: hidden;">
${sn.svg}
${sn.labels}
${banner}
</div>`;
  const inner = map + '\n' + header(W, { hs, sub: o.sub, on: o.on, noLoc, listLabel: o.listLabel }) + '\n' + card + '\n' + (o.sheet || '') + '\n' + tabbar(W);
  return o.raw ? inner : page(o.title, W, H, inner);
}

const by = (id) => CAFES.find((c) => c.id === id);
const sheet = `<section aria-label="Grove Coffee" style="position: absolute; left: 16px; right: 16px; top: 456px; bottom: 92px; box-sizing: border-box; padding: 10px 20px 16px; background: ${T.surface}; border-radius: 24px; box-shadow: 0 -12px 32px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: 10px;">
  <div style="align-self: center; width: 64px; height: 20px; display: flex; align-items: center; justify-content: center;"><span style="width: 36px; height: 4px; border-radius: 2px; background: ${T.line};"></span></div>
  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
    <h1 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 30px; line-height: 36px;">Grove Coffee</h1>
    <span style="padding: 4px 10px; border-radius: 10px; background: ${T.inner}; color: ${T.text}; font-size: 13px; line-height: 18px; font-weight: 600;">Open</span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 20px;">
    <div style="display: flex; align-items: center; gap: 10px;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${T.cyan}" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg><span style="font-variant-numeric: tabular-nums;">4.6 (128) · #2 in Gulberg · 4 min walk</span></div>
    <div style="display: flex; align-items: center; gap: 10px;">${ICON('M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2', T.cyan, 18)}<span>Open until 6 pm</span></div>
  </div>
  <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-radius: 16px; background: ${T.inner};">
    <span style="font-size: 14px; line-height: 20px; white-space: nowrap;">Your card</span>
    <span style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">${cups(4, 6)}<span style="font-size: 14px; line-height: 20px; color: ${T.pink}; font-weight: 600; white-space: nowrap;">2 more for your reward</span></span>
  </div>
  <div style="flex: 1;"></div>
  <button type="button" aria-label="Route to Grove Coffee, 4 min walk. Opens Google Maps" style="min-height: 56px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; gap: 10px; border-radius: 16px; background: ${T.action}; border: 1px solid ${T.action}; color: #FFFFFF; font-size: 16px; font-weight: 600;">${ICON('M3 11l19-9-9 19-2-8z', '#FFFFFF', 20)}Route in Google Maps · 4 min</button>
</section>`;
const nothingCard = cardOpen('Nothing open', 6) + `
  <div style="display: flex; align-items: center; gap: 10px;">${ICON('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z', T.muted)}<h2 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Nothing is open nearby</h2></div>
  <p style="margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Every café within a 20 min walk has closed for the night. Grove Coffee opens first, at 7:30 am.</p>
  <button type="button" style="margin-top: 4px; min-height: 48px; border: 1px solid ${T.line}; border-radius: 16px; background: transparent; color: ${T.text}; font-size: 16px; font-weight: 600;">Show closed cafés too</button>
</section>`;
const mark40 = (t) => `<span role="img" aria-label="Margin Notes" style="width: 40px; height: 40px; box-sizing: border-box; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid ${T.text}; background: ${T.bg}; color: ${T.text}; font-family: ${LORA}; font-weight: 500; font-size: 15px; line-height: 1; letter-spacing: 0.5px;">${t}</span>`;
const tonightCard = cardOpen('Events', 12) + `
  <div style="display: flex; align-items: center; gap: 12px;">${mark40('MN')}
    <span style="flex: 1; min-width: 0; display: flex; flex-direction: column;"><span style="font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Margin Notes at Juniper</span><span style="font-size: 14px; line-height: 20px; color: ${T.muted};">Book circle · tonight 9 to 11 pm</span></span>
  </div>
  <div style="display: flex; justify-content: space-between; gap: 12px; font-size: 14px; line-height: 20px; font-variant-numeric: tabular-nums;"><span>14 of 20 going</span><span style="color: ${T.cyan};">Juniper · 7 min walk</span></div>
  <span role="img" aria-label="14 of 20 places taken" style="display: block; height: 4px; border-radius: 2px; background: ${T.line}; overflow: hidden;"><span style="display: block; width: 70%; height: 100%; background: ${T.text};"></span></span>
  <button type="button" style="min-height: 56px; border-radius: 16px; background: ${T.action}; border: 1px solid ${T.action}; color: #FFFFFF; font-size: 16px; font-weight: 600;">Going</button>
</section>`;

const threeCard = cardOpen('Events', 8) + `
  <div style="display: flex; flex-direction: column; gap: 2px;"><h2 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Three events at Grove Coffee</h2><span style="font-size: 14px; line-height: 20px; color: ${T.muted};">4 min walk · this week</span></div>
  <div style="display: flex; flex-direction: column;">${[['OV', 'Open Verse', 'Tonight, 7 to 9 pm', '9 of 12', 1], ['NS', 'Night Shift Runners', 'Sat 7 Nov, 8 am', '16 going', 0], ['SD', 'Second Draft', 'Sun 8 Nov, 11 am', '11 going', 0]].map(([m, n, w, c, t], i) => `<a href="EventPage.dc.html" style="min-height: 60px; display: flex; align-items: center; gap: 12px; border-top: 1px solid ${i ? T.line : 'transparent'}; color: ${T.text}; text-decoration: none;">${mark40(m).replace('Margin Notes', n)}<span style="flex: 1; min-width: 0; display: flex; flex-direction: column;"><span style="font-size: 16px; line-height: 24px; font-weight: 600;">${n}</span><span style="font-size: 14px; line-height: 20px; color: ${t ? T.text : T.muted}; font-variant-numeric: tabular-nums;">${w}</span></span><span style="font-size: 14px; line-height: 20px; font-variant-numeric: tabular-nums;">${c}</span>${ICON('m9 18 6-6-6-6', T.muted, 20)}</a>`).join('')}</div>
</section>`;
const noEventsCard = cardOpen('Events', 6) + `
  <div style="display: flex; align-items: center; gap: 10px;">${ICON('M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', T.muted)}<h2 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">No events this week</h2></div>
  <p style="margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Nothing is planned at a café near you. Follow a community and you hear when it plans one.</p>
  <a href="Communities.dc.html" style="margin-top: 4px; min-height: 48px; display: flex; align-items: center; justify-content: center; border: 1px solid ${T.line}; border-radius: 16px; color: ${T.text}; font-size: 16px; font-weight: 600; text-decoration: none;">See communities</a>
</section>`;
const NEAR = 'Cafés near you in Gulberg III at night, nearest at the front, among dark buildings, trees and street lamps. Swipe down to move up the map.';
const boards = [
  ['LitBlock', 'L1 Lit block: the map scrolls up, nearest café in focus', { title: 'Lit block: Explore', list: CAFES, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }],
  ['LitBlockSelected', 'L2 Lantern brought to the front, reward ready', { title: 'Lit block: Lantern in focus', list: CAFES, focus: 2, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }],
  ['LitBlockSheet', 'L3 Café sheet at peek: the map stays in view', { title: 'Lit block: café sheet', list: CAFES, sheet, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }],
  ['LitBlockMyCards', 'L4 My cards on: the other cafés leave the map', { title: 'Lit block: My cards', list: CAFES.filter((c) => c.tone === 'pink'), on: 'My cards', sub: 'Gulberg III · 3 cafés with your card', aria: 'Cafés where you hold a card, nearest at the front. Swipe down to move up the map.' }],
  ['LitBlockNothingOpen', 'L5 Open now on, nothing open: the block with no cafés lit', { title: 'Lit block: nothing open', ev: {}, list: [], on: 'Open now', card: nothingCard, F: 320, sub: 'Gulberg III · 3:10 am', aria: 'Map of Gulberg III at night, no cafés to show' }],
  ['LitBlockEvents', 'L6 Events on: Margin Notes tonight at Juniper', { title: 'Lit block: Events', list: [by('juniper'), by('nightjar')], on: 'Events', card: tonightCard, F: 844 - 584, listLabel: 'Show events as a list', sub: 'Gulberg III · 2 cafés with events this week', aria: 'Cafés hosting events this week, nearest at the front. Swipe down to move up the map.', ev: { juniper: { when: '9 pm', marks: [{ initials: 'MN', dim: false, aria: 'Margin Notes at Juniper, tonight' }] }, nightjar: { when: 'Tue', marks: [{ initials: 'TB', dim: true, aria: 'Tuesday Boards at Nightjar, Tuesday' }] } } }],
  ['LitBlockEventsThree', 'Events on: three events at one café', { title: 'Lit block: three events at one café', list: [by('grove'), by('nightjar')], on: 'Events', card: threeCard, F: 844 - 588, listLabel: 'Show events as a list', sub: 'Gulberg III · 2 cafés with events this week', aria: 'Cafés hosting events this week, nearest at the front. Swipe down to move up the map.', ev: { grove: { when: '7 pm', more: 1, marks: [{ initials: 'OV', dim: false, aria: 'Open Verse at Grove Coffee, tonight' }, { initials: 'NS', dim: true, aria: 'Night Shift Runners at Grove Coffee, Saturday' }] }, nightjar: { when: 'Tue', marks: [{ initials: 'TB', dim: true, aria: 'Tuesday Boards at Nightjar, Tuesday' }] } } }],
  ['LitBlockEventsNone', 'Events on: no events this week', { title: 'Lit block: no events this week', list: [], on: 'Events', card: noEventsCard, F: 320, listLabel: 'Show events as a list', sub: 'Gulberg III · no events this week', aria: 'Map of Gulberg III at night, no events to show' }],
  ['LitBlockLocationOff', 'L7 Location off: best ranked café at the front', { title: 'Lit block: location off', list: CAFES.slice().sort((a, b) => a.rank - b.rank), noLoc: true, sub: 'Gulberg III · location is off', aria: 'Cafés in Gulberg III, best ranked at the front. Swipe down to move up the map.' }],
  ['LitBlockNarrow', 'L8 At 360px wide: three columns', { title: 'Lit block: 360px wide', W: 360, H: 780, list: CAFES, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }],
  ['LitBlockLargeText', 'L9 At 360px wide with the largest font', { title: 'Lit block: largest font', W: 360, H: 780, hs: 1.5, ls: 1.5, sc: { h: 1.5, b: 2 }, list: CAFES, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }]
];
if (0) boards.push(['LitBlockShapesMap', 'H2 Lit block with the six shapes mixed', { title: 'Lit block: mixed hut shapes', list: CAFES, shapes: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }]);
boards.push(['LitBlockShapesMapUp', 'H3 Further up the map: Nightjar in focus', { title: 'Lit block: mixed hut shapes, further up', list: CAFES, focus: 4, shapes: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }]);
STYLES.forEach((st, i) => boards.push(['Marker' + st[0].toUpperCase() + st.slice(1), 'M' + (i + 1) + ' ' + STYLE_NAME[st] + ', on the map', { title: 'Café markers: ' + STYLE_NAME[st], list: CAFES, shapes: true, style: st, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }]));
// ---------- palettes: the same screen in today's colours and three new sets ----------
const PALETTES = [
  { file: 'PaletteToday', name: "Today's colours", logic: 'Three bright colours of equal weight on a cool grey night. Every café has one.', names: ['Pink', 'Cyan', 'Lime'],
    bg: T.bg, surface: T.surface, inner: T.inner, line: T.line, text: T.text, muted: T.muted, grey: T.grey, punch: T.pink, cafe: T.cyan, xp: T.lime, action: T.action, tree: ['#12211C', '#1F3A30'] },
  { file: 'PaletteBrick', name: 'Brick, tile and garden', logic: 'A warm night. Three softer colours taken from Lahore: brick, glazed tile and gardens.', names: ['Brick', 'Tile', 'Garden'],
    bg: '#100D0B', surface: '#1C1714', inner: '#2A231E', line: '#463B32', text: '#F7F1E8', muted: '#A69A8C', grey: '#6B6056', punch: '#F0846C', cafe: '#5EC8BF', xp: '#B9D86B', action: '#A5402F', tree: ['#1A2114', '#33402A'] },
  { file: 'PaletteCoffee', name: 'Coffee plant', logic: 'One warm family: caramel, crema and leaf. Cafés go near neutral, so colour marks what is yours.', names: ['Caramel', 'Crema', 'Leaf'],
    bg: '#0F0B08', surface: '#1B1511', inner: '#29211A', line: '#45392D', text: '#F5EEE4', muted: '#A5988A', grey: '#6A5E52', punch: '#E9A45F', cafe: '#EBDDC8', xp: '#9ED08F', action: '#8A3F25', tree: ['#1B2015', '#353F2A'] },
  { file: 'PaletteTwo', name: 'Two signals', logic: "Today's night, one colour fewer. Cafés turn white. Pink is your cards, cyan is XP.", names: ['Pink', 'White', 'Cyan'],
    bg: T.bg, surface: T.surface, inner: T.inner, line: T.line, text: T.text, muted: T.muted, grey: T.grey, punch: T.pink, cafe: '#DDE3E7', xp: T.cyan, action: T.action, tree: ['#12211C', '#1F3A30'] }
];
function recolour(html, th) {
  const map = {};
  const put = (a, b) => { map[a.toLowerCase()] = b.toUpperCase(); };
  const lum = (h) => [1, 3, 5].reduce((n, i) => n + parseInt(h.slice(i, i + 2), 16), 0);
  // the in-between greys of the buildings keep their place between background and line
  ['#12181D', '#0E1317', '#182026', '#262E35', '#2A333B', '#0E1318', '#1D252B', '#2B343C'].forEach((h) => put(h, mix(th.bg, th.line, (lum(h) - lum(T.bg)) / (lum(T.line) - lum(T.bg)))));
  [[T.pink, th.punch], [T.cyan, th.cafe], [T.lime, th.xp], [T.grey, th.grey], [T.text, th.text]].forEach(([a, b]) => {
    [0.18, 0.25, 0.3, 0.35, 0.4, 0.5, 0.55, 0.6, 0.62].forEach((t) => put(mix(a, T.bg, t), mix(b, th.bg, t)));
    put(a, b);
  });
  put(T.bg, th.bg); put(T.surface, th.surface); put(T.inner, th.inner); put(T.line, th.line); put(T.text, th.text); put(T.muted, th.muted); put(T.action, th.action);
  put('#12211C', th.tree[0]); put('#1F3A30', th.tree[1]);
  return html.replace(/#[0-9a-fA-F]{6}\b/g, (m) => map[m.toLowerCase()] || m);
}
PALETTES.forEach((th, i) => {
  const W = 880, H = 844;
  const pick = (id, walk) => Object.assign({}, by(id), walk ? { walk } : {});
  const list = [pick('grove'), pick('juniper'), pick('nightjar', '8 min'), pick('lantern'), pick('saltbox'), pick('oakline'), pick('fernhouse'), pick('tiller'), pick('sable'), pick('marigold')];
  const phone = board({ title: '', list, shapes: true, style: 'solid', raw: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR });
  const sw = (col, role, name) => `<div style="display: flex; align-items: center; gap: 16px;"><span style="width: 56px; height: 56px; flex-shrink: 0; border-radius: 16px; background: ${col};"></span><span style="display: flex; flex-direction: column;"><span style="font-size: 16px; line-height: 24px; font-weight: 600;">${role}</span><span style="font-size: 14px; line-height: 20px; color: ${T.muted}; font-variant-numeric: tabular-nums;">${name} · ${col}</span></span></div>`;
  const panel = `<div style="position: absolute; left: 0; top: 0; width: 490px; height: ${H}px; box-sizing: border-box; padding: 44px 40px; display: flex; flex-direction: column; gap: 24px;">
  <div style="display: flex; flex-direction: column; gap: 8px;"><h1 style="margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 30px; line-height: 36px;">${th.name}</h1><p style="margin: 0; font-size: 16px; line-height: 24px; color: ${T.muted};">${th.logic}</p></div>
  <div style="display: flex; flex-direction: column; gap: 12px;">${sw(T.pink, 'Punch cards and rewards', th.names[0])}${sw(T.cyan, 'Cafés, ratings and ranks', th.names[1])}${sw(T.lime, 'XP, leaderboard and challenges', th.names[2])}</div>
  <div style="display: flex; flex-direction: column; gap: 6px;"><div role="img" aria-label="Background, card, inner box, line, secondary text and text colours" style="display: flex; height: 40px; border: 1px solid ${T.line}; border-radius: 10px; overflow: hidden;">${[T.bg, T.surface, T.inner, T.line, T.muted, T.text].map((c) => `<span style="flex: 1; background: ${c};"></span>`).join('')}</div><span style="font-size: 13px; line-height: 18px; color: ${T.muted};">Background, card, inner box, line, secondary text, text</span></div>
  <section aria-label="Sample card" style="padding: 20px; border-radius: 24px; background: ${T.surface}; display: flex; flex-direction: column; gap: 14px;">
    <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 12px;"><span style="font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Grove Coffee</span><span style="font-size: 14px; line-height: 20px; font-weight: 600; color: ${T.cyan}; font-variant-numeric: tabular-nums;">4.6 · #2 in Gulberg</span></div>
    <div style="display: flex; align-items: center; gap: 10px;">${cups(4, 6)}<span style="font-size: 14px; line-height: 20px; font-weight: 600; color: ${T.pink};">2 more for your reward</span></div>
    <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-radius: 16px; background: ${T.inner}; border: 1px solid ${T.lime}; font-size: 16px; line-height: 24px; font-variant-numeric: tabular-nums;"><span>#88 this season</span><span style="font-weight: 600; color: ${T.lime};">1,240 XP</span></div>
    <button type="button" style="min-height: 56px; border-radius: 16px; background: ${T.action}; border: 1px solid ${T.action}; color: #FFFFFF; font-size: 16px; font-weight: 600;">Check in</button>
  </section>
</div>
<div style="position: absolute; left: 490px; top: 0; width: 390px; height: ${H}px; overflow: hidden; border-left: 1px solid ${T.line}; box-sizing: content-box;">
${phone}
</div>`;
  fs.writeFileSync(path.join(OUT, th.file + '.dc.html'), recolour(page('Palette: ' + th.name, W, H, panel), th));
});
// ---------- the icon set in the pink, white and cyan palette (P3), and maps that mix it ----------
(() => {
  const th = PALETTES[3];
  const W = 1440, H = 716, x0 = 172, cw = 104, y0 = 196, rh = 124;
  const rows = [['Your card', T.pink, {}], ['Other cafés', T.cyan, {}], ['Challenge café', T.lime, {}], ['In focus, reward ready', T.pink, { selected: true, reward: true }], ['Closed', T.cyan, { closed: true }]];
  let svg = '', html = '';
  rows.forEach(([name, col, st], r) => {
    html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 44}px; width: 110px; font-size: 14px; line-height: 20px; color: ${T.muted};">${name}</span>`;
    ICONS.forEach((id, k) => { svg += icon(id, x0 + k * cw + cw / 2, y0 + r * rh, col, Object.assign({ op: 1 }, st)); });
  });
  ICONS.forEach((id, k) => { html += `<span style="position: absolute; left: ${x0 + k * cw}px; top: 104px; width: ${cw}px; text-align: center; font-size: 14px; line-height: 20px; font-weight: 600; white-space: nowrap;">${ICON_NAME[id]}</span>`; });
  const inner = `<h1 style="position: absolute; left: 32px; top: 28px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Twelve café icons</h1>
<p style="position: absolute; left: 32px; top: 58px; margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Any mix can share one map. A café gets an icon when it is added, and its owner can change it.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Twelve café building icons, each shown as your card, another café, a challenge café, in focus with a reward ready, and closed" style="position: absolute; left: 0; top: 0;">${svg}</svg>
${html}`;
  fs.writeFileSync(path.join(OUT, 'IconSet.dc.html'), recolour(page('Café icons: the set of twelve', W, H, inner), th));
  [['IconMapA', 0, 'Mixed icons: Grove Coffee in focus'], ['IconMapB', 4, 'Mixed icons: Nightjar in focus']].forEach(([file, focus, title]) => {
    fs.writeFileSync(path.join(OUT, file + '.dc.html'), recolour(board({ title: 'Café icons: ' + title, list: CAFES, focus, icons: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }), th));
  });
  // the eight cafés: the sheet and two maps
  {
    const W = 1200, H = 740, cw = 126, IDS = CAFE8.ORDER;
    let svg = '', html = '';
    rows.forEach(([name, col, st], r) => {
      html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 44}px; width: 110px; font-size: 14px; line-height: 20px; color: ${T.muted};">${name}</span>`;
      IDS.forEach((id, k) => { svg += icon(id, x0 + k * cw + cw / 2, y0 + r * rh, col, Object.assign({ op: 1 }, st)); });
    });
    IDS.forEach((id, k) => { html += `<span style="position: absolute; left: ${x0 + k * cw}px; top: 92px; width: ${cw}px; text-align: center; font-size: 14px; line-height: 20px; font-weight: 600; white-space: nowrap;">${CAFE8.NAME[id]}</span>`; });
    const inner = `<h1 style="position: absolute; left: 32px; top: 20px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Eight café icons</h1>
<p style="position: absolute; left: 32px; top: 50px; margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Every one is a single floor with a big lit window, an awning or parasols, and a cup sign.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Eight café icons, each shown as your card, another café, a challenge café, in focus with a reward ready, and closed" style="position: absolute; left: 0; top: 0;">${svg}</svg>
${html}`;
    fs.writeFileSync(path.join(OUT, 'CafeSet.dc.html'), recolour(page('Café icons: the set of eight', W, H, inner), th));
    const I = { grove: 'corner', juniper: 'round', lantern: 'cottage', saltbox: 'booth', nightjar: 'van', oakline: 'roofdeck', fernhouse: 'garden', tiller: 'pavement', sable: 'corner', marigold: 'garden' };
    const list = CAFES.map((c) => Object.assign({}, c, { icon: I[c.id] }));
    [['CafeMapA', 0, 'Grove Coffee in focus'], ['CafeMapB', 4, 'Nightjar in focus']].forEach(([file, focus, title]) => {
      fs.writeFileSync(path.join(OUT, file + '.dc.html'), recolour(board({ title: 'Eight café icons: ' + title, list, focus, icons: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }), th));
    });
  }
  // a café's own colour on the building, status on the cup, label and ring
  {
    const W = 1200, cw = 126, IDS = CAFE8.ORDER, PN = Object.keys(CAFE8.PAINT);
    const heads = (top) => IDS.map((id, k) => `<span style="position: absolute; left: ${x0 + k * cw}px; top: ${top}px; width: ${cw}px; text-align: center; font-size: 14px; line-height: 20px; font-weight: 600; white-space: nowrap;">${CAFE8.NAME[id]}</span>`).join('');
    const sheet = (file, title, sub, aria, H, svg, html) => fs.writeFileSync(path.join(OUT, file + '.dc.html'), recolour(page('Café colours: ' + title, W, H, `<h1 style="position: absolute; left: 32px; top: 20px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">${title}</h1>
<p style="position: absolute; left: 32px; top: 50px; margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">${sub}</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}" style="position: absolute; left: 0; top: 0;">${svg}</svg>
${heads(92)}${html}`), th));
    let svg = '', html = '';
    PN.forEach((p, r) => {
      html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 42}px; display: flex; align-items: center; gap: 10px; font-size: 14px; line-height: 20px;"><span style="width: 20px; height: 20px; border-radius: 6px; background: ${CAFE8.PAINT[p]};"></span>${CAFE8.PAINT_NAME[p]}</span>`;
      IDS.forEach((id, k) => { svg += icon(id, x0 + k * cw + cw / 2, y0 + r * rh, T.cyan, { op: 1, paint: p }); });
    });
    sheet('CafeColours', 'Six café colours', 'Every café starts with a colour when it is added, and its owner can change it later. Any colour works on any icon.', 'Eight café icons in each of six café colours', y0 + 5 * rh + 48, svg, html);
    svg = ''; html = '';
    rows.forEach(([name, col, st], r) => {
      html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 44}px; width: 110px; font-size: 14px; line-height: 20px; color: ${T.muted};">${name}</span>`;
      IDS.forEach((id, k) => { svg += icon(id, x0 + k * cw + cw / 2, y0 + r * rh, col, Object.assign({ op: 1, paint: PN[(k + r) % 6] }, st)); });
    });
    sheet('CafeStatus', 'Status stays on the cup', 'Pink cup: you hold a card. Cyan cup: counts toward a challenge. White cup: every other café. The building keeps its own colour.', 'Eight café icons in mixed café colours, each shown as your card, another café, a challenge café, in focus with a reward ready, and closed', 740, svg, html);
    const I = { grove: ['corner', 'bottle'], juniper: ['round', 'mustard'], lantern: ['cottage', 'brick'], saltbox: ['booth', 'denim'], nightjar: ['van', 'denim'], oakline: ['roofdeck', 'cream'], fernhouse: ['garden', 'brick'], tiller: ['pavement', 'olive'], sable: ['corner', 'mustard'], marigold: ['garden', 'cream'] };
    const list = CAFES.map((c) => Object.assign({}, c, { icon: I[c.id][0], paint: I[c.id][1] }));
    [['CafeColourMapA', 0, 'Grove Coffee in focus'], ['CafeColourMapB', 4, 'Nightjar in focus']].forEach(([file, focus, title]) => {
      fs.writeFileSync(path.join(OUT, file + '.dc.html'), recolour(board({ title: 'Café colours: ' + title, list, focus, icons: true, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }), th));
    });
  }
  // modifiers sheet
  {
    const W = 1440, H = 1110, y0 = 226, rh = 118, cw = 132, xs = 340, ICONS = CAFE8.ORDER, PN = Object.keys(CAFE8.PAINT);
    const tones = [T.pink, T.cyan, T.cyan, T.lime];
    const pairs = [['reward', 'new'], ['top', 'popular'], ['busy', 'closing'], ['event', 'top'], ['new', 'top'], ['popular', 'busy'], ['reward', 'event'], ['closing', 'top'], ['busy', 'new'], ['event', 'popular'], ['reward', 'busy'], ['new', 'closing']];
    let svg = '', html = '';
    MODS.concat(['two']).forEach((k, r) => {
      const gy = y0 + r * rh;
      const txt = k === 'two' ? ['Two at once', 'A café shows two at most', 'Eight example pairs'] : [MOD_NAME[k], MOD_RULE[k], MOD_SCENE[k]];
      html += `<div style="position: absolute; left: 32px; top: ${gy - 62}px; width: 290px; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 16px; line-height: 24px; font-weight: 600;">${txt[0]}</span><span style="font-size: 13px; line-height: 18px; color: ${T.muted};">${txt[1]}</span><span style="font-size: 13px; line-height: 18px; color: ${T.muted};">${txt[2]}</span></div>`;
      ICONS.forEach((id, c) => { svg += icon(id, xs + c * cw + cw / 2, gy, tones[c % 4], { op: 1, paint: PN[(c + r) % 6], mods: k === 'two' ? pairs[c] : [k], modStyle: 'scene' }); });
    });
    ICONS.forEach((id, c) => { html += `<span style="position: absolute; left: ${xs + c * cw}px; top: 112px; width: ${cw}px; text-align: center; font-size: 13px; line-height: 18px; color: ${T.muted}; white-space: nowrap;">${CAFE8.NAME[id]}</span>`; });
    const inner = `<h1 style="position: absolute; left: 32px; top: 28px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Icon modifiers, in the scene</h1>
<p style="position: absolute; left: 32px; top: 58px; margin: 0; width: 1100px; font-size: 14px; line-height: 20px; color: ${T.muted};">Each works on every icon. A café shows two at most, in this order: reward ready, event tonight, closing soon, busy now, top rated, popular, new. None can be bought.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Seven modifiers drawn in the scene on all eight café icons, then eight pairs of two modifiers" style="position: absolute; left: 0; top: 0;">${svg}</svg>
${html}`;
    fs.writeFileSync(path.join(OUT, 'IconMods.dc.html'), recolour(page('Café icons: modifiers in the scene', W, H, inner), th));
    const M = { grove: ['busy'], juniper: ['popular'], lantern: ['top'], saltbox: [], nightjar: ['popular'], oakline: ['closing', 'top'], fernhouse: ['new'], tiller: ['busy'], sable: [], marigold: ['new'] };
    const LK = { grove: ['corner', 'bottle'], juniper: ['round', 'mustard'], lantern: ['cottage', 'brick'], saltbox: ['booth', 'denim'], nightjar: ['van', 'denim'], oakline: ['roofdeck', 'cream'], fernhouse: ['garden', 'brick'], tiller: ['pavement', 'olive'], sable: ['corner', 'mustard'], marigold: ['garden', 'cream'] };
    const list = CAFES.map((c) => Object.assign({}, c, { icon: LK[c.id][0], paint: LK[c.id][1], mods: M[c.id] }));
    [['IconModsScene', 'scene', 'Modifiers on the map, in the scene'], ['IconModsSceneUp', 'scene', 'Modifiers further up the map', 5]].forEach(([file, st, title, focus]) => {
      fs.writeFileSync(path.join(OUT, file + '.dc.html'), recolour(board({ title: 'Café icons: ' + title, list, focus: focus || 0, icons: true, look: true, modStyle: st, ev: { juniper: { tonight: true, marks: [{ initials: 'MN', dim: false, aria: 'Margin Notes at Juniper, tonight' }] } }, sub: 'Gulberg III · 10 cafés nearby', aria: NEAR }), th));
    });
  }
})();
const index = {};
const LOOK = { grove: ['corner', 'bottle'], juniper: ['round', 'mustard'], lantern: ['cottage', 'brick'], saltbox: ['booth', 'denim'], nightjar: ['van', 'denim'], oakline: ['roofdeck', 'cream'], fernhouse: ['garden', 'brick'], tiller: ['pavement', 'olive'], sable: ['corner', 'mustard'], marigold: ['garden', 'cream'] };
const TONIGHT = { juniper: { tonight: true, marks: [{ initials: 'MN', dim: false, aria: 'Margin Notes at Juniper, tonight' }] } };
boards.forEach(([file, title, o], i) => {
  // L1 to L9: the approved icons, café colours and P3, and tonight's event with no filter on
  const look = /^LitBlock(?!Shapes)/.test(file);
  const oo = look ? Object.assign({ ev: TONIGHT }, o, { look: true, icons: true, list: o.list.map((c) => Object.assign({}, c, { icon: LOOK[c.id][0], paint: LOOK[c.id][1] })) }) : o;
  fs.writeFileSync(path.join(OUT, file + '.dc.html'), look ? recolour(board(oo), PALETTES[3]) : board(o));
  index[file + '.dc.html'] = { x: (i % 5) * 470, y: 2350 + Math.floor(i / 5) * 964, w: o.W || 390, h: o.H || 844, title };
});
// H1: the six shapes in every colour and state
(() => {
  const W = 840, H = 716, x0 = 172, cw = 108, y0 = 196, rh = 124;
  const rows = [['Your card', T.pink, {}], ['Other cafés', T.cyan, {}], ['Challenge café', T.lime, {}], ['In focus, reward ready', T.pink, { selected: true, reward: true }], ['Closed', T.cyan, { closed: true }]];
  let svg = '', html = '';
  rows.forEach(([name, col, st], r) => {
    html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 44}px; width: 110px; font-size: 14px; line-height: 20px; color: ${T.muted};">${name}</span>`;
    SHAPES.forEach((sh, k) => { svg += hut(x0 + k * cw + cw / 2, y0 + r * rh, col, Object.assign({ op: 1, shape: sh }, st)); });
  });
  SHAPES.forEach((sh, k) => { html += `<span style="position: absolute; left: ${x0 + k * cw}px; top: 104px; width: ${cw}px; text-align: center; font-size: 14px; line-height: 20px; font-weight: 600;">${SHAPE_NAME[sh]}</span>`; });
  const inner = `<h1 style="position: absolute; left: 32px; top: 28px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Six hut shapes</h1>
<p style="position: absolute; left: 32px; top: 58px; margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Same 96px lot, colours and states. A café keeps one shape.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Six hut shapes, each shown as your card, another café, a challenge café, in focus with a reward ready, and closed" style="position: absolute; left: 0; top: 0;"><defs><filter id="halo" x="-80%" y="-120%" width="260%" height="340%"><feGaussianBlur stdDeviation="14"/></filter></defs>${svg}</svg>
${html}`;
  fs.writeFileSync(path.join(OUT, 'LitBlockShapes.dc.html'), page('Lit block: six hut shapes', W, H, inner));
})();
// M0: the six marker styles in every colour and state
(() => {
  const W = 840, H = 716, x0 = 172, cw = 108, y0 = 196, rh = 124;
  const rows = [['Your card', T.pink, {}], ['Other cafés', T.cyan, {}], ['Challenge café', T.lime, {}], ['In focus, reward ready', T.pink, { selected: true, reward: true }], ['Closed', T.cyan, { closed: true }]];
  let svg = '', html = '';
  rows.forEach(([name, col, st], r) => {
    html += `<span style="position: absolute; left: 32px; top: ${y0 + r * rh - 44}px; width: 110px; font-size: 14px; line-height: 20px; color: ${T.muted};">${name}</span>`;
    STYLES.forEach((sty, k) => { svg += marker(sty, x0 + k * cw + cw / 2, y0 + r * rh, col, Object.assign({ op: 1 }, st)); });
  });
  STYLES.forEach((sty, k) => { html += `<span style="position: absolute; left: ${x0 + k * cw}px; top: 104px; width: ${cw}px; text-align: center; font-size: 14px; line-height: 20px; font-weight: 600;">${STYLE_NAME[sty]}</span>`; });
  const inner = `<h1 style="position: absolute; left: 32px; top: 28px; margin: 0; font-family: ${LORA}; font-weight: 500; font-size: 20px; line-height: 26px;">Six café markers without glass</h1>
<p style="position: absolute; left: 32px; top: 58px; margin: 0; font-size: 14px; line-height: 20px; color: ${T.muted};">Solid, no glow. Pink, cyan and lime keep their meaning.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Six café marker styles, each shown as your card, another café, a challenge café, in focus with a reward ready, and closed" style="position: absolute; left: 0; top: 0;">${svg}</svg>
${html}`;
  fs.writeFileSync(path.join(OUT, 'MarkerSheet.dc.html'), page('Café markers: six styles', W, H, inner));
})();
fs.writeFileSync(path.join(process.argv[2], 'boards.json'), JSON.stringify(index, null, 1));
console.log('wrote', boards.length, 'boards to', OUT);
