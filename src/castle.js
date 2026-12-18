import { bakeFixtures, bakeStonework, contactShadows, detailing, poolWater } from './stonework.js';
import { furnishKeep } from './keep-detail.js';
import { SLUICE_KEY } from './castle-passages.js';
import { bakeScenery } from './scenery.js';
import * as THREE from 'three';
import { addStructure, addFurnishing } from './collision.js';
import { toast, ceremony } from './hud.js';
import { save, load } from './persistence.js';
import { grantHat, wearHat } from './hats.js';
import { bus } from './bus.js';

// ── Northkeep Castle ─────────────────────────────────────────────────────────
// A full curtain-wall castle on a moated motte. This revision is built for
// third-person play: every keep storey has 7–8 m of clear height, the keep
// footprint is 36×26, doorways are wide and tall, the wall-walk is ~6 m
// broad, all four corner towers are enterable (walk-through rooms at rampart
// level, interior stairs to their roofs), and an exterior spiral staircase
// climbs the north-east tower to a cantilevered glide-launch pad at 36 m.
//
// Every solid piece is authored through helpers that emit BOTH the visual
// mesh and its collision box, so physics always matches what you see.
//
// Local coords: +z = south (toward spawn). Yard level y = 6.

export const CASTLE = { x: -120, z: -520, yard: 6 };
const CX = CASTLE.x, CZ = CASTLE.z;

const WALK = 13.2;                       // wall-walk height
const F_HALL = 10, F_THRONE = 18, F_BED = 26, F_ROOF = 33.5;
const W_IN = 30.5, W_OUT = 36.25;        // curtain wall faces (walk ~5.75 wide)
const T0 = 30, T1 = 40;                  // tower footprint band
const T_ROOF = 23.4;                     // tower roof deck
const PAD_Y = 36.2;                      // spiral launch pad

export const LETTERS = [
  { id: 'l1', x: CX + .15, z: CZ - 6,  title: 'The Feast Unfinished',
    text: 'Set for forty, touched by none. The King rose mid-toast, they say, when the light in the east wood woke. "The Wardens kept their word," he said, and set down his cup. — steward’s note' },
  { id: 'l2', x: CX + 8,  z: CZ + 7,  title: 'The Order of Flames',
    text: 'When the court would open the deep vault, the flames were woken in the old order: WIND first, that carries; then EMBER, that warms; then TIDE, that keeps; and STONE last, that remembers. Mind the order — the braziers forget nothing.' },
  { id: 'l3', x: CX - 8,  z: CZ - 12, title: "The Queen's Last Letter",
    text: 'We do not flee, we follow. The beacon under the hollow hill has woken and the Wardens walk again. Keep the fires lit for whoever finds this place — let them know we left rich, and glad, and together.' },
  { id: 'l4', x: CX - 10, z: CZ - 8,  title: "The Steward's Ledger",
    text: 'Cellar: forty barrels laid down, dungeon empty these nine years (the last prisoner was a goose, and it was pardoned). The vault is sealed behind the throne. If you can read the flames, what is in it is yours.' },
];

// Brazier order for the vault: wind → ember → tide → stone
const BRAZIERS = [
  { id: 0, label: 'Wind',  color: 0xBFE8FF, dx: -12.5, dz: 0 },
  { id: 1, label: 'Ember', color: 0xFF8A3D, dx: 14,    dz: -12 },
  { id: 2, label: 'Tide',  color: 0x3D7BE8, dx: 14,    dz: 0 },
  { id: 3, label: 'Stone', color: 0xB0A898, dx: -12.5, dz: -12 },
];

export function createCastle(scene, { interact, audio, shells, progress, teleport }) {
  const keep = new THREE.Group(), undercroft = new THREE.Group();
  let group = keep;
  scene.add(keep,undercroft);

  const M = {
    stone:  new THREE.MeshLambertMaterial({ color: 0xB8B4A8, flatShading: true }),
    dark:   new THREE.MeshLambertMaterial({ color: 0x8A8578, flatShading: true }),
    floor:  new THREE.MeshLambertMaterial({ color: 0xA09884, flatShading: true }),
    wood:   new THREE.MeshLambertMaterial({ color: 0x6B4A22, flatShading: true }),
    plank:  new THREE.MeshLambertMaterial({ color: 0x8A6A40, flatShading: true }),
    red:    new THREE.MeshLambertMaterial({ color: 0x9A1F2E }),
    gold:   new THREE.MeshStandardMaterial({ color: 0xC8A020, emissive: 0x6A4A08, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.5 }),
    roof:   new THREE.MeshLambertMaterial({ color: 0x3A5A8A, flatShading: true }),
    iron:   new THREE.MeshLambertMaterial({ color: 0x3A3A40 }),
    glass:  new THREE.MeshLambertMaterial({ color: 0x30405A, emissive: 0xFFC860, emissiveIntensity: 0.25 }),
    flame:  new THREE.MeshLambertMaterial({ color: 0xFFD060, emissive: 0xFF9020, emissiveIntensity: 1.2 }),
    water:  new THREE.MeshPhongMaterial({ color: 0x27536B, specular: 0x88BBDD, shininess: 140, transparent: true, opacity: 0.9 }),
  };

  // ── Authoring helpers: one call = mesh + collision ─────────────────────────
  const walls = [], floors = [], ramps = [], cameraSolids = [];

  function mesh(x0, x1, z0, z1, y0, y1, mat, shadow = false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set(CX + (x0 + x1) / 2, (y0 + y1) / 2, CZ + (z0 + z1) / 2);
    if (shadow) m.castShadow = true;
    m.receiveShadow = true;
    // Static — bake the matrix once (the castle alone is ~600 boxes). The one
    // animated part, the drawbridge, is a separate raw group, not built here.
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
    return m;
  }
  function barrier(x0,x1,z0,z1,y0,y1) {
    const box = {x0:CX+x0, x1:CX+x1, z0:CZ+z0, z1:CZ+z1, y0, y1};
    walls.push(box);
    return box;
  }
  function solid(x0, x1, z0, z1, y0, y1, mat = M.stone, shadow = false) {
    barrier(x0,x1,z0,z1,y0,y1);
    return mesh(x0, x1, z0, z1, y0, y1, mat, shadow);
  }
  // A solid furnishing needs a walkable top too, or a jumping player can
  // fall inside its collision box and get stuck.
  function furnishing(x0,x1,z0,z1,y0,top) {
    addFurnishing(walls,floors,CX+x0,CX+x1,CZ+z0,CZ+z1,y0,top);
  }
  function cameraCeiling(x0, x1, z0, z1, y0, y1, mat, shadow = true) {
    cameraSolids.push({ x0: CX + x0, x1: CX + x1, z0: CZ + z0, z1: CZ + z1, y0, y1 });
    return mesh(x0, x1, z0, z1, y0, y1, mat, shadow);
  }
  function deck(x0, x1, z0, z1, top, mat = M.floor, thick = 0.35) {
    floors.push({ x0: CX + x0, x1: CX + x1, z0: CZ + z0, z1: CZ + z1, top });
    return mesh(x0, x1, z0, z1, top - thick, top, mat);
  }
  function stair(x0, x1, z0, z1, axis, h0, h1, mat = M.dark) {
    ramps.push({ x0: CX + x0, x1: CX + x1, z0: CZ + z0, z1: CZ + z1, axis, h0, h1 });
    const N = Math.max(10, Math.ceil(Math.abs(h1-h0)/.28));
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const h = h0 + (h1 - h0) * (t0+t1)/2;
      const lo = h - Math.abs(h1-h0)/N - .15;
      if (axis === 'x') mesh(x0 + (x1 - x0) * t0, x0 + (x1 - x0) * t1, z0, z1, lo, h, mat);
      else              mesh(x0, x1, z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1, lo, h, mat);
    }
  }
  // Decorative window inset (visual only — glass glows warm at night)
  function windowPane(x0, x1, z0, z1, y0, y1) {
    mesh(x0, x1, z0, z1, y0, y1, M.glass);
  }

  // ═══ Moat water sheet — a square RING, not a solid square. A plain plane
  //     here was a full 97×97 sheet with no hole: it was invisible under the
  //     dry courtyard (which sits above the waterline) but flooded straight
  //     across the dungeon trench, whose carved floor dips below it — hence
  //     "water filling the stairs." The hole matches the courtyard's own
  //     square (Chebyshev) footprint from terrain.js, with margin so the
  //     water still meets the ditch walls with no dry gap, and still washes
  //     up to the drawbridge exactly as before (that crossing is well outside
  //     the hole radius).
  {
    const outerHalf = 48.5, innerHalf = 36;
    const shape = new THREE.Shape();
    shape.moveTo(-outerHalf, -outerHalf);
    shape.lineTo(outerHalf, -outerHalf);
    shape.lineTo(outerHalf, outerHalf);
    shape.lineTo(-outerHalf, outerHalf);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-innerHalf, -innerHalf);
    hole.lineTo(-innerHalf, innerHalf);
    hole.lineTo(innerHalf, innerHalf);
    hole.lineTo(innerHalf, -innerHalf);
    hole.closePath();
    shape.holes.push(hole);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), M.water);
    w.rotation.x = -Math.PI / 2;
    w.position.set(CX, 5.15, CZ);
    group.add(w);
  }

  // ═══ Curtain walls — solid to WALK, broad walk decks, crenellated parapets
  solid(-W_OUT, W_OUT, -W_OUT, -W_IN, 4, WALK, M.stone, true);            // north
  solid(-W_OUT, -2.6, W_IN, W_OUT, 4, WALK, M.stone, true);               // south L
  solid(2.6, W_OUT, W_IN, W_OUT, 4, WALK, M.stone, true);                 // south R
  solid(-2.6, 2.6, W_IN, W_OUT, 9.5, WALK, M.stone);                      // gate lintel
  solid(-W_OUT, -W_IN, -W_OUT, W_OUT, 4, WALK, M.stone, true);            // west
  solid(W_IN, W_OUT, -W_OUT, W_OUT, 4, WALK, M.stone, true);              // east
  deck(-W_OUT, W_OUT, -W_OUT, -W_IN, WALK);
  deck(-W_OUT, W_OUT, W_IN, W_OUT, WALK);
  deck(-W_OUT, -W_IN, -W_IN, W_IN, WALK);
  deck(W_IN, W_OUT, -W_IN, W_IN, WALK);

  function parapet(x0, x1, z0, z1, along) {
    solid(x0, x1, z0, z1, WALK, WALK + 0.75, M.dark);
    const len = along === 'x' ? x1 - x0 : z1 - z0;
    for (let d = 1; d < len - 1.2; d += 2.4) {
      if (along === 'x') mesh(x0 + d, x0 + d + 1.2, z0, z1, WALK + 0.75, WALK + 1.5, M.dark);
      else               mesh(x0, x1, z0 + d, z0 + d + 1.2, WALK + 0.75, WALK + 1.5, M.dark);
    }
  }
  parapet(-W_OUT, W_OUT, -W_OUT, -W_OUT + 0.5, 'x');
  parapet(-W_OUT, W_OUT, W_OUT - 0.5, W_OUT, 'x');
  parapet(-W_OUT, -W_OUT + 0.5, -W_OUT, W_OUT, 'z');
  parapet(W_OUT - 0.5, W_OUT, -W_OUT, W_OUT, 'z');

  // Distinct red standards mark the bridge, even through the forest.
  const ochre = new THREE.MeshLambertMaterial({color:0xf2bf57});
  for (const sign of [-1,1]) {
    for (const d of [10,18,26]) {
      const x = sign*d;
      mesh(x-.68,x+.68,36.1,37.45,4,10.2,M.dark,true);
      mesh(x-.51,x+.51,36.1,37,10.2,13.12,M.stone,true);
      mesh(x-.73,x+.73,36.1,37.55,9.9,10.4,M.floor);
    }
    for (const d of [14,22]) {
      const x = sign*d;
      mesh(x-1.5,x+1.5,36.32,36.54,12.4,12.66,M.wood);
      mesh(x-1.15,x+1.15,36.34,36.47,7.3,12.46,M.red);
      mesh(x-1.15,x+1.15,36.46,36.51,7.59,7.85,ochre);
      const badge=mesh(x-.5,x+.5,36.47,36.56,9.8,10.8,ochre);
      badge.rotation.z=Math.PI/4;
      badge.updateMatrix();
    }
  }

  // Grand yard stair to the wall-walk + landing bridging to the deck
  stair(-22, -5, 27, 29.6, 'x', WALK, CASTLE.yard);
  deck(-22, -5, 29.4, W_IN + 0.1, WALK, M.dark);
  solid(-22, -5, 26.6, 27, 6, WALK, M.dark);            // stair side rail

  // ═══ Corner towers — enterable: guard room (yard), walk-through room (WALK),
  //     interior stair to the roof, parapeted roof deck
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    // mirrored rect: local tower coords u,v ∈ [30,40] → world via sx/sz
    const R = (u0, u1, v0, v1) => [
      Math.min(sx * u0, sx * u1), Math.max(sx * u0, sx * u1),
      Math.min(sz * v0, sz * v1), Math.max(sz * v0, sz * v1),
    ];
    const S = (u0, u1, v0, v1, y0, y1, mat = M.dark, sh = false) => {
      const [a, b, c, d] = R(u0, u1, v0, v1);
      return solid(a, b, c, d, y0, y1, mat, sh);
    };
    const D = (u0, u1, v0, v1, top, mat = M.dark) => {
      const [a, b, c, d] = R(u0, u1, v0, v1);
      return deck(a, b, c, d, top, mat);
    };

    // inner-u face (u 30..31): walk door v 31..35, yard door v 36.5..39
    S(30, 31, 30, 31, 4, T_ROOF, M.dark, true);
    S(30, 31, 31, 35, 4, WALK, M.dark, true);
    S(30, 31, 31, 35, 16.4, T_ROOF, M.dark);
    S(30, 31, 35, 36.5, 4, T_ROOF, M.dark, true);
    S(30, 31, 36.5, 39, 8.8, T_ROOF, M.dark);
    S(30, 31, 39, 40, 4, T_ROOF, M.dark, true);
    // inner-v face (v 30..31): walk door u 31..35
    S(31, 35, 30, 31, 4, WALK, M.dark, true);
    S(31, 35, 30, 31, 16.4, T_ROOF, M.dark);
    S(35, 40, 30, 31, 4, T_ROOF, M.dark, true);
    // outer faces solid
    S(39, 40, 31, 40, 4, T_ROOF, M.dark, true);
    S(31, 39, 39, 40, 4, T_ROOF, M.dark, true);
    // window insets (visual) on outer faces at room + walk levels
    for (const wy of [8.5, 17.5]) {
      const [a, b, c, d] = R(39.9, 40.25, 33.5, 36.5);
      mesh(a, b, c, d, wy, wy + 2, M.glass);
      const [e, f, g, h2] = R(33.5, 36.5, 39.9, 40.25);
      mesh(e, f, g, h2, wy, wy + 2, M.glass);
    }

    // mid deck (walk-through room floor / guard-room ceiling)
    D(30, 40, 30, 40, WALK);
    // interior stair to the roof along the outer-v band + roof deck with hole
    {
      const [a, b, c, d] = R(31, 39, 37, 39);
      ramps.push({
        x0: CX + a, x1: CX + b, z0: CZ + c, z1: CZ + d, axis: 'x',
        h0: sx > 0 ? WALK : T_ROOF, h1: sx > 0 ? T_ROOF : WALK,
      });
      const N = 10;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        const hh0 = (sx > 0 ? WALK : T_ROOF) + ((sx > 0 ? T_ROOF : WALK) - (sx > 0 ? WALK : T_ROOF)) * t1;
        mesh(a + (b - a) * t0, a + (b - a) * t1, c, d, hh0 - 0.35, hh0, M.dark);
      }
    }
    D(30, 40, 30, 37, T_ROOF);
    D(30, 31, 37, 40, T_ROOF);
    D(39, 40, 37, 40, T_ROOF);
    // roof parapet — the NE (spiral) tower leaves a gap in its outer-u rim
    // where the spiral stair begins, or the stair would be unreachable
    const spiralTower = sx === 1 && sz === -1;
    S(30, 40, 39.5, 40, T_ROOF, T_ROOF + 1.4, M.dark);
    S(30, 40, 30, 30.5, T_ROOF, T_ROOF + 1.4, M.dark);
    S(30, 30.5, 30.5, 39.5, T_ROOF, T_ROOF + 1.4, M.dark);
    if (spiralTower) S(39.5, 40, 33, 39.5, T_ROOF, T_ROOF + 1.4, M.dark);
    else             S(39.5, 40, 30.5, 39.5, T_ROOF, T_ROOF + 1.4, M.dark);
    // Contrasting string courses, mullions and a crenellated silhouette.
    for (const y of [6.4,12.7,21.25,22.76]) {
      mesh(...R(29.8,40.36,39.9,40.36),y,y+.48,M.stone,true);
      mesh(...R(39.9,40.36,29.8,39.9),y,y+.48,M.stone,true);
    }
    for (const y of [8.5,17.5]) {
      mesh(...R(34.87,35.13,40.2,40.34),y,y+2,M.iron);
      mesh(...R(40.2,40.34,34.87,35.13),y,y+2,M.iron);
      mesh(...R(33.25,36.75,40,40.48),y-.28,y,M.stone);
      mesh(...R(40,40.48,33.25,36.75),y-.28,y,M.stone);
    }
    for (let i=0; i<5; i++) {
      const a = 30.05 + i*2.18;
      mesh(...R(a,a+1.18,39.4,40.08),24.8,26,M.stone,true);
      mesh(...R(a,a+1.18,29.92,30.6),24.8,26,M.stone,true);
      if (i===0 || i===4) continue;
      mesh(...R(29.92,30.6,a,a+1.18),24.8,26,M.stone,true);
      if (!spiralTower || a>33) mesh(...R(39.4,40.08,a,a+1.18),24.8,26,M.stone,true);
    }
    // guard-room dressing
    {
      const [a, b, c, d] = R(36, 39, 32, 33.2);
      mesh(a + 0.2, b - 0.2, c, d, 6, 8.4, M.wood);
      const [e, f, g, h2] = R(31.5, 33, 36.5, 38);
      mesh(e, f, g, h2, 6, 7.1, M.plank);
    }
  }

  // ═══ Spiral staircase — wraps the NE tower (x 30..40, z −40..−30) from its
  //     roof up to a cantilevered glide-launch pad. Four ramps, one per face.
  {
    const RAIL = (x0, x1, z0, z1, y0, y1) => solid(x0, x1, z0, z1, y0, y1, M.dark);
    stair(40, 41.8, -40, -30, 'z', 26.6, T_ROOF, M.stone);     // east face, climbing north
    RAIL(41.8, 42.1, -40, -30, T_ROOF, 27.6);
    stair(30, 41.8, -41.8, -40, 'x', 29.8, 26.6, M.stone);     // north face, climbing west
    RAIL(30, 42.1, -42.1, -41.8, 26.6, 30.8);
    stair(28.2, 30, -41.8, -30, 'z', 29.8, 33.0, M.stone);     // west face, climbing south
    RAIL(27.9, 28.2, -41.8, -30, 29.8, 34);
    stair(28.2, 40, -30, -28.2, 'x', 33.0, PAD_Y, M.stone);    // south face, climbing east
    RAIL(28.2, 40, -28.2, -27.9, 33, 37.2);
    // launch pad — open on its outer (east) edge: jump, spread your wings
    deck(40, 46, -33, -27, PAD_Y, M.dark);
    RAIL(40, 46, -33.3, -33, PAD_Y, PAD_Y + 1);
    RAIL(40, 46, -27, -26.7, PAD_Y, PAD_Y + 1);
    // support pillar down to the moat rock
    mesh(42.6, 43.6, -30.5, -29.5, 3, PAD_Y - 0.3, M.stone, true);
    // wind-tattered banner marks the jump
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.2),
      new THREE.MeshLambertMaterial({ color: 0x2A4A9A, side: THREE.DoubleSide }));
    ban.position.set(CX + 45.7, PAD_Y + 1.6, CZ - 33.1);
    group.add(ban);
    interact.register({
      x: CX + 44, z: CZ - 30, r: 3.5,
      label: '🪂 The wind howls past the edge…',
      when: () => _lastPlayerY > PAD_Y - 2,
      cb: () => toast('Hold SPACE as you leap — the island is yours from up here.', 3500),
    });
  }

  // ═══ Gatehouse — flanking turrets, portcullis, drawbridge over the moat
  solid(-8, -2.6, 32, 39, 4, WALK, M.stone, true);
  solid(2.6, 8, 32, 39, 4, WALK, M.stone, true);
  deck(-8, 8, 32, 39, WALK, M.dark);
  solid(-8, 8, 38.4, 39, WALK, WALK + 1.4, M.dark);
  for (const gx of [-5.3, 5.3]) {
    // Bracket the turrets above the running line, clear of the wall walk.
    mesh(gx-2.23,gx+2.23,38.46,38.99,WALK+1.4,17,M.stone);
    mesh(gx-2.4,gx+2.4,38.39,39.2,WALK+1.4,WALK+1.72,M.dark);
    mesh(gx-.42,gx+.42,38.98,39.05,15.34,16.6,M.glass);
    mesh(gx-.32,gx+.32,32.12,32.6,WALK,17,M.dark);
    mesh(gx-2.3,gx+2.3,32.1,39,16.8,18.55,M.dark,true);
    mesh(gx-2.55,gx+2.55,31.95,39.1,18.4,18.9,M.stone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.13, 6.6, 4), M.roof);
    cap.scale.z=1.33;
    cap.castShadow=true;
    cap.position.set(CX + gx, 22.2, CZ + 35.5);
    cap.rotation.y = Math.PI / 4;
    group.add(cap);
  }
  for (let bx = -2.2; bx <= 2.2; bx += 0.55) {
    mesh(bx - 0.06, bx + 0.06, 36.4, 36.55, 8.4, 10.2, M.iron);
  }

  const bridge = new THREE.Group();
  const bDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 9.6), M.plank);
  bDeck.position.set(0, -0.15, 4.8);
  bDeck.castShadow = true;
  bridge.add(bDeck);
  for (const rx of [-2.05, 2.05]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.7, 9.6), M.wood);
    rail.position.set(rx, 0.35, 4.8);
    bridge.add(rail);
  }
  bridge.position.set(CX, 6.05, CZ + 39);
  group.add(bridge);
  const bridgeFloor = { x0: CX - 2.2, x1: CX + 2.2, z0: CZ + 39, z1: CZ + 48.6, top: 6.05 };
  const gateBlock   = { x0: CX - 2.6, x1: CX + 2.6, z0: CZ + 38.6, z1: CZ + 39.4, y0: 4, y1: 12.5 };
  floors.push(bridgeFloor);
  let bridgeDown = true, bridgeAnim = 1;

  function setBridge(down) {
    if (down === bridgeDown) return;
    bridgeDown = down;
    audio.sfx.grind();
    if (down) { floors.push(bridgeFloor); const i = walls.indexOf(gateBlock); if (i >= 0) walls.splice(i, 1); }
    else      { const i = floors.indexOf(bridgeFloor); if (i >= 0) floors.splice(i, 1); walls.push(gateBlock); }
    toast(down ? '🏰 The drawbridge rumbles down.' : '🏰 The drawbridge groans shut.', 2500);
  }
  for (const [lx, lz] of [[4.2, 36.5], [3.4, 51]]) {
    mesh(lx - 0.15, lx + 0.15, lz - 0.15, lz + 0.15, 6, 7.2, M.iron);
    interact.register({
      x: CX + lx, z: CZ + lz, r: 3.2,
      when: () => onFloor(CASTLE.yard),
      label: () => bridgeDown ? '🏰 Raise the drawbridge' : '🏰 Lower the drawbridge',
      cb: () => setBridge(!bridgeDown),
    });
  }

  // ═══ The Keep — 36×26 (x −18..18, z −15..11), grand storeys, tall doors
  const K = { x0: -18, x1: 18, z0: -15, z1: 11 };
  // north wall with the vault gap behind the throne
  solid(K.x0, -2.5, K.z0, K.z0 + 1, 4, F_ROOF, M.stone, true);
  solid(2.5, K.x1, K.z0, K.z0 + 1, 4, F_ROOF, M.stone, true);
  solid(-2.5, 2.5, K.z0, K.z0 + 1, 4, F_THRONE, M.stone);
  solid(-2.5, 2.5, K.z0, K.z0 + 1, 22, F_ROOF, M.stone);
  // south wall: grand door (y 10..14) + balcony door (y 26..29.5)
  solid(K.x0, -3, K.z1 - 1, K.z1, 4, F_ROOF, M.stone, true);
  solid(3, K.x1, K.z1 - 1, K.z1, 4, F_ROOF, M.stone, true);
  // riser under the grand door stops 0.4 below the sill: climbers on the
  // steps arrive with feet a touch below floor height, and the collision
  // capsule's radius would otherwise clip this wall and jam the doorway
  solid(-3, 3, K.z1 - 1, K.z1, 4, F_HALL - 0.4, M.stone);
  solid(-3, 3, K.z1 - 1, K.z1, 14, F_BED, M.stone);
  solid(-3, 3, K.z1 - 1, K.z1, 29.5, F_ROOF, M.stone);
  // west wall with the cellar door (z −9..−6, y 6..8.8)
  solid(K.x0, K.x0 + 1, K.z0, -9, 4, F_ROOF, M.stone, true);
  solid(K.x0, K.x0 + 1, -6, K.z1, 4, F_ROOF, M.stone, true);
  solid(K.x0, K.x0 + 1, -9, -6, 8.8, F_ROOF, M.stone);
  // east wall — notched to 0.4 below the roof where the exterior stair's
  // arrival bridge crosses it, so the capsule clears with real margin
  solid(K.x1 - 1, K.x1, K.z0, -6, 4, F_ROOF, M.stone, true);
  solid(K.x1 - 1, K.x1, -3, K.z1, 4, F_ROOF, M.stone, true);
  solid(K.x1 - 1, K.x1, -6, -3, 4, F_ROOF - 0.4, M.stone);
  // window insets on the outer faces at each storey (visual, warm at night)
  for (const wy of [F_HALL + 2.5, F_THRONE + 2.5, F_BED + 2.5]) {
    for (const wx of [-12, -5, 5, 12]) windowPane(wx - 1.2, wx + 1.2, K.z1 - 0.15, K.z1 + 0.15, wy, wy + 3.4);
    for (const wz of [-10, -2, 5]) {
      windowPane(K.x0 - 0.15, K.x0 + 0.15, wz - 1.2, wz + 1.2, wy, wy + 3.4);
      windowPane(K.x1 - 0.15, K.x1 + 0.15, wz - 1.2, wz + 1.2, wy, wy + 3.4);
    }
  }

  for (const y of [17.6,25,32.8])
    mesh(-18.19,18.19,11,11.52,y,y+.53,M.dark,true);
  for (const x of [-16,-8.5,8.5,16])
    mesh(x-.55,x+.55,11,11.48,6,33.2,M.floor,true);
  for (let x=-17.6; x<17; x+=2.87) {
    mesh(x,x+1.28,10.42,11.13,34.7,35.96,M.stone,true);
    mesh(x,x+1.28,-15.12,-14.42,34.7,35.96,M.stone,true);
  }

  // storey slabs (holes over the stairwells). The hall slab extends THROUGH
  // the south doorway band (to K.z1) — without a floor in the door band,
  // players fell at the threshold and wedged inside the riser wall.
  deck(K.x0 + 1, K.x1 - 1, K.z0 + 1, K.z1, F_HALL);                        // hall floor / cellar ceiling
  deck(K.x0 + 1, 14.2, K.z0 + 1, K.z1 - 1, F_THRONE);                      // throne floor
  deck(14.2, K.x1 - 1, K.z0 + 1, -6, F_THRONE);
  deck(14.2, K.x1 - 1, 6, K.z1 - 1, F_THRONE);
  deck(-14.2, K.x1 - 1, K.z0 + 1, K.z1 - 1, F_BED);                        // chamber floor
  deck(K.x0 + 1, -14.2, K.z0 + 1, -12, F_BED);
  deck(K.x0 + 1, -14.2, 0, K.z1 - 1, F_BED);
  deck(K.x0 + 1, 14.2, K.z0 + 1, K.z1 - 1, F_ROOF, M.dark);                // roof deck
  deck(14.2, K.x1 - 1, -5.5, K.z1 - 1, F_ROOF, M.dark);
  // roof parapet — the east rim leaves a gap where the exterior stair arrives
  solid(K.x0, K.x1, K.z0, K.z0 + 0.5, F_ROOF, F_ROOF + 1.2, M.dark);
  solid(K.x0, K.x1, K.z1 - 0.5, K.z1, F_ROOF, F_ROOF + 1.2, M.dark);
  solid(K.x0, K.x0 + 0.5, K.z0, K.z1, F_ROOF, F_ROOF + 1.2, M.dark);
  solid(K.x1 - 0.5, K.x1, K.z0, -6, F_ROOF, F_ROOF + 1.2, M.dark);
  solid(K.x1 - 0.5, K.x1, -3, K.z1, F_ROOF, F_ROOF + 1.2, M.dark);

  // stairs: front steps, hall→throne (E), throne→chambers (W, kept clear of
  // the library partition), chambers→roof (E, entry at the bedroom's north
  // end so no partition crosses the run)
  stair(-3, 3, 11, 17, 'z', F_HALL, CASTLE.yard);
  stair(14.5, 17, -6, 6, 'z', F_THRONE, F_HALL);
  stair(-17, -14.5, -12, 0, 'z', F_BED, F_THRONE);
  deck(14.5, 17, -14, -12.7, F_BED);                       // flat boarding pad —
  stair(14.5, 17, -12.7, -5.5, 'z', F_BED, F_ROOF);        // entered flush from the west
  solid(14.2, 14.5, -6, 6, F_HALL, F_BED, M.stone);        // stairwell guards
  solid(-14.5, -14.2, -12, 0, F_THRONE, F_ROOF, M.stone);
  solid(14.2, 14.5, -12.7, -5.5, F_BED, F_ROOF, M.stone);

  // Exterior switchback staircase — courtyard to the keep roof up the east
  // face: two lanes side by side (inner z-runs at different heights, outer
  // return lane), landings at each turn, balustrade on the outside, and an
  // arrival bridge over the east wall through a gap in the roof parapet.
  stair(18, 19.9, -6, 10, 'z', 15.5, CASTLE.yard);         // flight 1 (inner, up northward)
  deck(18, 21.8, -7, -6, 15.5, M.dark);                    // north landing
  stair(19.9, 21.8, -6, 10, 'z', 15.5, 25);                // flight 2 (outer, up southward)
  deck(18, 21.8, 10, 13, 25, M.dark);                      // south landing
  stair(18, 19.9, -6, 10, 'z', F_ROOF, 25);                // flight 3 (inner, up northward)
  deck(17, 19.9, -6, -3, F_ROOF, M.dark);                  // arrival bridge — wide overlap
                                                           // with the solid roof strip
  solid(21.8, 22.1, -7, 13, 6, F_ROOF + 1, M.dark);        // outer balustrade
  solid(18, 22.1, -7.3, -7, 6, F_ROOF + 1, M.dark);        // north end wall
  solid(18, 22.1, 13, 13.3, 16, F_ROOF + 1, M.dark);       // south end (open below: entry)
  mesh(20.6, 21.6, -6.5, -5.5, 3, 15.2, M.stone, true);    // support piers
  mesh(20.6, 21.6, 11.5, 12.5, 3, 24.7, M.stone, true);

  // interior partitions (4-wide, 3.6-tall doorways)
  solid(-9.3, -8.7, K.z0 + 1, -3, F_HALL, F_THRONE, M.stone);              // kitchen wall
  solid(-9.3, -8.7, 1, K.z1 - 1, F_HALL, F_THRONE, M.stone);
  solid(-9.3, -8.7, -3, 1, F_HALL + 3.6, F_THRONE, M.stone);
  solid(K.x0 + 1, -2, 3.7, 4.3, F_THRONE, F_BED, M.stone);                 // library wall
  solid(2, K.x1 - 1, 3.7, 4.3, F_THRONE, F_BED, M.stone);
  solid(-2, 2, 3.7, 4.3, F_THRONE + 3.6, F_BED, M.stone);
  solid(K.x0 + 1, -2, -3.3, -2.7, F_BED, F_ROOF, M.stone);                 // solar wall
  solid(2, K.x1 - 1, -3.3, -2.7, F_BED, F_ROOF, M.stone);
  solid(-2, 2, -3.3, -2.7, F_BED + 3.6, F_ROOF, M.stone);
  // cellar partition + dungeon bars
  solid(-1.2, -0.6, K.z0 + 1, -8.5, CASTLE.yard, F_HALL, M.stone);
  solid(-1.2, -0.6, -3.5, K.z1 - 1, CASTLE.yard, F_HALL, M.stone);
  // Split bars frame a real opening from the west cellar to the east racks.
  for (const bz of [-8.25,-7.7,-7.15,-4.85,-4.3,-3.75])
    solid(-1,-.8,bz-.07,bz+.07,6,8.8,M.iron);
  solid(-1.2,-.6,-8.5,-3.5,8.8,9.8,M.dark);

  // balcony off the solar (south face) — deck reaches back through the
  // doorway band so the threshold has a floor
  deck(-4, 4, 10.5, 14.5, F_BED, M.dark);
  solid(-4, 4, 14.1, 14.5, F_BED, F_BED + 1.1, M.dark);
  solid(-4, -3.6, 11, 14.5, F_BED, F_BED + 1.1, M.dark);
  solid(3.6, 4, 11, 14.5, F_BED, F_BED + 1.1, M.dark);

  furnishKeep(group, CASTLE);

  // ═══ Furnishings ═══════════════════════════════════════════════════════════
  // Great hall (x −9..17): banquet table, benches, carpet, hearth, chandeliers
  furnishing(-1,7,-9,5,F_HALL,F_HALL+1.05);
  furnishing(-14,-11,5,6.6,F_HALL,F_HALL+1);
  furnishing(7,9.5,6.4,7.6,F_THRONE,F_THRONE+1.1);
  furnishing(-11,-5,-13,-9,F_BED,F_BED+1.15);
  furnishing(12.95,15.05,19.95,22.05,CASTLE.yard,CASTLE.yard+1);
  for (const x of [7,11,15,-6,-12]) barrier(x-1.84,x+1.84,8.88,10,6,8.6);
  mesh(-1, 7, -9, 5, F_HALL + 0.85, F_HALL + 1.05, M.wood, true);
  for (const tz of [-8, -2, 4]) mesh(0, 6, tz - 0.2, tz + 0.2, F_HALL, F_HALL + 0.88, M.wood);
  for (const bx of [-2.4, 8.4]) mesh(bx - 0.5, bx + 0.5, -9, 5, F_HALL + 0.4, F_HALL + 0.58, M.plank);
  mesh(-1.8, 1.8, 5.5, 9.9, F_HALL + 0.01, F_HALL + 0.03, M.red);
  barrier(4.1,9.9,-14,-12.48,10,12.75);
  for (const cz of [-7, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.1, 6, 16), M.wood);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(CX + 4, F_THRONE - 2.6, CZ + cz);
    group.add(ring);
    for (let a = 0; a < 8; a++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.32, 5), M.flame);
      c.position.set(CX + 4 + Math.cos(a * 0.785) * 1.6, F_THRONE - 2.4, CZ + cz + Math.sin(a * 0.785) * 1.6);
      group.add(c);
    }
  }
  // kitchen (x −17..−9)
  barrier(-17,-15.46,-5.87,-2.13,10,12.75);
  mesh(-14, -11, 5, 6.6, F_HALL + 0.8, F_HALL + 1.0, M.plank);
  for (const [bx, bz] of [[-16, 8], [-14.8, 8.6], [-15.6, 7]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 8), M.wood);
    b.position.set(CX + bx, F_HALL + 0.65, CZ + bz);
    group.add(b);
  }
  // cellar
  for (const [bx, bz] of [[-14, -11], [-12.6, -11.4], [-13.4, -9.8], [4, -11], [6, -10.6], [10, 6]]) {
    furnishing(bx-.56,bx+.56,bz-.56,bz+.56,CASTLE.yard,CASTLE.yard+1.4);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 8), M.wood);
    b.position.set(CX + bx, CASTLE.yard + 0.7, CZ + bz);
    group.add(b);
  }
  // throne room (z −15..4): dais, throne, carpet
  mesh(-4, 4, K.z0 + 1, K.z0 + 5, F_THRONE + 0.01, F_THRONE + 0.5, M.dark);
  mesh(-1.1, 1.1, K.z0 + 1.8, K.z0 + 2.8, F_THRONE + 0.5, F_THRONE + 3.4, M.gold, true);
  mesh(-0.9, 0.9, K.z0 + 2.8, K.z0 + 3.7, F_THRONE + 0.5, F_THRONE + 1.3, M.gold);
  mesh(-1.4, 1.4, K.z0 + 5, 3.6, F_THRONE + 0.01, F_THRONE + 0.03, M.red);
  // library (z 4..11)
  for (const sx of [-15, -4, 3, 9]) {
    solid(sx, sx + 2.8, 9.4, 10, F_THRONE, F_THRONE + 3.6, M.wood);
  }
  mesh(7, 9.5, 6.4, 7.6, F_THRONE + 0.9, F_THRONE + 1.1, M.plank);          // lectern
  // royal chamber (z −15..−3): canopy bed, rug; solar (z −3..11): table
  mesh(-11, -5, K.z0 + 2, K.z0 + 6, F_BED + 0.5, F_BED + 1.15, M.red);
  mesh(-11, -5, K.z0 + 1.6, K.z0 + 2, F_BED, F_BED + 3.2, M.wood);
  mesh(-11, -5, K.z0 + 1.6, K.z0 + 6, F_BED + 3.2, F_BED + 3.4, M.red);
  mesh(2, 9, -12, -6, F_BED + 0.01, F_BED + 0.03, M.red);
  mesh(-2.2, 2.2, 3, 5.4, F_BED + 0.45, F_BED + 0.65, M.plank);
  // roof: flag
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 9.5, 6), M.iron);
    pole.position.set(CX, F_ROOF + 4.7, CZ - 3);
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.8), new THREE.MeshLambertMaterial({ color: 0x2A4A9A, side: THREE.DoubleSide }));
    flag.position.set(CX + 2.8, F_ROOF + 7.9, CZ - 3);
    group.add(flag);
  }
  // yard: well, banners, cobble path
  {
    const wellW = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 1, 10), M.dark);
    wellW.position.set(CX + 14, CASTLE.yard + 0.5, CZ + 21);
    group.add(wellW);
    const wellR = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1, 8), M.roof);
    wellR.position.set(CX + 14, CASTLE.yard + 2.6, CZ + 21);
    group.add(wellR);
    for (const x of [13.12,14.88]) mesh(x-.11,x+.11,20.89,21.11,6.68,8.24,M.wood);
    // Rope down the well — a shortcut that only exists once you have found the
    // Undercroft the long way, so the discovery still has to be earned
    for (const [ry, y0, y1] of [[0, CASTLE.yard + 0.4, CASTLE.yard + 2.4]]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, y1 - y0, 5), M.wood);
      rope.position.set(CX + 14, (y0 + y1) / 2, CZ + 21 + ry);
      group.add(rope);
    }
    const ropeBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 9.4, 6), M.wood);
    ropeBottom.position.set(CX + 14, -.7, CZ + 21);
    group.add(ropeBottom);
    interact.register({
      x: CX + 14, z: CZ + 21, r: 3.2,
      label: '🪣 Climb down the well rope',
      when: () => _underSeen && onFloor(CASTLE.yard),
      cb: () => { audio.sfx.grind(); teleport?.(CX + 16, CZ + 21, UD.f, -Math.PI/2); },
    });
    interact.register({
      x: CX + 14, z: CZ + 21, r: 3.2,
      label: '🪢 Climb the well rope back up',
      when: () => onFloor(UD.f),
      cb: () => { audio.sfx.grind(); teleport?.(CX + 14, CZ + 23.6, CASTLE.yard, Math.PI); },
    });
    mesh(-1.5, 1.5, 17, 30.5, CASTLE.yard + 0.01, CASTLE.yard + 0.03, M.dark);
    for (const bx of [-5.5, 5.5]) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.6), new THREE.MeshLambertMaterial({ color: 0x2A4A9A, side: THREE.DoubleSide }));
      ban.position.set(CX + bx, F_HALL + 4.2, CZ + K.z1 + 0.06);
      group.add(ban);
    }
  }

  // ═══ Vault — annex behind the throne, opened by the brazier order
  const vaultDone = () => !!load('castle:vault', false);
  solid(-5, 5, -22, -21.3, F_THRONE, F_BED, M.stone, true);
  solid(-5, -4.3, -21.3, K.z0, F_THRONE, F_BED, M.stone, true);
  solid(4.3, 5, -21.3, K.z0, F_THRONE, F_BED, M.stone, true);
  deck(-5, 5, -22, K.z0 + 1, F_THRONE, M.dark);   // through the vault doorway band
  mesh(-5, 5, -22, K.z0 + 0.2, F_BED - 0.3, F_BED, M.stone);               // vault ceiling
  for (const [gx, gz, s] of [[-2.5, -19, 0.9], [0, -20, 1.2], [2.4, -18.8, 0.8], [1.2, -17.4, 0.6]]) {
    const pile = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.gold);
    pile.position.set(CX + gx, F_THRONE + s * 0.5, CZ + gz);
    group.add(pile);
  }
  const vaultWallBox = { x0: CX - 2.5, x1: CX + 2.5, z0: CZ + K.z0 - 0.1, z1: CZ + K.z0 + 1, y0: F_THRONE, y1: F_THRONE + 4 };
  const vaultWallMesh = mesh(-2.5, 2.5, K.z0 - 0.1, K.z0 + 1, F_THRONE, F_THRONE + 4, M.dark);
  if (!vaultDone()) walls.push(vaultWallBox);
  else vaultWallMesh.visible = false;

  const brazierState = [];
  let seqIdx = vaultDone() ? 4 : 0;
  for (const b of BRAZIERS) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.5, 8), M.iron);
    bowl.position.set(CX + b.dx, F_THRONE + 1.1, CZ + b.dz);
    group.add(bowl);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 6), M.iron);
    stem.position.set(CX + b.dx, F_THRONE + 0.55, CZ + b.dz);
    group.add(stem);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 7),
      new THREE.MeshLambertMaterial({ color: b.color, emissive: b.color, emissiveIntensity: 1.4 }));
    flame.position.set(CX + b.dx, F_THRONE + 1.75, CZ + b.dz);
    flame.visible = vaultDone();
    group.add(flame);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshLambertMaterial({ color: b.color, emissive: b.color, emissiveIntensity: 0.6 }));
    gem.position.set(CX + b.dx, F_THRONE + 0.28, CZ + b.dz);
    group.add(gem);
    brazierState.push({ def: b, flame });

    interact.register({
      x: CX + b.dx, z: CZ + b.dz, r: 2.8,
      label: () => `🔥 Light the ${b.label} brazier`,
      when: () => !vaultDone() && onFloor(F_THRONE) && !flame.visible,
      cb: () => {
        if (b.id === seqIdx) {
          flame.visible = true;
          audio.sfx.chime(seqIdx * 3);
          seqIdx++;
          if (seqIdx === 4) openVault();
        } else {
          seqIdx = 0;
          for (const s of brazierState) s.flame.visible = false;
          audio.sfx.grind();
          toast('The flames gutter out. The order matters — the library remembers it.', 3500);
        }
      },
    });
  }

  function openVault() {
    save('castle:vault', true);
    const i = walls.indexOf(vaultWallBox);
    if (i >= 0) walls.splice(i, 1);
    vaultWallMesh.visible = false;
    audio.sfx.fanfare();
    audio.sfx.bell();
    bus.emit('castle-vault');
    toast('◆ Stone grinds aside behind the throne — the royal vault stands open!', 6000);
  }

  interact.register({
    x: CX, z: CZ - 19, r: 3,
    label: '👑 Open the royal coffer',
    when: () => vaultDone() && !load('castle:loot', false) && onFloor(F_THRONE),
    cb: () => {
      save('castle:loot', true);
      shells.add(60, 'the royal vault');
      grantHat('crownnorth');
      wearHat('crownnorth');
      audio.sfx.fanfare();
      ceremony('👑 The Crown of the North\nWorn by kings — and now kept for you.');
    },
  });

  // ═══ Royal letters
  for (const L of LETTERS) {
    const storey = {l1:F_HALL, l2:F_THRONE, l3:F_BED, l4:CASTLE.yard}[L.id];
    const ly = L.id === 'l3' ? F_BED + 1.19 : L.id === 'l2' ? F_THRONE + 1.15 : L.id === 'l4' ? CASTLE.yard + 0.8 : F_HALL + 1.08;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.65),
      new THREE.MeshLambertMaterial({ color: 0xEDE3C8 }));
    desk.position.set(L.x, ly, L.z);
    group.add(desk);
    interact.register({
      x: L.x, z: L.z, r: 2.8,
      when: () => onFloor(storey),
      label: () => progress.has('letters', L.id) ? `Re-read "${L.title}"` : '📜 Read the royal letter',
      cb: () => {
        audio.sfx.plink();
        toast(`📜 ${L.title}\n${L.text}`, 11000);
        if (progress.add('letters', L.id)) {
          toast(`Letter added to your journal — ${progress.count('letters')} / ${LETTERS.length}`, 2600);
        }
      },
    });
  }

  // ═══ The Undercroft — a dungeon complex larger than the keep, dug beneath
  //     the courtyard (floor −6, ceilings at +4: ten-metre vaults). Reached by
  //     a grand stair descending from a stone mouth in the west yard. Uses the
  //     collision engine's basement volumes: inside them the terrain heightmap
  //     releases the player, which is what makes true underground rooms
  //     possible. Every outer boundary is solid — beyond the basement volume
  //     the surface would reclaim you.
  const UD = { f: -6, c: 4 };   // floor / ceiling
  function uwall(x0, x1, z0, z1, mat = M.dark) { solid(x0, x1, z0, z1, UD.f, UD.c, mat); }

  // one floor slab under the whole complex + ceiling pieces (notched over the
  // stair shaft so descending heads clear), all casting shadow so the sun
  // never reaches the deep
  deck(-34, 34, -30, 32, UD.f, M.dark);
  cameraCeiling(-34, -27, -30, 32, UD.c, UD.c + 0.5, M.dark, true);
  cameraCeiling(-23, 34, -30, 32, UD.c, UD.c + 0.5, M.dark, true);
  cameraCeiling(-27, -23, -30, -2, UD.c, UD.c + 0.5, M.dark, true);
  cameraCeiling(-27, -23, 14, 32, UD.c, UD.c + 0.5, M.dark, true);

  // ── entry: an open trench carved into the west yard (see terrain.js — the
  //    ground mesh itself dips, so the mouth is visible from across the
  //    courtyard), handing off at its floor to a covered stone stair down
  stair(-27, -23, -2, 10, 'z', UD.f, 3.0);
  solid(-27.6, -27, -2, 10, UD.f, 6, M.dark);              // covered-run side walls
  solid(-23, -22.4, -2, 10, UD.f, 6, M.dark);
  cameraCeiling(-27.6, -22.4, -2, 10, 5.2, 5.7, M.dark, true);      // covered-run ceiling
  // stepped stone fill under the ramp — the cavity beneath the stairs was
  // walkable from the vault and ended in a surface-pop through solid ground
  solid(-27, -23, 2, 6, UD.f, -3.3, M.dark);
  solid(-27, -23, 6, 10, UD.f, -0.3, M.dark);
  // trench rails along the open cut + a lip rail so yard walkers north of
  // the covered section can't drop 3 m into the mouth (descenders pass under)
  solid(-27.6, -27, 10, 20, 2.8, 7.2, M.dark);
  solid(-23, -22.4, 10, 20, 2.8, 7.2, M.dark);
  solid(-27.6, -22.4, 9.7, 10, 6, 7.2, M.dark);
  for (const px of [-27.3, -22.7]) {                       // stairhead arch at the yard lip
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 0.5), M.stone);
    post.position.set(CX + px, 7.6, CZ + 20);
    group.add(post);
  }
  mesh(-27.6, -22.4, 19.7, 20.3, 9, 9.7, M.stone);
  // NOTE: there was a decorative "portal face" plate here — a full-width,
  // full-height opaque panel meant to read as shadow at the doorway. It
  // wasn't collidable (visual only), but it filled the entire opening and
  // looked exactly like a wall, reading as a dead end. Removed; the
  // passage now reads correctly as an opening into darkness, with the
  // Undercroft's own torches and lights visible glowing beyond.

  // Keep entrance geometry with the yard. Cull all covered rooms upstairs.
  group = undercroft;
  const {frame, bar, drum, hoop, arch, torch, standard, glow} = detailing(group,CASTLE);
  // Arches spring from the pillar capitals. The clear centre aisle points
  // towards the crypt, and a blue standard marks the way to the cistern.
  for (const z of [-20,-8]) {
    for (const x of [-22,-14,-6]) arch(x,.38,z,6.6,3.08,0,1.04);
  }
  for (const x of [-26,-18,-10,-2]) arch(x,.12,-14,10.8,3.34,Math.PI/2,1.12);
  for (const x of [-29,-21,-13,-5,3]) standard(x,.84,-25.81,0,0x30585c);
  for (const x of [8.34,14.24]) arch(x,-2.85,-12,4,2,Math.PI/2,1.05);
  for (const z of [2.25,8.3]) arch(22,-2.6,z,6,2.9,0,1.1);
  arch(-10,-2.5,-1.7,6,2.8,0,1.16);

  arch(-32,-1.8,14,3,1.45,Math.PI/2);
  // ── Grand Vault — 40×24, ten-metre ceiling, two ranks of great pillars ────
  uwall(-32.6, 8.6, -26.6, -26);                           // north
  uwall(-32.6, -27, -2, -1.4);                             // south (gaps: shaft, corridor)
  uwall(-23, -13, -2, -1.4);
  uwall(-7, 8.6, -2, -1.4);
  uwall(-32.6, -32, -26, -2);                              // west
  uwall(8, 8.6, -26, -14);                                 // east (gap: gallery)
  uwall(8, 8.6, -10, -2);
  for (const px of [-26, -18, -10, -2]) {
    for (const pz of [-20, -8]) {
      solid(px - 0.8, px + 0.8, pz - 0.8, pz + 0.8, UD.f, UD.c, M.stone, true);
      mesh(px - 1.1, px + 1.1, pz - 1.1, pz + 1.1, UD.f, UD.f + 0.5, M.stone);      // plinth
      mesh(px - 1.1, px + 1.1, pz - 1.1, pz + 1.1, UD.c - 0.5, UD.c, M.stone);      // capital
    }
  }

  // ── Gallery east to the Crypt ─────────────────────────────────────────────
  uwall(8, 14, -14.6, -14);
  uwall(8, 14, -10, -9.4);

  // ── Crypt — sarcophagi niches and the deep coffer ─────────────────────────
  uwall(14, 14.6, -18, -14);
  uwall(14, 14.6, -10, 2);
  uwall(14, 32.6, -18.6, -18);
  uwall(32, 32.6, -18, 2);
  uwall(14, 19, 2, 2.6);
  uwall(25, 32.6, 2, 2.6);
  for (const sz of [-16, -11, -6, -1]) {                   // sarcophagi
    for (const x of [16.25,30.25]) {
      furnishing(x-1.25,x+1.25,sz-.86,sz+.86,UD.f,UD.f+1.26);
      mesh(x-1.25,x+1.25,sz-.86,sz+.86,UD.f,UD.f+1.1,M.stone);
      const g = frame(x,UD.f,sz);
      bar(g,0x756f66,0,.14,0,2.87,.28,1.97);
      bar(g,0xcac1ac,0,1.16,0,2.71,.21,1.91);
      bar(g,0x988359,0,1.28,0,.86,.06,.86,Math.PI/4);
      for (const i of [-1,1]) drum(g,glow,i*.91,1.39,0,.077,.26);
    }
  }
  furnishing(21.5,24.5,-9.5,-6.5,UD.f,UD.f+1.12);
  mesh(21.5,24.5,-9.5,-6.5,UD.f,UD.f+.9,M.stone);
  const bier = frame(23,UD.f,-8);
  bar(bier,0x555453,0,1,0,3.31,.24,3.31);
  bar(bier,0x784a2a,0,1.49,0,1.85,.74,1.1);
  for (const x of [-.64,.64]) bar(bier,0xc49447,x,1.49,0,.13,.78,1.15);
  bar(bier,0xdda958,0,1.49,.57,.28,.31,.07);
  for (const x of [18,23,28]) standard(x,.26,-17.82,0,0x3e3e5b);
  // corridor south to the Cistern
  uwall(18.4, 19, 2, 8);
  uwall(25, 25.6, 2, 8);

  // ── Flooded Cistern — pillared, knee-deep, echoing ────────────────────────
  uwall(7.4, 19, 8, 8.6);
  uwall(25, 32.6, 8, 8.6);
  uwall(7.4, 8, 8, 12.4);
  uwall(7.4, 8, 15.6, 30);
  solid(7.4,8,12.4,15.6,-2,4,M.dark);
  uwall(32, 32.6, 8, 30);
  uwall(7.4, 32.6, 30, 30.6);
  for (const px of [14, 26]) for (const pz of [14, 24]) {
    solid(px - 0.8, px + 0.8, pz - 0.8, pz + 0.8, UD.f, UD.c, M.stone, true);
  }
  for (const x of [14,26]) arch(x,.1,19,8.7,3.36,Math.PI/2,1.1);
  for (const z of [14,24]) arch(20,.1,z,10.7,3.36,0,1.1);
  for (const x of [14,26]) for (const z of [14,24]) {
    mesh(x-.93,x+.93,z-.93,z+.93,-5.81,-5.22,M.dark);
    mesh(x-1.12,x+1.12,z-1.12,z+1.12,-.5,.06,M.floor);
  }
  const shaft = frame(14,UD.c,21);
  drum(shaft,0x867c6b,0,-.14,0,1.58,.33);
  drum(shaft,0x272621,0,-.33,0,1.22,.07);
  drum(shaft,0x9b6537,0,-8.85,0,.36,.65);
  drum(shaft,0x282729,0,-8.58,0,.38,.08);
  const water = poolWater(0x246278,4);
  mesh(8,32,8.6,30,UD.f+.38,UD.f+.45,water);
  // Copper downpipes stain the waterline. The overflow seal is framed by
  // two narrow outlets, so it's recognisable from the opposite shore.
  for (const x of [10,17,25,30]) {
    const g = frame(x,UD.f,29.48,Math.PI);
    drum(g,0x496d5f,0,4.92,0,.33,9.84);
    for (const y of [1.1,3.4,8.46]) drum(g,0x9c7342,0,y,0,.41,.16);
  }
  arch(21,-2.88,29.8,2.6,1.3);
  for (const z of [11,18,27]) {
    const g = frame(31.86,UD.f,z,-Math.PI/2);
    bar(g,0x242c2a,0,1.6,0,2.54,2.48,.3);
    arch(31.69,-3.23,z,2.54,1.19,Math.PI/2);
    for (let i=-3;i<=3;i++) bar(g,0x4e6359,i*.33,1.63,.21,.087,2.56,.1);
  }
  for (const x of [14,26]) for (const z of [14,24]) {
    const g = frame(x,UD.f,z);
    bar(g,0x48695a,0,.94,0,1.67,.37,1.67);
    bar(g,0x6e806f,0,1.2,0,1.65,.22,1.65);
  } // standing water

  // ── Cell Block — corridor with barred cells either side, and the Deep Door ─
  // The north wall is split around the stair shaft (x −27.6..−22.4): it used
  // to run unbroken across the descent and WAS the "dead end" — a
  // floor-to-ceiling underground wall directly in the stairway, low enough
  // to see the vault over from the upper steps.
  uwall(-32.6, -27.6, 4, 4.6);
  uwall(-22.4, -13, 4, 4.6);                               // (gap at −13..−7: corridor to vault)
  uwall(-7, -6, 4, 4.6);
  // West wall, split around the Deep Door so the doorway is a real opening
  uwall(-32.6, -32, 4, 12.5);
  uwall(-32.6, -32, 15.5, 24);
  solid(-32.6, -32, 12.5, 15.5, UD.f + 4.2, UD.c, M.dark);   // lintel over the door
  uwall(-6.6, -6, 4, 12.4);
  uwall(-6.6, -6, 15.6, 24);
  solid(-6.6,-6,12.4,15.6,-2,4,M.dark);
  uwall(-32.6, -6, 24, 24.6);                              // south
  // North-row west partition removed: it sat inside the stair shaft and its
  // top poked above the carved trench floor, clipping feet on the east side
  // of the descent. That cell pair is now one L-shaped cell around the shaft.
  uwall(-16, -15.4, 4, 12);
  for (const px of [-24, -16]) {                           // south-row partitions
    uwall(px, px + 0.6, 16, 24);
  }
  // Keep the corridor from the vault and each cell door clear.
  for (const z of [11.78,16.22]) {
    for (const [left,right] of [[-32,-29.6],[-27,-21.4],[-18.6,-13.1],[-10,-6.6]]) {
      if (z < 14 && left === -10) continue;
      barrier(left,right,z-.075,z+.075,UD.f,-2.2);
      for (let bx=left+.18; bx<right; bx+=.64) mesh(bx-.052,bx+.052,z-.07,z+.07,UD.f,-2.2,M.iron);
      solid(left,right,z-.12,z+.12,-2.4,-2.16,M.iron);
      solid(left,right,z-.09,z+.09,-5.86,-5.68,M.iron);
    }
  }
  // The Deep Door — sealed iron. Knocking opens it onto the Deep Halls
  // (deephalls.js builds everything beyond this plane).
  const deepDoorMesh = mesh(-32.45, -32, 12.5, 15.5, UD.f, UD.f + 4.2, M.iron);
  const deepDoorBox = {
    x0: CX - 32.6, x1: CX - 32, z0: CZ + 12.5, z1: CZ + 15.5, y0: UD.f, y1: UD.f + 4.2,
  };
  let deepOpen = !!load('castle:deepdoor', false);
  if (deepOpen) deepDoorMesh.visible = false;
  else walls.push(deepDoorBox);
  // corridor connecting Cell Block to the Grand Vault
  uwall(-13.6, -13, -2, 4);
  uwall(-7, -6.4, -2, 4);

  // A maintenance passage. Enter from the cistern and lift the grate from
  // its dry side. Animation and collision move together, including on reload.
  uwall(-6,7.4,8.4,9);
  uwall(-6,7.4,19,19.6);
  cameraCeiling(-6,7.4,9,19,-.65,-.15,M.stone);
  for (const x of [-6.35,7.7]) arch(x,-2,14,3.2,1.4,Math.PI/2,1.15);
  barrier(-4.6,-1.4,9,10.06,UD.f,-.8);
  barrier(1.49,5.8,17.9,19,UD.f,-.8);
  const pump = frame(-3,UD.f,9.45);
  for (const s of [-1,1]) {
    bar(pump,0x62452a,s*1.32,2.6,0,.34,5.2,.5);
    bar(pump,0x363434,s*1.12,3.34,.12,.074,3.46,.08);
    bar(pump,0x766e61,s*1.12,1.04,.12,.67,1.18,.58);
  }
  bar(pump,0x936c3a,0,4.67,.07,3.46,.34,.66);
  hoop(pump,0xc79350,0,1.95,.45,1.13);
  for (let i=0;i<4;i++) bar(pump,0xb57d43,0,1.95,.44,.11,2.35,.1,i*Math.PI/4);
  bar(pump,glow,0,1.95,.53,.36,.36,.12,Math.PI/4);
  for (const i of [0,1,2]) {
    const pipe = frame(2+i*1.65,UD.f,18.38);
    drum(pipe,0x49726a,0,2.73,0,.39,5.42);
    for (const y of [.5,2.4,4.69]) drum(pipe,0x9f7743,0,y,0,.48,.18);
  }
  const grate = new THREE.Group();
  grate.position.set(CX-6.32,UD.f,CZ+14);
  group.add(grate);
  function grateBar(z,y,w,h) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.18,h,w),M.iron);
    m.position.set(0,y,z);
    grate.add(m);
  }
  for (let i=-4;i<=4;i++) grateBar(i*.36,2,.11,4);
  for (const y of [.24,2,3.76]) grateBar(0,y,3.2,.17);
  bakeScenery(grate);
  let sluiceOpen = !!load(SLUICE_KEY,false);
  const grateBox = barrier(-6.43,-6.21,12.4,15.6,UD.f,-2);
  function setGrate(height) {
    grate.position.y = grateBox.y0 = height;
    grateBox.y1 = height+4;
  }
  if (sluiceOpen) setGrate(-2);
  interact.register({
    x:CX-3,z:CZ+10.3,r:2.6,label:'Turn the pump wheel · Open the Cell Block',
    when:() => !sluiceOpen && onFloor(UD.f),
    cb:() => {
      sluiceOpen = true;
      save(SLUICE_KEY,true);
      audio.sfx.grind();
      toast('The grate rises. You can now walk between the Cell Block and the Cistern.',4800);
    },
  });
  interact.register({
    x:CX-6.4,z:CZ+14,r:2.3,label:'Inspect the grate',
    when:() => !sluiceOpen && onFloor(UD.f),
    cb:() => toast('The chain runs to a brass wheel inside the pump room. Find the low arch in the west wall of the Cistern.',5200),
  });

  // Move floating torches out of the walking line and anchor their bases.
  for (const [x,z] of [[-26,-18.6],[-18,-18.6],[-10,-18.6],[-2,-18.6],
    [-26,-9.4],[-18,-9.4],[-10,-9.4],[-2,-9.4],[11,-13.52],[23,-17.5],
    [18.2,1.42],[25.9,1.44],[18,9.2],[-18.5,12.24],[-22.2,-2.68],[4.6,9.9]]) torch(x,UD.f,z);

  // ── lore + loot ───────────────────────────────────────────────────────────
  interact.register({
    x: CX - 25, z: CZ - 3.5, r: 3.5,
    label: '📜 Read the mason\'s mark',
    when: () => onFloor(UD.f),
    cb: () => {
      audio.sfx.bell();
      toast('The Undercroft — "We built deeper than we ever told the King. Stone remembers what courts forget. Do not knock on the western door."', 8000);
    },
  });
  interact.register({
    x: CX + 23, z: CZ - 8, r: 3,
    label: '⚰️ Open the deep coffer',
    when: () => onFloor(UD.f) && !load('castle:deeploot', false),
    cb: () => {
      save('castle:deeploot', true);
      shells.add(30, 'the deep coffer');
      audio.sfx.fanfare();
      toast('⚰️ Under the bier lid: shells, and a note — "for whoever was brave enough."', 5000);
    },
  });
  interact.register({
    x: CX - 32, z: CZ + 14, r: 3.5,
    label: '🚪 Knock on the Deep Door',
    when: () => onFloor(UD.f) && !deepOpen,
    cb: () => {
      deepOpen = true;
      save('castle:deepdoor', true);
      const i = walls.indexOf(deepDoorBox);
      if (i >= 0) walls.splice(i, 1);
      deepDoorMesh.visible = false;
      audio.sfx.grind();
      audio.sfx.bell();
      toast('You knock. Something answers.\nThe Deep Door grinds inward, and cold air climbs out of the dark.', 8000);
    },
  });

  // ═══ Lights — gated by distance; the castle costs nothing from afar
  const lights = [];
  function addLight(color, intensity, dist, x, y, z) {
    const l = new THREE.PointLight(color, intensity, dist);
    l.position.set(CX + x, y, CZ + z);
    l.visible = false;
    scene.add(l);
    lights.push(l);
    return l;
  }
  const hearthL = addLight(0xFF7A20, 48, 30, 7, F_HALL + 2, K.z0 + 3);
  addLight(0xffb756,28,18,4,14.9,-5);
  addLight(0xffb756,26,18,4,14.9,2);
  addLight(0xff9b4c,23,14,-14,11.9,-4);
  addLight(0xffac56,18,13,-8,8,-6);
  addLight(0xffb668,17,13,11,8,2);
  addLight(0xffb460,23,14,-6,20.8,7);
  addLight(0xFFB050, 56, 28, 0, F_THRONE + 4, -6);
  addLight(0xFFC080, 42, 22, -6, F_BED + 3, -9);
  addLight(0xFF8030, 22, 26, 14, CASTLE.yard + 2.4, 21);
  addLight(0xFFD75A, 28, 16, 0, F_THRONE + 2.5, -18.5);
  addLight(0xFF8A30, 88, 38, -12, UD.f + 7, -14);   // Undercroft: grand vault
  addLight(0xFFB868, 56, 26, 23, UD.f + 5, -8);     // crypt
  addLight(0x5A99D8, 102, 28, 20, UD.f + 5, 19);     // cistern (cold water light)

  for (const [x,z] of [[-26,-10],[-5,-10],[-24,14],[11,-12],[-2,11],[23,-15]])
    addLight(0xffa451,32,18,x,-2.9,z);
  addLight(0x65ddcc,38,15,11,-2.6,15);
  addLight(0x72ddea,45,19,29,-3,18);
  addLight(0x76dbdb,32,15,22,-2.4,27);

  function onFloor(y) { return Math.abs(_lastPlayerY-y-1.5) < 1.25; }
  let _lastPlayerY = Infinity;
  let _underSeen = !!load('castle:undercroft', false);   // unlocks the well rope

  // ═══ Register with the shared collision engine. The basement volumes let
  //     players exist below the terrain: the stair mouth releases the surface
  //     right at yard level, the complex only once you are properly beneath it.
  addStructure({ x: CX, z: CZ, r: 100, walls, floors, ramps, cameraSolids, basements: [
    // (the open trench itself is real carved terrain — no suppression there)
    { x0: CX - 27, x1: CX - 23, z0: CZ - 2,  z1: CZ + 10, top: 5.7 },   // covered stair run
    // the Undercroft, minus the trench column above the cells — its floor
    // dips below the normal 4.6 threshold, so that column suppresses only
    // near dungeon depth (players in the trench must keep their terrain)
    { x0: CX - 34, x1: CX - 31, z0: CZ - 30, z1: CZ + 32, top: 4.6 },
    { x0: CX - 19, x1: CX + 34, z0: CZ - 30, z1: CZ + 32, top: 4.6 },
    { x0: CX - 31, x1: CX - 19, z0: CZ - 30, z1: CZ + 8,  top: 4.6 },
    { x0: CX - 31, x1: CX - 19, z0: CZ + 22, z1: CZ + 32, top: 4.6 },
    { x0: CX - 31, x1: CX - 19, z0: CZ + 8,  z1: CZ + 22, top: 0.5 },
  ] });

  const shadows = [[23,-6,-8,6,6]];
  for (const x of [-26,-18,-10,-2]) for (const z of [-20,-8]) shadows.push([x,-6,z,5,5]);
  for (const x of [16.25,30.25]) for (const z of [-16,-11,-6,-1]) shadows.push([x,-6,z,5.6,4]);
  contactShadows(undercroft,CASTLE,shadows);
  contactShadows(keep,CASTLE,[[3,10,-2,14,22],[-8,26,-11,10,7],[14,6,21,4,4],
    [-12.5,10,5.8,5,3.6],[-10,6,-8,4,3],[8,18,7,5,3.3]]);
  for (const layer of [keep,undercroft]) {
    bakeStonework(layer,[M.stone,M.dark,M.floor],vaultWallMesh);
    bakeFixtures(layer,[M.glass,M.flame,M.gold]);
    bakeScenery(layer,m=>m.parent!==grate && m.parent!==bridge && m!==deepDoorMesh && m!==vaultWallMesh);
  }

  function update(dt, nowSec, playerPos, reducedMotion = false) {
    _lastPlayerY = playerPos.y;
    if (sluiceOpen && grate.position.y < -2) setGrate(Math.min(-2,grate.position.y+dt*3.5));
    keep.visible = playerPos.y > -15;
    undercroft.visible = playerPos.y < 7 && playerPos.y > -15;
    if (undercroft.visible && !reducedMotion) water.normalMap.offset.set(nowSec*.017,nowSec*.009);
    if (teleport && !_underSeen && playerPos.y < 0 && playerPos.y > -14 &&
        Math.hypot(playerPos.x - CX, playerPos.z - CZ) < 60) {
      _underSeen = true;
      save('castle:undercroft', true);
      toast('🪣 You spot daylight through a shaft overhead — the well runs down here.', 5000);
    }
    const target = bridgeDown ? 1 : 0;
    if (bridgeAnim !== target) {
      bridgeAnim += (target - bridgeAnim) * Math.min(1, dt * 2.2);
      if (Math.abs(bridgeAnim - target) < 0.01) bridgeAnim = target;
      bridge.rotation.x = -(1 - bridgeAnim) * 1.45;
    }
    // Below −14 the player is in the Deep Halls, which light themselves —
    // switching these off keeps the active light count bounded down there
    const near = Math.hypot(playerPos.x - CX, playerPos.z - CZ) < 150 && playerPos.y > -14;
    for (const l of lights) l.visible = near && (l.position.y < 3 ? playerPos.y < 5 : playerPos.y > 0);
    if (near) hearthL.intensity = 48 + Math.sin(nowSec * 7.1)*3 + Math.sin(nowSec * 13.7)*1.6;
  }

  return { update, CASTLE };
}
