import { bakeScenery } from './scenery.js';
import * as THREE from 'three';
import { groundY } from './zones.js';
import { toast, ceremony } from './hud.js';
import { makeBeam } from './fx.js';

// The Warden tablets — environmental storytelling in nine fragments.
// Reading a tablet (E) adds it to the journal (J). The final fragment points
// to the cave; completing the journal wakes the Warden's Beacon there and
// grants the crown.

export const TABLETS = [
  { id: 't1', x:    8, z: -172, title: 'The Long Walk',
    text: 'We were the Wardens, and we walked out of the north when the sky was young. This ring of stone is where we first set down our burdens. Rest here, traveller — everyone does.' },
  { id: 't2', x: -142, z: 26.7, facing: 1.08, title: 'The Patient Water',
    text: 'The pond asked for nothing and kept our reflections anyway. We taught the grey birds to guard it. They have forgotten us, but not the guarding.' },
  { id: 't3', x:  140, z:  -18, title: 'The Hollow Hill',
    text: 'Deep in this hill we grew the singing stones. Listen — they still hum the note we left them. We sealed something bright beneath. It waits for a patient hand.' },
  { id: 't4', x:  2.4, z:  -32, facing: .47, title: 'The Glass Hall',
    text: 'A prophecy: one day a great hall of glass will rise in our meadow, and people will gather in it to speak of open text and other magics. We did not understand the prophecy either.' },
  { id: 't5', x: -468, z:  572, title: 'The Sea That Keeps',
    text: 'The sea took three of our boats and gave back none. What the water keeps, it keeps. If you sail, sail lightly — and mind what glitters in the stacks offshore.' },
  { id: 't6', x:  398, z: -595, title: 'The White Silence',
    text: 'Winter never leaves the peaks; it only sleeps lighter in summer. We built nothing here but cairns, and the mountains outlived every one of our names anyway.' },
  { id: 't7', x:  618, z:  152, title: 'The Broken Ring',
    text: 'Eleven pillars for eleven Wardens. When the last of us left, the colonnade began to kneel. Stone is only patient — it is not eternal.' },
  { id: 't8', x:  483, z: -216, title: 'The Standing Words',
    text: 'These stones are letters in a language of distance. Read them by walking between them. The portals are doors we left open behind us — we always meant to come back.' },
  { id: 't9', x:  652, z:  144, title: 'The Last Fragment',
    text: 'You who have gathered all our words: our beacon sleeps beneath the hollow hill in the east forest. Go to the cave. Wake it. Wear what we left, and be the Warden now.' },
];

export function createTablets(scene, { progress, audio, interact, cosmetics }) {
  const stone = new THREE.MeshLambertMaterial({ color:0x817867 });
  const slate = new THREE.MeshLambertMaterial({ color:0x354649 });
  const glyph = new THREE.MeshBasicMaterial({ color:0x8ae2cb });
  const cube = new THREE.BoxGeometry();
  const stonework = new THREE.Group();
  for (const t of TABLETS) {
    const g = new THREE.Group();
    function carve(mat,w,h,d,x,y,z,angle=0) {
      const block = new THREE.Mesh(cube,mat);
      block.position.set(x,y,z);
      block.scale.set(w,h,d);
      block.rotation.z=angle;
      block.castShadow=block.receiveShadow=mat!==glyph;
      g.add(block);
    }
    carve(stone,1.21,1.88,.38,0,.95,0);
    carve(stone,1.53,.41,.67,0,.09,0);
    carve(slate,1.42,.12,.55,0,.34,0);
    carve(stone,1.38,.19,.51,0,1.94,0);
    carve(slate,.94,1.28,.41,0,1.12,0);
    // An inset diamond and three short engraved lines on both faces.
    for (const face of [-1,1]) {
      const z=face*.21;
      carve(glyph,.41,.41,.02,0,1.33,z,Math.PI/4);
      carve(slate,.28,.28,.025,0,1.33,z+face*.014,Math.PI/4);
      for (let i=0;i<3;i++) carve(glyph,.64-i*.11,.026,.02,0,.93-i*.126,z);
    }
    g.position.set(t.x,groundY(t.x,t.z),t.z);
    g.rotation.y=t.facing ?? Math.atan2(-t.x,-t.z);
    stonework.add(g);

    interact.register({
      x: t.x, z: t.z, r: 3.2,
      label: () => progressLabel(t),
      cb: () => read(t),
    });
  }

  scene.add(bakeScenery(stonework));

  function progressLabel(t) {
    return progress.has('tablets', t.id) ? `Re-read "${t.title}"` : 'Read the stone tablet';
  }

  // ── Reading panel ───────────────────────────────────────────────────────────
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
    maxWidth: '440px', width: '86vw', display: 'none', zIndex: '45',
    background: 'rgba(16,13,8,0.94)', color: '#EDE3C8', borderRadius: '14px',
    border: '1px solid rgba(134,232,200,0.35)', padding: '22px 26px',
    fontFamily: 'Georgia, serif', lineHeight: '1.65', pointerEvents: 'none',
  });
  document.body.appendChild(panel);
  let panelTimer = 0;

  function read(t) {
    audio.sfx.grind();
    panel.innerHTML =
      `<div style="color:#86E8C8;font-size:15px;letter-spacing:0.1em;margin-bottom:8px">◈ ${t.title}</div>` +
      `<div style="font-size:14px">${t.text}</div>`;
    panel.style.display = 'block';
    panelTimer = 9;
    if (progress.add('tablets', t.id)) {
      const n = progress.count('tablets');
      toast(`📖 Journal updated — ${n} / ${TABLETS.length} fragments`, 2600);
      if (n === TABLETS.length) completeJournal();
    }
  }

  // ── Payoff: the Warden's Beacon wakes in the cave ──────────────────────────
  function spawnBeacon() {
    const beam = makeBeam(0x86E8C8, { rTop: 2.6, rBottom: 3.4, h: 150, opacity: 0.2 });
    beam.position.set(150, 75, -20);
    scene.add(beam);
    const heart = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.4, 0),
      new THREE.MeshStandardMaterial({
        color: 0x0A140F, emissive: 0x86E8C8, emissiveIntensity: 2.5, flatShading: true,
      }));
    heart.position.set(150, 6, -20);
    scene.add(heart);
    const light = new THREE.PointLight(0x86E8C8, 3.2, 40);
    light.position.set(150, 8, -20);
    scene.add(light);
    return heart;
  }

  let beaconHeart = progress.count('tablets') === TABLETS.length ? spawnBeacon() : null;
  if (beaconHeart) cosmetics.unlockCrown();   // restore on load

  function completeJournal() {
    audio.sfx.fanfare();
    audio.sfx.bell();
    beaconHeart = spawnBeacon();
    ceremony('◈ The Warden’s Beacon wakes\nbeneath the hollow hill…');
    cosmetics.unlockCrown();
  }

  // The J-key journal screen now lives in journal.js (unified Warden's
  // Journal) — tablets keep only the in-world reading panel above.

  function update(dt, nowSec) {
    if (panelTimer > 0) {
      panelTimer -= dt;
      if (panelTimer <= 0) panel.style.display = 'none';
    }
    if (beaconHeart) {
      beaconHeart.rotation.y = nowSec * 0.9;
      beaconHeart.position.y = 6 + Math.sin(nowSec * 1.4) * 0.5;
    }
  }

  return { update };
}
