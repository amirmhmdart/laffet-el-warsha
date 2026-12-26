// Every sound is a WAV built in sfx.py / music.py. Engines cross-fade between three recorded revs; everything shares one room echo.
const LEN = {"arc": 1.0, "bus_0": 2.4, "bus_1": 2.4, "bus_2": 2.4, "music0": 18.11321875, "music1": 18.11321875, "music2": 18.11321875, "music3": 18.11321875, "roll": 2.2, "room": 8.0, "scrape": 1.6, "skid": 1.6, "taxi_0": 2.4, "taxi_1": 2.4, "taxi_2": 2.4}; // real length of each loop, inside the padded file
const clamp = (v, a, b) => v < a ? a : v > b ? b : v; const RPM = { bus: [900, 1900, 3300], taxi: [1000, 2300, 4300] };
const V = { bump: 4, crash: 4, floor: 4, wood: 4, plate: 4, clank: 4 }, ONE = ['ratchet', 'zap', 'arc', 'boom', 'splat', 'horn', 'whoosh', 'skid', 'scrape', 'roll', 'room', 'ir', 'music0', 'music1', 'music2', 'music3', 'bus_0', 'bus_1', 'bus_2', 'taxi_0', 'taxi_1', 'taxi_2'];
export const NAMES = [...ONE, ...Object.entries(V).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + i))];
export class Sound {
  constructor(raw) { this.raw = raw; this.off = false; this.live = false; }
  async on() {
    if (this.a) { this.a.state === 'suspended' && this.a.resume(); return; } const a = this.a = new (window.AudioContext || window.webkitAudioContext)(); this.b = {}; await Promise.all(NAMES.map(async n => { this.b[n] = await a.decodeAudioData(this.raw[n].slice(0)); }));
    const G = v => { const g = a.createGain(); g.gain.value = v; return g; }; this.out = G(this.off ? 0 : .9); const cmp = a.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 5; cmp.attack.value = .004; cmp.release.value = .16; this.out.connect(cmp).connect(a.destination);
    const rv = a.createConvolver(); rv.buffer = this.b.ir; this.wet = G(.34); this.wet.connect(rv).connect(this.out); this.fx = G(1); this.fx.connect(this.out); this.fx.connect(this.wet); this.mus = G(.42); this.mus.connect(this.out);
    const loop = (n, g, to = this.fx) => { const s = a.createBufferSource(); s.buffer = this.b[n]; s.loop = true; s.loopStart = 0.25; s.loopEnd = 0.25 + LEN[n]; const q = G(g); s.connect(q).connect(to); s.start(a.currentTime + .05, 0.25); return { s, g: q }; };
    this.room = loop('room', .16, this.out); this.skid = loop('skid', 0); this.scr = loop('scrape', 0); this.roll = loop('roll', 0); this.arc = loop('arc', 0); this.m = [0, 1, 2, 3].map(i => loop('music' + i, 0, this.mus)); this.eng = []; this.loop = loop; this.G = G; this.live = true; this.engines(this.kinds || []);
  }
  engines(kinds) { this.kinds = kinds; if (!this.live) return; for (const e of this.eng) for (const l of e.l) l.s.stop(); const a = this.a; this.eng = kinds.map((k, i) => { const p = a.createStereoPanner(), f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = i ? 2600 : 9000; f.connect(p).connect(this.fx); return { k, p, f, rpm: 900, gear: 1, l: (i ? [1] : [0, 1, 2]).map(j => ({ j, ...this.loop(k + '_' + j, 0, f) })) }; }); }
  play(n, vol = 1, pan = 0, rate = 1) { if (!this.live || vol < .012) return; if (V[n]) n += Math.floor(Math.random() * V[n]); const a = this.a, s = a.createBufferSource(), g = this.G(vol), p = a.createStereoPanner(); s.buffer = this.b[n]; s.playbackRate.value = rate * (.95 + Math.random() * .1); p.pan.value = clamp(pan, -.9, .9); s.connect(g).connect(p).connect(this.fx); s.start(); }
  toggle() { this.off = !this.off; if (this.live) this.out.gain.setTargetAtTime(this.off ? 0 : .9, this.a.currentTime, .05); return this.off; }
  // cars: [{speed, gas, air, near 0..1, pan, dop}]
  frame(cars, st, heat, me) {
    if (!this.live) return; const t = this.a.currentTime, set = (p, v, k = .05) => p.setTargetAtTime(v, t, k);
    cars.forEach((c, i) => { const e = this.eng[i]; if (!e) return; const R = RPM[e.k], tops = [17, 34, 54, 105], g = e.gear, v = Math.abs(c.speed); if (v > tops[g - 1] && g < 4) e.gear++; else if (g > 1 && v < tops[g - 2] * .72) e.gear--; const lo = e.gear > 1 ? tops[e.gear - 2] * .62 : 0, k = clamp((v - lo) / (tops[e.gear - 1] - lo), 0, 1.1); let want = R[0] + (R[2] * 1.08 - R[0]) * (.18 + .82 * k) * (c.gas ? 1 : .72); if (c.idle) want = R[0] * (1 + (c.gas ? 1.6 : 0)); if (c.air && c.gas) want *= 1.16; e.rpm += (want - e.rpm) * (i ? .1 : .13); const rpm = e.rpm;
      if (i) { set(e.l[0].s.playbackRate, clamp(rpm / R[1], .5, 2.2) * c.dop); set(e.l[0].g.gain, st ? .30 * c.near : 0); set(e.p.pan, c.pan); set(e.f.frequency, 700 + 3800 * c.near); return; }
      const x = rpm < R[1] ? (rpm - R[0]) / (R[1] - R[0]) : 1 + (rpm - R[1]) / (R[2] - R[1]), vol = st ? .34 + (c.gas ? .16 : 0) : 0; for (const l of e.l) { set(l.s.playbackRate, clamp(rpm / R[l.j], .55, 1.9)); set(l.g.gain, vol * Math.sqrt(clamp(1 - Math.abs(x - l.j), 0, 1)) * (l.j ? 1 : .75)); } set(e.f.frequency, c.gas ? 9000 : 2100, .08); });
    set(this.skid.g.gain, st ? clamp((me.slide - 8) / 26, 0, 1) * .34 : 0); set(this.skid.s.playbackRate, .82 + me.speed / 240); set(this.scr.g.gain, st && me.scrape ? clamp(me.speed / 70, 0, 1) * .26 : 0, .03); set(this.roll.g.gain, st && me.ground ? clamp(me.speed / 70, 0, 1) * .42 : 0); set(this.roll.s.playbackRate, .6 + me.speed / 80); set(this.arc.g.gain, me.arc * .30);
    const lv = st ? [1, clamp(heat * 3, 0, 1), clamp(heat * 2.4 - .5, 0, 1), clamp(heat * 2.2 - 1, 0, 1)] : [.5, 0, 0, 0]; this.m.forEach((m, i) => set(m.g.gain, lv[i], .5));
  }
}
