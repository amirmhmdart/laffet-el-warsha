// Reasons to come back: a rival who remembers, a piece of their car on yours, and one same race for everybody each day.
import { S, keep, rival } from './save.js'; import { IDS, MAPS, XP, fresh } from './spec.js'; import { T, L, at, land, locate, clamp } from './track.js';
// what they bring: the one thing your own weapon has no answer to
export const COUNTER = { stiletto: 'pod', tuk: 'nitro', brick: 'emp', sweeper: 'harpoon', mule: 'mine', crab: 'patch', hexa: 'emp' };
export const SLOTS = 4;
export const panels = k => (S.tro ||= {})[k] || [];
// the one who is waiting for you in this race, if any
export const foe = mine => { const f = S.feud; return f && f.k !== mine ? { ...f, gear: COUNTER[mine] } : null; };
export const foeBuild = (f, lv, r) => { const b = rival(lv + .8 * f.n, r); b.paint = f.p; return b; };
// the race is over: who took what from whom, and who will not forget it
export function settle(g) {
  const me = g.player, mine = me.k, q = g.cars.find(c => c.foe), out = {}; S.tro ||= {};
  if (q) { if (g.rank(me) < g.rank(q)) { const a = S.tro[mine] ||= [], used = a.map(p => p.s), s = [0, 1, 2, 3].find(i => !used.includes(i)) ?? a.shift().s; a.push({ k: q.k, p: q.c.b0.paint, s }); S.scrap += 60; S.feud = null; out.took = { k: q.k, p: q.c.b0.paint, n: a.length }; }
    else { const a = S.tro[mine] || [], i = a.findIndex(p => p.k === q.k); if (i >= 0) { out.back = a[i]; a.splice(i, 1); } S.feud.n = Math.min(3, S.feud.n + 1); out.lost = { k: q.k, p: q.c.b0.paint }; } }
  // the next one: whoever you hurt most, else whoever came in next to you
  if (!S.feud) { const o = g.order(), i = o.indexOf(me), c = g.cars.filter(c => c !== me && c !== q).sort((a, b) => (b.sore || 0) - (a.sore || 0) || Math.abs(o.indexOf(a) - i) - Math.abs(o.indexOf(b) - i))[0]; if (c) { S.feud = { k: c.k, p: c.c.b0.paint, n: 0 }; out.next = { k: c.k, p: c.c.b0.paint, sore: c.sore || 0, gear: COUNTER[mine] }; } }
  keep(); return out;
}
// ---------- one race a day, the same for everybody: same place, same car, same luck
const D0 = Date.UTC(2026, 0, 1), DAY = 864e5; export const today = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - D0) / DAY); };
const mix = n => { n = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); return (n ^ n >>> 13) >>> 0; };
export function daily(d) { const h = mix(d + 11), mp = Object.keys(MAPS), b = fresh(); let m = h % mp.length, k = (h >>> 8) % IDS.length; if (mix(d + 10) % mp.length === m) m = (m + 1 + (h >>> 20) % (mp.length - 1)) % mp.length; b.xp = XP[2]; b.p3 = 1 + (h >>> 5 & 1); b.paint = (h >>> 12) % 3; b.mods.tyre = b.mods.engine = 1; return { d, map: mp[m], k: IDS[k], build: b, seed: 1 + h % 99991 }; }
// a lap on paper: five points a second, four small numbers each
const F = 5, b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), W8 = v => (Math.round(v) % 256 + 256) % 256, S8 = v => v > 127 ? v - 256 : v;
export class Tape { constructor() { this.p = []; this.n = 0; } put(t, c) { while (this.n / F <= t) { this.p.push([c.x, c.y, c.z - land(c.x, c.y), c.yaw]); this.n++; } }
  pack(d, time) { const p = this.p, u = new Uint8Array(10 + p.length * 4), v = new DataView(u.buffer); v.setUint16(0, d); v.setUint16(2, Math.round(time * 100)); let x = Math.round(p[0][0] * 4), y = Math.round(p[0][1] * 4); v.setInt16(4, x); v.setInt16(6, y); v.setUint16(8, p.length); p.forEach((q, i) => { const nx = clamp(Math.round(q[0] * 4) - x, -127, 127), ny = clamp(Math.round(q[1] * 4) - y, -127, 127); x += nx; y += ny; u.set([W8(nx), W8(ny), clamp(Math.round(q[2] * 5), 0, 255), W8(q[3] / 6.28319 * 256)], 10 + i * 4); }); return b64(u); } }
export function unpack(s) { try { const u = un(s), v = new DataView(u.buffer), n = v.getUint16(8); if (n < 20 || u.length < 10 + n * 4) return null; let x = v.getInt16(4), y = v.getInt16(6), w = null; const p = []; for (let i = 0; i < n; i++) { x += S8(u[10 + i * 4]); y += S8(u[11 + i * 4]); let a = u[13 + i * 4] / 256 * 6.28319; if (w !== null) a = w + Math.atan2(Math.sin(a - w), Math.cos(a - w)); w = a; p.push([x / 4, y / 4, u[12 + i * 4] / 5, a]); } return { d: v.getUint16(0), t: v.getUint16(2) / 100, p }; } catch { return null; } }
export function where(g, t) { const f = clamp(t * F, 0, g.p.length - 1.001), i = Math.floor(f), k = f - i, q = j => g.p[clamp(j, 0, g.p.length - 1)], a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), cr = n => .5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k ** 3), x = cr(0), y = cr(1); return { x, y, z: land(x, y) + Math.max(0, cr(2)), yaw: cr(3), end: t * F > g.p.length - 1 }; }
// how far round the lap each point is, to say how much ahead or behind you are
export function pace(g, S0) { let s = S0; g.u = g.p.map(q => { s = Math.max(s, locate(q[0], q[1], s + 6, 24).s); return s - S0; }); }
export function gap(g, u, t) { const a = g.u; let i = 1; while (i < a.length - 1 && a[i] < u) i++; const k = clamp((u - a[i - 1]) / Math.max(.01, a[i] - a[i - 1]), 0, 1); return t - (i - 1 + k) / F; }
// a lap somebody sent you
export let guest = null; { const m = /[#&]vs=([\w-]+)/.exec(location.hash); if (m) guest = unpack(m[1]); }
export const dayNow = () => guest ? guest.d : today();
export const mark = d => (S.day ||= {})[d];
export const ghostOf = d => { const m = mark(d), own = m?.g ? unpack(m.g) : null; return guest?.d === d && (!own || own.t > guest.t) ? guest : own; };
export function daySettle(d, best, tape) { S.day ||= {}; for (const k of Object.keys(S.day)) if (+k < d - 3 && +k !== guest?.d) delete S.day[k]; const m = S.day[d] ||= { n: 0 }, was = m.t, out = { L: [], rec: false }; m.n++; S.races++; if (!was) { S.run = S.last === d - 1 ? (S.run || 0) + 1 : S.last === d ? S.run || 1 : 1; S.last = d; out.L.push(['day', 80]); if (S.run > 1) out.L.push(['run', Math.min(5, S.run) * 15]); } if (best && (!was || best < was)) { m.t = best; m.g = tape.pack(d, best); out.rec = !!was; if (was) out.L.push(['better', 15]); if (guest?.d === d && best < guest.t && !(was < guest.t)) out.L.push(['beat', 60]); } out.scrap = out.L.reduce((a, q) => a + q[1], 0); S.scrap += out.scrap; out.best = m.t; out.run = S.run; out.lap = best; keep(); return out; }
export const link = d => { const m = mark(d); return m?.g ? location.origin + location.pathname + '#vs=' + m.g : ''; };
