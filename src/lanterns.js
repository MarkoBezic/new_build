import * as THREE from 'three';
import { load, save } from './persistence.js';
import { ceremony, toast } from './hud.js';
import { bakeScenery } from './scenery.js';

// These can be found in any order. A clue always points to an unlit one.
export const LANTERNS = [
  { id:'gate', x:-2.35, z:-155, name:'Gate', clue:'Look just north of the stone arch at Warden’s Gate.' },
  { id:'pond', x:-153, z:6, name:'Pond', clue:'Follow the west fork to the north bank of the pond.' },
  { id:'hill', x:164, z:-20, name:'Hill', clue:'Follow the east fork past the singing stones and into Hollow Hill.' },
];
export function lanternState() {
  const saved=load('lanterns',[]);
  if (!Array.isArray(saved)) return new Set();
  return new Set(LANTERNS.filter(l=>saved.includes(l.id)).map(l=>l.id));
}
export function lanternHint(lit=lanternState()) {
  return LANTERNS.find(l=>!lit.has(l.id))?.clue ?? 'All three lanterns are burning.';
}

export function createLanterns(scene,{interact,audio,shells}) {
  const lit=lanternState();
  const iron=new THREE.MeshLambertMaterial({color:0x314544});
  const gold=new THREE.MeshLambertMaterial({color:0xd7a946});
  const lamps = LANTERNS.map((loc,index)=>{
    const group=new THREE.Group();
    group.position.set(loc.x,0,loc.z);
    const add=(geo,mat,y)=>{
      const m=new THREE.Mesh(geo,mat);
      m.position.y=y;
      group.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(.27,.5,.34,8),iron,.17);
    add(new THREE.CylinderGeometry(.11,.18,1.05,8),iron,.81);
    for (const y of [.38,1.13,1.36,2.22]) add(new THREE.CylinderGeometry(.33,.33,.08,8),gold,y);
    add(new THREE.CylinderGeometry(.15,.49,.36,8),iron,2.42);
    add(new THREE.OctahedronGeometry(.15),gold,2.69);
    for (let i=0;i<4;i++) {
      const bar=add(new THREE.CylinderGeometry(.035,.035,.86,4),iron,1.79);
      bar.position.x=Math.sin(i*Math.PI/2+.78)*.3;
      bar.position.z=Math.cos(i*Math.PI/2+.78)*.3;
    }
    const heart=add(new THREE.OctahedronGeometry(.245),new THREE.MeshBasicMaterial({color:0x76f1ee}),1.8);
    heart.scale.y=1.55;
    const light=new THREE.PointLight(0xff9e35,0,10);
    light.position.y=1.85;
    group.add(light);
    bakeScenery(group, m=>m!==heart);
    scene.add(group);
    function ignite() {
      heart.material.color.setHex(0xffdb76);
      light.intensity=18;
    }
    if(lit.has(loc.id)) ignite();
    interact.register({
      x: loc.x, z: loc.z, r:4,
      label:()=>lit.has(loc.id)?'Read the lantern inscription':'Light the '+loc.name+' Lantern',
      cb:()=>{
        if (lit.has(loc.id)) { toast(lanternHint(lit),5000); return; }
        lit.add(loc.id);
        save('lanterns',[...lit]);
        ignite();
        audio.sfx.note([330,415,494][index]);
        if(lit.size===LANTERNS.length) {
          shells.add(25,'the lantern walk',{loud:false});
          audio.sfx.fanfare();
          ceremony('The lanterns are alight\nYou earned 25 shells for lighting the way.');
        } else toast(`${loc.name} Lantern  ·  ${lit.size} of 3\n${lanternHint(lit)}`,6800);
      },
    });
    return {heart,loc};
  });
  return {update(t) {
    for(const {heart,loc} of lamps) {
      if(!lit.has(loc.id)) heart.scale.y=1.27+.28*Math.cos(t*2.1);
      heart.rotation.y=t*.65;
    }
  }};
}
