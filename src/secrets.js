import { bakeScenery } from './scenery.js';
import { WRECK } from './world.config.js';
import * as THREE from 'three';
import { save, load } from './persistence.js';

// ── Secret locations ──────────────────────────────────────────────────────────
// Each secret is a small hidden area reachable only by boat (z−x > 1100).
// Discovered state is persisted per-device so the minimap stays marked.
export const SECRET_LOCATIONS = [
  {
    id:    'sea-cave',
    label: 'Sea Cave',
    // Rocky outcrop ~80 m offshore from the main beach
    x: -560, z: 700,   // z−x = 1260 — well into water
    description: 'A hidden cave carved into a sea stack. Something glitters inside.',
    radius: 12,         // discovery radius — must sail within this
  },
  {
    id:    'shipwreck',
    label: 'Shipwreck',
    ...WRECK,
    description: 'The remains of an old wooden vessel, half-submerged.',
    radius: 10,
  },
];

// ── Materials ─────────────────────────────────────────────────────────────────
const ROCK_MAT  = new THREE.MeshLambertMaterial({ color: 0x6A6055 });
const DARK_MAT  = new THREE.MeshLambertMaterial({ color: 0x2A2520 });
const MOSS_MAT  = new THREE.MeshLambertMaterial({ color: 0x3D5A2A });
const WOOD_MAT  = new THREE.MeshLambertMaterial({ color: 0x5A3A1A });
const PLANK_MAT = new THREE.MeshLambertMaterial({ color: 0x7A5030 });

function box(parent, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ── Sea Cave geometry ─────────────────────────────────────────────────────────
const stackShape = new THREE.DodecahedronGeometry(1);
function crag(group,mat,x,y,z,w,h,d) {
  const m = new THREE.Mesh(stackShape,mat);
  m.position.set(x,y,z);
  m.scale.set(w,h,d);
  m.rotation.y=x+z*.27;
  m.castShadow=m.receiveShadow=true;
  group.add(m);
}

// Two eroded sea stacks form a navigable passage facing the main beach.
function buildSeaCave(scene, cx, cz) {
  const g = new THREE.Group();
  for (const side of [-1,1]) {
    crag(g,DARK_MAT,side*8,2,0,4.9,10,6.3);
    crag(g,ROCK_MAT,side*9,6,-1,4.7,9+side*2,5.9);
    crag(g,ROCK_MAT,side*7,3,3,3,6,3.9);
    crag(g,ROCK_MAT,side*12,0,-4,5,4,4);
    crag(g,MOSS_MAT,side*9,14+side*1.8,-1,3.5,.88,3.6);
    crag(g,ROCK_MAT,side*4.8,10,0,4.3,3.9,5);
  }
  crag(g,ROCK_MAT,0,11,0,7,4.5,5.5);
  crag(g,MOSS_MAT,0,14.93,0,5.2,.92,3.7);
  crag(g,ROCK_MAT,-3.8,.06,0,2.1,1.12,1.6);
  box(g,1.04,.74,.68,WOOD_MAT,-3.1,1.18,0);
  const gilt=new THREE.MeshBasicMaterial({color:0xffc459});
  box(g,1.15,.1,.74,gilt,-3.1,1.37,0);
  for (const x of [-3.47,-2.73]) box(g,.086,.78,.72,gilt,x,1.18,0);
  const light = new THREE.PointLight(0xffa842,25,12);
  light.position.set(-2.6,2.4,-.5);
  g.add(light);
  g.rotation.y=-Math.PI/4;
  g.position.set(cx,.1,cz);
  scene.add(bakeScenery(g));
}

// ── Shipwreck geometry ────────────────────────────────────────────────────────
function buildShipwreck(scene, cx, cz) {
  const g = new THREE.Group();

  const hull = new THREE.Group();
  hull.rotation.z = .34;
  box(hull,.46,.44,10,WOOD_MAT,0,0,0);
  for (let i=-5; i<=5; i++) {
    const w = 1.72 - i*i*.043;
    for (const side of [-1,1]) {
      const h = 1.45 + Math.cos(i*7+side)*.76 + i*i*.037;
      box(hull,.18,h,.23,WOOD_MAT,side*w,h/2,i).rotation.z=-side*.34;
      for (let j=0; j<3; j++) if (i!==2 || side<0)
        box(hull,.19,.3,1.03,PLANK_MAT,side*(w+.07*j),.76+j*.32,i).rotation.y=-side*i*.086;
    }
  }
  box(hull,4.2,.17,.21,WOOD_MAT,1.52,5.64,-1).rotation.z=.2;
  // Broken mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 7), WOOD_MAT);
  mast.position.set(0, 3.5, -1);
  mast.rotation.z = -0.5;
  mast.castShadow = true;
  hull.add(mast);

  // Scattered planks
  for (let i = 0; i < 4; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 1.2 + i * 0.3), PLANK_MAT);
    plank.position.set((i - 1.5) * 1.2, -0.3, 4 + i * 0.8);
    plank.rotation.y = Math.sin(i*4)*.3;
    plank.castShadow = true;
    hull.add(plank);
  }

  g.add(hull);

  // Surrounding rocks
  crag(g, ROCK_MAT, -5, .25, 3, 2, 2.7, 2);
  crag(g, ROCK_MAT, 4, .35, -4, 2, 1.6, 1.3);

  g.position.set(cx, -0.6, cz);  // partially submerged
  scene.add(bakeScenery(g));
}

// ── Discovery HUD ─────────────────────────────────────────────────────────────
function makeDiscoveryBanner() {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed', top: '50%', left: '50%',
    transform: 'translate(-50%, -50%)',
    color: '#FFD700', background: 'rgba(0,0,0,0.78)',
    padding: '18px 36px', borderRadius: '14px',
    fontSize: '20px', fontFamily: 'Arial, sans-serif',
    display: 'none', pointerEvents: 'none', zIndex: '40',
    textAlign: 'center', lineHeight: '1.5',
    border: '2px solid rgba(255,215,0,0.5)',
  });
  document.body.appendChild(el);
  return el;
}

// ── Public API ────────────────────────────────────────────────────────────────
export function createSecrets(scene) {
  // Build geometry
  buildSeaCave(scene, SECRET_LOCATIONS[0].x, SECRET_LOCATIONS[0].z);
  buildShipwreck(scene, SECRET_LOCATIONS[1].x, SECRET_LOCATIONS[1].z);

  const discovered = load('secrets:discovered', {});
  const banner = makeDiscoveryBanner();
  let bannerTimer = 0;

  function update(dt, playerPos, onBoat) {
    // Dismiss banner
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.style.display = 'none';
    }

    if (!onBoat) return;  // secrets only reachable by boat

    for (const loc of SECRET_LOCATIONS) {
      if (discovered[loc.id]) continue;
      const dist = Math.hypot(playerPos.x - loc.x, playerPos.z - loc.z);
      if (dist < loc.radius) {
        // First discovery
        discovered[loc.id] = { ts: Date.now() };
        save('secrets:discovered', discovered);
        banner.innerHTML = `✦ Discovery: <strong>${loc.label}</strong> ✦<br><span style="font-size:14px;color:#ccc">${loc.description}</span>`;
        banner.style.display = 'block';
        bannerTimer = 6;
      }
    }
  }

  // Returns map of { secretId → true } for minimap or UI use
  function getDiscovered() { return { ...discovered }; }

  return { update, getDiscovered };
}
