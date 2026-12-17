// The eight café icons (D1). Every one: one floor, a big lit front window, an awning or
// parasols, and a whole cup sign. Only the roof and what is outside change.
// Same lot, ground point, scale and ring as icon() in gen.js, which calls this.
const ORDER = ['corner', 'booth', 'cottage', 'pavement', 'garden', 'roofdeck', 'round', 'van'];
const NAME = { corner: 'Corner shop', booth: 'Kiosk', cottage: 'Cottage', pavement: 'Pavement café', garden: 'Garden café', roofdeck: 'Roof terrace', round: 'Round café', van: 'Coffee van' };
const WHAT = { corner: 'Awning on two sides', booth: 'Counter and stools', cottage: 'Pitched roof', pavement: 'Tables out front', garden: 'Trees and tables', roofdeck: 'Parasols on the roof', round: 'Awning all the way round', van: 'Serving hatch' };
// where a flag (R) or a star (L) stands
const ANCH_R = { corner: [83, 49], booth: [83, 46], cottage: [66, 41], pavement: [88, 49], garden: [73, 48], roofdeck: [84, 53], round: [79, 52], van: [80, 58] };
const ANCH_L = { corner: [17, 49], booth: [21, 46], cottage: [34, 25], pavement: [33, 42], garden: [27, 48], roofdeck: [16, 53], round: [21, 52], van: [30, 47] };

// a café's own colour: given when it is added, changed by its owner. Never a status.
const PAINT = { brick: '#C4583F', mustard: '#C2A038', olive: '#8C9452', bottle: '#3E8060', denim: '#5A7DB5', cream: '#DCCFB4' };
const PAINT_NAME = { brick: 'Brick red', mustard: 'Mustard', olive: 'Olive', bottle: 'Bottle green', denim: 'Denim blue', cream: 'Cream' };

module.exports = ({ T, f, pts, mix }) => {
  const BG = '#090C10';
  function draw(id, c0, cl, paint) {
    const c = cl ? '#5C6670' : c0;
    const own = paint ? (cl ? mix(PAINT[paint], '#242C31', 0.62) : PAINT[paint]) : c;
    const white = paint ? paint === 'cream' : c0 === T.cyan; // the "other cafés" tone, white after recolour()
    const Q = (x, y, z = 0) => [50 + (x - y) * 35, 62.5 + (x + y) * 17.5 - z];
    const P = (p, fill, extra) => `<polygon points="${pts(p)}" fill="${fill}"${extra || ''}/>`;
    const path = (d, fill, extra) => `<path d="${d}" fill="${fill}"${extra || ''}/>`;
    const xy = (p) => f(p[0]) + ' ' + f(p[1]);
    const edge = ` stroke="${BG}" stroke-width="0.9" stroke-linejoin="round"`;
    const WL = cl ? '#252D34' : '#3C4750', WR = cl ? '#1C2329' : '#2D373F', WT = cl ? '#2C353D' : '#4A5660';
    const SL = mix(own, BG, 0.28), SR = mix(own, BG, 0.5);
    const win = cl ? '#12181D' : '#F3F5F6', winR = cl ? '#0E1317' : mix('#F3F5F6', BG, 0.18);
    const s1 = own, s2 = cl ? '#38424A' : white ? '#56626C' : '#F3F5F6';
    const s1R = cl && !paint ? '#48525B' : mix(own, BG, 0.25), s2R = cl ? '#2B343C' : white ? '#434E57' : mix('#F3F5F6', BG, 0.25);
    const ln = (a, b, col, w, x) => `<path d="M${xy(a)}L${xy(b)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" fill="none"${x || ''}/>`;

    const box = (x0, y0, x1, y1, z0, z1) => {
      const b = { x0, y0, x1, y1, z0, z1, h: z1 - z0 };
      b.L = (u, z) => Q(x0 + u * (x1 - x0), y1, z0 + z);
      b.R = (u, z) => Q(x1, y1 - u * (y1 - y0), z0 + z);
      b.walls = (a, d, t) => P([b.L(0, b.h), b.L(1, b.h), b.L(1, 0), b.L(0, 0)], a, edge) + P([b.R(0, b.h), b.R(1, b.h), b.R(1, 0), b.R(0, 0)], d, edge)
        + (t ? P([Q(x0, y0, z1), Q(x1, y0, z1), Q(x1, y1, z1), Q(x0, y1, z1)], t, edge) : '');
      b.rect = (W, u0, u1, za, zb, fill, x) => P([W(u0, zb), W(u1, zb), W(u1, za), W(u0, za)], fill, x);
      // a shop window: one big light with thin bars and a dark sill
      b.window = (W, u0, u1, za, zb, bars) => {
        let s = b.rect(W, u0, u1, za, zb, W === b.L ? win : winR);
        for (let k = 1; k < (bars || 0); k++) { const u = u0 + (u1 - u0) * k / bars; s += ln(W(u, za), W(u, zb), BG, 1, ' stroke-opacity="0.75"'); }
        return s;
      };
      b.door = (W, u0, u1, zb) => b.rect(W, u0, u1, 0, zb, cl ? '#161C22' : W === b.L ? SL : SR) + b.rect(W, u0 + (u1 - u0) * 0.24, u1 - (u1 - u0) * 0.24, zb * 0.42, zb - 2.5, W === b.L ? win : winR);
      // light on the pavement in front of the windows
      b.spill = (d) => { const M = 1.38, ex = Math.min(M, x1 + d), ey = Math.min(M, y1 + d); return cl ? '' : P([Q(x0, y1), Q(x0, ey), Q(ex, ey), Q(ex, y0), Q(x1, y0), Q(x1, y1)], '#F3F5F6', ' opacity="0.09"'); };
      return b;
    };
    // striped awning with a scalloped hem; sides 'L', 'R' or 'LR' (mitred at the corner)
    const awning = (b, zA, n, sides, out = 0.17, drop = 7.5) => {
      const both = sides === 'LR';
      const one = (inP, outP, a, d) => { let s = ''; for (let k = 0; k < n; k++) { const u0 = k / n, u1 = (k + 1) / n, p = outP(u0), q = outP(u1), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 6]; s += path(`M${xy(inP(u0))}L${xy(inP(u1))}L${xy(q)}Q${xy(m)} ${xy(p)}Z`, k % 2 ? d : a, edge); } return s; };
      let s = '';
      if (sides.includes('R')) { const y1 = b.y1 + (both ? out : 0); s += one((u) => b.R(u, zA), (u) => Q(b.x1 + out, y1 - u * (y1 - b.y0), b.z0 + zA - drop), s1R, s2R); }
      if (sides.includes('L')) { const x1 = b.x1 + (both ? out : 0); s += one((u) => b.L(1 - u, zA), (u) => Q(x1 - u * (x1 - b.x0), b.y1 + out, b.z0 + zA - drop), s1, s2); }
      return s;
    };
    // the cup sign: a whole standing cup, facing the viewer, base at p
    const cup = (p, k = 1) => `<g transform="translate(${f(p[0])} ${f(p[1])}) scale(${k})">`
      + `<g fill="none" stroke="${BG}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M-8.5 -13H8.5C8.5 -6 5.5 -3 3 -3H-3C-5.500 -3 -8.500 -6 -8.500 -13Z"/><path d="M8.500 -11.500H10.500A2.800 2.800 0 0 1 10.500 -5.900H7.300"/><path d="M-8 0H8"/></g>`
      + `<path d="M-8.500 -13H8.500C8.500 -6 5.500 -3 3 -3H-3C-5.500 -3 -8.500 -6 -8.500 -13Z" fill="${c}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`
      + `<g fill="none" stroke="${c}" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"><path d="M8.500 -11.500H10.500A2.800 2.800 0 0 1 10.500 -5.900H7.300"/><path d="M-8 0H8"/>${cl ? '' : '<path d="M-3.200 -16.500c-1.800 -2 1.800 -3.200 0 -5.400M3.200 -16.500c-1.800 -2 1.800 -3.200 0 -5.400"/>'}</g></g>`;
    // a round table, two stools and (with r) a parasol in six panels
    const stool = (p) => `<ellipse cx="${f(p[0])}" cy="${f(p[1] - 3.5)}" rx="2.300" ry="1.300" fill="${cl ? '#38424A' : '#8B96A0'}"/>` + ln([p[0], p[1] - 2.5], p, cl ? '#38424A' : '#8B96A0', 1.1);
    const table = (p) => stool([p[0] - 8, p[1] - 1]) + stool([p[0] + 8, p[1] - 1]) + ln([p[0], p[1] - 6], p, cl ? '#38424A' : '#8B96A0', 1.3) + `<ellipse cx="${f(p[0])}" cy="${f(p[1] - 6.5)}" rx="5" ry="2.500" fill="${cl ? '#48525B' : '#F3F5F6'}" stroke="${BG}" stroke-width="0.700"/>`;
    const parasol = (p, r, z) => {
      const hy = p[1] - z, ay = hy - r * 0.62, ry = r * 0.42; let s = ln(p, [p[0], ay], cl ? '#38424A' : '#8B96A0', 1.4);
      const at = (t) => { const a = Math.PI * (1 - t); return [p[0] + r * Math.cos(a), hy + ry * Math.sin(a)]; };
      for (let k = 0; k < 5; k++) { const a = at(k / 5), b = at((k + 1) / 5), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 3]; s += path(`M${xy([p[0], ay])}L${xy(a)}Q${xy(m)} ${xy(b)}Z`, k % 2 ? (k > 2 ? s2R : s2) : (k > 3 ? s1R : s1), edge); }
      return s + `<circle cx="${f(p[0])}" cy="${f(ay)}" r="1.200" fill="${s1}"/>`;
    };
    const tree = (p, r) => ln(p, [p[0], p[1] - 8], '#2F5546', 1.4) + `<circle cx="${f(p[0])}" cy="${f(p[1] - 8 - r * 0.7)}" r="${r}" fill="${cl ? '#12211C' : '#1F3A30'}" stroke="${cl ? '#1F3A30' : '#3C6B58'}" stroke-width="1"/>`;
    const planter = (p) => `<circle cx="${f(p[0])}" cy="${f(p[1] - 5.5)}" r="3.200" fill="${cl ? '#12211C' : '#1F3A30'}" stroke="${cl ? '#1F3A30' : '#3C6B58'}" stroke-width="0.900"/><rect x="${f(p[0] - 2.4)}" y="${f(p[1] - 3.5)}" width="4.800" height="3.500" fill="${cl ? '#2B343C' : '#8B96A0'}"/>`;

    let s = '', b;
    if (id === 'corner') {
      b = box(0.1, 0.1, 1.02, 1.02, 0, 31);
      s = b.spill(0.3) + b.walls(WL, WR, WT) + b.window(b.L, 0.06, 0.62, 3, 20, 3) + b.door(b.L, 0.7, 0.93, 19) + b.window(b.R, 0.08, 0.92, 3, 20, 4) + awning(b, 28, 7, 'LR') + cup(Q(0.5, 0.5, 31));
    } else if (id === 'booth') {
      b = box(0.3, 0.3, 0.98, 0.98, 0, 30);
      s = b.spill(0.28) + b.walls(SL, SR, null) + b.window(b.L, 0.08, 0.92, 13, 27) + b.window(b.R, 0.08, 0.92, 13, 27);
      if (!cl) { const h = b.L(0.5, 13); s += `<path d="M${f(h[0] - 4)} ${f(h[1])}v-4a4 3 0 0 1 8 0v4z" fill="${BG}"/><circle cx="${f(h[0])}" cy="${f(h[1] - 9.5)}" r="2.500" fill="${BG}"/>`; }
      const lip = box(0.24, 0.24, 1.06, 1.06, 11, 13);
      s += P([lip.L(0, 2), lip.L(1, 2), lip.L(1, 0), lip.L(0, 0)], cl ? '#38424A' : '#F3F5F6', edge) + P([lip.R(0, 2), lip.R(1, 2), lip.R(1, 0), lip.R(0, 0)], cl ? '#2B343C' : mix('#F3F5F6', BG, 0.25), edge);
      const a = 0.16, e = 1.14, n = 6, zt = 35;
      const hem = (W, A, B) => { for (let k = 0; k < n; k++) { const p = W(k / n), q = W((k + 1) / n); s += path(`M${xy(p)}L${xy(q)}L${xy([q[0], q[1] + 4])}Q${xy([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 9])} ${xy([p[0], p[1] + 4])}Z`, k % 2 ? B : A, edge); } };
      hem((u) => Q(a + u * (e - a), e, zt), SL, cl ? '#2B343C' : s2R); hem((u) => Q(e, a + u * (e - a), zt), SR, cl ? '#242C31' : mix(s2, BG, 0.4));
      for (let k = 0; k < n; k++) { const x = a + k * (e - a) / n, y = a + (k + 1) * (e - a) / n; s += P([Q(x, a, zt), Q(y, a, zt), Q(y, e, zt), Q(x, e, zt)], k % 2 ? s2 : s1, edge); }
      s += stool(Q(0.5, 1.28)) + stool(Q(0.82, 1.28)) + cup(Q(0.55, 0.55, zt));
    } else if (id === 'cottage') {
      b = box(0.1, 0.1, 1.04, 1.0, 0, 25);
      const mid = (b.y0 + b.y1) / 2, rz = 46;
      s = b.spill(0.3) + P([b.L(0, 25), b.L(1, 25), b.L(1, 0), b.L(0, 0)], WL, edge) + P([Q(b.x1, b.y1), Q(b.x1, b.y0), Q(b.x1, b.y0, 25), Q(b.x1, mid, rz), Q(b.x1, b.y1, 25)], WR, edge)
        + b.window(b.L, 0.07, 0.62, 3, 18, 3) + b.door(b.L, 0.7, 0.93, 18) + b.window(b.R, 0.1, 0.9, 3, 18, 4);
      const roof = [Q(b.x0 - 0.04, b.y1 + 0.09, 22), Q(b.x1 + 0.05, b.y1 + 0.09, 22), Q(b.x1 + 0.05, mid, rz), Q(b.x0 - 0.04, mid, rz)];
      s += awning(b, 25, 6, 'R', 0.15, 6) + P(roof, own, edge);
      for (const t of [0.33, 0.66]) { const m = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; s += ln(m(roof[0], roof[3]), m(roof[1], roof[2]), BG, 0.9, ' stroke-opacity="0.35"'); }
      s += planter(Q(0.2, 1.16)) + planter(Q(1.2, 0.2)) + cup(Q(0.55, mid, rz), 0.95);
    } else if (id === 'pavement') {
      b = box(0.1, 0.1, 1.24, 0.66, 0, 30);
      s = b.spill(0.5) + b.walls(WL, WR, WT) + b.window(b.L, 0.05, 0.36, 3, 20, 2) + b.door(b.L, 0.41, 0.57, 19) + b.window(b.L, 0.62, 0.95, 3, 20, 2) + b.window(b.R, 0.12, 0.88, 3, 20, 2) + awning(b, 28, 9, 'L', 0.15, 6.5) + cup(Q(0.62, 0.38, 30));
      [[0.36, 1.2], [1.08, 1.2]].forEach(([x, y]) => { const p = Q(x, y); s += table(p) + parasol(p, 12, 16); });
    } else if (id === 'garden') {
      s = P([Q(0.1, 0.1), Q(1.36, 0.1), Q(1.36, 1.36), Q(0.1, 1.36)], cl ? '#0E1614' : '#14251F', ' stroke="#1F3A30" stroke-width="1"');
      s += tree(Q(0.2, 1.0), 8) + tree(Q(1.0, 0.18), 8);
      b = box(0.14, 0.14, 0.82, 0.82, 0, 29);
      s += b.spill(0.3) + b.walls(WL, WR, WT) + b.window(b.L, 0.08, 0.6, 3, 19, 2) + b.door(b.L, 0.68, 0.92, 18) + b.window(b.R, 0.1, 0.9, 3, 19, 3) + awning(b, 27, 5, 'LR', 0.15, 6.5) + cup(Q(0.42, 0.42, 29));
      s += tree(Q(0.16, 1.28), 6.5) + tree(Q(1.28, 0.16), 6.5) + table(Q(0.56, 1.24)) + table(Q(1.24, 0.6));
    } else if (id === 'roofdeck') {
      b = box(0.08, 0.08, 1.06, 1.06, 0, 28);
      const g = cl && !paint ? '#48525B' : own, rail = (z) => `<polyline points="${pts([Q(0.08, 1.06, z), Q(1.06, 1.06, z), Q(1.06, 0.08, z)])}" fill="none" stroke="${g}" stroke-width="1.300" stroke-linejoin="round"/>`;
      s = b.spill(0.28) + b.walls(WL, WR, WT) + b.window(b.L, 0.06, 0.62, 3, 18, 3) + b.door(b.L, 0.7, 0.93, 18) + b.window(b.R, 0.08, 0.92, 3, 18, 4) + awning(b, 25, 7, 'LR', 0.14, 6)
        + cup([49, Q(0.26, 0.26, 28)[1]], 0.95);
      [[0.2, 0.9], [0.9, 0.2]].forEach(([x, y]) => { const p = Q(x, y, 28); s += table(p) + parasol(p, 11, 15); });
      s += rail(34); for (const u of [0, 0.25, 0.5, 0.75, 1]) { s += ln(b.L(u, 28), b.L(u, 34), g, 1.1) + ln(b.R(u, 28), b.R(u, 34), g, 1.1); }
    } else if (id === 'round') {
      const cx = 50, cy = 84, rx = 32, ry = 16, h = 30;
      const at = (t, r, z) => [cx + r * Math.cos(t), cy - z + r / 2 * Math.sin(t)];
      const band = (t0, t1, z0, z1, fill, x) => { const N = 6, p = []; for (let k = 0; k <= N; k++) p.push(at(t0 + (t1 - t0) * k / N, rx, z1)); for (let k = N; k >= 0; k--) p.push(at(t0 + (t1 - t0) * k / N, rx, z0)); return P(p, fill, x); };
      if (!cl) s += P([Q(0.1, 0.1), Q(1.36, 0.1), Q(1.36, 1.36), Q(0.1, 1.36)], '#F3F5F6', ' opacity="0.07"');
      s += band(Math.PI / 2, Math.PI, 0, h, WL) + band(0, Math.PI / 2, 0, h, WR);
      const D = Math.PI / 180;
      [[8, 32], [35, 59], [62, 86], [114, 141], [144, 172]].forEach(([a, e]) => { s += band(a * D, e * D, 3, 20, a < 90 ? winR : win); });
      s += band(90 * D, 110 * D, 0, 19, cl ? '#161C22' : SL) + band(95 * D, 105 * D, 8, 17, win);
      const n = 12, zA = 28; for (let k = 0; k < n; k++) { const a = Math.PI * (-0.06 + 1.12 * k / n), e = Math.PI * (-0.06 + 1.12 * (k + 1) / n), p = at(a, rx + 6.5, zA - 8), q = at(e, rx + 6.5, zA - 8), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 5], r = k < n / 2 - 1; s += path(`M${xy(at(a, rx, zA))}L${xy(at(e, rx, zA))}L${xy(q)}Q${xy(m)} ${xy(p)}Z`, k % 2 ? (r ? s2R : s2) : (r ? s1R : s1), edge); }
      s += `<ellipse cx="${cx}" cy="${cy - h}" rx="${rx}" ry="${ry}" fill="${WT}" stroke="${BG}" stroke-width="0.900"/>` + cup([cx, cy - h + 2]);
    } else {
      // van: long side to the left, windscreen to the right
      const x0 = 0.06, x1 = 1.3, y0 = 0.46, y1 = 1.0, zb = 5, zm = 17, zt = 33, xs = 1.14;
      const wheel = (x) => { const p = Q(x, y1, 4.5); return `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="5.200" ry="6.200" fill="${BG}" stroke="#5C6670" stroke-width="1.400"/><ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="1.800" ry="2.200" fill="${cl ? '#38424A' : '#8B96A0'}"/>`; };
      const up = cl ? '#38424A' : '#F3F5F6';
      if (!cl) s += P([Q(0.1, 1.02), Q(1.0, 1.02), Q(1.04, 1.38), Q(0.06, 1.38)], '#F3F5F6', ' opacity="0.10"');
      s += P([Q(x0, y1, zb), Q(x1, y1, zb), Q(x1, y1, zm), Q(x0, y1, zm)], white && !cl ? '#56626C' : SL, edge) + P([Q(x0, y1, zm), Q(x1, y1, zm), Q(xs, y1, zt), Q(x0, y1, zt)], own, edge)
        + P([Q(x1, y1, zb), Q(x1, y0, zb), Q(x1, y0, zm), Q(x1, y1, zm)], white && !cl ? '#434E57' : SR, edge) + P([Q(x1, y1, zm), Q(x1, y0, zm), Q(xs, y0, zt), Q(xs, y1, zt)], s1R, edge)
        + P([Q(x0, y0, zt), Q(xs, y0, zt), Q(xs, y1, zt), Q(x0, y1, zt)], WT, edge);
      // windscreen, headlights, cab window
      const wp = (t, u) => Q(x1 + (xs - x1) * t, y1 + (y0 - y1) * u, zm + (zt - zm) * t);
      s += P([wp(0.1, 0.1), wp(0.1, 0.9), wp(0.85, 0.9), wp(0.85, 0.1)], cl ? '#12181D' : BG, '') + (cl ? '' : P([wp(0.2, 0.2), wp(0.2, 0.42), wp(0.75, 0.32), wp(0.75, 0.16)], '#8B96A0', ' opacity="0.6"'));
      [0.18, 0.82].forEach((u) => { const p = Q(x1, y1 + (y0 - y1) * u, 11); s += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="1.800" ry="2.300" fill="${up}"/>`; });
      // serving hatch, counter and barista
      const h = (x, z) => Q(x, y1, z);
      s += P([h(0.16, 29), h(0.92, 29), h(0.92, 15), h(0.16, 15)], BG, '') + P([h(0.18, 28), h(0.9, 28), h(0.9, 16), h(0.18, 16)], win);
      if (!cl) { const p = h(0.5, 16); s += `<path d="M${f(p[0] - 3.6)} ${f(p[1])}v-2.500a3.600 2.600 0 0 1 7.200 0v2.500z" fill="${BG}"/><circle cx="${f(p[0])}" cy="${f(p[1] - 7)}" r="2.200" fill="${BG}"/>`; }
      s += P([Q(0.14, 1.0, 15), Q(0.94, 1.0, 15), Q(0.94, 1.1, 15), Q(0.14, 1.1, 15)], up, edge);
      const aw = { x0: 0.14, x1: 0.94, y1: 1.0, y0: 0.46, z0: 0, L: (u, z) => Q(0.14 + u * 0.8, 1.0, z) };
      s += awning(aw, 33, 6, 'L', 0.3, -3) + wheel(0.24) + wheel(1.08) + cup(Q(0.55, 0.73, zt), 0.95);
      s += stool(Q(0.34, 1.32)) + stool(Q(0.62, 1.32));
    }
    return s.replace(/(\.\d*?[1-9])0+(?=[^\d])/g, '$1');
  }
  return { PAINT, PAINT_NAME, draw, ORDER, NAME, WHAT, ANCH_R, ANCH_L };
};
