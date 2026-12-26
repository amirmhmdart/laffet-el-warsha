// Rules: driving, drift, guns, heat, rivals. No graphics in here, so it can move to Unity as it is.
import { T, L, at, locate, land, ground, solid, onRamp, clamp, lerp, wrap } from './track.js';
export const DT = 1 / 120, LAPS = 3, G = 66, VMAX = 82, VBOOST = 112, EDGE = 9;
// every vehicle's own gun. A faster Stiletto fires faster.
export const KIND = {
  stiletto: { rate: v => lerp(6.5, 12.5, clamp(v / VMAX, 0, 1)), dmg: 5.2, heat: .031, spread: .014, n: 1, speed: 340, reach: 120, hw: 1.75, hl: 3.9 },
  tuk: { rate: () => 13, dmg: 2.8, heat: .024, spread: .035, n: 1, speed: 300, reach: 100, hw: 1.3, hl: 2.8 },
  brick: { rate: () => 1.9, dmg: 4.2, heat: .15, spread: .10, n: 6, speed: 260, reach: 66, hw: 1.9, hl: 4.7 } };
export const GRID = ['stiletto', 'tuk', 'brick', 'tuk', 'brick', 'stiletto'], TIER = [.5, 1.15, 1.9], BOOST = [.5, .9, 1.4];
class Car {
  constructor(i) { Object.assign(this, { i, k: GRID[i], player: i === 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, steer: 0, gas: 0, hand: 0, drift: 0, slip: 0, charge: 0, tier: 0, back: false, s: 0, d: 0, lane: 0, skill: 1, ground: true, air: 0, boost: 0, spin: 0, spinDir: 1, spin0: 1, safe: 0, blink: 0, slide: 0, hitT: 0, landed: 0, done: 0, wrecks: 0, wrecked: 0, stuck: 0, bank: 0, wood: 0, trig: 0, heat: 0, hot: 0, gunT: 0, aim: 0, tg: null, arm: 100, hurtT: 0, burst: 0, driftTime: 0, bestDrift: 0, side: 1 }); this.g = KIND[this.k]; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get lap() { return clamp(Math.floor((this.s - T.start * T.step) / L) + 1, 1, LAPS); }
}
export class Game {
  constructor(n = 6, seed = 7) {
    this.r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.r(); this.t = 0; this.state = 'ready'; this.count = 3; this.events = []; this.shots = []; this.assist = 1.3; this.S0 = T.start * T.step;
    this.cars = Array.from({ length: n }, (_, i) => { const c = new Car(i), g = (i + 4) % n; c.s = this.S0 - 9 - 13 * Math.floor(g / 2); const p = at(c.s), q = g % 2 ? 7 : -7; c.x = p.x + Math.cos(p.h) * q; c.y = p.y - Math.sin(p.h) * q; c.z = land(c.x, c.y); c.yaw = p.h; c.lane = [0, -.7, .6, -.25, .8, .2][i % 6]; c.skill = i ? [.915, .935, .955, .975, .99][(i - 1) % 5] : 1; return c; });
    this.player = this.cars[0];
  }
  start() { this.state = 'count'; this.count = 3; }
  ev(...e) { this.events.push(e); }
  order() { return [...this.cars].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.s - a.s); }
  rank(c) { return this.order().indexOf(c) + 1; }
  step(dt) {
    this.t += dt;
    if (this.state === 'count') { const k = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== k) this.ev(this.count <= 0 ? 'go' : 'tick'); if (this.count <= 0) { this.state = 'race'; this.t0 = this.t; } return; }
    if (this.state !== 'race' && this.state !== 'over') return;
    for (const c of this.cars) { if (!c.player || this.auto || c.done) this.bot(c, dt); this.move(c, dt); this.gun(c, dt); }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) this.bump(this.cars[i], this.cars[j]);
    this.fly(dt);
  }
  // ---- rivals use the same pedals, the same drift and the same trigger as the player
  bot(c, dt) {
    const v = c.speed, p = at(c.s + 15 + v * .30), tx = p.x + Math.cos(p.h) * c.lane * p.wb, ty = p.y - Math.sin(p.h) * c.lane * p.wb, hv = v > 5 ? Math.atan2(c.vx, c.vy) : c.yaw, to = Math.atan2(tx - c.x, ty - c.y);
    const bend = wrap(at(c.s + 46).h - at(c.s + 4).h) / 42 * v; c.gas = 1;
    if (c.drift) { const want = clamp(wrap(to - hv) * 2.7, -2.2, 2.2); c.steer = clamp((want * c.drift - .95) / .85, -1, 1) * c.drift; c.hand = bend * c.drift > .42 && c.driftTime < 3 ? 1 : 0; }
    else { c.steer = clamp(wrap(to - c.yaw) * 3, -1, 1); c.hand = Math.abs(bend) > .95 && v > 50 && c.ground && !c.wood && c.steer * bend > 0 && this.r() < dt * 9 * c.skill ? 1 : 0; if (c.hand) c.steer = Math.sign(bend); }
    if (this.r() < dt * .25) c.lane = this.r() * 1.8 - .9;
    if (c.burst > 0) { c.burst -= dt; c.trig = c.tg && c.heat < .92 ? 1 : 0; } else { c.trig = 0; if (c.tg && !c.done && this.t > 6 && this.r() < dt * (c.tg.player ? .62 : .5)) c.burst = .5 + this.r() * .9; }
  }
  move(c, dt) {
    for (const k of ['boost', 'spin', 'safe', 'blink', 'hitT', 'hurtT']) c[k] = Math.max(0, c[k] - dt);
    const P = this.player, here = locate(c.x, c.y, c.s), v = c.speed; c.s = here.s; c.d = here.d; const out = Math.abs(here.d) - here.w; c.bank = clamp((out + 2) / EDGE, 0, 1);
    const fwd = c.vx * Math.sin(c.yaw) + c.vy * Math.cos(c.yaw); c.back = fwd < -1; let top = VMAX * c.skill; if (!c.player && !c.done) top *= clamp(1 + (P.s - c.s) * .0008, .88, 1.10); if (c.boost > 0) top = VBOOST; if (c.done) top *= .55; if (c.spin) top = 0; top *= 1 - .30 * c.bank;
    // ---- drift: the nose turns in, the car keeps going. Steering into it tightens the arc, steering out opens it
    if (!c.drift && c.hand && !c.held && Math.abs(c.steer) > .22 && v > 32 && c.ground && !c.spin && !c.back) { c.drift = Math.sign(c.steer); c.slip = wrap(c.yaw - Math.atan2(c.vx, c.vy)); c.charge = 0; c.tier = 0; c.driftTime = 0; this.ev('drift', c); }
    c.held = c.hand && !c.drift && c.held; if (c.drift && (!c.hand || v < 24 || c.spin || c.back)) { const ok = !c.spin && v > 24; if (ok && c.tier) { c.boost = Math.max(c.boost, BOOST[c.tier - 1]); this.ev('release', c, c.tier); } c.bestDrift = Math.max(c.bestDrift, c.driftTime); c.drift = 0; c.held = c.hand; }
    if (c.drift) {
      const hv = Math.atan2(c.vx, c.vy), in_ = clamp(c.steer * c.drift, -1, 1), want = c.drift * (.44 + .30 * in_); c.driftTime += dt; if (c.ground) { c.slip += (want - c.slip) * (1 - Math.exp(-6.5 * dt)); const e = clamp(wrap(at(c.s + 8 + v * .22).h - hv), -.7, .7), turn = c.drift * (.95 + .85 * in_) + e * (c.player && !this.auto ? .55 * this.assist : .4), h2 = hv + turn * dt, goal = top * (c.boost > 0 ? 1 : .87), nv = v + clamp(goal - v, -26 * dt, 55 * dt); c.vx = Math.sin(h2) * nv; c.vy = Math.cos(h2) * nv; c.yaw = wrap(h2 + c.slip); c.charge += dt * Math.abs(c.slip) / .5 * clamp(v / 60, .5, 1.15); const k = TIER.filter(q => c.charge > q).length; if (k > c.tier) { c.tier = k; this.ev('tier', c, k); } }
      c.slide = c.ground ? 16 + Math.abs(c.slip) * v * .5 : 0;
    } else {
      if (!c.spin) { const rate = (c.back ? -.75 : 1) * lerp(4.1, 2.35, clamp(v / 95, 0, 1)) * clamp(v / 21, 0, 1) * (c.ground ? 1 : .35); c.yaw += c.steer * rate * dt; if (c.ground && !c.back && c.gas >= 0) c.yaw += clamp(wrap(at(c.s + 9 + v * .16).h - c.yaw), -.9, .9) * (c.player && !this.auto ? this.assist * (1 - .7 * Math.abs(c.steer)) : .5) * dt * clamp(v / 20, 0, 1); }
      c.yaw = wrap(c.yaw); const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), f = c.vx * fx + c.vy * fy, l = c.vx * fy - c.vy * fx;
      if (c.ground) { const go = c.gas > 0 || c.boost > 0, rev = c.gas < 0 && !c.spin, want = rev ? -26 : go ? top : 0, up = c.boost > 0 ? 170 : 70 * clamp(1.25 - f / (top || 1) * .6, .4, 1.25), down = rev ? (f > 0 ? 160 : 60) : go ? 42 : c.spin ? 40 : 34, nf = f + clamp(want - f, -down * dt, (f < 0 && !rev ? 150 : up) * dt), nl = l * Math.exp(-(c.spin ? 1.2 : 7.5) * dt); c.slide = Math.abs(nl) + (c.spin ? 14 : 0) + (rev && f > 20 ? 14 : 0); c.vx = fx * nf + fy * nl; c.vy = fy * nf - fx * nl; }
    }
    // loose powder climbs on both sides: gravity on the slope brings the car back, the slope itself is a bank to lean on
    if (c.ground && !c.wood) { const gx = (land(c.x + 1.6, c.y) - land(c.x - 1.6, c.y)) / 3.2, gy = (land(c.x, c.y + 1.6) - land(c.x, c.y - 1.6)) / 3.2, k = G * .9 * dt * (.25 + .75 * c.bank); c.vx -= clamp(gx, -1, 1) * k; c.vy -= clamp(gy, -1, 1) * k; }
    let nx = c.x + c.vx * dt, ny = c.y + c.vy * dt; const q = locate(nx, ny, c.s), lim = q.w + EDGE - 2;
    if (Math.abs(q.d) > lim) { const sg = Math.sign(q.d), ox = -Math.cos(q.h) * sg, oy = Math.sin(q.h) * sg, over = Math.abs(q.d) - lim, vn = c.vx * ox + c.vy * oy; nx += ox * over; ny += oy * over; if (vn < 0) { c.vx -= ox * vn * 1.2; c.vy -= oy * vn * 1.2; if (-vn > 16 && !c.hitT) { c.hitT = .35; this.ev('plow', c, -vn); } if (!c.spin && !c.back && !c.drift && c.gas >= 0) c.yaw += clamp(wrap(q.h - c.yaw), -.6, .6) * 5 * dt; } }
    const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw); for (const o of [3, -2]) { const w = solid(nx + fx * o, ny + fy * o, c.z); if (w) { nx += w[0] * w[2]; ny += w[1] * w[2]; const vn = c.vx * w[0] + c.vy * w[1]; if (vn < 0) { c.vx -= w[0] * vn * 1.3; c.vy -= w[1] * vn * 1.3; if (-vn > 10 && !c.hitT) { c.hitT = .3; this.ev('crash', c, -vn); } } c.stuck += dt; } }
    const [h, wood] = ground(nx, ny, c.z), vb = c.vz - G * dt, zb = c.z + vb * dt;
    if (zb <= h + (c.ground && !(c.wood && !wood) ? .10 + v * .0016 : 0)) { if (!c.ground) { c.landed = clamp(-c.vz / 42, 0, 1); if (c.air > .2) this.ev('land', c, c.landed, wood); } c.vz = clamp((h - c.z) / dt, -40, 40) * .35 + (c.ground ? c.vz * .65 : 0); if (wood) c.vz = Math.max(c.vz, c.vx * .30); c.z = h; c.ground = true; c.air = 0; c.wood = wood; }
    else { if (c.ground && !wood && !c.wood) c.vz = Math.min(c.vz, 13); c.vz -= G * dt; c.z += c.vz * dt; c.ground = false; c.wood = 0; c.air += dt; }
    if (c.ground && c.speed < 6 && c.gas > 0 && !c.spin) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * .6); c.x = nx; c.y = ny; if (c.stuck > 1.8) this.respawn(c);
    if (!c.done && c.s > this.S0 + L * LAPS) { c.done = this.t; this.ev('finish', c); if (c.player) this.state = 'over'; }
    const lp = Math.floor((c.s - this.S0) / L); if (lp > (c.lp ?? 0)) { c.lp = lp; if (lp < LAPS) this.ev('lap', c, lp + 1); }
  }
  respawn(c) { const s = c.s + 4, p = at(s); Object.assign(c, { s, x: p.x, y: p.y, z: land(p.x, p.y) + 7, yaw: p.h, vx: Math.sin(p.h) * 36, vy: Math.cos(p.h) * 36, vz: 0, spin: 0, blink: 1.2, safe: 1.6, stuck: 0, boost: 0, drift: 0, ground: false }); this.ev('respawn', c); }
  bump(a, b) {
    if (a.blink || b.blink || Math.abs(a.z - b.z) > 3) return; const dx = b.x - a.x, dy = b.y - a.y, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), al = (dx * sn + dy * cs) / (a.g.hl + b.g.hl), ac = (dx * cs - dy * sn) / (a.g.hw + b.g.hw + .3), q = al * al + ac * ac; if (q >= 1) return;
    const d = Math.hypot(dx, dy) || .01, nx = dx / d, ny = dy / d, push = (1 - Math.sqrt(q)) * 1.8, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, kick = Math.max(0, -rel) * .8 + 5, m = a.k === 'brick' ? .3 : a.k === 'tuk' ? .65 : .5; a.x -= nx * push * .5; a.y -= ny * push * .5; b.x += nx * push * .5; b.y += ny * push * .5; a.vx -= nx * kick * m; a.vy -= ny * kick * m; b.vx += nx * kick * (1 - m); b.vy += ny * kick * (1 - m);
    if (-rel > 7 && !a.hitT) { a.hitT = b.hitT = .25; this.ev('bump', a, b, -rel); if (-rel > 26) { this.hurt(a, b, -rel * .22, 'ram'); this.hurt(b, a, -rel * .22, 'ram'); } }
  }
  // ---- guns. Firing heats the barrel, drifting pulls cold air through it; an overheated gun locks until it cools
  gun(c, dt) {
    c.gunT -= dt; c.heat = Math.max(0, c.heat - dt * (c.drift && c.ground ? .62 : c.trig && !c.hot ? .05 : .17)); if (c.hot && c.heat < .28) { c.hot = 0; this.ev('ready', c); }
    if ((c.look = (c.look || 0) - dt) < 0) { c.look = .08; const cone = c.drift ? 1.0 : .40; let best = 1e9, tg = null; for (const q of this.cars) { if (q === c || q.done || q.blink || q.safe > .9) continue; const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); if (d > c.g.reach || d < 5) continue; const e = Math.abs(wrap(Math.atan2(dx, dy) - c.yaw)); if (e > cone) continue; let clear = true; for (let k = .2; k < .95 && clear; k += .15) if (land(c.x + dx * k, c.y + dy * k) > lerp(c.z, q.z, k) + 2.6) clear = false; const w = d * (1 + e * 2.4) * (q === c.tg ? .75 : 1); if (clear && w < best) { best = w; tg = q; } } if (tg !== c.tg) { c.tg = tg; if (tg && c.player) this.ev('lock', c, tg); } }
    let want = 0; if (c.tg) { const q = c.tg, d = Math.hypot(q.x - c.x, q.y - c.y), t = d / c.g.speed; want = wrap(Math.atan2(q.x + (q.vx - c.vx) * t - c.x, q.y + (q.vy - c.vy) * t - c.y) - c.yaw); } c.aim += clamp(wrap(want - c.aim), -7 * dt, 7 * dt);
    if (!c.trig || c.hot || c.spin || c.gunT > 0 || this.state !== 'race' || c.blink) return; c.gunT = 1 / c.g.rate(c.speed); c.heat += c.g.heat; c.side = -c.side; const a = c.yaw + c.aim, loose = c.g.spread * (c.player ? 1 : 2.2) * (c.tg?.drift ? (c.player ? 1.2 : 2.4) : 1), fw = c.k === 'stiletto' ? 3.6 : 2.4, up = c.k === 'stiletto' ? 1.5 : c.k === 'tuk' ? 3.7 : 4.4;
    for (let k = 0; k < c.g.n; k++) { const b = a + (this.r() + this.r() - 1) * loose * 1.6, q = c.tg, d = q ? Math.hypot(q.x - c.x, q.y - c.y) : 90, sp = c.g.speed, sx = c.x + Math.sin(a) * fw + Math.cos(a) * .16 * c.side, sy = c.y + Math.cos(a) * fw - Math.sin(a) * .16 * c.side, sz = c.z + up; this.shots.push({ x: sx, y: sy, z: sz, vx: Math.sin(b) * sp + c.vx, vy: Math.cos(b) * sp + c.vy, vz: (((q ? q.z : land(c.x + Math.sin(a) * 90, c.y + Math.cos(a) * 90)) + 1.3 - sz) / Math.max(d, 8) + (this.r() - .5) * loose) * sp, own: c, t: 0, dmg: c.g.dmg }); }
    this.ev('fire', c); if (c.heat >= 1) { c.heat = 1; c.hot = 1; this.ev('hot', c); }
  }
  fly(dt) {
    for (const s of this.shots) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      for (const c of this.cars) if (c !== s.own && !c.blink && Math.abs(c.z + 1.3 - s.z) < 2.6) { const dx = s.x - c.x, dy = s.y - c.y, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), al = (dx * sn + dy * cs) / (c.g.hl + .5), ac = (dx * cs - dy * sn) / (c.g.hw + .5); if (al * al + ac * ac < 1.2) { s.dead = 1; this.ev('spang', s, c); this.hurt(c, s.own, s.dmg, 'shot'); break; } }
      if (!s.dead && s.z < land(s.x, s.y)) { s.dead = 1; this.ev('thud', s); } if (s.t > .5) s.dead = 1; }
    this.shots = this.shots.filter(s => !s.dead);
    for (const c of this.cars) if (!c.hurtT && c.arm < 100 && !c.spin) c.arm = Math.min(100, c.arm + 13 * dt);
  }
  // bullets eat armour. With none left the car spins out, loses the moment, and gets its armour back: nobody leaves the race
  hurt(c, by, n, how) { if (c.safe || c.done || c.spin) return; const was = c.arm; c.arm -= n * (c.k === 'brick' ? .75 : c.k === 'tuk' ? 1.15 : 1) * (by.player || c.player ? 1 : .7) * (c.player ? .62 : 1); c.hurtT = 2.6; for (const q of [66, 33]) if (was > q && c.arm <= q) this.ev('strip', c, q); if (c.arm > 0) return; c.arm = 100; c.wrecked++; by.wrecks++; c.spin = c.spin0 = 1.05; c.spinDir = this.r() < .5 ? -1 : 1; c.safe = 3.2; c.boost = 0; c.drift = 0; c.vx *= .45; c.vy *= .45; c.vz = 20; c.ground = false; c.z += .4; this.ev('wreck', c, by, how); }
}
