// What you own and what it has learned. Kept on this device for now; an account can carry the same record later.
import { CARS, IDS, MAPS, XP, MODS, COST, fresh, levelOf } from './spec.js'; import { clamp } from './track.js';
export const OPEN = /(^|[#&?])all\b/.test(location.hash + location.search), KEY = OPEN ? 'garage-open' : /^#start\b/.test(location.hash) ? 'garage-start' : 'garage-1'; export const PLACES = { dye: 0, ice: 0, pool: 250, pooln: 450, shop: 350, pin: 500 };
const blank = () => ({ v: 1, scrap: OPEN ? 9999 : 0, own: IDS.filter(k => OPEN || !CARS[k].price), maps: Object.keys(MAPS).filter(m => OPEN || !PLACES[m]), cars: {}, car: 'stiletto', map: 'dye', races: 0, wins: 0, best: {}, learnt: 0, set: { help: 2, foe: 0, sound: 1, look: 0 } });
const fit = q => { const o = blank(), s = q?.v === 1 ? { ...o, ...q, set: { ...o.set, ...q.set } } : o; if (OPEN) { s.own = [...IDS]; s.maps = Object.keys(MAPS); } if (!CARS[s.car] || !s.own.includes(s.car)) s.car = 'stiletto'; if (!MAPS[s.map] || !s.maps.includes(s.map)) s.map = 'dye'; return s; };
export let S = blank(); try { S = fit(JSON.parse(localStorage.getItem(KEY))); } catch { }
export const adopt = (q, gift = 0) => { S = fit(q); S.scrap += gift; }, hook = {};
export const keep = () => { S.at = Date.now(); hook.keep?.(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
export const build = k => { const f = fresh(), q = S.cars[k] ||= f; q.mods = { ...f.mods, ...q.mods }; return q; };
// the driver: everything every gun ever learned, added up
export const driver = () => { let x = Object.values(S.cars).reduce((a, q) => a + (q.xp || 0), 0), n = 1; while (x >= 150 + n * 150) x -= 150 + n++ * 150; return { n, k: x / (150 + n * 150) }; };
export const level = () => Math.min(9, S.wins + Math.floor(S.races / 4));     // rivals grow with you
// rivals come with upgrades of their own, always a step behind
export const rival = (lv, r) => { const b = fresh(); b.xp = XP[clamp(Math.floor(lv / 2 + r() * .9), 0, 4)]; b.p3 = 1 + (r() < .5 ? 1 : 0); b.p5 = 1 + (r() < .5 ? 1 : 0); for (const m of ['tyre', 'engine', 'armour']) b.mods[m] = clamp(Math.floor(lv / 3 + r() * 1.1 - .2), 0, 3); b.paint = Math.floor(r() * 3); return b; };
const pay = n => S.scrap < n ? false : (S.scrap -= n, true);
export const buyCar = k => !S.own.includes(k) && pay(CARS[k].price) && (S.own.push(k), keep(), true);
export const buyMap = m => !S.maps.includes(m) && pay(PLACES[m]) && (S.maps.push(m), keep(), true);
export const nextCost = (k, m) => { const n = build(k).mods[m]; return n >= MODS[m] ? null : COST[m][n]; };
export const buyMod = (k, m) => { const c = nextCost(k, m); return c !== null && S.own.includes(k) && pay(c) && (build(k).mods[m]++, keep(), true); };
// what a race is worth
export function earn(g, map) {
  const c = g.player, p = g.rank(c), b = build(c.c.k), was = levelOf(b.xp), d0 = driver().n, xp = Math.round([270, 220, 180, 150, 120, 100][p - 1] + Math.min(c.hits * .35, 160)), first = p === 1 && S.best[map]?.p !== 1, L = [['place', [230, 180, 140, 105, 80, 60][p - 1]]]; if (c.wrecks) L.push(['wrecks', Math.min(8, c.wrecks) * 14]); if (c.driftAll > 3) L.push(['drift', Math.min(60, Math.round(c.driftAll * 1.5))]); if (first) L.push(['first', 150]); b.xp += xp; const dn = driver().n; if (dn > d0) L.push(['level', (dn - d0) * 100]); const scrap = L.reduce((a, q) => a + q[1], 0);
  S.scrap += scrap; S.races++; if (p === 1) S.wins++; const t = c.done - g.t0, o = S.best[map], rec = o && t < o.t; S.best[map] = { p: Math.min(p, o?.p ?? 9), t: Math.min(t, o?.t ?? 1e9) }; keep(); return { L, scrap, xp, was, now: levelOf(b.xp), rec, rank: dn > d0 ? dn : 0 };
}
