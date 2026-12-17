import { COURSES } from './route.js';

// Positions are shared by the chart, the terrain's trail mask and the forest.
// Each route visits a landmark or a small vignette. Width is the half-width.
const circuit = COURSES.meadow;
export const PATHS = [
  { width: 2.1, points: [circuit.start, ...circuit.course].map(p => [p.x, p.z]) },
  { width: 3.3, points: [[0,-165],[0,-148],[0,-137],[-4,-128],[-5,-120],[-3,-110],[2,-98],[3,-91],[0,-75],[0,-57]] },
  { width: 2.4, points: [[-17,-128],[-9,-134],[0,-137],[8,-136],[20,-134]] },
  { width: 1.9, points: [[0,-147],[2,-140],[8,-136]] },
  { width: 1.9, points: [[0,-144],[-4,-139],[-9,-134]] },
  { width: 1.9, points: [[-10,-115],[-4,-117],[5,-117],[10,-116],[21,-121],[20,-134]] },
  { width: 1.65, points: [[-146,8],[-151,6],[-156,5],[-158,6]] },
  { width: 1.9, points: [[-38,7],[-58,9],[-75,18],[-96,21],[-114,18],[-133,22],[-142,24]] },
  { width: 2.1, points: [[38,-8],[70,-11],[91,-20],[114,-23],[126,-20],[143,-20],[152,-18],[162,-20]] },
  { width: 1.9, points: [[0,-165],[-5,-184],[-21,-204],[-34,-235],[-30,-268],[-47,-310],[-60,-350],[-97,-391],[-122,-438],[-120,-471]] },
  { width: 1.7, points: [[-5,-184],[16,-198],[45,-195],[55,-209],[60,-240],[102,-279],[111,-340],[152,-398],[192,-420],[238,-467],[290,-540],[322,-614],[343,-646]] },
  { width: 1.9, points: [[-21,-204],[-62,-209],[-99,-195],[-153,-190],[-187,-176],[-222,-178],[-260,-167],[-296,-177],[-370,-150]] },
  { width: 1.8, points: [[-21,48],[-40,66],[-68,81],[-89,116],[-140,160],[-194,227],[-236,274],[-282,346],[-344,400],[-386,456],[-418,528],[-455,563]] },
  { width: 1.7, points: [[30,130],[55,146],[90,180],[137,203],[192,273],[242,322],[260,377],[312,407],[350,450]] },
  { width: 1.8, points: [[175,-6],[201,17],[249,29],[310,71],[356,73],[470,127],[515,144],[592,150],[632,150]] },
  { width: 1.6, points: [[356,73],[407,29],[423,-31],[431,-107],[465,-153],[480,-220]] },
];

const SIZE = 2048;
const pixel = (x, z) => (Math.floor(z) + SIZE / 2) * SIZE + Math.floor(x) + SIZE / 2;

// One byte per square metre. The high half marks paths, the low half
// contact shade. Painting segments once avoids path searches per blade.
export function paintPaths() {
  const data = new Uint8Array(SIZE * SIZE);
  data.fill(100);
  function dab(x, z, radius, shade = false) {
    for (let iz = Math.floor(z - radius); iz <= z + radius; iz++) {
      for (let ix = Math.floor(x - radius); ix <= x + radius; ix++) {
        const d = ((ix + .5 - x) ** 2 + (iz + .5 - z) ** 2) / (radius * radius);
        if (d >= 1) continue;
        const i = pixel(ix, iz);
        if (shade) {
          if (data[i] <= 100) data[i] = Math.min(data[i], 100 - 88 * (1 - d) ** 2);
        } else data[i] = Math.max(data[i], 100 + Math.min(155, 215 * (1 - d)));
      }
    }
  }
  for (const { points, width } of PATHS) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], dx = points[i][0] - x, dz = points[i][1] - z;
      const steps = Math.ceil(Math.hypot(dx, dz) * 1.5);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        dab(x + dx * t, z + dz * t, width * (1.36 + .1 * Math.sin((x + z + (dx + dz) * t) * .61)));
      }
    }
  }
  dab(0,-165,7);
  return { data, size: SIZE, at: (x, z) => data[pixel(x, z)], shade: (x,z,r) => dab(x,z,r,true) };
}

// The chart and the optional minimap trace exactly the paths painted on land.
export function drawPaths(ctx, mx, mz, colour, width) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  for (const {points} of PATHS) {
    ctx.beginPath();
    points.forEach(([x,z],i) => i ? ctx.lineTo(mx(x),mz(z)) : ctx.moveTo(mx(x),mz(z)));
    ctx.stroke();
  }
  ctx.restore();
}
