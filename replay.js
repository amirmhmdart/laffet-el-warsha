// The best moment of the race, driven again. The rules are exact, so the same hands on the same wheel give the same race: nothing is stored but what you pressed.
import { Game, DT } from './sim.js'; import { at, land, clamp, lerp, wrap } from './track.js';
export class Rec {
  constructor(cars, opt, seed, auto) { Object.assign(this, { cars, opt, seed, auto, st: [], bt: [], ev: [], marks: [], n: 0 }); }
  step(g) { const c = g.player; if (this.n < 60000) { this.st.push(c.steer); this.bt.push((c.gas > 0 ? 1 : 0) | (c.gas < 0 ? 2 : 0) | (c.hand ? 4 : 0) | (c.trig ? 8 : 0) | (c.use ? 16 : 0) | (c.lamp ? 32 : 0)); } this.n++; }
  note(k, v) { this.ev.push([this.n, k, v]); }
  // something worth seeing again
  mark(v, who, kind) { const n = this.n; for (const m of this.marks) if (n - m.n < 2.5 / DT && m.kind === kind) { m.v += v * .7; m.who = who; return; } this.marks.push({ n, v, who, kind }); }
  best() { let b = null; for (const m of this.marks) if (m.n > 3.5 / DT && (!b || m.v >= b.v)) b = m; return b; }
}
export class Play {
  constructor(r, m, make) {
    this.r = r; this.m = m; this.a = Math.max(0, m.n - 3.4 / DT); this.b = Math.min(m.n + 2.3 / DT, r.n - 2); const g = this.g = make(); g.auto = r.auto; g.start(); this.i = 0; this.e = 0; const P = this.path = [];
    // once through to learn where it happens, then again to show it
    while (this.i < this.b) { this.feed(g); g.step(DT); g.events.length = 0; if (this.i >= this.a) { const c = g.player, w = g.cars[m.who] || c; P.push([c.x, c.y, c.z, c.yaw, w.x, w.y, w.z]); } }
    this.g = make(); this.g.auto = r.auto; this.g.start(); this.i = this.e = 0; while (this.i < this.a) { this.feed(this.g); this.g.step(DT); this.g.events.length = 0; } this.t = 0;
  }
  feed(g) { const c = g.player, r = this.r, i = this.i++, b = r.bt[i] | 0; while (this.e < r.ev.length && r.ev[this.e][0] <= i) { const [, k, v] = r.ev[this.e++]; if (k === 'r') g.respawn(c); else if (k === 'h') g.assist = v; } if (r.auto || c.done) return; c.steer = r.st[i] || 0; c.gas = b & 1 ? 1 : b & 2 ? -1 : 0; c.hand = b & 4 ? 1 : 0; c.trig = b & 8 ? 1 : 0; c.use = b & 16 ? 1 : 0; c.lamp = b & 32 ? 1 : 0; }
  // slow where it matters
  rate() { const d = (this.i - this.m.n) * DT; return d > -.35 && d < .75 ? lerp(.26, 1, clamp(Math.abs(d - .2) * 2 - .3, 0, 1)) : 1; }
  run(dt) { this.t += dt; this.acc = (this.acc || 0) + dt * this.rate(); while (this.acc >= DT && this.i < this.b) { this.acc -= DT; this.feed(this.g); this.g.step(DT); } return this.i >= this.b; }
  // three shots: low beside you, from the ground where it is going to happen, and round what is left
  camera() {
    const d = (this.i - this.m.n) * DT, k = clamp(this.i - this.a, 0, this.path.length - 1), P = this.path, M = P[clamp(this.m.n - this.a, 0, P.length - 1)], [x, y, z, yaw, wx, wy, wz] = P[Math.floor(k)], s = Math.sin(yaw), c = Math.cos(yaw), clear = p => { p[2] = Math.max(p[2], land(p[0], p[1]) + 1.7); return p; };
    if (d < -1.15) { const u = clamp((d + 3.4) / 2.25, 0, 1), a = lerp(2.5, .55, u), D = lerp(11, 9.5, u); return { p: clear([x + s * Math.cos(a) * D + c * Math.sin(a) * D, y + c * Math.cos(a) * D - s * Math.sin(a) * D, z + lerp(2.2, 3.6, u)]), l: [x + s * 2, y + c * 2, z + 1.5], f: 50, me: 1 }; }
    const h = Math.atan2(M[4] - M[0], M[5] - M[1]), q = Math.hypot(M[4] - M[0], M[5] - M[1]) > 3 ? h : M[3];
    if (d < .85) { const u = (d + 1.15) / 2, a = q + 2.55 - u * .35, D = 15 - u * 3; return { p: clear([M[4] - Math.sin(a) * D, M[5] - Math.cos(a) * D, M[6] + 1.9 + u]), l: [lerp(wx, x, .22), lerp(wy, y, .22), lerp(wz, z, .2) + 1.8], f: 46 }; }
    const u = (d - .85) / 1.45, a = q + 3.5 + u * .8, D = 13 + u * 5; return { p: clear([wx - Math.sin(a) * D, wy - Math.cos(a) * D, wz + 3.5 + u * 2.4]), l: [wx, wy, wz + 1.4], f: 50 };
  }
}
