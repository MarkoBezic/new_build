import * as THREE from 'three';
import { combine } from './scenery.js';
import { noiseTile } from './noise.js';
import { mulberry32 } from './daily.js';

// A single seamless ashlar tile for the keep and both dungeons. Project it in
// metres, so courses line up across adjoining walls, piers, stairs and lintels.
let ashlar;
function stoneTile() {
  const size = 256, random = mulberry32(391), grain = noiseTile(size, 753, .24);
  const data = new Uint8Array(size * size * 4);
  const shades = Array.from({length: 32}, () => 209 + random() * 34);
  for (let i = 0; i < grain.length; i++) {
    const y = i >> 8, row = y >> 5, x = ((i & 255) + 32 * (row % 2)) % size;
    const u = x % 64, v = y % 32, n = grain[i] / 255 - .5;
    const edge = Math.min(u, 63-u, v, 31-v) + n * 2.4;
    const bevel = edge < .55 ? .57 : edge < 2 ? (u < 2 || v > 29 ? 1.08 : .8) : 1;
    const value = Math.min(255, (shades[row*4 + (x >> 6)] + n*67) * bevel);
    data.set([value, value, value, 255], i * 4);
  }
  const tile = new THREE.DataTexture(data, size, size);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.magFilter = THREE.LinearFilter;
  tile.colorSpace = THREE.SRGBColorSpace;
  tile.needsUpdate = true;
  return tile;
}

export function bakeStonework(group, materials, exclude) {
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  for (const shadow of [true, false]) {
    const parts = group.children.filter(m => m.isMesh && m !== exclude && m.castShadow === shadow &&
      materials.includes(m.material));
    if (!parts.length) continue;
    const geometry = combine(parts, inverse);
    const { position: p, normal: n } = geometry.attributes;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const flat = Math.abs(n.getY(i)) > .7;
      uv[i*2] = (Math.abs(n.getX(i)) > .7 ? p.getZ(i) : p.getX(i)) / 6;
      uv[i*2+1] = flat ? p.getZ(i) / 8 : p.getY(i) / 5;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const material = new THREE.MeshLambertMaterial({ vertexColors:true, map:ashlar ??= stoneTile() });
    const batch = new THREE.Mesh(geometry, material);
    batch.receiveShadow = true;
    batch.castShadow = shadow;
    for (const part of parts) part.removeFromParent();
    group.add(batch);
  }
}

// Batch identical luminous surfaces without losing their emissive term.
// Only static siblings are eligible. Doors, changing seals and fire effects
// stay independent of the architecture.
export function bakeFixtures(group, materials) {
  group.updateWorldMatrix(true,true);
  const inverse = group.matrixWorld.clone().invert();
  for (const mat of materials) {
    const parts = [];
    group.traverse(m => { if (m.isMesh && m.material === mat) parts.push(m); });
    if (parts.length < 2) continue;
    const mesh = new THREE.Mesh(combine(parts,inverse),mat);
    mesh.receiveShadow = true;
    for (const part of parts) part.removeFromParent();
    group.add(mesh);
  }
}

// Shared normal tile for still underground water. Offset with time rather
// than updating vertices or rendering a second camera for reflections.
let ripple;
export function poolWater(color, repeat) {
  if (!ripple) {
    const size = 128, height = noiseTile(size, 219);
    const normals = new Uint8Array(size*size*4);
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      const at = (i,j) => height[((j+size)%size)*size+(i+size)%size];
      const n = new THREE.Vector3(at(x-1,y)-at(x+1,y),at(x,y-1)-at(x,y+1),62).normalize();
      normals.set([128+127*n.x,128+127*n.y,128+127*n.z,255],4*(y*size+x));
    }
    ripple = new THREE.DataTexture(normals,size,size);
    ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
    ripple.generateMipmaps = true;
    ripple.minFilter = THREE.LinearMipmapLinearFilter;
    ripple.magFilter = THREE.LinearFilter;
  }
  const normalMap = ripple.clone();
  normalMap.repeat.set(repeat,repeat*.72);
  normalMap.needsUpdate = true;
  return new THREE.MeshPhongMaterial({
    color, normalMap, normalScale:new THREE.Vector2(.43,.43),
    specular:0x93d8dc, shininess:48, transparent:true, opacity:.79,
  });
}

// Soft contact at the feet of heavy objects, including on low graphics.
let shade;
export function contactShadows(parent,origin,footprints) {
  if (!shade) {
    const pixels=new Uint8Array(32*32*4);
    for (let i=0;i<1024;i++) {
      const d=Math.hypot(i%32-15.5,(i>>5)-15.5)/16;
      pixels[i*4+3]=Math.round(155*Math.max(0,1-d*d)**2);
    }
    shade=new THREE.DataTexture(pixels,32,32);
    shade.magFilter=shade.minFilter=THREE.LinearFilter;
    shade.needsUpdate=true;
  }
  const tile=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const mat=new THREE.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false});
  const batch=new THREE.InstancedMesh(tile,mat,footprints.length);
  const matrix=new THREE.Matrix4();
  footprints.forEach(([x,y,z,w,d],i)=>{
    matrix.makeScale(w,1,d).setPosition(origin.x+x,y+.012,origin.z+z);
    batch.setMatrixAt(i,matrix);
  });
  parent.add(batch);
}

// Fixed embellishments share primitive geometry and are baked with the room.
// Positions are local to the castle. A frame's +Z points out from the wall.
const box = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
const taper = new THREE.CylinderGeometry(.12, 1, 1, 7);
const ring = new THREE.TorusGeometry(1, .085, 5, 20);
const wedge = new THREE.Shape();
const arc = Math.PI / 26 - .002;
wedge.moveTo(Math.cos(-arc), Math.sin(-arc));
for (const [angle, radius] of [[-arc,1.15], [arc,1.15], [arc,1]]) {
  wedge.lineTo(Math.cos(angle)*radius, Math.sin(angle)*radius);
}
wedge.closePath();
const block = new THREE.ExtrudeGeometry(wedge, { depth:1, bevelEnabled:false });
block.translate(0, 0, -.5);

export function detailing(parent, origin) {
  const root = new THREE.Group();
  root.position.set(origin.x, 0, origin.z);
  parent.add(root);
  const colors = new Map();
  const material = color => {
    if (color.isMaterial) return color;
    if (!colors.has(color)) colors.set(color, new THREE.MeshLambertMaterial({color, flatShading:true}));
    return colors.get(color);
  };
  const glow = new THREE.MeshBasicMaterial({color:0xffdb89});
  const frame = (x,y,z,angle=0) => {
    const g = new THREE.Group();
    g.position.set(x,y,z);
    g.rotation.y = angle;
    root.add(g);
    return g;
  };
  function piece(g, geo, color, x,y,z, w,h,d, angle=0) {
    const part = new THREE.Mesh(geo,material(color));
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.z = angle;
    part.receiveShadow = !part.material.isMeshBasicMaterial;
    part.matrixAutoUpdate = false;
    part.updateMatrix();
    g.add(part);
    return part;
  }
  const bar = (g, ...args) => piece(g,box,...args);
  const drum = (g,color,x,y,z,r,h) => piece(g,cylinder,color,x,y,z,r,h,r);
  const hoop = (g,color,x,y,z,r) => piece(g,ring,color,x,y,z,r,r,r);
  // Segmental arches can spring from a doorway or span two free-standing piers.
  function arch(x,y,z,span,rise,angle=0,depth=.65) {
    const g = frame(x,y,z,angle);
    for (let i=0; i<13; i++) {
      const key = i===6;
      piece(g,block,key ? 0xd6c49e : [0xaaa18c,0x8b887e,0xbeb298][i%3],
        0,0,0, span/2,rise,depth*(key ? 1.24 : 1), (i+.5)*Math.PI/13);
    }
    for (const s of [-1,1]) {
      bar(g,0x776f60,s*.535*span,-.14,0,span*.12,.28,depth+.16);
      bar(g,0xc5b99f,s*.535*span,-.36,0,span*.1,.17,depth+.04);
    }
  }
  function standard(x,y,z,angle=0,cloth=0x792a34) {
    const g = frame(x,y,z,angle);
    bar(g,0x4b3324,0,0,0,2.65,.14,.14);
    bar(g,cloth,0,-1.86,0,2,3.7,.08);
    bar(g,0xd4a255,0,-3.48,.05,2,.09,.04);
    for (const sign of [-1,1]) bar(g,0xd4a255,.88*sign,-1.82,.05,.07,3.62,.04);
    bar(g,0xe2b86b,0,-1.68,.06,.91,.91,.05,Math.PI/4);
    bar(g,cloth,0,-1.68,.1,.61,.61,.04,Math.PI/4);
    bar(g,0xe2b86b,0,-1.68,.14,.27,.27,.05,Math.PI/4);
  }
  function torch(x,y,z) {
    const g = frame(x,y,z);
    drum(g,0x62574f,0,.14,0,.43,.28);
    drum(g,0x342d29,0,1.21,0,.105,1.92);
    for (const h of [.32,1.92]) drum(g,0xb28244,0,h,0,.17,.14);
    drum(g,0x3c3734,0,2.16,0,.34,.3);
    for (let i=-1;i<=1;i++) piece(g,taper,glow,i*.13,2.47,0,.17,i ? .52 : .91,.18,-i*.25);
  }
  return { root, frame, bar, drum, hoop, torch, arch, standard, glow };
}

