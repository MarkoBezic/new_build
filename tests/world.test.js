import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorld } from '../src/world.js';
import { terrainHeight } from '../src/terrain.js';
import { PATHS } from '../src/paths.js';
import { DEFS, TRIGGER_R, createPortals } from '../src/portal.js';
import { COURSES, routeDistance } from '../src/route.js';
import { buildLandmarks } from '../src/landmarks.js';
import { buildTrailhead } from '../src/trailhead.js';
import { buildBuilding } from '../src/building.js';
import { buildSite } from '../src/site.js';
import { groundY, SKY_ISLANDS, SHORE } from '../src/zones.js';
import { WRECK } from '../src/world.config.js';
import { createLanterns, lanternState, lanternHint } from '../src/lanterns.js';
import { localLighting, bakeScenery } from '../src/scenery.js';
import { resolveMove, structureFloorY } from '../src/collision.js';

globalThis.document = {
  body: { appendChild() {} },
  createElement: () => ({
    style: {}, appendChild() {}, remove() {},
    getContext: () => ({ fillText() {}, fillRect() {} }),
  }),
};
const world = buildWorld();
buildTrailhead();
buildLandmarks();
const building = buildBuilding();
const { group: site } = buildSite();

function checkStep(x, z) {
  const result = resolveMove(x-.01,z-.01,x,z,groundY(x,z));
  assert.deepEqual(result, {x,z}, 'Obstructed at ' + x + ', ' + z);
}

test('trail centres are marked and walkable, including every metre of the meadow race', () => {
  for (const {points} of PATHS) {
    for (let k=1; k<points.length; k++) {
      const [ax,az] = points[k-1], [bx,bz] = points[k];
      const steps = Math.ceil(4*Math.hypot(ax-bx,az-bz));
      for (let i=0; i<=steps; i++) {
        const x = ax + (bx-ax)*i/steps, z = az + (bz-az)*i/steps;
        checkStep(x,z);
        assert.ok(world.userData.paths.at(x,z)>140, 'unmarked path at ' + x + ', ' + z);
      }
    }
  }
  for (const gate of DEFS)
    assert.ok(routeDistance(gate.x,gate.z,COURSES.meadow) > TRIGGER_R + .5, gate.label);
});

test('campus passage, pier and cave have usable entrances, floors and walls', () => {
  for (let z=-165; z<=16; z+=.25) checkStep(0,z);
  for (let x=145; x<169; x+=.25) checkStep(x,-20);
  assert.equal(resolveMove(170.6,-20,171,-20,0).x,170.6);
  assert.equal(structureFloorY(-145,24,0),.365);
  assert.equal(structureFloorY(-145,27,0),-Infinity);
  assert.ok(WRECK.z-WRECK.x > SHORE + 10);
});

test('warps have free landings and gliding over an arch does not teleport you', () => {
  const player = new THREE.Vector3(), arrivals = [];
  const portals = createPortals(new THREE.Scene(),player,(x,z)=>arrivals.push({x,z}));
  for (const gate of DEFS) {
    const {x,z} = gate.dest;
    checkStep(x,z);
    assert.ok(DEFS.every(p=>Math.hypot(p.x-x,p.z-z) > TRIGGER_R));
    player.set(gate.x,groundY(gate.x,gate.z)+9,gate.z);
    portals.update(3);
    assert.equal(arrivals.length,0);
    player.y -= 7.8;
    portals.update(.01);
    assert.deepEqual(arrivals.pop(),gate.dest);
  }
});

test('player height matches rendered triangles across the moat, tile seams and peaks', () => {
  const tiles = world.children.filter(o=>o.name==='Terrain');
  const ray = new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for (const [x,z] of [[-145,-510],[-145,-509.48],[-128.3,-561.5],[-192.1,-526.51],
    [350.39,-658.7],[256.77,-640.14],[127.8,-626.9],[-223.28,178.99]]) {
    ray.ray.origin.set(x,150,z);
    const [hit] = ray.intersectObjects(tiles,false);
    assert.ok(hit && Math.abs(hit.point.y-terrainHeight(x,z)) < .0001);
  }
  assert.equal(terrainHeight(-145,-510),3);
  for (const {x,z,r,top} of SKY_ISLANDS)
    assert.ok(terrainHeight(x,z) < top - 1.3*r);
});

test('lanterns work in any order, survive a reload and award the shells once', t => {
  const storage = new Map();
  globalThis.localStorage = {getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v)};
  globalThis.requestAnimationFrame = () => {};
  t.mock.method(globalThis,'setTimeout',()=>0);
  let shells=0;
  function visit() {
    const spots=[];
    createLanterns(new THREE.Scene(),{
      audio:{sfx:{note(){},fanfare(){}}},
      interact:{register: spot=>spots.push(spot)},
      shells:{add:amount=>{ shells+=amount; }},
    });
    return spots;
  }
  const first = visit();
  first[2].cb();
  assert.match(lanternHint(),/arch/);
  const next = visit();
  next[0].cb();
  assert.match(lanternHint(),/pond/);
  assert.equal(shells,0);
  next[1].cb();
  next[1].cb();
  for (const spot of visit()) spot.cb();
  assert.equal(shells,25);
  assert.equal(lanternState().size,3);
});

test('scenery batching keeps campus geometry while reducing mesh count', () => {
  function count(root) {
    let meshes=0, vertices=0;
    root.traverse(o=>{
      if (o.isMesh) { meshes++; vertices+=o.geometry.attributes.position.count; }
    });
    return {meshes,vertices};
  }
  for (const group of [building,site]) {
    const before=count(group), after=count(bakeScenery(group));
    assert.ok(after.meshes<16 && after.meshes<before.meshes/10);
    assert.equal(after.vertices,before.vertices);
  }
});

test('the light pool follows nearby emitters and clears unused slots', () => {
  const scene = new THREE.Scene(), group = new THREE.Group();
  scene.add(group);
  group.position.x=100;
  const source = new THREE.PointLight(0xffcc99,12,6);
  source.position.x=2;
  group.add(source);
  const update = localLighting(scene,2);
  const lights = scene.children.filter(o=>o.isPointLight && o.layers.isEnabled(0));
  assert.equal(lights.length,2);
  update(new THREE.Vector3(101,0,0));
  assert.equal(lights[0].position.x,102);
  assert.equal(lights[0].intensity,12);
  group.visible=false;
  update(new THREE.Vector3(101,0,0));
  assert.equal(lights[0].intensity,0);
  group.visible=true;
  update(new THREE.Vector3());
  assert.ok(lights.every(l=>l.intensity===0));
});

test('ground cover remains bounded while travelling and shrinks on performance mode', () => {
  const position = new THREE.Vector3();
  for (const [quality,limit] of [['high',49],['balanced',25],['performance',9]]) {
    for (let k=0;k<3;k++) {
      position.set(160*k,2,210);
      world.userData.updateView(position,quality,350,k);
      assert.equal(world.children.filter(o=>o.isGroup).length,limit);
    }
  }
});
