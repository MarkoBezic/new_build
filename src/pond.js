import { LANDMARKS } from './world.config.js';

export const WATER_Y = .14;
export function pondRim(angle) {
  return 1 + .063*Math.cos(3*angle) + .044*Math.sin(5*angle) + .038*Math.cos(7*angle);
}
export function pondPoint(angle, radius = 1) {
  const r=pondRim(angle)*radius;
  return [LANDMARKS.pond.x + 18*r*Math.cos(angle), LANDMARKS.pond.z + 11*r*Math.sin(angle)];
}
export function inPond(x,z) {
  const u=(x-LANDMARKS.pond.x)/18, v=(z-LANDMARKS.pond.z)/11;
  return Math.hypot(u,v) <= pondRim(Math.atan2(v,u));
}
