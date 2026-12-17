import * as THREE from 'three';
import { mulberry32 } from './daily.js';
import { terrainHeight, fbm } from './terrain.js';
import { LANDMARKS, WORLD_R, OCEAN } from './world.config.js';
import { addStructure } from './collision.js';
import { combine } from './scenery.js';

const TAU = 2 * Math.PI;
const protectedSites = [
  [60,-240,7], [-222,-178,7], [242,322,8], [-318,-418,5], [152,-398,5],
  [-418,102,7], [90,180,6], [480,-220,14], [-120,340,6], [350,450,6],
  [-60,-350,6], [520,380,6], [45,-195,5], [-150,-60,5], [-178,38,5],
  [80,110,5], [-88,228,5], [88,-280,9], [126,-322,8],
];
const clearings = Object.values(LANDMARKS).map(({x,z,exclR}) => [x,z,exclR]).concat(protectedSites);
function reserved(x,z) {
  return clearings.some(([cx,cz,r]) => (cx-x)**2 + (cz-z)**2 < r*r);
}

// Build one coloured mesh per species. Every tree uses a single instance,
// including the trunk, boughs and crown.
function treeShape(broadleaf, lod) {
  const parts = [], random = mulberry32(broadleaf ? 314 : 112);
  function part(geometry, color, x,y,z, sx,sy,sz, tilt = 0) {
    const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({color}));
    m.position.set(x,y,z);
    m.scale.set(sx,sy,sz);
    m.rotation.z = tilt;
    m.updateMatrixWorld();
    parts.push(m);
  }
  part(new THREE.CylinderGeometry(.16,.46,8,lod ? 4 : 7,1,true),0x995639,0,3.4,0,1,1,1);
  if (broadleaf) {
    if (!lod) for (let i=0; i<3; i++) {
      const a = i*2.1;
      part(new THREE.CylinderGeometry(.08,.21,3.8,5,1,true),0x995639,Math.cos(a),5,Math.sin(a),1,1,1,-.61);
      parts.at(-1).rotation.order='YXZ';
      parts.at(-1).rotation.y=-a;
      parts.at(-1).updateMatrixWorld();
    }
    const lobes = lod ? 3 : 7;
    for (let i=0; i<lobes; i++) {
      const a = i*2.4, r = i===0 ? 0 : lod ? 1.8 : 2.25;
      const geo = new THREE.IcosahedronGeometry(1, i===0 && !lod ? 1 : 0);
      const y = i===0 ? 9.8 : 6.8 + random()*1.9;
      part(geo, i===0 ? 0xfff6c5 : (i%2 ? 0xcfd9b2 : 0xafbf90),
        Math.cos(a)*r,y,Math.sin(a)*r, i===0 ? 3.6 : 2.55,2.5+random(),2.6,random()-.5);
    }
  } else {
    const layers = lod ? 3 : 6;
    for (let i=0; i<layers; i++) {
      const t = i/(layers-1), radius = (1-t*.6)*3.8, h = 6.6-2*t;
      const geo = new THREE.ConeGeometry(radius,h,lod ? 6 : 12,1,false);
      const p = geo.attributes.position;
      // Alternate long and short sprays. Identical seam vertices stay joined.
      for (let j=0; j<p.count; j++) {
        const x=p.getX(j), z=p.getZ(j);
        if (x*x+z*z < .001) continue;
        const a = Math.atan2(x,z), stretch = .9 + .16*Math.cos(a*6) + .09*Math.sin(a*3+i);
        p.setXYZ(j,x*stretch,p.getY(j)+.42*Math.cos(6*a)+.29*Math.sin(a*3+i),z*stretch);
      }
      geo.rotateY(i*1.65);
      geo.computeVertexNormals();
      const color = new THREE.Color(0x9bb4a9).lerp(new THREE.Color(0xf6f5bc),t);
      part(geo,color,0,3.35+t*7.9+h*.5,0,1,1,1,(random()-.5)*.095);
    }
  }
  return combine(parts);
}

const dummy = new THREE.Object3D(), tint = new THREE.Color();
function instances(parent, geometry, material, entries, shadow) {
  const mesh = new THREE.InstancedMesh(geometry,material,entries.length);
  for (let i=0; i<entries.length; i++) {
    const {x,y,z,w,h,ry,color} = entries[i];
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,ry,0);
    dummy.scale.set(w,h,w);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
    mesh.setColorAt(i,tint.set(color));
  }
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}

const TILE = 96;
const pine = [0x43836a,0x427361,0x55926d,0x377762,0x729f69];
const deciduous = [0x93b752,0xb6bc49,0xe9ac41,0x87ae48,0xb7ca5c,0xd77c37];
const grasses = [0x9bad49,0x80a345,0xb7bc58,0x6e9740,0xb6b065];

export function growForest(parent, paths) {
  const random = mulberry32(73411), tiles = new Map(), occupied = new Set();
  const material = new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const shapes = [false,true].map(b => [treeShape(b,false),treeShape(b,true)]);
  function tree(x,z,broadleaf,scale,colour) {
    const key = Math.floor(x/TILE)+','+Math.floor(z/TILE);
    if (!tiles.has(key)) tiles.set(key, {x:(Math.floor(x/TILE)+.5)*TILE,z:(Math.floor(z/TILE)+.5)*TILE,trees:[[],[]],walls:[]});
    const tile = tiles.get(key), palette = broadleaf ? deciduous : pine;
    const y = terrainHeight(x,z), w = scale*(.83+.34*random());
    tile.trees[+broadleaf].push({ x,y,z,w,h:scale,ry:random()*TAU,color:colour ?? palette[Math.floor(random()*palette.length)] });
    const r = .34*w;
    tile.walls.push({x0:x-r,x1:x+r,z0:z-r,z1:z+r,y0:y-.4,y1:y+6*scale});
    paths.shade(x,z,4.3*w);
    occupied.add(Math.floor(x/4)+','+Math.floor(z/4));
  }

  // Framing groves at the trailhead, with a gap to each destination.
  for (const [x,z,b,s,c] of [
    [-7.8,-166,0,1.22], [8.4,-164,1,1.12,0xf9ad3c], [-6.6,-155,1,.87,0xe8a63b],
    [9.7,-159,0,1.14], [-16,-144,0,1.38], [16,-148,1,1.1], [16,-156,0,1.53],
    [-18,-150,0,1.55], [-15,-161,0,1.08], [13,-168,0,1.49], [-9.5,-142,0,.95],
    [7.7,-145,1,.73,0xb7bb3c], [-11,-125,1,1.14], [8,-127,0,1.14],
    [12,-113,1,1.26], [-13,-109,0,1.44], [8,-104,0,1.19],
    [-18,-135,0,.85], [14,-136,0,.8], [-177,10,1,1.19], [-180,25,0,1.44],
    [-169,35,1,1.11], [-149,38,0,1.23], [-159,3,0,.81], [-136,12,1,.97],
    [151,-40,0,1.33], [135,-3,0,1.08], [132,-37,1,1.08],
  ]) tree(x,z,!!b,s,c);

  for (let i=0; i<16300; i++) {
    const a = random()*TAU;
    const r = i<1450 ? 62+Math.sqrt(random())*178 : Math.sqrt(random())*WORLD_R;
    const x = Math.cos(a)*r, z = Math.sin(a)*r;
    if (r<66 || z-x>OCEAN.coast-OCEAN.beachWidth-3 || reserved(x,z)) continue;
    const cover = fbm(x*.013,z*.013,2);
    if (cover < .26 + random()*.22 || paths.at(x,z)>100) continue;
    if (paths.at(x+2,z)>100 || paths.at(x-2,z)>100 || paths.at(x,z+2)>100 || paths.at(x,z-2)>100) continue;
    const gx=Math.floor(x/4), gz=Math.floor(z/4);
    let blocked = false;
    for (let dx=-1; dx<=1; dx++) for (let dz=-1; dz<=1; dz++)
      if (occupied.has((gx+dx)+','+(gz+dz))) blocked = true;
    if (!blocked) tree(x,z,random()<.30,.57+random()*.85);
  }
  const cells = [];
  for (const tile of tiles.values()) {
    addStructure({x:tile.x,z:tile.z,r:TILE*.72+7,walls:tile.walls});
    tile.trees.forEach((entries,type) => {
      if (!entries.length) return;
      const mesh = instances(parent,shapes[type][0],material,entries,true);
      mesh.name = type ? 'Aspens' : 'Firs';
      cells.push({ mesh, type });
    });
  }
  const updateGroundCover = groundCover(parent,paths);
  return {update(position, quality, distance, time) {
    for (const {mesh,type} of cells) {
      const sphere = mesh.boundingSphere;
      const d = sphere.center.distanceToSquared(position);
      mesh.visible = d < (distance + sphere.radius)**2;
      if (mesh.visible) mesh.geometry = shapes[type][d < (sphere.radius + (quality==='performance'?50:105))**2 ? 0 : 1];
    }
    updateGroundCover(position,quality,time);
  }};
}

function tuftShape() {
  const p = [], c = [], random = mulberry32(621);
  for (let i=0;i<11;i++) {
    const a = i*2.4, r = random()*.39, x = Math.cos(a)*r, z = Math.sin(a)*r;
    const dx = Math.sin(a)*.057, dz = -Math.cos(a)*.057;
    p.push(x-dx,-.06,z-dz, x+dx,-.06,z+dz, x*1.65,.19+random()*.41,z*1.65);
    c.push(.31,.38,.2, .31,.38,.2, 1.35,1.27,1.02);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.computeVertexNormals();
  return g;
}

// A small moving window of deterministic patches. Recycle GPU resources on
// long walks. Density falls with distance in the shader to hide tile edges.
function groundCover(parent,paths) {
  const chunk = 32, active = new Map();
  const tuft = tuftShape(), pebble = new THREE.IcosahedronGeometry(.39,0);
  const grass = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const debris = new THREE.MeshLambertMaterial({flatShading:true});
  const wind = {value:0}, range = {value:55};
  grass.onBeforeCompile = shader => {
    shader.uniforms.breeze = wind;
    shader.uniforms.grassRange = range;
    shader.vertexShader = 'uniform float breeze, grassRange;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float sway = sin(dot(root,vec2(.68,.35)) + breeze);
      transformed.x += sway * max(0., position.y) * .17;
      transformed.y *= 1. - smoothstep(grassRange*.68,grassRange,length(cameraPosition.xz-root));
    `);
  };
  function patch(ix,iz) {
    const random = mulberry32(Math.imul(ix,61217)^Math.imul(iz,41729)^37234);
    const blades = [], stones = [], group = new THREE.Group();
    for (let i=0;i<495;i++) {
      const x = (ix+random())*chunk, z = (iz+random())*chunk;
      if (Math.hypot(x,z+165)<4.5 || Math.abs(x)<39 && z>-61 && z<49 || z-x>1015 || Math.hypot(x,z)>WORLD_R ||
          Math.max(Math.abs(x+120),Math.abs(z+520))<47 || Math.hypot(x+400,z+150)<54 ||
          Math.hypot(x-350,z+650)<190 || Math.hypot(x-650,z-150)<68 ||
          Math.hypot((x+160)/20,(z-20)/13)<1 || Math.hypot(x-163,z+20)<13) continue;
      const trail = paths.at(x,z), y = terrainHeight(x,z);
      const ry = random()*TAU, s = random(), lush = fbm(x*.19,z*.19,2);
      if (trail<125 && lush>.28) {
        const h = .46+s*.9;
        blades.push({x,y:y-.02,z,ry,w:h*1.08,h,color:grasses[i%grasses.length]});
        if (lush>.62 && random()<.4) {
          const color = i%3 ? 0xffdc67 : 0xfff6d9;
          stones.push({x,y:y+.29*h,z,ry,w:.18*h,h:.16*h,color});
        } else if (s>.93) {
          stones.push({x,y:y+.08,z,ry,w:1.3,h:1+random(),color:0x60823c});
        }
      } else if (random()<.24) {
        const w = (trail>165?.08:.3)+s*(trail>165?.22:1.05);
        stones.push({x,y:y+.03*w,z,ry,w,h:w*.55,color:i%2?0x8e836f:0xafa28b});
      }
    }
    if (blades.length) instances(group,tuft,grass,blades,false);
    if (stones.length) instances(group,pebble,debris,stones,false);
    parent.add(group);
    return group;
  }
  let lastKey;
  return (position,quality,time) => {
    wind.value = time*1.7;
    const x = Math.floor(position.x/chunk), z = Math.floor(position.z/chunk);
    const radius = quality==='performance'?1:quality==='high'?3:2;
    const key = [x,z,radius].join(',');
    if (key===lastKey) return;
    lastKey=key;
    range.value=chunk*radius;
    const needed = new Set();
    for (let i=x-radius;i<=x+radius;i++) for (let j=z-radius;j<=z+radius;j++) {
      const id = i+','+j;
      needed.add(id);
      if (!active.has(id)) active.set(id,patch(i,j));
    }
    for (const [id,group] of active) if (!needed.has(id)) {
      for (const mesh of group.children) mesh.dispose();
      group.removeFromParent();
      active.delete(id);
    }
  };
}
