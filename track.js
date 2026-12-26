// The loop and every surface a car can touch. Centimetres: x right, y into the room, z up. No graphics here.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export let T, N, L, STEP;
export const setTrack = t => { T = t; N = t.pts.length; L = t.length; STEP = t.step; };
export const pt = i => T.pts[((i % N) + N) % N];
// position, heading and widths at distance s
export const at = s => { const f = s / STEP, i = Math.floor(f), k = f - i, a = pt(i), b = pt(i + 1), c = pt(i - 1), d = pt(i + 2); return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), w: lerp(a[2], b[2], k), wb: lerp(a[3], b[3], k), h: Math.atan2(d[0] - c[0], d[1] - c[1]) }; };
// nearest point on the loop, looked for close to where the car last was so nobody can skip a part
export const locate = (x, y, s, reach = 14) => { let i0 = Math.round(s / STEP), best = 1e9, bi = i0; for (let i = i0 - reach; i <= i0 + reach; i++) { const p = pt(i), d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < best) { best = d; bi = i; } } const p = at(bi * STEP), dx = x - p.x, dy = y - p.y, f = dx * Math.sin(p.h) + dy * Math.cos(p.h); return { s: bi * STEP + f, d: dx * Math.cos(p.h) - dy * Math.sin(p.h), h: p.h, w: p.w }; };
const UP = 1.9;
const inR = (r, x, y) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
export const inPit = (x, y) => inR(T.pit, x, y);
// highest surface at or just above z: [height, slope along y, kind]
export const ground = (x, y, z) => {
  let h = inPit(x, y) ? -T.pit.depth : 0, g = 0, k = h < 0 ? 'pit' : 'floor';
  for (const b of T.boards) if (inR(b, x, y) && b.h <= z + UP && b.h > h) { h = b.h; g = 0; k = 'wood'; }
  const R = T.ramp, D = T.deck; if (inR(R, x, y)) { const q = R.h * (y - R.y0) / (R.y1 - R.y0); if (q <= z + UP && q > h) { h = q; g = R.h / (R.y1 - R.y0); k = 'wood'; } }
  if (inR(D, x, y) && D.h <= z + UP && D.h > h) { h = D.h; g = 0; k = 'metal'; }
  return [h, g, k];
};
// solid things standing in the road: returns the push-out normal or null
export const solid = (x, y, z, r = 1.5) => {
  const [tx, ty, tr, th] = T.tyre; if (z < th - 1 && !(inR(T.ramp, x, y) && z > T.ramp.h * (y - T.ramp.y0) / (T.ramp.y1 - T.ramp.y0) - 2)) { const dx = x - tx, dy = y - ty, d = Math.hypot(dx, dy); if (d < tr + r) return [dx / (d || 1), dy / (d || 1), tr + r - d]; }
  const R = T.ramp; if (y > R.y0 + 8 && y < R.y1 && x > R.x0 - r && x < R.x1 + r) { const q = R.h * (y - R.y0) / (R.y1 - R.y0); if (z < q - UP - .6) { const l = x - R.x0 + r, m = R.x1 + r - x; return l < m ? [-1, 0, l] : [1, 0, m]; } }
  const P = T.pipe; if (x > P.x0 - r && x < P.x1 + r && z < P.r * 2) { const d = y - P.y, a = Math.abs(d); if (a > P.r - r && a < P.r + 1 + r) { const s = Math.sign(d) || 1; return a < P.r + .3 ? [0, -s, a - (P.r - r)] : [0, s, P.r + 1 + r - a]; } }
  for (const p of T.posts) { const dx = x - p[0], dy = y - p[1], d = Math.hypot(dx, dy); if (d < p[2] + r && z < p[3]) return [dx / (d || 1), dy / (d || 1), p[2] + r - d]; }
  return null;
};
