// Procedural terrain height field — value-noise fBm with a flat gameplay core.
// Everything that needs ground height (world mesh, trees, player collision,
// biome structures, portals) samples terrainHeight() so they always agree.
import { BIOMES, CHART_LIMIT } from './world.config.js';

// ── Deterministic hash noise ──────────────────────────────────────────────────
function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz),     b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;   // [0,1]
}

export function fbm(x, z, oct = 4) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    v += noise2(x * f, z * f) * amp;
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return v / norm;   // [0,1]
}

export function smoothstep(a, b, t) {
  t = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ── Biome masks (0..1) — also used for ground vertex tinting ─────────────────
export function icyMask(x, z) {
  const d = Math.hypot(x - BIOMES.icy.x, z - BIOMES.icy.z);
  return 1 - smoothstep(BIOMES.icy.r * 0.35, BIOMES.icy.r, d);
}

export function ruinsMask(x, z) {
  const d = Math.hypot(x - BIOMES.ruins.x, z - BIOMES.ruins.z);
  return 1 - smoothstep(BIOMES.ruins.r * 0.55, BIOMES.ruins.r, d);
}

// ── Walkable terrain height at (x, z) ─────────────────────────────────────────
// Flat inside the gameplay core (building, clearing, pond, cave, volleyball)
// and across the beach/ocean band; rolling hills beyond; ridged peaks in the
// Icy Peaks biome; the Ancient Ruins plateau is levelled for its structures.
function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  if (Math.hypot(x+160,z-20)<24 || Math.hypot(x-160,z+20)<23) return 0;
  const coreMask  = smoothstep(175, 300, r);          // 0 in gameplay core
  const beachMask = 1 - smoothstep(830, 960, z - x);  // 0 approaching beach/water
  const m = coreMask * beachMask;
  if (m <= 0) return 0;

  // Rolling hills
  let h = Math.pow(fbm(x * 0.006, z * 0.006, 4), 1.5) * 22 * m;

  // Fold distant land up into ridges where the trail network ends.
  const rim = smoothstep(CHART_LIMIT-106, CHART_LIMIT+20, Math.max(Math.abs(x),Math.abs(z)));
  if (rim>0) h += rim*rim*beachMask*(58 + 76*fbm(x*.024,z*.024,3));

  // Icy Peaks — dramatic ridged mountains
  const icy = icyMask(x, z);
  if (icy > 0) {
    const ridge = 1 - Math.abs(2 * fbm(x * 0.012 + 40, z * 0.012 - 17, 4) - 1);
    const crest = smoothstep(.28, .95, icy);
    h += (ridge * ridge * 25 * icy + crest * (13 + 18 * ridge)) * beachMask;
    // A sheltered saddle beneath the lowest sky island and its updraft.
    const saddle = smoothstep(19, 54, Math.hypot(x-330,z+600));
    h = Math.min(h, 36 + saddle*40);
    // Level rock shelf at the return arch so neither foot hangs in the air.
    const shelf = smoothstep(6, 25, Math.hypot(x-343,z+646));
    h = h*shelf + 49*(1-shelf);
  }

  // Ancient Ruins — flatten the plateau so columns sit level
  h *= 1 - ruinsMask(x, z) * 0.9;

  // Northkeep Castle — a raised square plateau (motte) with a carved moat
  // ring. Square (Chebyshev) bands so the ditch parallels the curtain walls.
  {
    const cheb = Math.max(Math.abs(x + 120), Math.abs(z + 520));
    if (cheb < 62) {
      const MOAT_IN = 37.5, MOAT_OUT = 46, YARD = 6;
      let target = YARD;
      if (cheb > MOAT_IN && cheb < MOAT_OUT) {
        const t = (cheb - MOAT_IN) / (MOAT_OUT - MOAT_IN);
        target = YARD - Math.sin(Math.min(1, t * 1.15) * Math.PI) * 2.8;   // ditch floor ≈ 3.2
      }
      const m = 1 - smoothstep(46, 62, cheb);
      h = h * (1 - m) + target * m;

      // Undercroft entrance — an open trench carved into the west yard, wide
      // enough for the coarse ground mesh to actually render it. Its floor
      // descends 6 → 3 and hands off to the stone staircase underground.
      const lx = x + 120, lz = z + 520;
      if (lx > -31 && lx < -19 && lz >= 10 && lz < 21) {
        const along = Math.min(1, Math.max(0, (lz - 10) / 10));   // 1 at the yard end
        const lat   = 1 - smoothstep(2.0, 5.5, Math.abs(lx + 25));
        h -= 3.0 * (1 - along) * lat;
      }
    }
  }

  // The Hamlet — flattened homestead meadow in the west forest
  {
    const d = Math.hypot(x + 400, z + 150);
    if (d < 70) {
      const m = 1 - smoothstep(48, 70, d);
      h = h * (1 - m) + 4 * m;
    }
  }

  return h;
}

// A 128 m square covers the complete moat. Only that square needs a
// one-metre grid. Tighter cells elsewhere are reserved for the peaks.
export function terrainStep(x,z) {
  if (x >= -192 && x < -64 && z >= -576 && z < -448) return 1;
  const cx = Math.floor(x / 128) * 128 + 64, cz = Math.floor(z / 128) * 128 + 64;
  return Math.hypot(cx - BIOMES.icy.x, cz - BIOMES.icy.z) < 275 ? 2 : 4;
}

// On a resolution boundary the fine vertices must follow the coarse edge.
export function vertexHeight(x,z) {
  if (x % 64 === 0 && z % 4 !== 0) {
    const step = Math.max(terrainStep(x - 1,z), terrainStep(x,z));
    const start = Math.floor(z / step) * step;
    if (z !== start) return rawHeight(x,start) * (1 - (z-start)/step) + rawHeight(x,start+step) * ((z-start)/step);
  }
  if (z % 64 === 0 && x % 4 !== 0) {
    const step = Math.max(terrainStep(x,z - 1), terrainStep(x,z));
    const start = Math.floor(x / step) * step;
    if (x !== start) return rawHeight(start,z) * (1 - (x-start)/step) + rawHeight(start+step,z) * ((x-start)/step);
  }
  return rawHeight(x,z);
}

// Interpolate on the same diagonal as PlaneGeometry. Sampling the analytic
// noise directly at each footstep could put a walker inside a steep face.
export function terrainHeight(x,z) {
  if (x*x + z*z < 169*169) return 0;
  const step = terrainStep(x,z);
  const a = Math.floor(x / step) * step, b = Math.floor(z / step) * step;
  const u = (x-a)/step, v = (z-b)/step;
  if (u === 0 && v === 0) return vertexHeight(x,z);
  const right = vertexHeight(a+step,b), bottom = vertexHeight(a,b+step);
  if (u+v <= 1) return vertexHeight(a,b)*(1-u-v) + right*u + bottom*v;
  return vertexHeight(a+step,b+step)*(u+v-1) + right*(1-v) + bottom*(1-u);
}
