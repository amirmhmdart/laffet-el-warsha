// Rules: driving, rivals, weapons. No graphics in here, so it can move to Unity as it is.
import { T, L, at, locate, ground, solid, inPit, clamp, lerp, wrap } from './track.js';
export const DT = 1 / 120, LAPS = 3, G = 62, VMAX = 66, VBOOST = 98, MOUNT = .85, KINDS = ['plug', 'oil', 'horn'];
class Car {
  constructor(i) { Object.assign(this, { i, player: i === 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, steer: 0, gas: 0, hand: 0, driftT: 0, back: false, s: 0, d: 0, lane: 0, skill: 1, ground: true, air: 0, slope: 0, boost: 0, spin: 0, spinDir: 1, safeT: 0, blink: 0, weapon: null, mount: 0, slide: 0, hitT: 0, landed: 0, place: 0, done: 0, falls: 0, hits: 0, taken: 0, wait: 0, kind: 'floor', scrape: 0, stuck: 0 }); }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get lap() { return clamp(Math.floor((this.s - T.start * T.step) / L) + 1, 1, LAPS); }
  get armed() { return this.weapon && this.mount >= MOUNT; }
}
export class Game {
  constructor(n = 6, seed = 7) {
    this.r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.r(); this.t = 0; this.state = 'ready'; this.count = 3; this.events = []; this.shots = []; this.puddles = []; this.assist = 1.5;
    this.picks = T.picks.map((p, i) => ({ ...p, i, off: 0 })); this.S0 = T.start * T.step;
    this.cars = Array.from({ length: n }, (_, i) => { const c = new Car(i), g = (i + 4) % n, p = at(this.S0 - 9 - 11 * Math.floor(g / 2)), q = g % 2 ? 5.5 : -5.5; c.s = this.S0 - 9 - 11 * Math.floor(g / 2); c.x = p.x + Math.cos(p.h) * q; c.y = p.y - Math.sin(p.h) * q; c.yaw = p.h; c.lane = [0, -.7, .6, -.25, .9, .2][i % 6]; c.skill = i ? [.955, .97, .985, 1, 1.012][(i - 1) % 5] : 1; return c; });
    this.player = this.cars[0]; this.over = 0;
  }
  start() { this.state = 'count'; this.count = 3; }
  ev(...e) { this.events.push(e); }
  order() { return [...this.cars].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.s - a.s); }
  rank(c) { return this.order().indexOf(c) + 1; }
  step(dt) {
    this.t += dt;
    if (this.state === 'count') { const k = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== k) this.ev(this.count <= 0 ? 'go' : 'tick'); if (this.count <= 0) this.state = 'race'; return; }
    if (this.state !== 'race' && this.state !== 'over') return;
    for (const c of this.cars) { if (!c.player || this.auto || c.done) this.bot(c, dt); this.move(c, dt); }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) this.bump(this.cars[i], this.cars[j]);
    this.arms(dt);
  }
  // ---- rivals drive with the same pedals as the player
  bot(c, dt) {
    const v = c.speed, look = 13 + v * .30, p = at(c.s + look), tx = p.x + Math.cos(p.h) * c.lane * p.wb, ty = p.y - Math.sin(p.h) * c.lane * p.wb, e = wrap(Math.atan2(tx - c.x, ty - c.y) - c.yaw); let st = clamp(e * 3.1, -1, 1);
    for (const o of this.puddles) { const dx = o.x - c.x, dy = o.y - c.y, f = dx * Math.sin(c.yaw) + dy * Math.cos(c.yaw), l = dx * Math.cos(c.yaw) - dy * Math.sin(c.yaw); if (f > 0 && f < 34 && Math.abs(l) < 8 && c.i % 3) st -= Math.sign(l || 1) * .6; }
    c.steer = clamp(st, -1, 1); const turn = Math.abs(wrap(at(c.s + 26 + v * .35).h - c.yaw)); c.hand = 0; c.gas = turn > 1.15 && v > 50 ? 0 : 1; if (this.r() < dt * .25) c.lane = this.r() * 1.8 - .9;
    if (c.armed && !c.done && (c.wait -= dt) <= 0) {
      const me = this.order(), k = me.indexOf(c), front = me[k - 1], back = me[k + 1]; let ok = false;
      if (c.weapon === 'plug') ok = front && front.s - c.s < 170 && front.s - c.s > 14; else if (c.weapon === 'oil') ok = back && c.s - back.s < 60 && c.s - back.s > 8; else ok = this.cars.filter(q => q !== c && Math.hypot(q.x - c.x, q.y - c.y) < 26 && Math.abs(q.z - c.z) < 8).length > 0;
      if (ok && this.r() < dt * 2.2) this.fire(c);
    }
  }
  move(c, dt) {
    for (const k of ['boost', 'spin', 'safeT', 'blink', 'hitT', 'scrape']) c[k] = Math.max(0, c[k] - dt); if (c.weapon && c.mount < MOUNT) { c.mount += dt; if (c.mount >= MOUNT) { c.wait = .5 + this.r() * 2; this.ev('armed', c); } }
    const P = this.player, here = locate(c.x, c.y, c.s), v = c.speed; c.s = here.s; c.d = here.d;
    // steering: quick at low speed, heavier flat out; the car also leans gently back towards the road ahead
    const fwd = c.vx * Math.sin(c.yaw) + c.vy * Math.cos(c.yaw); c.back = fwd < -1;
    if (!c.spin) { const rate = (c.back ? -.75 : 1) * (c.hand && c.ground && v > 22 ? 1.22 : 1) * lerp(4.2, 3.1, clamp(v / 90, 0, 1)) * clamp(v / 21, 0, 1) * (c.ground ? 1 : .35); c.yaw += c.steer * rate * dt; if (c.ground && !c.back && !c.hand && c.gas >= 0) c.yaw += clamp(wrap(at(c.s + 9 + v * .16).h - c.yaw), -.9, .9) * (c.player && !this.auto ? this.assist * (1 - .7 * Math.abs(c.steer)) : .5) * dt * clamp(v / 20, 0, 1); }
    c.yaw = wrap(c.yaw); const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw);
    let top = VMAX * c.skill; if (!c.player && !c.done) top *= clamp(1 + (P.s - c.s) * .0009, .9, 1.13); if (c.boost > 0) top = VBOOST; if (c.done) top *= .55; if (c.spin) top = 0;
    const f = c.vx * fx + c.vy * fy, l = c.vx * fy - c.vy * fx;
    if (c.ground) {
      const go = c.gas > 0 || c.boost > 0, rev = c.gas < 0 && !c.spin, want = rev ? -24 : go ? top : 0, up = c.boost > 0 ? 150 : 62 * clamp(1.25 - f / top * .6, .4, 1.25) || 62, down = rev ? (f > 0 ? 150 : 55) : c.hand ? 30 : go ? 40 : c.spin ? 34 : 38;
      const nf = f + clamp(want - f, -down * dt, (f < 0 && !rev ? 140 : up) * dt), grip = c.spin ? 1.2 : c.hand && v > 18 ? 1.5 : Math.abs(c.steer) > .8 && v > 48 ? 4.6 : 8.5, nl = l * Math.exp(-grip * dt);
      if (c.hand && Math.abs(nl) > 10 && v > 28) c.driftT += dt; else { if (c.driftT > .45 && !c.hand && !c.spin) { c.boost = Math.max(c.boost, Math.min(.9, c.driftT * .8)); this.ev('drift', c); } c.driftT = 0; }
      c.slide = Math.abs(nl) + (c.spin ? 14 : 0) + (rev && f > 20 ? 14 : 0); c.vx = fx * nf + fy * nl; c.vy = fy * nf - fx * nl;
    }
    let nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    // the air hoses on both sides
    const q = locate(nx, ny, c.s), lim = q.w - 2; if (Math.abs(q.d) > lim && c.z > -3) { const sg = Math.sign(q.d), ox = -Math.cos(q.h) * sg, oy = Math.sin(q.h) * sg, over = Math.abs(q.d) - lim, vn = c.vx * ox + c.vy * oy; nx += ox * over; ny += oy * over; if (vn < 0) { c.vx -= ox * vn * 1.25; c.vy -= oy * vn * 1.25; const k = Math.exp(-1.1 * dt); c.vx *= k; c.vy *= k; if (-vn > 14 && !c.hitT) { c.hitT = .3; this.ev('crash', c, -vn, 'hose'); } c.scrape = .1; if (!c.spin && !c.back && c.gas >= 0) c.yaw += clamp(wrap(q.h - c.yaw), -.6, .6) * 5 * dt; } }
    for (const o of [3, -2]) { const w = solid(nx + fx * o, ny + fy * o, c.z); if (w) { nx += w[0] * w[2]; ny += w[1] * w[2]; const vn = c.vx * w[0] + c.vy * w[1]; if (vn < 0) { c.vx -= w[0] * vn * 1.3; c.vy -= w[1] * vn * 1.3; if (-vn > 10 && !c.hitT) { c.hitT = .3; this.ev('crash', c, -vn, 'hard'); } } const tx = -w[1], ty = w[0], along = Math.sign(tx * Math.sin(q.h) + ty * Math.cos(q.h)) || 1; c.vx += tx * along * 90 * dt; c.vy += ty * along * 90 * dt; if (!c.spin && !c.back) c.yaw += clamp(wrap(Math.atan2(tx * along, ty * along) - c.yaw), -1, 1) * 6 * dt; c.stuck += dt; } }
    // height
    const [h, g, kind] = ground(nx, ny, c.z), vb = c.vz - G * dt, zb = c.z + vb * dt;
    if (zb <= h + (c.ground ? .14 : 0)) {
      if (!c.ground) { c.landed = clamp(-c.vz / 45, 0, 1); if (c.air > .22) this.ev('land', c, c.landed, kind); }
      c.vy -= G * g / (1 + g * g) * dt * .5; c.vz = clamp(c.vy * g, -60, 60); c.z = h; c.ground = true; c.air = 0; c.slope = g; c.kind = kind; if (c.speed < 6 && c.gas > 0 && !c.spin) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * .6);
    } else { c.vz = vb; c.z = zb; c.ground = false; c.air += dt; }
    c.x = nx; c.y = ny;
    if (c.ground && !c.boost && !c.spin) for (const b of T.boosts) { const dx = c.x - b.x, dy = c.y - b.y, a = dx * Math.sin(b.a) + dy * Math.cos(b.a), o = dx * Math.cos(b.a) - dy * Math.sin(b.a); if (Math.abs(a) < 6 && Math.abs(o) < b.w && c.z < 1) { c.boost = .8; this.ev('boost', c); } }
    if (c.z < -26 || c.stuck > 1.6) this.respawn(c);
    if (!c.done && c.s > this.S0 + L * LAPS) { c.done = this.t; c.place = this.cars.filter(q => q.done).length; this.ev('finish', c); if (c.player) { this.state = 'over'; } }
    const lp = Math.floor((c.s - this.S0) / L); if (lp > (c.lp ?? 0)) { c.lp = lp; if (lp < LAPS) this.ev('lap', c, lp + 1); }
  }
  respawn(c) { let s = c.s - 6; for (let k = 0; k < 60; k++) { const p = at(s); if (!inPit(p.x, p.y) && p.y > -900 && !solid(p.x, p.y, 0, 3)) break; s -= 4; } if (c.stuck > 1.6) s = c.s + 8; const p = at(s); Object.assign(c, { s, x: p.x, y: p.y, z: ground(p.x, p.y, 40)[0] + 7, yaw: p.h, vx: Math.sin(p.h) * 34, vy: Math.cos(p.h) * 34, vz: 0, spin: 0, blink: 1.3, safeT: 1.6, stuck: 0, boost: 0 }); c.falls++; this.ev('respawn', c); }
  bump(a, b) {
    if (a.blink || b.blink || Math.abs(a.z - b.z) > 3) return; const dx = b.x - a.x, dy = b.y - a.y, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), al = (dx * sn + dy * cs) / 7.6, ac = (dx * cs - dy * sn) / 3.5, q = al * al + ac * ac; if (q >= 1) return;
    const d = Math.hypot(dx, dy) || .01, nx = dx / d, ny = dy / d, push = (1 - Math.sqrt(q)) * 1.7, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, kick = Math.max(0, -rel) * .8 + 5; a.x -= nx * push * .5; a.y -= ny * push * .5; b.x += nx * push * .5; b.y += ny * push * .5; a.vx -= nx * kick * .5; a.vy -= ny * kick * .5; b.vx += nx * kick * .5; b.vy += ny * kick * .5;
    if (-rel > 7 && !a.hitT) { a.hitT = b.hitT = .25; this.ev('bump', a, b, -rel); if (-rel > 34) { const v = a.speed > b.speed ? b : a; if (!v.safeT) { v.spin = .45; v.spinDir = Math.sign(ac) || 1; } } }
  }
  // ---- weapons
  fire(c) {
    if (!c.armed || c.spin || this.state !== 'race') return false; const w = c.weapon; c.weapon = null; c.mount = 0; this.ev('fire', c, w);
    if (w === 'plug') { const o = this.order(), k = o.indexOf(c), tg = o.slice(0, k).reverse().find(q => !q.done && q.s - c.s < 260) || null; this.shots.push({ x: c.x + Math.sin(c.yaw) * 5, y: c.y + Math.cos(c.yaw) * 5, z: c.z + 4.2, vz: 6, yaw: c.yaw, s: c.s + 5, own: c, tg, t: 0, off: c.d }); }
    else if (w === 'oil') { for (let k = 0; k < 3; k++) { const b = 8 + k * 7.5, x = c.x - Math.sin(c.yaw) * b, y = c.y - Math.cos(c.yaw) * b; if (!inPit(x, y)) this.puddles.push({ x, y, z: ground(x, y, c.z + 1)[0], r: 6.4 - k * .7, t: 13, age: -k * .12, own: c, id: this.r() }); } }
    else for (const q of this.cars) { if (q === c) continue; const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); if (d < 46 && Math.abs(q.z - c.z) < 14) this.hit(q, c, 'horn', dx / (d || 1), dy / (d || 1), 1 - d / 70); }
    if (w === 'horn') this.shots = this.shots.filter(s => { const near = s.own !== c && Math.hypot(s.x - c.x, s.y - c.y) < 50; if (near) this.ev('pop', s); return !near; });
    return true;
  }
  hit(c, by, kind, nx = 0, ny = 0, k = 1) {
    if (c.safeT || c.blink || c.done) return; c.safeT = 2.2; c.taken++; if (by && by !== c) by.hits++; c.spinDir = this.r() < .5 ? -1 : 1; c.boost = 0;
    if (kind === 'plug') { c.vx = c.vx * .35 + nx * 14; c.vy = c.vy * .35 + ny * 14; c.vz = 25; c.ground = false; c.z += .3; c.spin = 1.15; } else if (kind === 'oil') c.spin = 1.05; else { c.vx += nx * 74 * k; c.vy += ny * 74 * k; c.vz = 15; c.ground = false; c.z += .3; c.spin = .75; }
    this.ev('hit', c, by, kind);
  }
  arms(dt) {
    for (const p of this.picks) { p.off = Math.max(0, p.off - dt); if (p.off) continue; for (const c of this.cars) if (!c.weapon && !c.done && Math.abs(c.z - p.z) < 6 && Math.hypot(c.x - p.x, c.y - p.y) < 6.2) { p.off = 3; c.weapon = p.k; c.mount = 0; c.from = [p.x, p.y, p.z + 4]; this.ev('pick', c, p); break; } }
    for (const o of this.puddles) { o.t -= dt; o.age += dt; for (const c of this.cars) if (c.ground && Math.abs(c.z - o.z) < 1 && o.age > .15 && (c !== o.own || o.age > 1.6) && Math.hypot(c.x - o.x, c.y - o.y) < o.r) this.hit(c, o.own, 'oil'); } this.puddles = this.puddles.filter(o => o.t > 0);
    for (const c of this.cars) for (const o of T.oil) if (c.ground && c.z < 1 && Math.hypot(c.x - o[0], c.y - o[1]) < o[2] && c.speed > 30) { c.yaw += Math.sin(this.t * 9 + c.i) * 1.4 * dt; c.slide = Math.max(c.slide, 9); }
    for (const s of this.shots) {
      s.t += dt; const V = 60 + Math.min(1, s.t * 2.5) * 85, q = locate(s.x, s.y, s.s, 10); s.s = q.s; let tx, ty; const g = s.tg; if (g && g.s - s.s < 34 && !g.blink) { tx = g.x; ty = g.y; } else { const p = at(s.s + 20), o = clamp(s.off * Math.exp(-s.t * 2), -p.wb, p.wb); tx = p.x + Math.cos(p.h) * o; ty = p.y - Math.sin(p.h) * o; }
      s.yaw += clamp(wrap(Math.atan2(tx - s.x, ty - s.y) - s.yaw), -8.5 * dt, 8.5 * dt); s.x += Math.sin(s.yaw) * V * dt; s.y += Math.cos(s.yaw) * V * dt; const tz = Math.max(ground(s.x, s.y, s.z + 2)[0], 0) + 2.4, z2 = g && Math.hypot(g.x - s.x, g.y - s.y) < 25 ? Math.max(tz, g.z + 1.8) : tz; s.z += (z2 - s.z) * (1 - Math.exp(-7 * dt));
      for (const c of this.cars) if (c !== s.own && !c.blink && Math.hypot(c.x - s.x, c.y - s.y) < 4.4 && Math.abs(c.z + 1.5 - s.z) < 5) { this.hit(c, s.own, 'plug', Math.sin(s.yaw), Math.cos(s.yaw)); s.dead = 1; this.ev('boom', s); break; }
      if (!s.dead && (s.t > 4.2 || solid(s.x, s.y, s.z, .5))) { s.dead = 1; this.ev('boom', s); }
    } this.shots = this.shots.filter(s => !s.dead);
  }
}
