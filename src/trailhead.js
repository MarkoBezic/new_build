import * as THREE from 'three';
import { addStructure } from './collision.js';
import { mulberry32 } from './daily.js';
import { bakeScenery } from './scenery.js';
import { terrainHeight } from './terrain.js';

const TAU = Math.PI*2;
const limestone = [0xae9e83,0xa39172,0xc2b398,0x998b75,0xb5aa90];
const slate = 0x384947, brass = 0xddab53, moss = 0x7a893f;
const cube = new THREE.BoxGeometry();
const stone = new THREE.DodecahedronGeometry();
const materials = new Map();
function place(group,geometry,color,x,y,z,w,h,d,angle=0) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({color}));
  const m = new THREE.Mesh(geometry,materials.get(color));
  m.position.set(x,y,z);
  m.scale.set(w,h,d);
  m.rotation.y = angle;
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return m;
}
function lamp(group,x,y,z) {
  const amber = new THREE.Mesh(new THREE.CylinderGeometry(.19,.15,.5,6),
    new THREE.MeshBasicMaterial({color:0xffdc91,toneMapped:false}));
  amber.position.set(x,y,z);
  group.add(amber);
  place(group,cube,slate,x,y-.27,z,.42,.08,.42);
  place(group,new THREE.ConeGeometry(.43,.32,4),slate,x,y+.41,z,1,1,1,Math.PI/4);
  for (const a of [-.16,.16]) for (const b of [-.16,.16])
    place(group,cube,slate,x+a,y,z+b,.04,.56,.04);
  place(group,stone,brass,x,y+.6,z,.095,.14,.095);
  const light = new THREE.PointLight(0xffad4c,8,7);
  light.position.set(x,y,z);
  group.add(light);
}

// Trail signs face the incoming walker. Physical boards avoid overlapping
// distant text, especially on the approach through the gate.
function sign(group,x,z,rows,angle=Math.PI) {
  const post = new THREE.Group();
  post.position.set(x,terrainHeight(x,z),z);
  post.rotation.y=angle;
  group.add(post);
  const h = 1.45 + .4*rows.length;
  place(post,cube,0x523722,0,h/2,0,.18,h,.18);
  place(post,cube,brass,0,h-.13,0,.21,.085,.21);
  rows.forEach((text,i) => {
    const y = h-.45-i*.415;
    place(post,cube,0x684833,0,y,.12,2.5,.38,.12);
    const canvas = document.createElement('canvas');
    canvas.width=512; canvas.height=80;
    const ctx=canvas.getContext('2d');
    ctx.font='bold 46px Georgia, serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#ffedbb';
    ctx.fillText(text,256,40,460);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const label=new THREE.Mesh(new THREE.PlaneGeometry(2.48,.38),
      new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    label.position.set(0,y,.185);
    post.add(label);
  });
}

// Old, partially collapsed stonework frames the first sight of the valley.
export function buildTrailhead() {
  const group = new THREE.Group(), walls = [];
  const random=mulberry32(223);
  const pick = () => limestone[Math.floor(random()*limestone.length)];
  const gateZ=-150, spring=3.7, radius=3.4;
  for (const side of [-1,1]) {
    const x = side*radius;
    for (let i=0; i<6; i++) {
      const w = i===0?1.96:i===5?1.83:1.48+random()*.12;
      place(group,cube,pick(),x,(i+.5)*spring/6,gateZ,w,spring/6-.018,1.84,random()*.04-.02);
    }
    walls.push({x0:x-.88,x1:x+.88,z0:gateZ-.94,z1:gateZ+.94,y0:0,y1:5});
    place(group,cube,slate,x,spring-.15,gateZ,2,.21,2.12);
    place(group,cube,brass,x,spring-.245,gateZ,2.035,.045,2.15);
    // Deep green standards with a gold edge, tails and an inlaid diamond.
    const face = gateZ-1.06;
    place(group,cube,0x115359,x,2.21,face,1.14,2.22,.06);
    for (const edge of [-.5,.5]) {
      place(group,cube,brass,x+edge,2.21,face-.04,.032,2.19,.035);
      place(group,cube,0x115359,x+edge*.57,1,face,.56,.5,.06).rotation.z = edge*.61;
    }
    place(group,cube,brass,x,2.28,face-.055,.6,.6,.05).rotation.z=Math.PI/4;
    place(group,cube,0x115359,x,2.28,face-.09,.45,.45,.05).rotation.z=Math.PI/4;
    place(group,stone,brass,x,2.28,face-.15,.11,.22,.09);
    // Left and right walls end at different heights.
    for (let j=0;j<3;j++) {
      const n = 4-j-(side>0?1:0), xx = side*(4.86+j*1.33);
      for (let i=0;i<n;i++) place(group,cube,pick(),xx,i*.49+.23,gateZ,1.33,.48,1.32,.04*random());
      place(group,stone,moss,xx,n*.49,gateZ,.96,.2,.93);
      walls.push({x0:xx-.66,x1:xx+.66,z0:gateZ-.66,z1:gateZ+.66,y0:0,y1:n*.49});
    }
    for (let i=0;i<64;i++) {
      const a=random()*TAU, r=1.15+random()*2.8;
      const xx=side*(5.65+Math.cos(a)*r), z=gateZ+Math.sin(a)*r;
      if (Math.abs(xx)<3.45 || Math.abs(xx)>8.05) continue;
      const s=.18+random()*.83;
      place(group,stone,i%4? (i%2 ? 0x507638:0x76943d) : pick(),xx,s*.24,z,s,.75*s,s,random()*5);
    }
    for (const [off,dz,h] of [[3.38,2.1,.67],[3.95,9.1,.9],[4.95,-9.8,.8]]) {
      const xx=side*off,z=gateZ-dz;
      place(group,cube,slate,xx,h*.5,z,.56,h,.56);
      place(group,cube,pick(),xx,h,z,.79,.15,.79);
      lamp(group,xx,h+.38,z);
      walls.push({x0:xx-.3,x1:xx+.3,z0:z-.3,z1:z+.3,y0:0,y1:h+1});
    }
  }
  // Individual voussoirs taper toward the opening.
  for (let i=0;i<17;i++) {
    const a=(i+.5)*Math.PI/17, key=i===8;
    const g=new THREE.BoxGeometry(1,1,1), p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const r=radius+p.getY(j)*(key?2.05:1.45);
      const theta=a+p.getX(j)*(Math.PI/17-.003);
      p.setXYZ(j,r*Math.cos(theta),spring+r*Math.sin(theta),-p.getZ(j)*(key?2.29:1.82));
    }
    g.computeVertexNormals();
    place(group,g,key?slate:pick(),0,0,gateZ,1,1,1);
    if (!key && random()>.4)
      place(group,stone,moss,Math.cos(a)*4.12,spring+Math.sin(a)*4.12,gateZ,.58,.22,.95).rotation.z=a-Math.PI/2;
  }
  place(group,cube,brass,0,7.02,gateZ-1.16,.48,.48,.13).rotation.z=Math.PI/4;
  place(group,cube,slate,0,7.02,gateZ-1.25,.29,.29,.08).rotation.z=Math.PI/4;
  // Broken flagstones, a bronze compass rose and paired approach lights.
  for (let i=0;i<35;i++) {
    const x = (i%3-1)*1.17+random()*.24, z=-160+(i/3)*1.38;
    place(group,new THREE.CylinderGeometry(.82,.87,.15,6),pick(),x,-.037,z,.9,1,.83,random()*.5);
  }
  for (let i=0;i<28;i++) {
    const a=i*TAU/28;
    place(group,cube,pick(),Math.sin(a)*3.64,0,-165+Math.cos(a)*3.64,.78,.1,.6,a);
  }
  place(group,new THREE.CylinderGeometry(3.34,3.34,.13,48),0x58605b,0,-.052,-165,1,1,1);
  for(const r of [1.13,2.88,3.12])
    place(group,new THREE.RingGeometry(r-.035,r,64),brass,0,.022,-165,1,1,1).rotation.x=-Math.PI/2;
  for (let i=0;i<8;i++) {
    const a = i*Math.PI/4, l=i%2?1.62:2.7;
    place(group,new THREE.ConeGeometry(.32,l,4),i%2?0xbaa16a:brass,Math.sin(a)*l*.5,.032,-165+Math.cos(a)*l*.5,1,1,.03)
      .rotation.set(Math.PI/2,a,0,'YXZ');
  }
  sign(group,-2.95,-144,['← Hollow Hill','Campus ↑','The Pond →']);
  sign(group,3.55,-174,['Northkeep ↑','Fairy Ring →'],0);
  addStructure({x:0,z:gateZ,r:25,walls,cameraSolids:[{x0:-3.5,x1:3.5,z0:gateZ-1,z1:gateZ+1,y0:6.1,y1:8.25}]});
  return bakeScenery(group);
}
