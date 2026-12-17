import * as THREE from 'three';
import { mulberry32 } from './daily.js';
import { bakeScenery } from './scenery.js';
import { addStructure } from './collision.js';
import { currentSeason } from './seasons.js';
import { WATER_Y, pondPoint } from './pond.js';

const rock = new THREE.DodecahedronGeometry(), box = new THREE.BoxGeometry();
const mats = new Map(), TAU = Math.PI*2;
function part(group, geo, hex, x,y,z, w,h,d, ry=0) {
  if (!mats.has(hex)) mats.set(hex,new THREE.MeshLambertMaterial({color:hex}));
  const m = new THREE.Mesh(geo,mats.get(hex));
  m.position.set(x,y,z);
  m.scale.set(w,h,d);
  m.rotation.y=ry;
  m.castShadow=m.receiveShadow=true;
  group.add(m);
  return m;
}

function buildPond(parent) {
  const g = new THREE.Group(), random = mulberry32(511);
  const winter = currentSeason()==='winter';
  g.name='The Pond';
  parent.add(g);
  // Depth-coloured shallows share one continuous rim with winter ice.
  const vertices = [-160,WATER_Y,20], colors = [], indices = [];
  new THREE.Color(winter?0x7da7bd:0x15546b).toArray(colors);
  const count=96;
  for (let j=0;j<3;j++) for (let i=0;i<count;i++) {
    const [x,z]=pondPoint(i*TAU/count,[.6,.89,1][j]);
    vertices.push(x,WATER_Y,z);
    const c=new THREE.Color((winter?[0x93b7cd,0xc1dbe2,0xe3eff0]:[0x267c8b,0x59abaa,0x9fc4a5])[j]);
    c.multiplyScalar(.95+random()*.1).toArray(colors,colors.length);
    const a=1+j*count+i, b=1+j*count+(i+1)%count;
    if (j===0) indices.push(0,b,a);
    else indices.push(a-count,b,a,a-count,b-count,b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const water=new THREE.Mesh(geo,new THREE.MeshPhongMaterial({
    vertexColors:true,shininess:winter?55:110,specular:0xbaddf4,emissive:winter?0x182633:0x032032,
  }));
  water.receiveShadow=true;
  g.add(water);
  const reed=new THREE.CylinderGeometry(.014,.044,1,4);
  const leaf=new THREE.CylinderGeometry(1,1,1,9);
  for(let i=0;i<185;i++) {
    const a=random()*TAU, [x,z]=pondPoint(a,1+random()*.11);
    if ((x>-148 && z>21 && z<27) || (x>-154 && z<15 && Math.hypot(x+150,z-12)<2.9) || Math.hypot(x+160,z-34)<2) continue;
    const s=.23+random()**3*1.25;
    part(g,rock,i%2 ? 0x777b72:0x9a9382,x,s*.24,z,s,s*.64,s*.87,a);
    if (i%5!==0) continue;
    for(let n=0;n<13;n++) {
      const [rx,rz]=pondPoint(a+.1*random(),.96+.14*random());
      const h=.37+random()*1.06;
      part(g,reed,n%2?0x818b42:0x5a742f,rx,h*.5,rz,1,h,1).rotation.x=random()*.44-.22;
    }
    if (!winter) for(let n=0;n<4;n++) {
      const [lx,lz]=pondPoint(a+.17*random(),.73+.21*random());
      part(g,leaf,0x739747,lx,.16+random()*.014,lz,.31,.017,.23,a);
      if (n===0) part(g,rock,0xffc6ac,lx,.23,lz,.14,.1,.14);
    }
  }
  // A solid timber pier. Leave the stone-skipping stance at (-145,24) open.
  for(let i=0;i<19;i++) {
    part(g,box,i%3?0x926540:0xaa8053,-139.2-i*.48,.285,24,.46,.16,2.55,random()*.016);
  }
  for (const side of [-1,1]) {
    part(g,box,0x513824,-143.5,.18,24+side*.96,9.2,.25,.2);
    for (const x of [-140,-144,-147.65]) {
      part(g,leaf,0x513824,x,.36,24+side*1.27,.155,1.33,.155);
      part(g,leaf,0xb89d70,x,.9,24+side*1.27,.17,.14,.17);
    }
  }
  addStructure({x:-144,z:24,r:13,floors:[{x0:-148.1,x1:-139,z0:22.72,z1:25.28,top:.365}]});
  bakeScenery(g);
}

function buildHollowHill(parent) {
  const g = new THREE.Group(), random=mulberry32(321);
  g.name='Hollow Hill';
  parent.add(g);
  const walls=[], palette=[0x635d60,0x7f776d,0x575662,0x91897a,0x706d66];
  const colour=()=>palette[Math.floor(random()*palette.length)];
  function core(x0,x1,z0,z1,y0,y1) {
    walls.push({x0,x1,z0,z1,y0,y1});
    part(g,box,0x383641,(x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,x1-x0,y1-y0,z1-z0);
  }
  // Connected, dark rock shell surrounds a real open chamber. The easterly
  // face is closed, the western approach stays clear of the five notes.
  core(154,174,-33,-26,-.8,10);
  core(154,174,-14,-7,-.8,10);
  core(171,174,-26,-14,-.8,10);
  core(154,174,-26,-14,8,11);
  for (let i=0;i<35;i++) {
    const x=160+random()*10,z=-29+random()*18;
    const height=14+random()*11-Math.abs(z+20)*.5;
    part(g,rock,colour(),x,11,z,5+random()*3,height-10,5+random()*3,random()*TAU);
  }
  for (const side of [-1,1]) {
    for (let i=0;i<14;i++) {
      const x=154+random()*20, z=-20+side*(10+random()*3);
      const h=4+random()*9;
      part(g,rock,colour(),x,h*.41,z,3.6,h*.76,3.8,random()*TAU);
      part(g,rock,0x637543,x,h*1.01,z,2.9,h*.2,3.2,random()*TAU);
    }
    for(let j=0;j<24;j++){
      const x=154+random()*17, z=-20+side*6.65;
      part(g,rock,colour(),x,random()*7,z,2.7,3.3,1.1+random()*1.5,random()*.22);
    }
    for (let i=0;i<10;i++) {
      const s=.48+random()*.8;
      part(g,rock,colour(),151+random()*7,s*.32,-20+side*(12+random()*6),s*2,s,s*1.4,random());
    }
  }
  for(let i=0;i<19;i++) {
    const a=i*Math.PI/18, x=154.5+random();
    part(g,rock,colour(),x,Math.sin(a)*8.4,-20+Math.cos(a)*7.35,2.65,2+random(),2.3,a);
  }
  for(let i=0;i<35;i++) {
    const tall=1+random()*2.7;
    part(g,new THREE.ConeGeometry(.36+random()*.6,tall,5),0x544e56,155+random()*15,8-tall*.35,-25+random()*10,1,1,1).rotation.x=Math.PI;
  }
  for (let i=0;i<42;i++) {
    const a=random()*TAU, x=170+Math.cos(a)*1.7, z=-20+Math.sin(a)*7;
    part(g,rock,colour(),x,random()*10,z,2.4,2.5,2.1,a);
  }
  const crystals = new THREE.MeshBasicMaterial({color:0x97efff});
  for (const [x,z] of [[157,-24],[161,-16],[167,-21],[169,-19],[165,-23]]) {
    for(let i=0;i<5;i++) {
      const m=new THREE.Mesh(new THREE.OctahedronGeometry(.31),crystals);
      m.scale.y=2+random()*5;
      m.position.set(x+random(),.44,z+random());
      m.rotation.z=random()-.5;
      g.add(m);
    }
    const light=new THREE.PointLight(0x56bdff,10,9);
    light.position.set(x,1.85,z);
    g.add(light);
  }
  addStructure({x:164,z:-20,r:32,walls});
  bakeScenery(g);
}

export function buildLandmarks() {
  const group=new THREE.Group();
  buildPond(group);
  buildHollowHill(group);
  return group;
}
