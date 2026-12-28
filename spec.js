// The seven vehicles, their own guns, what upgrades change, and what lies on the road. Numbers only, so it can move to Unity as it is.
import { clamp, lerp } from './track.js';
// top speed and pull in cm/s, grip against the road, armour, mass, where the weight sits (a front axle, b rear axle, h height)
export const CARS = {
  stiletto: { top: 84.2, acc: 57, grip: 0.97, arm: 90, mass: 1.0, a: 2.41, b: 2.34, h: .9, hw: 1.75, hl: 3.9, fw: 3.6, up: 1.5, price: 0 },
  tuk: { top: 83.9, acc: 68.5, grip: 1.045, arm: 82, mass: .72, a: 1.98, b: 1.55, h: 1.5, hw: 1.3, hl: 2.8, fw: 2.4, up: 3.7, price: 0 },
  brick: { top: 83.2, acc: 55, grip: 0.978, arm: 128, mass: 1.75, a: 2.55, b: 2.55, h: 1.7, hw: 1.9, hl: 4.7, fw: 2.4, up: 4.4, price: 500 },
  sweeper: { top: 83.4, acc: 63, grip: 1.025, arm: 112, mass: 1.4, a: 1.71, b: 1.89, h: 1.5, hw: 1.55, hl: 3.4, fw: 1.6, up: 3.6, price: 700 },
  mule: { top: 83.6, acc: 57, grip: 0.98, arm: 114, mass: 1.35, a: 2.48, b: 2.44, h: 1.3, hw: 1.8, hl: 4.3, fw: -4.2, up: 2.4, price: 900 },
  crab: { top: 85.4, acc: 64, grip: 0.955, arm: 72, mass: .62, a: 2.2, b: 1.62, h: 1.1, hw: 1.6, hl: 2.8, fw: 2.2, up: 1.8, price: 1200 },
  hexa: { top: 81.7, acc: 58.8, grip: 1.06, arm: 142, mass: 2.0, a: 2.78, b: 2.78, h: 1.4, hw: 2.0, hl: 4.5, fw: .8, up: 3.4, price: 1600 } };
export const IDS = Object.keys(CARS);
// Seven weapons that are not each other. Every one is strong at one thing and has a hole you can drive through
// a lightning that jumps from car to car, short arm. g glue: slows, a push of nitro tears you free. w wave of sound: must be wound up first
// j scrap thrown behind, useless ahead. r one heavy shot, but a line of light gives it away. m small rockets that lose whoever turns hard. v throws back what the brushes picked up
export const GUNS = {
  stiletto: { kind: 'a', rate: () => 3.2, dmg: 7.4, heat: .115, spread: .02, n: 1, speed: 900, reach: 50, jump: 30 },
  tuk: { kind: 'g', rate: () => 4.2, dmg: 4.2, heat: .085, spread: .05, n: 1, speed: 190, reach: 92, glue: .48 },
  brick: { kind: 'w', rate: () => 1.3, wind: .75, dmg: 19, heat: .26, spread: .62, n: 1, speed: 400, reach: 44, push: 62 },
  sweeper: { kind: 'v', rate: () => 5.5, dmg: 5.2, heat: .055, spread: .065, n: 2, speed: 240, reach: 88, cap: 24, start: 16 },
  mule: { kind: 'j', rate: () => 2.1, dmg: 8.4, heat: .13, spread: .11, n: 3, speed: 175, reach: 90, back: 1 },
  crab: { kind: 'r', rate: () => .85, tell: .55, dmg: 34, heat: .36, spread: .003, n: 1, speed: 820, reach: 150 },
  hexa: { kind: 'm', rate: () => 2.6, dmg: 11.5, heat: .125, spread: .10, n: 1, speed: 135, reach: 115 } };
export const XP = [0, 300, 800, 1600, 2800], levelOf = xp => XP.filter(q => xp >= q).length;     // gun level 1 to 5
export const MODS = { tyre: 3, engine: 3, armour: 3, mount: 1 }, COST = { tyre: [180, 380, 700], engine: [220, 450, 800], armour: [180, 380, 700], mount: [650] };
export const fresh = () => ({ xp: 0, p3: 0, p5: 0, mods: { tyre: 0, engine: 0, armour: 0, mount: 0 }, paint: 0 });
// a vehicle with its upgrades worked in. Every gain has a price somewhere else
export function tune(k, b = fresh()) {
  const c = { ...CARS[k], k, slots: 1 + b.mods.mount }, g = { ...GUNS[k] }, m = b.mods, lv = levelOf(b.xp); c.lv = lv; c.b0 = b;
  c.grip *= 1 + .035 * m.tyre; c.top *= 1 - .008 * m.tyre; c.acc *= 1 + .06 * m.engine; c.top *= 1 + .02 * m.engine; g.heat *= 1 + .05 * m.engine; c.arm *= 1 + .15 * m.armour; c.acc *= 1 - .025 * m.armour; c.mass *= 1 + .06 * m.armour; if (m.mount) { c.top *= .985; c.mass *= 1.05; }
  g.dmg *= 1 + .06 * (lv - 1); g.heat *= 1 - .03 * (lv - 1); if (lv >= 3 && b.p3 === 1) { g.reach *= 1.3; g.spread *= .55; g.speed *= 1.15; } if (lv >= 3 && b.p3 === 2) g.heat *= .715; if (lv >= 5 && b.p5 === 1) { g.n *= 2; g.dmg *= .66; g.spread += .012; } if (lv >= 5 && b.p5 === 2) { g.pierce = 1; g.dmg *= 1.22; }
  return { c, g };
}
// ---- things on the road. `lead` is how likely it is when the row is waiting for whoever is in front, `pack` for the ones chasing
export const GEAR = { pod: { lead: .5, pack: 3 }, harpoon: { lead: .4, pack: 2.4 }, nitro: { lead: 1.6, pack: 2.6 }, emp: { lead: 1, pack: 1.6 }, mine: { lead: 3, pack: 1 }, patch: { lead: 2.6, pack: 1.6 } }, KINDS = Object.keys(GEAR);
// ---- the places: shape, light, night
export const MAPS = { dye: { geo: 'dye', night: 0 }, pool: { geo: 'pool', night: 0 }, ice: { geo: 'ice', night: 1 }, pooln: { geo: 'pool', night: 1 }, shop: { geo: 'shop', night: 1 }, pin: { geo: 'pin', night: 1 } };
// what each car can be painted: body, second panel. Colours a workshop would really mix
export const COAT = { stiletto: [['#7d0d14', '#0f5f64'], ['#c9c2b2', '#a3240f'], ['#23262b', '#d08a14']], tuk: [['#0d6f6a', '#d8cdb4'], ['#c2701a', '#e0d5bd'], ['#4a1130', '#c9b98f']], brick: [['#6d1c12', '#b9ad94'], ['#1c3b4d', '#c8bda4'], ['#3d4230', '#b0772a']], mule: [['#8f4a55', '#c9bda3'], ['#1f5560', '#c49a3a'], ['#8a5f1e', '#3f1f16']], crab: [['#b04a0e', '#1b1d1f'], ['#1d5c40', '#1b1d1f'], ['#bdb39c', '#7a1a14']], hexa: [['#3d3566', '#b88a22'], ['#a8a08c', '#8c2415'], ['#2c4329', '#b5802c']], sweeper: [['#b98212', '#23404d'], ['#b5ae9c', '#1d6a60'], ['#8e3349', '#2a203c']] };
