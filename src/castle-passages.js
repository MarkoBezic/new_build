import * as THREE from 'three';
import { load, save } from './persistence.js';
import { bakeScenery } from './scenery.js';
import { detailing } from './stonework.js';
import { addStructure } from './collision.js';
import { toast } from './hud.js';

// Each pair starts at the lower latch. The other end offers a clue until
// someone opens it from below. Positions are on the wall, facing the room.
const north = Math.PI, south = 0, east = Math.PI/2, west = -east;
const end = (room, x, y, z, angle) => ({room, x, y, z, angle});
export const PASSAGES = [
  { id:'vestry', name:'Mourning stair', action:'Turn the seal', style:'stone',
    lower:end('Crypt',32,-6,-3.5,west), upper:end('Wine cellar',17,6,1,west),
    hint:'A funeral seal. Its twin is cut into the east wall between two tombs.' },
  { id:'folio', name:'Scribe’s stair', action:'Pull the blue volume', style:'shelf',
    lower:end('Archive',54,-30,50,north), upper:end('Royal library',-8.6,18,10,north),
    hint:'One blue volume is missing. The last librarian took it to the Archive below.' },
  { id:'hoist', name:'Coal hoist', action:'Free the winch', style:'hoist',
    lower:end('Forge',68,-30,1,west), upper:end('Kitchen',-13,10,-14,south),
    hint:'The chain is taut. Someone left the brake on in the Forge.' },
  { id:'watch', name:'Watch ladder', action:'Unhook the ladder', style:'ladder',
    lower:end('Fungal Grotto',-68,-30,-53,east), upper:end('North rampart',-23,13.2,-35.75,south),
    hint:'Cold air rises through the hatch. Green spores cling to the latch.' },
  { id:'tide', name:'Overflow shaft', action:'Turn the sluice wheel', style:'wheel',
    lower:end('Sump',-68,-30,48,east), upper:end('Cistern',21,-6,30,north),
    hint:'The wheel turns from below. A pipe leads west into the Sump.' },
];

const key = route => 'castle:passage:' + route.id;
export const passageOpen = route => !!load(key(route),false);
export const SLUICE_KEY = 'castle:sluice';

// Common brass diamond, different physical mechanisms. Only the small seals
// stay outside the static batch so both ends can change colour together.
function mechanism(detail, point, style, seal) {
  const { frame, bar, hoop } = detail;
  const g = frame(point.x,point.y,point.z,point.angle);
  const iron=0x393737, brass=0xc89247, oak=0x644126;
  const hatch = point.y === 13.2;
  if (hatch) {
    for (let i=-2;i<=2;i++) bar(g,oak,.38*i,.035,1,.36,.07,1.8);
    for (const s of [-1,1]) bar(g,iron,s*.68,.09,1,.14,.06,1.82);
    bar(g,iron,0,.49,.04,1.64,.44,.1);
  } else {
    bar(g,style==='shelf'?oak:0x373433,0,1.5,.055,2.24,3,.11);
    for (const s of [-1,1]) {
      bar(g,style==='shelf'?oak:0x8c8476,1.18*s,1.55,.18,.24,3.1,.36);
      bar(g,brass,1.18*s,2.79,.19,.27,.14,.39);
    }
    bar(g,0x63564b,0,3.04,.24,2.76,.23,.46);
    if (style === 'shelf') {
      for (let row=0;row<4;row++) {
        bar(g,oak,0,row*.66+.2,.25,2.14,.1,.46);
        for (let i=-4;i<=4;i++) {
          const special = row===2 && i===0;
          const h = special ? .56 : .34+((row+i+5)*7%5)*.045;
          bar(g,special ? 0x468dcc : [0x702d25,0xa88a52,0x2c4b40,0x483333][(i+row+4)%4],
            i*.22,row*.66+.25+h/2,special ? .41 : .28,.2,h,.3);
        }
      }
    } else if (style === 'ladder') {
      for (const s of [-1,1]) bar(g,oak,.46*s,1.64,.27,.14,3.28,.17);
      for (let i=0;i<8;i++) bar(g,brass,0,.36+i*.38,.27,.92,.086,.12);
    } else if (style === 'stone') {
      for (let i=0;i<6;i++) bar(g,i%2 ? 0x726e68 : 0x847e72,0,.26+i*.49,.2,2.06,.47,.23);
      bar(g,0x514b46,0,1.63,.33,.94,.94,.12,Math.PI/4);
    } else {
      for (let i=-3;i<=3;i++) bar(g,style==='hoist'?oak:iron,i*.3,1.49,.23,.18,2.9,.14);
      for (let i=0;i<4;i++) bar(g,brass,0,1.6,.36,.09,1.42,.095,i*Math.PI/4);
      hoop(g,brass,0,1.6,.38,.65);
      if (style==='hoist') {
        for (const s of [-1,1]) bar(g,iron,s*.82,1.55,.35,.085,3.06,.14);
        bar(g,oak,0,.36,.4,2.17,.3,.24);
      }
    }
  }
  const y = hatch ? .47 : style === 'shelf' ? 1.85 : 1.6;
  bar(g,brass,0,y,.48,.46,.46,.15,Math.PI/4);
  const stone = bar(g,seal,0,y,.58,.28,.28,.09,Math.PI/4);
  stone.matrixAutoUpdate = true;
}

// Run once per pair, sharing the saved latch and the two seals, even if
// localStorage is disabled for the rest of this session.
export function installPassages(scene, { origin, playerPosition, interact, audio, teleport }) {
  const floors = new Map(), walls = [];
  function fixtures(y) {
    if (!floors.has(y)) floors.set(y, detailing(scene, origin));
    return floors.get(y);
  }
  for (const route of PASSAGES) {
    let open = passageOpen(route);
    const seal = new THREE.MeshBasicMaterial({color:open ? 0x71ffda : 0xffbd55});
    for (const from of [route.lower, route.upper]) {
      const below = from === route.lower;
      const to = below ? route.upper : route.lower;
      mechanism(fixtures(from.y), from, route.style, seal);
      const dx = Math.sin(from.angle), dz = Math.cos(from.angle);
      const x = origin.x + from.x, z = origin.z + from.z;
      if (from.y !== 13.2) {
        const alongX = Math.abs(dx) > .5;
        const w = alongX ? .32 : 1.3, d = alongX ? 1.3 : .32;
        walls.push({ x0:x+.32*dx-w, x1:x+.32*dx+w, z0:z+.32*dz-d, z1:z+.32*dz+d,
          y0:from.y, y1:from.y+3.2 });
      }
      interact.register({
        x:x+.6*dx, z:z+.6*dz, r:2.75,
        // playerPosition is the camera target (feet + 1.2 or + 1.75).
        when:() => Math.abs(playerPosition.y-from.y-1.5)<1.25 &&
          (playerPosition.x-x)*dx+(playerPosition.z-z)*dz > .25,
        label:() => open ? '◆ '+route.name+' → '+to.room
          : below ? route.action+' → '+to.room : 'Inspect the amber seal',
        cb:() => {
          if (!open && !below) {
            audio.sfx.plink();
            toast(route.hint, 4800);
            return;
          }
          const first = !open;
          if (first) {
            open = true;
            save(key(route),true);
            seal.color.setHex(0x71ffda);
            audio.sfx.bell();
          }
          audio.sfx.grind();
          // Face into the destination, close enough to take the return trip.
          teleport(origin.x+to.x+2.8*Math.sin(to.angle), origin.z+to.z+2.8*Math.cos(to.angle),
            to.y, to.angle+Math.PI);
          toast(first ? route.name+' opened both ways.\n'+from.room+' ↔ '+to.room+' · Saved in Story'
            : route.name+' · '+to.room, first ? 5000 : 2400);
        },
      });
    }
  }
  addStructure({ x:origin.x, z:origin.z, r:120, walls });
  for (const {root} of floors.values()) bakeScenery(root, m => !m.matrixAutoUpdate);
  return () => {
    for (const [y, {root}] of floors) root.visible = Math.abs(playerPosition.y-y) < 9;
  };
}
