import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCastle, CASTLE } from '../src/castle.js';
import { createDeepHalls } from '../src/deephalls.js';
import { installPassages, PASSAGES, passageOpen, SLUICE_KEY } from '../src/castle-passages.js';
import { cameraBlock, resolveMove, terrainSuppressed, structureFloorY } from '../src/collision.js';
import { terrainHeight } from '../src/terrain.js';
import { load } from '../src/persistence.js';
import { localLighting } from '../src/scenery.js';

const data = new Map();
globalThis.localStorage = {getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,v)};
const element = () => Object.assign(new EventTarget(), {style:{}, appendChild(){}, remove(){}});
globalThis.window = Object.assign(new EventTarget(), {matchMedia:()=>({matches:false})});
globalThis.document = Object.assign(new EventTarget(), {
  body:element(), createElement:element, documentElement:{classList:{add(){},toggle(){}}},
});
// Toast expiry must not keep Node running.
const timeout = globalThis.setTimeout;
globalThis.setTimeout = (...args) => timeout(...args).unref();
const {createInteract} = await import('../src/interact.js');
const {createPlayer} = await import('../src/player.js');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78,1,.1,1400);
const player = createPlayer(scene,camera,element());
player.controls.lock();
const {playerPosition,teleport} = player;
const interact = createInteract(playerPosition);
const opts = {origin:CASTLE, playerPosition, teleport, interact,
  progress:{has:()=>false}, audio:{sfx:{grind(){},bell(){},plink(){}}}};
const castle = createCastle(scene,opts);
const deep = createDeepHalls(scene,opts);
const passages = installPassages(scene,opts);
const illuminate = localLighting(scene);
const X = x=>CASTLE.x+x, Z = z=>CASTLE.z+z;

function tick(dt=1) {
  player.update(1/60);
  castle.update(dt,0,playerPosition);
  deep.update();
  passages();
  interact.update(dt);
  return interact.getPrompt();
}
function at(x,y,z) {
  teleport(X(x),Z(z),y);
  return tick();
}
function approach(p) {
  return at(p.x+Math.sin(p.angle)*2,p.y,p.z+Math.cos(p.angle)*2);
}
function use(repeat=false) {
  window.dispatchEvent(Object.assign(new Event('keydown'), {code:'KeyE',repeat}));
  return tick();
}
function checkLanding(p) {
  const {x,z,ry} = player.getState();
  assert.ok(Math.abs(playerPosition.y-p.y-1.2)<.001,p.room);
  assert.ok(Math.abs(x-X(p.x)-Math.sin(p.angle)*2.8)<.001);
  assert.ok(Math.abs(z-Z(p.z)-Math.cos(p.angle)*2.8)<.001);
  assert.ok(Math.cos(ry-p.angle)<-.99,'exit facing into the room');
  checkFloor(x,z,p.y);
  for (const d of [-.15,.15]) {
    assert.deepEqual(resolveMove(x,z,x+d,z+d,p.y),{x:x+d,z:z+d},'exit clear '+p.room);
  }
}
function checkFloor(x,z,y) {
  const surface = terrainSuppressed(x,z,y) ? -Infinity : terrainHeight(x,z);
  assert.equal(Math.max(surface,structureFloorY(x,z,y)),y);
}
function walk(y, ...points) {
  let [x,z]=points.shift();
  for (const [tx,tz] of points) {
    const n=Math.ceil(Math.hypot(tx-x,tz-z)/.2);
    const dx=(tx-x)/n,dz=(tz-z)/n;
    for (let i=0;i<n;i++) {
      const nx=X(x+dx),nz=Z(z+dz);
      assert.deepEqual(resolveMove(X(x),Z(z),nx,nz,y),{x:nx,z:nz}, 'blocked near '+[x,z,y]);
      checkFloor(nx,nz,y);
      x+=dx; z+=dz;
    }
  }
}

for (const route of PASSAGES) {
  test(route.name+' unlocks only from below, persists, and has two clear landings',()=>{
    const {lower, upper} = route;
    assert.equal(approach(upper),'Inspect the amber seal');
    use();
    assert.equal(passageOpen(route),false);
    assert.ok(approach(lower).includes(upper.room));
    assert.ok(use().includes(lower.room));
    checkLanding(upper);
    assert.ok(passageOpen(route));
    use(true);
    checkLanding(upper);
    assert.ok(use().includes(upper.room));
    checkLanding(lower);
    assert.ok(approach(upper).includes(lower.room));
    const wrongFloor = at(upper.x+Math.sin(upper.angle)*2,upper.y+8,upper.z+Math.cos(upper.angle)*2);
    assert.ok(!wrongFloor?.includes(route.name));
  });
}

test('a fresh set of seals restores discoveries and blocks prompts through the wall',()=>{
  const spots=[];
  const restored = new THREE.Scene();
  const cameraTarget = new THREE.Vector3();
  installPassages(restored,{...opts,playerPosition:cameraTarget,interact:{register:s=>spots.push(s)}});
  for (const {name,upper,lower} of PASSAGES) {
    const entrance = spots.find(s=>s.label()==='◆ '+name+' → '+lower.room);
    cameraTarget.set(entrance.x,upper.y+1.75,entrance.z);
    assert.ok(entrance.when());
    cameraTarget.y+=4;
    assert.ok(!entrance.when());
    cameraTarget.set(X(upper.x)-Math.sin(upper.angle),upper.y+1.2,Z(upper.z)-Math.cos(upper.angle));
    assert.ok(!entrance.when());
  }
});

test('physical tunnels join all three chamber pairs with solid side walls and ceilings',()=>{
  for (const [a,b] of [[[-16,-42],[16,-42]],[[45,-5],[45,26]],[[-30,50],[10,50]]]) {
    walk(-30,a,b,a);
  }
  for (const [x,z,dx,dz] of [[-2,-42,0,5],[45,12,5,0],[-9,50,0,5]]) {
    assert.ok(cameraBlock(X(x),-28,Z(z),X(x+dx),-28,Z(z+dz))<.5);
    assert.ok(cameraBlock(X(x),-28,Z(z),X(x),-20,Z(z))<.5);
  }
});

test('the pump wheel raises the actual grate and leaves a two-way loop past the cells',()=>{
  assert.equal(at(-8,-6,14),'Inspect the grate');
  const across = ()=>cameraBlock(X(-8),-4,Z(14),X(-4),-4,Z(14));
  assert.ok(across()<1);
  assert.match(at(-3,-6,11),/pump wheel/);
  use();
  assert.ok(load(SLUICE_KEY));
  assert.equal(across(),1);
  walk(-6,[11,14],[-30,14],[-10,14],[-10,-5],[-10,14],[11,14]);
  assert.equal(at(-8,-6,14),null);
});

test('the original well rope lands off the pillar, and the cellar gate is passable',()=>{
  assert.match(at(14,6,23),/down the well/);
  assert.match(use(),/back up/);
  walk(-6,[16,21],[17,21],[17,18]);
  assert.match(use(),/down the well/);
  walk(6,[-20,-7.5],[-5,-7.5],[-5,-6],[12,-6],[12,1],[14,1]);
});

test('letters, coffer, braziers and door prompts stay on their own floor',()=>{
  assert.match(at(-1.7,10,-6),/royal letter/);
  assert.equal(at(2,-30,-6),null);
  assert.equal(at(23,-30,-8),null);
  assert.equal(at(-32,-30,14),null);
  assert.equal(at(14,26,0),null);
  assert.match(at(14,18,0),/Tide/);
  assert.match(at(23,-6,-5.5),/coffer/);
});

test('the original descent and the Deep Door still reach the Underhall on foot',()=>{
  function move(code, metres) {
    const event = type=>Object.assign(new Event(type),{code,repeat:false});
    window.dispatchEvent(event('keydown'));
    for (let i=0;i<Math.round(metres*60/8);i++) player.update(1/60);
    window.dispatchEvent(event('keyup'));
    for (let i=0;i<45;i++) player.update(1/60);
    tick();
  }
  const near = (x,y,z)=>{
    const target = new THREE.Vector3(X(x),y+1.2,Z(z));
    assert.ok(playerPosition.distanceTo(target)<.45, 'expected '+target.toArray()+' got '+playerPosition.toArray());
  };
  teleport(X(-25),Z(21),6,0);
  move('KeyW',26);
  near(-25,-6,-5);
  move('KeyD',15);
  move('KeyS',19);
  near(-10,-6,14);
  move('KeyA',20);
  assert.match(interact.getPrompt(), /Knock/);
  use();
  move('KeyA',17);
  near(-47,-6,14);
  move('KeyW',28);
  near(-47,-18,-14);
  move('KeyA',5);
  move('KeyS',30);
  near(-52,-30,16);
  move('KeyD',8);
  move('KeyW',3);
  move('KeyD',20);
  near(-24,-30,13);
});

test('underground details share one stone tile and keep four render lights',()=>{
  for (const y of [-30,-6,10]) {
    at(0,y,0);
    illuminate(playerPosition);
    const maps = new Set();
    let lights=0, meshes=0;
    scene.traverseVisible(m=>{
      if (m.isPointLight && m.layers.test(camera.layers)) lights++;
      if (!m.isMesh) return;
      meshes++;
      if (m.material.map?.isDataTexture && !m.material.transparent) {
        assert.ok(m.geometry.attributes.uv);
        maps.add(m.material.map);
      }
    });
    assert.equal(maps.size,1);
    assert.equal(lights,4);
    assert.ok(meshes<105,'static detail should be batched, saw '+meshes);
  }
});
