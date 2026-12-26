// The loop and the ground. Centimetres: x right, y into the yard, z up. No graphics here.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export let T, N, L, STEP, HG; export const GX = 409, GY = 381;
export const setTrack = (t, h) => { T = t; N = t.pts.length; L = t.length; STEP = t.step; HG = h; };
export const pt = i => T.pts[((i % N) + N) % N];
// position, heading and widths at distance s
export const at = s => { const f = s / STEP, i = Math.floor(f), k = f - i, a = pt(i), b = pt(i + 1), c = pt(i - 1), d = pt(i + 2); return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), w: lerp(a[2], b[2], k), wb: lerp(a[3], b[3], k), h: Math.atan2(d[0] - c[0], d[1] - c[1]) }; };
// nearest point on the loop, looked for close to where the car last was so nobody can skip a part
export const locate = (x, y, s, reach = 12) => { const i0 = Math.round(s / STEP); let best = 1e9, bi = i0; for (let i = i0 - reach; i <= i0 + reach; i++) { const p = pt(i), d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < best) { best = d; bi = i; } } const p = at(bi * STEP), dx = x - p.x, dy = y - p.y, f = dx * Math.sin(p.h) + dy * Math.cos(p.h); return { s: bi * STEP + f, d: dx * Math.cos(p.h) - dy * Math.sin(p.h), h: p.h, w: p.w }; };
// height of the powder and sand
export const land = (x, y) => { const B = T.box, u = clamp((x - B.x0) / (B.x1 - B.x0) * (GX - 1), 0, GX - 1.001), v = clamp((y - B.y0) / (B.y1 - B.y0) * (GY - 1), 0, GY - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * GX + i; return ((HG[o] * (1 - a) + HG[o + 1] * a) * (1 - b) + (HG[o + GX] * (1 - a) + HG[o + GX + 1] * a) * b) / 300; };
export const onRamp = (x, y) => { const R = T.ramp; return x > R.x0 && x < R.x1 && Math.abs(y - R.y) < R.w; }, rampZ = x => { const R = T.ramp, q = clamp((x - R.x0) / (R.x1 - R.x0), 0, 1); return .5 + R.h * q * q * (1.6 - .6 * q); };
// highest surface at or just above z: [height, on wood?]
export const ground = (x, y, z) => { const h = land(x, y); if (onRamp(x, y)) { const q = rampZ(x); if (q > h && q <= z + 2.4) return [q, 1]; } return [h, 0]; };
// the scoop is solid from the side and from behind
export const solid = (x, y, z, r = 1.7) => { const R = T.ramp; if (x < R.x0 + 14 || x > R.x1 + r || Math.abs(y - R.y) > R.w + r || z > rampZ(Math.min(x, R.x1)) - 2.4) return null; const a = R.w + r - Math.abs(y - R.y), b = R.x1 + r - x; return b < a ? [1, 0, b] : [0, Math.sign(y - R.y) || 1, a]; };
