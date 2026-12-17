import { mulberry32 } from './daily.js';

// Seamless value noise for the sky and ground. Wrapping the lattice itself
// avoids evaluating four copies of a fractal for every texel at startup.
export function noiseTile(side, seed, grain=0) {
  const random = mulberry32(seed);
  const data = new Uint8Array(side*side), sum = new Float32Array(side*side);
  let total=0;
  for (let size=8, weight=1; size<side; size*=2, weight*=.5) {
    const field = Float32Array.from({length:size*size},random);
    const mask=size-1;
    total+=weight;
    for (let y=0; y<side; y++) {
      const v = y*size/side, j = Math.floor(v);
      const row = j*size, next = ((j+1)&mask)*size;
      const fy = v-j, b = fy*fy*(3-2*fy);
      for (let x=0; x<side; x++) {
        const u = x*size/side, i = Math.floor(u), k = (i+1)&mask;
        const fx = u-i, a = fx*fx*(3-2*fx);
        const top = field[row+i]*(1-a) + field[row+k]*a;
        const bottom = field[next+i]*(1-a) + field[next+k]*a;
        sum[y*side+x] += weight*(top*(1-b)+bottom*b);
      }
    }
  }
  for (let i=0;i<data.length;i++) data[i] = 255*((1-grain)*sum[i]/total + grain*random());
  return data;
}
