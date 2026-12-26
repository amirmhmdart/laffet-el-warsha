// The seven vehicles, their own guns, what upgrades change, and what lies on the road. Numbers only, so it can move to Unity as it is.
import { clamp, lerp } from './track.js';
// top speed and pull in cm/s, grip against the road, armour, mass, where the weight sits (a front axle, b rear axle, h height)
export const CARS = {
  stiletto: { top: 88, acc: 62, grip: 1.00, arm: 90, mass: 1.0, a: 2.41, b: 2.34, h: .9, hw: 1.75, hl: 3.9, fw: 3.6, up: 1.5, price: 0 },
  tuk: { top: 82, acc: 66, grip: 1.03, arm: 82, mass: .72, a: 1.98, b: 1.55, h: 1.5, hw: 1.3, hl: 2.8, fw: 2.4, up: 3.7, price: 0 },
  brick: { top: 82, acc: 54, grip: .97, arm: 128, mass: 1.75, a: 2.55, b: 2.55, h: 1.7, hw: 1.9, hl: 4.7, fw: 2.4, up: 4.4, price: 500 },
  sweeper: { top: 81, acc: 60, grip: 1.01, arm: 112, mass: 1.4, a: 1.71, b: 1.89, h: 1.5, hw: 1.55, hl: 3.4, fw: 1.6, up: 3.6, price: 700 },
  mule: { top: 84, acc: 57, grip: .98, arm: 114, mass: 1.35, a: 2.48, b: 2.44, h: 1.3, hw: 1.8, hl: 4.3, fw: -4.2, up: 2.4, price: 900 },
  crab: { top: 88, acc: 66, grip: .97, arm: 72, mass: .62, a: 2.2, b: 1.62, h: 1.1, hw: 1.6, hl: 2.8, fw: 2.2, up: 1.8, price: 1200 },
  hexa: { top: 80, acc: 57, grip: 1.05, arm: 142, mass: 2.0, a: 2.78, b: 2.78, h: 1.4, hw: 2.0, hl: 4.5, fw: .8, up: 3.4, price: 1600 } };
export const IDS = Object.keys(CARS);
// kind: what flies out. b bullets, s shot, f flak that bursts, r rail that goes through, m small rockets that steer, n nails
export const GUNS = {
  stiletto: { kind: 'b', rate: v => lerp(6.5, 12.5, clamp(v / 82, 0, 1)), dmg: 5.2, heat: .031, spread: .014, n: 1, speed: 340, reach: 120 },
  tuk: { kind: 'b', rate: () => 13, dmg: 2.8, heat: .024, spread: .035, n: 1, speed: 300, reach: 100 },
  brick: { kind: 's', rate: () => 1.9, dmg: 4.2, heat: .15, spread: .10, n: 6, speed: 260, reach: 66 },
  sweeper: { kind: 'n', rate: () => 5, dmg: 2.7, heat: .062, spread: .075, n: 3, speed: 230, reach: 74 },
  mule: { kind: 'f', rate: () => 1.5, dmg: 19, heat: .19, spread: .02, n: 1, speed: 210, reach: 105, back: 1 },
  crab: { kind: 'r', rate: () => .95, dmg: 27, heat: .30, spread: .004, n: 1, speed: 820, reach: 150 },
  hexa: { kind: 'm', rate: () => 2.3, dmg: 11.5, heat: .125, spread: .10, n: 1, speed: 135, reach: 115 } };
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
export const MAPS = { dye: { geo: 'dye', night: 0 }, pool: { geo: 'pool', night: 0 }, ice: { geo: 'ice', night: 1 }, pooln: { geo: 'pool', night: 1 } };
