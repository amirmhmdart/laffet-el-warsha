// Rules: tyres, weight, drift, guns, heat, things found on the road, night, rivals. No graphics in here, so it can move to Unity as it is.
import { T, L, CUTS, cutAt, cutPt, lampSpots, at, bend, locate, land, ground, solid, onRamp, clamp, lerp, wrap, EDGE } from './track.js'; import { tune, fresh, GEAR, KINDS, IDS } from './spec.js'; import { Loose, STRIPS } from './things.js';
export let LAPS = 3; export const laps = n => LAPS = n;
export const DT = 1 / 120,  G = 66, VBOOST = 116, HOLD = 104, TIER = [.5, 1.15, 1.9], BOOST = [.55, .95, 1.5];
// how hard a tyre pushes back for the angle it is dragged at: grows, peaks near ten degrees, then lets go a little
const tyre = a => Math.sin(1.42 * Math.atan(9 * a));
// how much the car looks after a person: 0 nothing, 1 a little, 2 all of it
const HELP = [0, .55, 1];
// the soft ways through: speed with a push behind you, and without one
const SOFT = { dye: [31, 9], pool: [80, 24], ice: [58, 17], shop: [74, 22], pin: [46, 13] };
class Car {
  constructor(i, k, build) { Object.assign(this, { i, k, player: i === 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, r: 0, ax: 0, ay: 0, steer: 0, wheel: 0, gas: 0, hand: 0, drift: 0, slip: 0, charge: 0, tier: 0, back: false, s: 0, d: 0, lane: 0, skill: 1, ground: true, air: 0, boost: 0, spin: 0, spinDir: 1, spin0: 1, safe: 0, blink: 0, slide: 0, hitT: 0, landed: 0, done: 0, wrecks: 0, wrecked: 0, stuck: 0, bank: 0, wood: 0, trig: 0, heat: 0, hot: 0, gunT: 0, aim: 0, tg: null, arm: 100, hurtT: 0, burst: 0, driftTime: 0, bestDrift: 0, driftAll: 0, hits: 0, side: 1, gear: 1, shift: 0, wet: 0, bag: [], use: 0, useT: 0, shield: 0, dead: 0, pull: null, lamp: 1, seenT: 0, found: 0 }); const t = tune(k, build); this.c = t.c; this.g = t.g; this.g.hw = t.c.hw; this.g.hl = t.c.hl; if (t.g.back) this.aim = Math.PI; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get lap() { return clamp(Math.floor((this.s - T.start * T.step) / L) + 1, 1, LAPS); }
}
export class Game {
  // o: cars [{k, build}], night, level: how strong the rivals are
  constructor(o = {}, seed = 7) {
    this.r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.r(); this.t = 0; this.state = 'ready'; this.count = 3; this.events = []; this.shots = []; this.traps = []; this.assist = HELP[o.help ?? 2]; this.S0 = T.start * T.step; this.night = o.night || 0; this.geo = o.geo; this.level = o.level || 0; this.A = HOLD * (T.grip || 1); const list = o.cars || ['stiletto', 'tuk', 'brick', 'crab', 'mule', 'sweeper'].map(k => ({ k })), n = list.length;
    this.cars = list.map((q, i) => { const c = new Car(i, q.k, q.build || fresh()), g = (i + 4) % n; c.s = this.S0 - 9 - 13 * Math.floor(g / 2); const p = at(c.s), e = g % 2 ? 7 : -7; c.x = p.x + Math.cos(p.h) * e; c.y = p.y - Math.sin(p.h) * e; c.z = land(c.x, c.y); c.yaw = p.h; c.lane = [0, -.7, .6, -.25, .8, .2][i % 6]; if (q.foe) { c.foe = q.foe; c.bag = [q.foe]; } c.skill = i ? [.715, .75, .785, .815, .845][(i - 1) % 5] + .022 * this.level - ({ dye: .04, ice: .035 }[o.geo] || 0) : 1; return c; });
    this.player = this.cars[0]; this.goo = []; this.junk = []; this.lamps = o.night ? lampSpots(8, this.S0).map(q => ({ ...q, r: 48, on: 1, t: 0, k: 6.5, c: o.geo === 'ice' ? [1, .62, .30] : o.geo === 'pool' ? [1, .74, .42] : [1, .70, .38] })) : []; this.loose = new Loose(this, o.geo); this.water = T.water ? T.water.z0 : -1e3;
    // rows of three across the road, clear of the start and of the ramp
    // one row always lies a little before the way through and always has nitro in it: that is the ticket
    this.strips = (STRIPS[o.geo] || []).map((q, i) => { const s = this.S0 + q.s * L, p = at(s), e = q.d * p.w; return { i, s, x: p.x + Math.cos(p.h) * e, y: p.y - Math.sin(p.h) * e, h: p.h, u: e / p.wb, hot: 0 }; }); const gate = CUTS.map(q => ((q.a - 165 - this.S0) % L + L) % L), rows = [0, 1, 2, 3, 4].map(k => L * (k + .45) / 5); for (const q of gate) { let b = 0; rows.forEach((r, k) => { if (Math.abs(r - q) < Math.abs(rows[b] - q)) b = k; }); rows[b] = q; }
    this.pads = []; for (let k = 0; k < 5; k++) { let s = this.S0 + rows[k]; for (let q = 0; q < 12; q++) { const p = at(s); if (Math.abs(p.y - T.ramp.y) < 30 && p.x > T.ramp.x0 - 70 && p.x < T.ramp.x1 + 95) s += 22; } const p = at(s); for (let j = -1; j < 2; j++) { const e = j * p.w * .52, x = p.x + Math.cos(p.h) * e, y = p.y - Math.sin(p.h) * e; this.pads.push({ i: this.pads.length, row: k, s, x, y, z: land(x, y), kind: '', ticket: gate.includes(rows[k]), on: 1, t: 0 }); } }
    for (const p of this.pads) p.kind = this.pick(p, 'lead');
  }
  roll(w) { const all = KINDS.reduce((a, k) => a + GEAR[k][w], 0); let q = this.r() * all; for (const k of KINDS) if ((q -= GEAR[k][w]) < 0) return k; return 'nitro'; }
  // three different things in every row, so the lane you take is a choice
  pick(p, w) { const row = this.pads.filter(q => q.row === p.row && q !== p && q.kind); if (p.ticket && !row.some(q => q.kind === 'nitro') && (row.length === 2 || this.r() < .5)) return 'nitro'; for (let n = 0; n < 12; n++) { const k = this.roll(w); if (!row.some(q => q.kind === k)) return k; } return 'nitro'; }
  // where a car is: on the loop, or on a way through it
  find(c, x, y) { if (!c.cut) return locate(x, y, c.s); const e = cutAt(c.cut.q, x, y); return { s: lerp(c.cut.a, c.cut.b, e.u), d: e.d, h: e.h, w: c.cut.q.w - 1.5, eL: 3, eR: 3, u: e.u, l: e.l }; }
  head(c, d) { if (!c.cut) return at(c.s + d).h; const l = cutAt(c.cut.q, c.x, c.y).l + d; return l < c.cut.q.len ? cutPt(c.cut.q, l).h : at(c.cut.b + l - c.cut.q.len).h; }
  start() { this.state = 'count'; this.count = 3; }
  ev(...e) { this.events.push(e); }
  order() { return [...this.cars].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.s - a.s); }
  rank(c) { return this.order().indexOf(c) + 1; }
  step(dt) {
    this.t += dt;
    if (this.state === 'count') { const k = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== k) this.ev(this.count <= 0 ? 'go' : 'tick'); if (this.count <= 0) { this.state = 'race'; this.t0 = this.t; } return; }
    if (this.state !== 'race' && this.state !== 'over') return;
    // the pool fills again once somebody starts the last lap
    { this.lead = Math.max(...this.cars.map(c => c.lap)); } if (T.water) { const lead = this.lead; if (lead === LAPS && !this.flood) { this.flood = 1; this.ev('flood'); } if (this.flood) this.water = Math.min(T.water.z1, this.water + dt * T.water.rate); }
    for (const c of this.cars) { if (!c.player || this.auto || c.done) this.bot(c, dt); this.move(c, dt); this.gun(c, dt); this.gearUse(c, dt); }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) this.bump(this.cars[i], this.cars[j]);
    this.loose.step(dt); this.fly(dt); this.road(dt);
  }
  // ---- rivals use the same pedals, tyres, drift, trigger and finds as the player
  bot(c, dt) {
    const v = c.speed; let p = at(c.s + 13 + v * .30), lane = c.lane, into = 0;
    for (const q of CUTS) { const e = ((q.a - c.s) % L + L) % L; if (e < 75 && c.asked !== q.i + Math.floor(c.s / L) * 9) { c.asked = q.i + Math.floor(c.s / L) * 9; c.want = !c.done && (c.bag.includes('nitro') ? this.r() < .5 + .4 * c.skill : this.r() < .05) ? q : null; } if (c.want === q && e > 75 && e < L - 60 && !c.cut) c.want = null; }
    // a wanted find on the road ahead, or somebody's mine, moves the line
    if (!c.done) { if ((c.eyeT = (c.eyeT || 0) - dt) < 0) { c.eyeT = .15; c.go = null; if (c.bag.length < c.c.slots) for (const q of this.pads) { const e = ((q.s - c.s) % L + L) % L; if (q.on && e > 8 && e < 75) { const u = locate(q.x, q.y, q.s).d / p.wb, w = Math.abs(u - c.lane); if (!c.go || w < c.go.w) c.go = { u, w, e }; } } if (!c.go) for (const q of this.strips) { const e = ((q.s - c.s) % L + L) % L; if (e > 6 && e < 60 && Math.abs(q.u - c.lane) < .5 + c.skill * .5) c.go = { u: q.u, w: 0 }; } for (const m of this.traps) { const dx = m.x - c.x, dy = m.y - c.y, d = Math.hypot(dx, dy); if (m.own !== c && d < 48 && Math.abs(wrap(Math.atan2(dx, dy) - c.yaw)) < .16 && c.skill > .86) c.go = { u: c.lane > 0 ? -.55 : .6, w: 0 }; } const o = c.skill > .70 && !c.cut && this.loose.ahead(c); if (o && (!c.dodge || c.dodge.t < this.t)) c.dodge = { t: this.t + .5, u: clamp(locate(c.x, c.y, c.s).d / p.wb + o.side * .8, -1.3, 1.3) }; } if (c.dodge && c.dodge.t > this.t) lane = c.dodge.u; else if (c.go) lane = clamp(c.go.u, -1.4, 1.4); }
    if (this.water > land(p.x, p.y) + 1.1 && T.water && !c.cut) lane = 1.75 * (T.water.side || -1);
    if (c.cut || (c.want && ((c.want.a - c.s) % L + L) % L < 42 + v * .2 || c.want && c.s % L > c.want.a - 10)) { into = 1; const q = c.cut ? c.cut.q : c.want, l = c.cut ? cutAt(q, c.x, c.y).l : Math.max(0, cutAt(q, c.x, c.y).l), m = l + 12 + v * .26; p = m < q.len ? { ...cutPt(q, m), wb: 1 } : at((c.cut ? c.cut.b : q.b) + m - q.len); lane = m < q.len ? 0 : c.lane; }
    const tx = p.x + Math.cos(p.h) * lane * p.wb, ty = p.y - Math.sin(p.h) * lane * p.wb, hv = v > 5 ? Math.atan2(c.vx, c.vy) : c.yaw, to = Math.atan2(tx - c.x, ty - c.y), turn = into ? 0 : wrap(at(c.s + 46).h - at(c.s + 4).h) / 42 * v;
    // the speed the road ahead allows, seen as far as the brakes need
    let vt = 200; for (let d = 6; d < 96; d += 10) { const k = Math.max(bend(c.s + d) * .80, .001), q = Math.sqrt(this.A * c.c.grip * .92 / k) * (.90 + .1 * c.skill); vt = Math.min(vt, Math.sqrt(q * q + 2 * this.A * .55 * d)); } if (c.cut) vt = 200; c.gas = c.drift || v < vt ? 1 : v > vt + 7 ? -1 : 0;
    if (into) c.hand = 0; if (c.drift) { const want = clamp(wrap(to - hv) * 2.7, -2.2, 2.2); c.steer = clamp((want * c.drift - .85) / .75, -1, 1) * c.drift; c.hand = turn * c.drift > .42 && c.driftTime < 3 && !into ? 1 : 0; }
    else { c.steer = clamp(wrap(to - hv) * 3.4 - c.r * .10, -1, 1); c.hand = Math.abs(turn) > .95 && v > 48 && c.ground && !c.wood && c.steer * turn > 0 && this.r() < dt * 9 * c.skill ? 1 : 0; if (c.hand) c.steer = Math.sign(turn); }
    if (this.r() < dt * .25) c.lane = this.r() * 1.8 - .9;
    if (c.burst > 0) { c.burst -= dt; c.trig = c.tg && c.heat < .92 ? 1 : 0; } else { c.trig = 0; if (c.tg && !c.done && this.t > 6 && this.r() < dt * (c.tg.player ? .62 : .5)) c.burst = .5 + this.r() * .9; }
    if (this.night && (c.lampT = (c.lampT ?? 4 + this.r() * 8) - dt) < 0) { c.lampT = 5 + this.r() * 7; const near = this.cars.some(q => q !== c && q.s > c.s && q.s < c.s + 75); c.lamp = near && !c.done && c.skill > .845 && this.r() < .45 ? 0 : 1; }
    // when to use what it found
    c.use = 0; const have = c.bag[0]; if (have && !c.done && this.t - this.t0 > 4 && (c.think = (c.think || 0) - dt) < 0) { c.think = .35 + this.r() * .5; const ahead = this.cars.find(q => q !== c && q.s > c.s && q.s < c.s + 105 && !q.done), behind = this.cars.find(q => q !== c && q.s < c.s && q.s > c.s - 42), close = this.cars.filter(q => q !== c && !q.done && Math.hypot(q.x - c.x, q.y - c.y) < 48).length;
      c.use = have === 'pod' || have === 'harpoon' ? (ahead && this.look(c, ahead) ? 1 : 0) : have === 'nitro' ? (c.want ? 0 : vt > 100 && !c.drift && c.ground ? 1 : 0) : have === 'emp' ? (close > 1 || (close && this.rank(c) > 3) ? 1 : 0) : have === 'mine' ? (behind ? 1 : 0) : c.arm < 55 || c.warn > 0 ? 1 : 0; if (this.r() < .02 && !c.want) c.use = 1; }
    if (c.cut) { c.want = null; if (have === 'nitro' && c.boost < .2) c.use = 1; }
  }
  look(c, q) { const dx = q.x - c.x, dy = q.y - c.y; return Math.abs(wrap(Math.atan2(dx, dy) - c.yaw)) < .6; }
  move(c, dt) {
    for (const k of ['boost', 'spin', 'safe', 'blink', 'hitT', 'hurtT', 'shift', 'shield', 'dead', 'seenT', 'warn', 'jolt']) c[k] = Math.max(0, (c[k] || 0) - dt);
    const P = this.player, C = c.c, here = this.find(c, c.x, c.y), v = c.speed, edge = here.d < 0 ? here.eL : here.eR, auto = !c.player || this.auto || c.done, hp = auto ? 0 : this.assist; c.kind_ = .07 * (1 - .55 * hp); c.s = here.s; c.d = here.d; const out = Math.abs(here.d) - here.w; c.bank = clamp((out + 2) / Math.max(edge, 6), 0, 1);
    const fx0 = Math.sin(c.yaw), fy0 = Math.cos(c.yaw), u = c.vx * fx0 + c.vy * fy0, w = c.vx * fy0 - c.vy * fx0; c.back = u < -1; let top = C.top * c.skill; if (!c.player && !c.done) top *= clamp(1 + (P.s - c.s) * .0012, .77, 1.07); if (c.boost > 0) top = VBOOST; if (c.done) top *= .55; if (c.boost > 0 && c.glue > .15) { c.glue = 0; this.ev('free', c); } c.glue = Math.max(0, (c.glue || 0) - dt * .42); top *= (1 - .17 * Math.min(1.8, c.glue)) * (c.jolt > 0 ? .82 : 1); if (c.spin || c.dead) top = 0; if (c.cut) { const q = SOFT[this.geo] || SOFT.ice; top = c.boost > 0 ? q[0] : q[1]; c.boost = Math.max(0, c.boost - dt * .25); } top *= 1 - (T.soft ?? .30) * c.bank;
    // water over the floor drags at the wheels
    const deep = T.water && here.x !== null && c.x < T.water.x1 ? clamp(this.water - c.z, 0, 4) : 0; if (deep > .35 && !c.wet) this.ev('splash', c, v); c.wet = deep > .35 ? deep : 0; top *= 1 - .13 * Math.min(3.4, c.wet);
    c.loose = c.ground ? this.loose.slip(c) : 1; const A = this.A * (1 + .15 * hp) * C.grip * c.loose * (1 - .10 * Math.min(1, c.wet)) * (1 - .07 * Math.min(1.8, c.glue)) * (1 - .15 * c.bank * (T.soft ?? .3) / .3), h2o = c.wet * 9, go = (c.gas > 0 || c.boost > 0) && !c.spin && !c.dead, rev = c.gas < 0 && !c.spin;
    // gears: a short lift of the pull at every change, which the body and the sound both show
    const TG = [.27, .50, .76, 9]; if (u > C.top * TG[c.gear - 1] && c.gear < 4) { c.gear++; c.shift = .11; } else if (c.gear > 1 && u < C.top * TG[c.gear - 2] * .80) c.gear--;
    // ---- drift: hold it and the back steps out; steering in tightens the arc, steering out opens it
    let into = Math.abs(c.steer) > .18 ? c.steer : 0; if (!into && hp && c.hand && !c.held && !c.cut) { const q = wrap(at(c.s + 50).h - at(c.s + 4).h); if (Math.abs(q) > .35) into = q; }
    if (!c.drift && c.hand && !c.held && into && v > 28 && c.ground && !c.spin && !c.back && !c.dead && !c.cut) { c.drift = Math.sign(into); c.slip = wrap(c.yaw - Math.atan2(c.vx, c.vy)); c.charge = 0; c.tier = 0; c.driftTime = 0; c.r += c.drift * 1.5; this.ev('drift', c); }
    c.held = c.hand && !c.drift && c.held; if (c.drift && (!c.hand || v < 24 || c.spin || c.back || c.dead || c.cut)) { const ok = !c.spin && !c.dead && v > 24; if (ok && c.tier) { c.boost = Math.max(c.boost, BOOST[c.tier - 1]); this.ev('release', c, c.tier); } c.bestDrift = Math.max(c.bestDrift, c.driftTime); c.drift = 0; c.held = c.hand; }
    let bx = 0, by = 0;     // pull along the body and across it
    if (c.drift && c.ground) {
      const hv = Math.atan2(c.vx, c.vy), in_ = clamp(c.steer * c.drift, -1, 1), want = c.drift * (.44 + .28 * in_), beta = wrap(c.yaw - hv), e = clamp(wrap(at(c.s + 8 + v * .22).h - hv), -.7, .7); c.driftTime += dt; c.driftAll += dt; let turn = c.drift * (.95 + .85 * in_) + e * (auto ? .4 : .30 + .62 * this.assist); const cap = A * 1.04 / Math.max(v, 30); turn = clamp(turn, -cap, cap);
      c.turn = lerp(c.turn ?? 0, turn, 1 - Math.exp(-9 * dt)); const goal = top * (c.boost > 0 ? 1 : .87) * (1 - .10 * Math.max(0, Math.abs(beta) - .5)), nv = v + clamp(goal - v, -32 * dt, 50 * dt), h2 = hv + c.turn * dt; by = c.turn * v; bx = (nv - v) / dt; c.vx = Math.sin(h2) * nv; c.vy = Math.cos(h2) * nv;
      // the body swings round its own weight instead of snapping to the angle
      const rw = c.turn + (want - beta) * (6.2 - 1.2 * hp); c.r += (rw - c.r) * (1 - Math.exp(-11 * dt)); c.yaw = wrap(c.yaw + c.r * dt); c.slip = beta; c.wheel = lerp(c.wheel, clamp(-beta * .85 + c.steer * .22, -.62, .62), 1 - Math.exp(-12 * dt));
      c.charge += dt * Math.abs(c.slip) / .5 * clamp(v / 60, .5, 1.15); const k = TIER.filter(q => c.charge > q).length; if (k > c.tier) { c.tier = k; this.ev('tier', c, k); } c.slide = 16 + Math.abs(c.slip) * v * .5;
    } else if (c.ground) {
      c.turn = c.r; const Lw = C.a + C.b, vv = Math.max(v, 1), lock = Math.min(.62, Math.atan(Lw * A / (vv * vv)) + .17), over = v > 12 && u > 0 ? Math.atan2(w, u) : 0; let st = c.steer * lock; if (!c.back) st += clamp(over, -.5, .5) * .62;
      // a light hand on the wheel when yours is off it
      if (u > 8 && !rev && !c.spin) { const e = wrap(this.head(c, 9 + v * .16) - c.yaw); st += clamp(e, -.6, .6) * (auto ? .10 : .26 * hp * (1 - .8 * Math.abs(c.steer))) * clamp(v / 30, 0, 1);
        // close to the edge and still heading out: a nudge back
        if (hp && !c.cut) { const n = clamp((Math.abs(here.d) - here.w + 5) / 7, 0, 1), sd = Math.sign(here.d); if (wrap(c.yaw - here.h) * sd > -.05) st -= sd * n * .11 * hp; } } c.wheel = lerp(c.wheel, clamp(st, -.64, .64), 1 - Math.exp(-16 * dt)); const D = c.wheel;
      const nf = clamp(C.b / Lw - c.ax / A * .20 * C.h, .22, .78), nr = 1 - nf; let drive = 0;
      if (go) { drive = c.boost > 0 ? 150 * clamp((top - u) / 18, -.3, 1) : u < top ? C.acc * clamp(1.22 - u / (top || 1) * .92, .12, 1.15) * (c.shift ? .25 : 1) : -Math.min(42, (u - top) * 4); if (u < 0) drive = 130; } else if (rev) drive = u > 2 ? -A * .92 : u > -26 ? -52 : 0; else drive = -Math.sign(u) * Math.min(Math.abs(u) * 6, 20 + u * u * .0022);
      if (c.cut && u > top + 2) drive = -Math.min(150, (u - top) * 5);
      // foot off in time for the corner, if you asked for help
      c.lift = 0; if (hp > .3 && !c.cut && c.boost <= 0 && u > 45 && drive > 0) { let vt = 200; for (let d = 4; d < 64; d += 10) { const q = Math.sqrt(A * .96 / Math.max(bend(c.s + d) * .84, .001)); vt = Math.min(vt, Math.sqrt(q * q + 2 * A * .5 * d)); } if (u > vt) { c.lift = 1; drive = -clamp((u - vt) * 7, 0, 58) * hp; } }
      drive -= Math.sign(u) * h2o; if (c.spin || c.dead) drive = -Math.sign(u) * Math.min(Math.abs(u) * 5, c.dead ? 16 : 26); const pull = c.boost > 0 ? .45 : clamp(Math.abs(drive) / (A * (rev && u > 2 ? 1.05 : nr * 1.25)), 0, 1), left = Math.sqrt(1 - .72 * pull * pull);
      if (v > 7) { const q = Math.max(Math.abs(u), 9), sg = u < 0 ? -1 : 1, sf = Math.atan2(w + C.a * c.r, q) - D * sg, sr = Math.atan2(w - C.b * c.r, q), g = c.spin ? .35 : 1; const F = -A * 1.06 * nf * tyre(sf) * g * (rev && u > 2 ? .8 : 1), B = -A * 1.10 * nr * tyre(sr) * left * g; by = F * Math.cos(D) + B; bx = drive - F * Math.sin(D) * .6; c.r += ((C.a * F * Math.cos(D) - C.b * B) / (C.a * C.b * 1.25) - c.r * 1.4) * dt; c.slide = Math.max(0, Math.abs(sr) - .10) * v * 1.6 + (c.spin ? 14 : 0) + (rev && u > 20 ? 14 : 0) + (go && u < 24 ? 9 : 0); }
      else { c.r += (u * Math.tan(D) / Lw - c.r) * (1 - Math.exp(-14 * dt)); by = -w * 14; bx = drive; c.slide = 0; if (!go && !rev && v < 1.2) bx = -u * 8; }
      // the car catches its own tail: never turns faster than the tyres can follow, and swings back in line
      if (hp && v > 16 && !c.spin && !c.back) { const m = A * 1.08 / Math.max(v, 24); if (Math.abs(c.r) > m) c.r += (Math.sign(c.r) * m - c.r) * (1 - Math.exp(-9 * hp * dt)); c.r += clamp(over, -.6, .6) * 7 * hp * dt; }
      c.r = clamp(c.r, -6, 6); c.vx += (fx0 * bx + fy0 * by) * dt; c.vy += (fy0 * bx - fx0 * by) * dt; c.yaw = wrap(c.yaw + c.r * dt); c.slip = over;
    } else { c.r *= Math.exp(-.9 * dt); c.yaw = wrap(c.yaw + (c.r + c.steer * .5) * dt); c.slide = 0; c.turn = 0; }
    c.ax = lerp(c.ax, clamp(bx, -160, 160), 1 - Math.exp(-14 * dt)); c.ay = lerp(c.ay, clamp(by, -170, 170), 1 - Math.exp(-14 * dt));
    // a hook in somebody pulls both ways
    if (c.pull) { const q = c.pull.q, dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); c.pull.t -= dt; if (c.pull.t <= 0 || d < 9 || d > 150 || q.done) { c.pull = null; c.boost = Math.max(c.boost, .7); this.ev('unhook', c); } else { const k = 95 * dt; c.vx += dx / d * k; c.vy += dy / d * k; q.vx -= dx / d * k * .42; q.vy -= dy / d * k * .42; } }
    // gravity on the slope brings the car back, and the slope itself is a bank to lean on
    if (c.ground && !c.wood) { const gx = (land(c.x + 1.6, c.y) - land(c.x - 1.6, c.y)) / 3.2, gy = (land(c.x, c.y + 1.6) - land(c.x, c.y - 1.6)) / 3.2, k = G * .9 * dt * (.25 + .75 * c.bank) * (T.lean ?? 1); c.vx -= clamp(gx, -1, 1) * k; c.vy -= clamp(gy, -1, 1) * k; }
    { const f = c.speed; if (f > 128) { const k = 1 - (1 - 128 / f) * Math.min(1, 6 * dt); c.vx *= k; c.vy *= k; } }
    let nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    // into a way through, and out of it again
    if (c.cut) { const e = cutAt(c.cut.q, nx, ny), m = locate(nx, ny, e.u > .4 ? c.cut.b : c.cut.a, 16); if (Math.abs(m.d) < m.w - 2.5 && (e.u > .4 || e.u < .3)) { c.cut = null; c.s = m.s; if (e.u > .4) this.ev('through', c); } }
    else if (Math.abs(here.d) > here.w - 1.5 && !c.spin) for (const k of CUTS) { const f = ((c.s - k.a + 40) % L + L) % L; if (f > 110) continue; const e = cutAt(k, nx, ny); if (Math.abs(e.d) < k.w + 2 && e.u > .04 && e.u < .5 && Math.cos(wrap(Math.atan2(c.vx, c.vy) - e.h)) > .1) { const n = Math.round((c.s - k.a) / L) * L; c.cut = { q: k, a: k.a + n, b: k.b + n }; this.ev('cut', c); break; } }
    const q = this.find(c, nx, ny), lim = q.w + (q.d < 0 ? q.eL : q.eR) - 2;
    if (Math.abs(q.d) > lim) { const sg = Math.sign(q.d), ox = -Math.cos(q.h) * sg, oy = Math.sin(q.h) * sg, over = Math.abs(q.d) - lim, vn = c.vx * ox + c.vy * oy; nx += ox * over; ny += oy * over; if (vn < 0) { { const k = 1.2 - .12 * hp; c.vx -= ox * vn * k; c.vy -= oy * vn * k; } if (-vn > 16 && !c.hitT) { c.hitT = .35; this.ev('plow', c, -vn); } if (!c.spin && !c.back && !c.drift && c.gas >= 0) { const e = clamp(wrap(q.h - c.yaw), -.6, .6); c.yaw += e * (5 + 4 * hp) * dt; c.r += (e * 2 - c.r) * 6 * dt; } } }
    const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw); for (const o of [3, -2]) { const m = solid(nx + fx * o, ny + fy * o, c.z); if (m) { nx += m[0] * m[2]; ny += m[1] * m[2]; const vn = c.vx * m[0] + c.vy * m[1]; if (vn < 0) { c.vx -= m[0] * vn * 1.3; c.vy -= m[1] * vn * 1.3; c.r += (fx * m[1] - fy * m[0]) * o * vn * .05; if (-vn > 10 && !c.hitT) { c.hitT = .3; this.ev('crash', c, -vn); } } c.stuck += dt; } }
    const [h, wood] = ground(nx, ny, c.z), vb = c.vz - G * dt, zb = c.z + vb * dt;
    if (zb <= h + (c.ground && !(c.wood && !wood) ? .16 + v * .0022 : 0)) { if (!c.ground) { c.landed = clamp(-c.vz / 42, 0, 1); if (c.air > .2) this.ev('land', c, c.landed, wood); } c.vz = clamp((h - c.z) / dt, -40, 40) * .35 + (c.ground ? c.vz * .65 : 0); if (wood) c.vz = Math.max(c.vz, c.vx * .30); c.z = h; c.ground = true; c.air = 0; c.wood = wood; }
    else { if (c.ground && !wood && !c.wood) c.vz = Math.min(c.vz, 13); c.vz -= G * dt; c.z += c.vz * dt; c.ground = false; c.wood = 0; c.air += dt; }
    if (c.ground && c.speed < 6 && c.gas > 0 && !c.spin && !c.dead) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * .6); c.x = nx; c.y = ny; if (c.stuck > 1.8 - .7 * hp) this.respawn(c);
    if (!c.done && c.s > this.S0 + L * LAPS) { c.done = this.t; c.place = this.rank(c); this.ev('finish', c); if (c.player) this.state = 'over'; }
    const lp = Math.floor((c.s - this.S0) / L); if (lp > (c.lp ?? 0)) { c.lp = lp; if (lp < LAPS) this.ev('lap', c, lp + 1); if (c.foe && !c.bag.length) c.bag.push(c.foe); }
  }
  respawn(c) { c.cut = null; c.want = null; const s = c.s + 4, p = at(s); Object.assign(c, { s, x: p.x, y: p.y, z: land(p.x, p.y) + 7, yaw: p.h, r: 0, vx: Math.sin(p.h) * 36, vy: Math.cos(p.h) * 36, vz: 0, spin: 0, blink: 1.2, safe: 1.6, stuck: 0, boost: 0, drift: 0, pull: null, ground: false }); this.ev('respawn', c); }
  // two bodies with weight: the blow turns them as well as pushing them
  bump(a, b) {
    if (a.blink || b.blink || Math.abs(a.z - b.z) > 3) return; const dx = b.x - a.x, dy = b.y - a.y, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), al = (dx * sn + dy * cs) / (a.g.hl + b.g.hl), ac = (dx * cs - dy * sn) / (a.g.hw + b.g.hw + .3), q = al * al + ac * ac; if (q >= 1) return;
    const d = Math.hypot(dx, dy) || .01, nx = dx / d, ny = dy / d, push = (1 - Math.sqrt(q)) * 1.8, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, kick = Math.max(0, -rel) * .9 + 5, ma = a.c.mass, mb = b.c.mass, m = mb / (ma + mb); a.x -= nx * push * m; a.y -= ny * push * m; b.x += nx * push * (1 - m); b.y += ny * push * (1 - m); a.vx -= nx * kick * m; a.vy -= ny * kick * m; b.vx += nx * kick * (1 - m); b.vy += ny * kick * (1 - m);
    if (-rel > 7) { const tw = (c, sx, sy, k) => { const f = clamp((sx * Math.sin(c.yaw) + sy * Math.cos(c.yaw)) / c.g.hl, -1, 1), s = sx * 0 + (nx * Math.cos(c.yaw) - ny * Math.sin(c.yaw)) * k; c.r = clamp(c.r + f * s * kick * (c.kind_ || .07) * .785, -3.4, 3.4); }; tw(a, dx, dy, -m); tw(b, -dx, -dy, 1 - m); if (!a.hitT) { a.hitT = b.hitT = .25; this.ev('bump', a, b, -rel); if (-rel > 26) { this.hurt(a, b, -rel * .22 * m * 2, 'ram'); this.hurt(b, a, -rel * .22 * (1 - m) * 2, 'ram'); } } }
  }
  // ---- night: how far away q can be picked out by c
  seen(q) { return !this.night ? 1 : this.lamps.length && this.dim(q) < 1 && !(q.lamp && !q.dead) ? .22 : this.dim(q) * ((q.lamp && !q.dead) || q.seenT > 0 ? 1 : .30); }
  // ---- guns. Firing heats the barrel, drifting pulls cold air through it; an overheated gun locks until it cools
  gun(c, dt) {
    c.gunT -= dt; c.heat = Math.max(0, c.heat - dt * (c.drift && c.ground ? .62 : c.trig && !c.hot ? .05 : .17)); if (c.hot && c.heat < .28) { c.hot = 0; this.ev('ready', c); } const base = c.g.back ? Math.PI : 0;
    if ((c.look_ = (c.look_ || 0) - dt) < 0) { c.look_ = .08; const cone = c.drift ? 1.0 : c.g.back ? .55 : .40; let best = 1e9, tg = null; for (const q of this.cars) { if (q === c || q.done || q.blink || q.safe > .9) continue; const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); if (d > c.g.reach * this.seen(q) || d < 5) continue; const e = Math.abs(wrap(Math.atan2(dx, dy) - c.yaw - base)); if (e > cone) continue; let clear = true; for (let k = .2; k < .95 && clear; k += .15) if (land(c.x + dx * k, c.y + dy * k) > lerp(c.z, q.z, k) + 2.6) clear = false; const w = d * (1 + e * 2.4) * (q === c.tg ? .75 : 1); if (clear && w < best) { best = w; tg = q; } } if (tg !== c.tg) { c.tg = tg; if (tg && c.player) this.ev('lock', c, tg); } }
    let want = base; if (c.tg) { const q = c.tg, d = Math.hypot(q.x - c.x, q.y - c.y), t = d / c.g.speed; want = wrap(Math.atan2(q.x + (q.vx - c.vx) * t - c.x, q.y + (q.vy - c.vy) * t - c.y) - c.yaw); } c.aim = wrap(c.aim + clamp(wrap(want - c.aim), -(c.tell > 0 ? 1.1 : 7) * dt, (c.tell > 0 ? 1.1 : 7) * dt));
    if (c.g.kind === 'v') this.suck(c, dt);
    const K = c.g.kind, bad = c.hot || c.spin || c.dead || this.state !== 'race' || c.blink, fw = Math.abs(c.c.fw), up = c.c.up, a = c.yaw + c.aim;
    // the heavy shot: a line of light for half a second, then the shot goes where the line lay
    if (c.tell > 0) { c.tell -= dt; if (c.spin || c.dead || c.blink) { c.tell = 0; return; } if (c.tell > 0) return; c.tell = 0; this.shoot(c, a, fw, up); this.spent(c); return; }
    // the wave: hold to wind it up. Let go early and it dies away
    if (K === 'w') { if (c.trig && !bad && c.gunT <= 0) { c.wind = (c.wind || 0) + dt / c.g.wind; if (c.wind < 1) return; c.wind = 0; this.wave(c, a); this.spent(c); } else c.wind = Math.max(0, (c.wind || 0) - dt * 2.2); return; }
    if (!c.trig || bad || c.gunT > 0) return; if (K === 'v' && c.ammo < 1) { if (c.player && !(c.dryT > this.t)) { c.dryT = this.t + 1.2; this.ev('dry', c); } return; }
    if (K === 'r') { c.tell = c.g.tell; this.ev('tell', c); return; }
    if (K === 'a') this.arc(c, a, fw, up); else this.shoot(c, a, fw, up); if (K === 'v') c.ammo--; this.spent(c);
  }
  spent(c) { c.gunT = 1 / c.g.rate(c.speed); c.heat += c.g.heat; c.side = -c.side; c.seenT = 1.1; this.ev('fire', c); if (c.heat >= 1) { c.heat = 1; c.hot = 1; this.ev('hot', c); } }
  dark(c) { return this.night && !c.lamp && c.seenT <= 0 ? 1.5 : 1; }
  shoot(c, a, fw, up) {
    const K = c.g.kind, loose = c.g.spread * (c.player ? 1 : 2.2) * (c.tg?.drift ? (c.player ? 1.2 : 2.4) : 1), dark = this.dark(c), lob = K === 'g' ? 1 : K === 'j' ? 1.3 : 0;
    for (let k = 0; k < c.g.n; k++) { const fan = K === 'j' ? (k - (c.g.n - 1) / 2) * .085 : 0, b = a + fan + (this.r() + this.r() - 1) * loose * 1.6, q = c.tg, d = q ? Math.hypot(q.x - c.x, q.y - c.y) : K === 'j' ? 55 : 90, sp = c.g.speed * (lob ? .92 + this.r() * .16 : 1), sx = c.x + Math.sin(a) * fw + Math.cos(a) * .16 * c.side, sy = c.y + Math.cos(a) * fw - Math.sin(a) * .16 * c.side, sz = c.z + up, tf = d / sp; this.shots.push({ kind: K, x: sx, y: sy, z: sz, vx: Math.sin(b) * sp + c.vx, vy: Math.cos(b) * sp + c.vy, vz: (((q ? q.z : land(c.x + Math.sin(a) * d, c.y + Math.cos(a) * d)) + 1.3 - sz) / Math.max(d, 8) + (this.r() - .5) * loose) * sp + (lob ? G * .5 * tf : 0), g: lob ? G : 0, own: c, t: 0, dmg: c.g.dmg * dark, tg: K === 'm' ? q : null, lost: 0, glue: c.g.glue, life: K === 'm' ? 1.5 : lob ? 1.6 : .5, pierce: c.g.pierce || K === 'r', hit: null }); }
  }
  // lightning: straight to the nearest, then on to whoever drives close to that one
  arc(c, a, fw, up) {
    const P = [[c.x + Math.sin(a) * fw, c.y + Math.cos(a) * fw, c.z + up]]; let q = c.tg, dmg = c.g.dmg * this.dark(c), jumps = 1 + c.g.n + (c.g.pierce ? 1 : 0); const had = [c];
    if (!q) { for (const p of this.pots()) { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < c.g.reach && Math.abs(wrap(Math.atan2(p.x - c.x, p.y - c.y) - a)) < .3) { P.push([p.x, p.y, p.z + 5]); this.loose.smash(p, c); break; } } if (P.length < 2) P.push([c.x + Math.sin(a) * 24, c.y + Math.cos(a) * 24, land(c.x + Math.sin(a) * 24, c.y + Math.cos(a) * 24) + .3]); this.zap(P[1], c); }
    while (q && jumps-- > 0) { P.push([q.x, q.y, q.z + 1.6]); had.push(q); this.zap(P[P.length - 1], c); this.hurt(q, c, dmg, 'arc'); if (!q.shield) q.jolt = .25; dmg *= .62; let best = c.g.jump, n = null; for (const o of this.cars) { if (had.includes(o) || o.done || o.blink || o.safe) continue; const d = Math.hypot(o.x - q.x, o.y - q.y); if (d < best) { best = d; n = o; } } q = n; }
    this.ev('arc', c, P);
  }
  pots() { return this.loose.pots.filter(p => p.on); }
  // the wave: pushes cars, loose things, shots in the air and mines
  wave(c, a) {
    const R = c.g.reach, w = c.g.spread * (c.g.n > 1 ? 1.35 : 1), d0 = this.dark(c), hit = (x, y) => { const d = Math.hypot(x - c.x, y - c.y); return d < R && Math.abs(wrap(Math.atan2(x - c.x, y - c.y) - a)) < w + 3 / Math.max(d, 3) ? 1 - .55 * d / R : 0; };
    for (const q of this.cars) { if (q === c || q.done || q.blink || Math.abs(q.z - c.z) > 9) continue; const f = hit(q.x, q.y); if (!f) continue; if (q.shield > 0) { this.ev('block', q, c); continue; } const d = Math.hypot(q.x - c.x, q.y - c.y) || 1, k = c.g.push * f / Math.sqrt(q.c.mass) * (q.safe ? .3 : 1); q.vx += (q.x - c.x) / d * k * .55 + Math.cos(q.yaw) * k * .55 * (Math.sin(q.i * 7 + this.t * 3) > 0 ? 1 : -1); q.vy += (q.y - c.y) / d * k * .55 - Math.sin(q.yaw) * k * .55 * (Math.sin(q.i * 7 + this.t * 3) > 0 ? 1 : -1); q.r += (this.r() < .5 ? -1 : 1) * 1.6 * f; q.boost *= .4; q.tell = 0; this.ev('shoved', q, c, f); this.hurt(q, c, c.g.dmg * f * d0, 'wave'); }
    for (const b of this.loose.bodies) { const f = hit(b.x, b.y); if (f) { const d = Math.hypot(b.x - c.x, b.y - c.y) || 1; b.vx += (b.x - c.x) / d * 90 * f; b.vy += (b.y - c.y) / d * 90 * f; b.vz += 16 * f; } } for (const p of this.pots()) if (hit(p.x, p.y)) this.loose.smash(p, c); for (const m of this.traps) if (hit(m.x, m.y)) { m.dead = 1; this.ev('burst', m, .8); } for (const s of this.shots) if (s.own !== c && (s.kind === 'm' || s.kind === 'R' || s.kind === 'g' || s.kind === 'j') && hit(s.x, s.y)) { s.dead = 1; this.ev('burst', s, .3); }
    for (const l of this.lamps) if (l.on && hit(l.x, l.y)) this.smash(l, c); this.ev('wave', c, a, w);
  }
  // the brushes: whatever lies in front of the mouth goes into the tank
  suck(c, dt) {
    if (c.ammo === undefined) c.ammo = c.g.start; const cap = c.g.cap * (c.g.pierce ? 1.3 : 1), was = c.ammo; if (c.ground && c.speed > 12) c.ammo = Math.min(cap, c.ammo + dt * .85); const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), near = (x, y, r) => { const dx = x - c.x, dy = y - c.y, f = dx * fx + dy * fy, l = dx * fy - dy * fx; return f > -2 && f < r + 6 && Math.abs(l) < r; };
    for (const j of this.junk) if (!j.dead && j.t > .2 && near(j.x, j.y, 7)) { j.dead = 1; c.ammo = Math.min(cap, c.ammo + 3); this.ev('suck', c, j); } for (const g of this.goo) if (!g.dead && g.t > .3 && near(g.x, g.y, 7)) { g.dead = 1; c.ammo = Math.min(cap, c.ammo + 2); this.ev('suck', c, g); }
    for (const b of this.loose.bodies) if (b.k !== 'beach' && !(b.suckT > this.t) && Math.abs(b.z - c.z) < 7 && near(b.x, b.y, 8)) { b.suckT = this.t + 4; c.ammo = Math.min(cap, c.ammo + 5); if (!b.keep) b.t = Math.max(b.t, 13); this.ev('suck', c, b); }
    if (c.ammo >= 1 && was < 1 && c.player) this.ev('ready', c);
  }
  // lamps by the road: one good hit and it is dark there for a while. A lock does not reach far in the dark
  zap(p, by) { for (const l of this.lamps) if (l.on && Math.hypot(l.x - p[0], l.y - p[1]) < 5) this.smash(l, by); }
  smash(l, by) { l.on = 0; l.t = 26; this.ev('lampout', l, by); }
  dim(q) { let k = 1; for (const l of this.lamps) if (!l.on) { const d = Math.hypot(q.x - l.x, q.y - l.y); if (d < l.r) k = Math.min(k, .45); } return k; }
  // ---- using what was found
  gearUse(c, dt) {
    if (!c.use || !c.bag.length || this.state !== 'race' || c.spin || c.blink || c.dead) { if (!c.use) c.useHeld = 0; return; } if (c.useHeld) return; c.useHeld = 1; const k = c.bag[0], fx = Math.sin(c.yaw), fy = Math.cos(c.yaw); let tg = null;
    if (k === 'pod' || k === 'harpoon') { let best = 1e9; for (const q of this.cars) { if (q === c || q.done || q.blink) continue; const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy), e = Math.abs(wrap(Math.atan2(dx, dy) - c.yaw)); if (e < 1.0 && d < (k === 'pod' ? 190 : 120) && d * (1 + e) < best) { best = d * (1 + e); tg = q; } } if (!tg) { if (c.player) { this.ev('nobody', c); } return; } }
    c.bag.shift(); c.seenT = 1.5; if (k === 'pod') { for (const s of [-1, 1]) this.shots.push({ kind: 'R', x: c.x + fy * s * .5, y: c.y - fx * s * .5, z: c.z + c.c.up + 1, vx: fx * 90 + fy * s * 22 + c.vx * .4, vy: fy * 90 - fx * s * 22 + c.vy * .4, vz: 24, own: c, t: 0, dmg: 36, tg, life: 3.2, hit: null }); tg.warn = 2; this.ev('warn', tg, c); }
    if (k === 'harpoon') { if (tg.shield > 0) this.ev('block', tg, c); else { c.pull = { q: tg, t: 1.7 }; this.hurt(tg, c, 10, 'hook'); this.ev('hook', c, tg); } }
    if (k === 'nitro') c.boost = Math.max(c.boost, 2.1); if (k === 'patch') { c.arm = 100; c.shield = 5; this.ev('mend', c); }
    if (k === 'mine') for (const e of [-.42, 0, .42]) { const s = 8 + Math.abs(e) * 5, x = c.x - fx * s + fy * e * 16, y = c.y - fy * s - fx * e * 16; this.traps.push({ id: this.trapN = (this.trapN || 0) + 1, x, y, z: land(x, y), own: c, t: 0 }); }
    if (k === 'emp') { this.ev('emp', c); for (const q of this.cars) if (q !== c && !q.done && Math.hypot(q.x - c.x, q.y - c.y) < 56) { if (q.shield > 0) { this.ev('block', q, c); continue; } q.dead = 1.5; q.boost = 0; q.heat = 1; q.hot = 1; q.bag.length = 0; this.ev('dead', q, c); } }
    this.ev('used', c, k);
  }
  // ---- caps and mines lying on the road
  road(dt) {
    for (const p of this.pads) { if (!p.on) { p.t -= dt; if (p.t <= 0) { const wait = this.cars.some(c => !c.done && ((p.s - c.s) % L + L) % L < L * .5); const order = this.order().filter(c => !c.done), next = order.filter(c => ((p.s - c.s) % L + L) % L < 260); p.kind = this.pick(p, next.length && next[0] === order[0] ? 'lead' : 'pack'); p.on = 1; this.ev('spawn', p); } continue; }
      for (const c of this.cars) if (!c.done && !c.blink && Math.abs(c.z - p.z) < 3 && Math.hypot(c.x - p.x, c.y - p.y) < 3.6 + c.g.hw) { p.on = 0; p.t = 3.6; const full = c.bag.length >= c.c.slots; if (!full) { c.bag.push(p.kind); c.found++; } this.ev('take', c, p, full); break; } }
    for (const q of this.strips) { q.hot = Math.max(0, q.hot - dt); const s = Math.sin(q.h), k = Math.cos(q.h); for (const c of this.cars) if (c.ground && !c.spin && !c.dead && c.boost < .55 && !c.done) { const dx = c.x - q.x, dy = c.y - q.y; if (Math.abs(dx * s + dy * k) < 8 && Math.abs(dx * k - dy * s) < 4.4 + c.g.hw * .5 && c.vx * s + c.vy * k > 10) { c.boost = .85; q.hot = .5; this.ev('turbo', c, q); } } }
    for (const m of this.traps) { m.t += dt; if (m.t > 45) m.dead = 1; if (m.t < .55) continue; for (const c of this.cars) if (!c.blink && c.ground && Math.hypot(c.x - m.x, c.y - m.y) < 2.2 + c.g.hw) { m.dead = 1; this.ev('burst', m, 1); if (c.shield > 0) { this.ev('block', c, m.own); break; } this.hurt(c, m.own, 24, 'mine'); if (!c.spin && !c.safe) { c.drift = 0; c.boost = 0; c.spin = c.spin0 = .8; c.spinDir = this.r() < .5 ? -1 : 1; c.vx *= .6; c.vy *= .6; c.vz = 9; c.flat = 1; } break; } }
    this.traps = this.traps.filter(m => !m.dead);
    for (const g of this.goo) { g.t += dt; if (g.t > 7) g.dead = 1; for (const c of this.cars) if (c.ground && !c.blink && !(c.boost > 0) && !(c === g.own && g.t < 1.5) && Math.hypot(c.x - g.x, c.y - g.y) < 3.4 + c.g.hw * .5) { if (c.shield > 0) continue; if ((c.glue || 0) < .5) this.ev('stuck', c, g); c.glue = Math.max(c.glue || 0, .75); } }
    for (const j of this.junk) { j.t += dt; if (j.t > 9) j.dead = 1; for (const c of this.cars) if (!j.dead && c.ground && !c.blink && !(c === j.own && j.t < 1.5) && Math.hypot(c.x - j.x, c.y - j.y) < 1.8 + c.g.hw) { j.dead = 1; this.ev('crunch', c, j); if (c.shield > 0) break; this.hurt(c, j.own, 5, 'junk'); if (!c.safe) { c.vx *= .94; c.vy *= .94; c.r += (this.r() - .5) * 2.2; } } }
    this.goo = this.goo.filter(g => !g.dead); this.junk = this.junk.filter(g => !g.dead); for (const l of this.lamps) if (!l.on && (l.t -= dt) <= 0) { l.on = 1; this.ev('lampon', l); }
  }
  fly(dt) {
    for (const s of this.shots) { s.t += dt;
      if (s.g) s.vz -= s.g * dt; if (s.kind === 'm' && s.tg && (s.tg.drift || Math.abs(s.tg.r) > 1.35)) { s.lost += dt; if (s.lost > .22) { s.tg = null; this.ev('lost', s); } }
      if (s.tg && !s.tg.done) { const q = s.tg, d = Math.hypot(q.x - s.x, q.y - s.y), sp = s.kind === 'R' ? lerp(105, 165, clamp(s.t, 0, 1)) : 150, hv = Math.atan2(s.vx, s.vy), e = clamp(wrap(Math.atan2(q.x + q.vx * d / sp * .7 - s.x, q.y + q.vy * d / sp * .7 - s.y) - hv), -(s.kind === 'R' ? 3.1 : 2.3) * dt * (q.drift ? .6 : 1), (s.kind === 'R' ? 3.1 : 2.3) * dt * (q.drift ? .6 : 1)), v = lerp(Math.hypot(s.vx, s.vy), sp, 1 - Math.exp(-4 * dt)); s.vx = Math.sin(hv + e) * v; s.vy = Math.cos(hv + e) * v; const zt = Math.max(land(s.x, s.y) + 2.2, lerp(q.z + 1.4, land(s.x + s.vx * .08, s.y + s.vy * .08) + 3, clamp(d / 60, 0, 1))); s.vz = lerp(s.vz, (zt - s.z) * 6, 1 - Math.exp(-7 * dt)); }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const boom = s.kind === 'R' || s.kind === 'f' || s.kind === 'm';
      for (const c of this.cars) if (c !== s.own && c !== s.hit && !c.blink && Math.abs(c.z + 1.3 - s.z) < 2.8) { const dx = s.x - c.x, dy = s.y - c.y, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), al = (dx * sn + dy * cs) / (c.g.hl + .5 + (s.kind === 'r' ? 2.4 : 0)), ac = (dx * cs - dy * sn) / (c.g.hw + .5); if (al * al + ac * ac < 1.2) { if (s.pierce) s.hit = c; else s.dead = 1; if (boom) { this.ev('burst', s, s.kind === 'm' ? .45 : .8); const f = s.kind === 'm' ? 8 : 24; if (!c.shield) { c.vx += s.vx / 150 * f; c.vy += s.vy / 150 * f; c.r += (this.r() - .5) * f * .10; } } else this.ev('spang', s, c); this.hurt(c, s.own, s.dmg, 'shot'); if (s.kind === 'g' && !c.shield && !c.safe) { if (!(c.glue > .3)) this.ev('stuck', c, s); c.glue = Math.min(1.8, (c.glue || 0) + s.glue); } if (s.kind === 'j' && !c.shield) c.r += (this.r() - .5) * 1.6; if (s.dead) break; } }
      if (!s.dead) for (const l of this.lamps) if (l.on && Math.hypot(l.x - s.x, l.y - s.y) < 2.6 && s.z < l.z + 3) { this.smash(l, s.own); if (!s.pierce) s.dead = 1; }
      if (!s.dead && this.loose.shot(s) && !s.pierce) { s.dead = 1; if (boom) this.ev('burst', s, .6); } for (const m of this.traps) if (!s.dead && m.own !== s.own && Math.abs(s.z - m.z) < 2.6 && Math.hypot(s.x - m.x, s.y - m.y) < 2) { m.dead = 1; s.dead = 1; this.ev('burst', m, .8); }
      if (!s.dead && s.z < land(s.x, s.y)) { s.dead = 1; if (s.kind === 'g') { this.goo.push({ x: s.x, y: s.y, z: land(s.x, s.y), t: 0, own: s.own, rot: this.r() * 6.3 }); if (this.goo.length > 14) this.goo.shift(); this.ev('splat', s); } else if (s.kind === 'j') { if (this.r() < .6) { this.junk.push({ x: s.x, y: s.y, z: land(s.x, s.y), t: 0, own: s.own, rot: this.r() * 6.3 }); if (this.junk.length > 18) this.junk.shift(); } this.ev('clink', s); } else this.ev(boom ? 'burst' : 'thud', s, .7); if (s.kind === 'f') for (const c of this.cars) { const d = Math.hypot(c.x - s.x, c.y - s.y); if (c !== s.own && d < 9) this.hurt(c, s.own, s.dmg * .5 * (1 - d / 9), 'shot'); } } if (s.t > (s.life || .5)) { s.dead = 1; if (boom) this.ev('burst', s, .5); } }
    this.shots = this.shots.filter(s => !s.dead); for (const c of this.cars) if (!c.hurtT && c.arm < 100 && !c.spin) c.arm = Math.min(100, c.arm + 13 * dt);
  }
  // bullets eat armour. With none left the car spins out, loses the moment, and gets its armour back: nobody leaves the race
  hurt(c, by, n, how) { if (c.safe || c.done || c.spin) return; if (c.shield > 0) { this.ev('block', c, by); return; } const was = c.arm; c.arm -= n * 100 / c.c.arm * (by.player || c.player ? 1 : .7) * (c.player ? .62 : 1); c.hurtT = 2.6; by.hits += n; for (const q of [66, 33]) if (was > q && c.arm <= q) this.ev('strip', c, q); if (c.arm > 0) return; c.arm = 100; c.wrecked++; by.wrecks++; c.spin = c.spin0 = 1.05; c.spinDir = this.r() < .5 ? -1 : 1; c.safe = 3.2; c.boost = 0; c.drift = 0; c.pull = null; c.r = 0; c.vx *= .45; c.vy *= .45; c.vz = 20; c.ground = false; c.z += .4; this.ev('wreck', c, by, how); }
}
