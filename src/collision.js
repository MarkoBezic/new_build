// Structure collision — the engine upgrade that lets buildings be solid.
//
// The world's base physics is a 2D heightmap (zones.groundY). That cannot
// express walls you bump into or rooms stacked above rooms. This module adds
// both, as data registered per structure:
//
//   walls:  { x0,x1,z0,z1,y0,y1 }        solid boxes — movement slides along them
//   floors: { x0,x1,z0,z1,top }          walkable surfaces (count only when the
//                                        player's feet are near/above `top`)
//   ramps:  { x0,x1,z0,z1,axis,h0,h1 }   stairs — height lerps along `axis`
//
// Each structure has a broadphase circle; players outside it pay zero cost.
// Any future building (castle, lighthouse, manor…) registers here and gets
// solid physics for free.

const STEP = 0.55;          // max ledge the player can step up without stairs
const BODY_R = 0.35;        // player capsule radius for wall tests
const structures = [];

// basements: { x0,x1,z0,z1, top } — inside the rect with feet below `top`,
// the terrain heightmap stops claiming the player, so stairs can descend
// beneath the ground into true underground rooms (which must be fully
// walled: outside a basement volume the terrain floor snaps players back
// to the surface).
export function addStructure({ x, z, r, walls = [], floors = [], ramps = [], basements = [], cameraSolids = [] }) {
  const s = { x, z, r, walls, floors, ramps, basements, cameraSolids };
  structures.push(s);
  return s;
}

// A jump onto low furniture must also land when the player overlaps just
// the edge. Use the same footprint here as in hitsWall to avoid trapping feet.
export function addFurnishing(walls,floors,x0,x1,z0,z1,y0,top) {
  walls.push({x0,x1,z0,z1,y0,y1:top});
  floors.push({x0:x0-BODY_R,x1:x1+BODY_R,z0:z0-BODY_R,z1:z1+BODY_R,top});
}

// cameraSolids are boxes used only by the camera (e.g. basement ceilings).
// They do not change player movement or introduce extra walkable floors.

// ── Camera raycast ───────────────────────────────────────────────────────────
// Fraction [0..1] along the segment (from → to) at which the first solid box
// is struck; 1 means the path is clear. The chase camera uses this to pull in
// short of walls instead of clipping through them. Floors count too (as thin
// boxes), so the camera cannot sink through a storey slab.
function raySlab(ax, ay, az, dx, dy, dz, x0, x1, y0, y1, z0, z1) {
  let t0 = 0, t1 = 1;
  const axes = [[ax, dx, x0, x1], [ay, dy, y0, y1], [az, dz, z0, z1]];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return 1;
    } else {
      let ta = (lo - o) / d, tb = (hi - o) / d;
      if (ta > tb) { const t = ta; ta = tb; tb = t; }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return 1;
    }
  }
  return t0 > 0 ? t0 : 1;   // starting inside a box → treat as clear
}

export function cameraBlock(ax, ay, az, bx, by, bz, padding = 0) {
  nearStructures(ax, az, _near);
  if (_near.length === 0) return 1;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let t = 1;
  for (const s of _near) {
    for (const w of s.walls) {
      t = Math.min(t, raySlab(ax, ay, az, dx, dy, dz, w.x0 - padding, w.x1 + padding, w.y0 - padding, w.y1 + padding, w.z0 - padding, w.z1 + padding));
    }
    for (const w of s.cameraSolids) {
      t = Math.min(t, raySlab(ax, ay, az, dx, dy, dz, w.x0 - padding, w.x1 + padding, w.y0 - padding, w.y1 + padding, w.z0 - padding, w.z1 + padding));
    }
    for (const f of s.floors) {
      t = Math.min(t, raySlab(ax, ay, az, dx, dy, dz, f.x0 - padding, f.x1 + padding, f.top - 0.45 - padding, f.top + padding, f.z0 - padding, f.z1 + padding));
    }
  }
  return t;
}

export function terrainSuppressed(x, z, feetY) {
  nearStructures(x, z, _near);
  for (const s of _near) {
    for (const b of s.basements) {
      if (feetY < b.top && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
  }
  return false;
}

function nearStructures(x, z, out) {
  out.length = 0;
  for (const s of structures) {
    const dx = x - s.x, dz = z - s.z;
    if (dx * dx + dz * dz < s.r * s.r) out.push(s);
  }
  return out;
}
const _near = [];

// Does a solid wall overlap the player capsule at (x, z) with feet at feetY?
// Body occupies feetY+0.15 … feetY+1.6 so floors underfoot never collide.
function hitsWall(s, x, z, feetY) {
  const lo = feetY + 0.15, hi = feetY + 1.6;
  for (const w of s.walls) {
    if (w.y1 < lo || w.y0 > hi) continue;
    if (x > w.x0 - BODY_R && x < w.x1 + BODY_R &&
        z > w.z0 - BODY_R && z < w.z1 + BODY_R) return true;
  }
  return false;
}

// Resolve a movement attempt (px,pz)→(nx,nz). Blocked axes are dropped
// individually, so pressing diagonally into a wall slides along it.
export function resolveMove(px, pz, nx, nz, feetY) {
  nearStructures(nx, nz, _near);
  if (_near.length === 0) return { x: nx, z: nz };
  let x = px, z = pz;
  let ok = true;
  for (const s of _near) if (hitsWall(s, nx, pz, feetY)) { ok = false; break; }
  if (ok) x = nx;
  ok = true;
  for (const s of _near) if (hitsWall(s, x, nz, feetY)) { ok = false; break; }
  if (ok) z = nz;
  return { x, z };
}

// Highest structure floor under (x, z) that the player can stand on given
// their current feet height — floors far above the head are ignored, so
// storeys stack. Returns -Infinity when no structure floor applies.
export function structureFloorY(x, z, feetY) {
  nearStructures(x, z, _near);
  let best = -Infinity;
  const reach = feetY + STEP;
  for (const s of _near) {
    for (const f of s.floors) {
      if (f.top <= reach && f.top > best &&
          x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) best = f.top;
    }
    for (const rp of s.ramps) {
      if (x < rp.x0 || x > rp.x1 || z < rp.z0 || z > rp.z1) continue;
      const t = rp.axis === 'x'
        ? (x - rp.x0) / (rp.x1 - rp.x0)
        : (z - rp.z0) / (rp.z1 - rp.z0);
      const h = rp.h0 + (rp.h1 - rp.h0) * t;
      if (h <= reach + 0.25 && h > best) best = h;
    }
  }
  return best;
}
