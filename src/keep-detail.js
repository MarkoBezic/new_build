import { detailing } from './stonework.js';

// Northkeep's household. All measurements include the storey height and
// furniture tops, so props sit on the same surfaces the player sees.
export function furnishKeep(group, origin) {
  const { root, frame, bar, drum, glow, standard, arch } = detailing(group, origin);
  const brass = 0xc49349, walnut = 0x523222, linen = 0xe2cfaa, iron = 0x393438;
  const candle = (x,y,z) => {
    drum(root,brass,x,y+.045,z,.17,.09);
    drum(root,linen,x,y+.27,z,.075,.38);
    drum(root,glow,x,y+.53,z,.043,.14);
  };
  // Outer gate, vaulted entry and recessed cross-mullioned windows.
  arch(0,9.42,39,5.15,2.52);
  arch(-25,9.64,20,4.2,1.7);
  arch(0,14,11.13,6,2.84);
  for (const x of [-12,-5,5,12]) for (const y of [12.5,20.5,28.5]) {
    const g = frame(x,y,11.16);
    bar(g,0x605854,0,1.7,.04,.14,3.44,.2);
    bar(g,0x605854,0,2.25,.04,2.46,.15,.2);
    for (const s of [-1,1]) bar(g,0xb3a792,s*1.29,1.7,0,.19,3.5,.32);
    bar(g,0xd3c5a7,0,-.1,.06,3.02,.22,.55);
    bar(g,0x85796b,0,3.52,.01,2.9,.26,.39);
  }
  // Trestles, individual places, a salt cellar and the unfinished feast.
  const hall = frame(0,10,0);
  bar(hall,0x852930,3,1.065,-2,2.82,.026,13.96);
  for (const x of [1.78,4.22]) bar(hall,brass,x,1.084,-2,.07,.014,13.94);
  for (const side of [-1,1]) {
    const seat = 3+5.4*side;
    for (const z of [-8,-2,4]) bar(hall,walnut,seat,.21,z,.76,.42,.32);
    for (let i=0; i<6; i++) {
      const x = 3+3.22*side, z = -7.68+i*2.22;
      drum(hall,0xb39769,x,1.079,z,.47,.055);
      drum(hall,linen,x,1.114,z,.41,.024);
      const goblet = x-.45*side;
      drum(hall,brass,goblet,1.09,z+.54,.115,.065);
      drum(hall,brass,goblet,1.19,z+.54,.045,.18);
      drum(hall,brass,goblet,1.35,z+.54,.132,.21);
      drum(hall,0x561f27,goblet,1.46,z+.54,.112,.012);
    }
  }
  for (const z of [-7,-2,2.6]) {
    candle(3,11.08,z);
    for (const x of [2.42,3.58]) candle(x,11.08,z+.4);
  }
  for (const z of [-7,1]) bar(hall,iron,4,6.4,z,.075,2.45,.075);
  for (const z of [-10,-2,6]) {
    bar(hall,walnut,3,7.32,z,22.95,.64,.48);
    for (const s of [-1,1]) bar(hall,walnut,2.75+10.33*s,6.32,z,.37,3.48,.38,s*.92);
  }
  for (const x of [-6,-1,12]) standard(x,16.9,-13.78);
  for (const x of [-1.55,1.55]) bar(hall,brass,x,.04,7.7,.09,.02,4.35);
  // Both fireplaces have open fireboxes, stone jambs and a chimney breast.
  for (const [x,z,angle,w] of [[7,-14,0,5.4],[-17,-4,Math.PI/2,3.5]]) {
    const g = frame(x,10,z,angle);
    bar(g,iron,0,1.25,.16,w,2.5,.31);
    bar(g,0x65574b,0,.12,.83,w+.52,.24,1.6);
    for (const s of [-1,1]) bar(g,0x88796a,s*(w/2-.24),1.28,.69,.56,2.5,1.34);
    bar(g,0xb29b7c,0,2.57,.79,w+.64,.39,1.58);
    bar(g,0x75685b,0,5.19,.55,w,4.86,1.08);
    for (const y of [3.06,6.93]) bar(g,0x947f6c,0,y,.66,w+.29,.21,1.13);
    bar(g,brass,0,4.72,1.13,1.48,1.48,.13,Math.PI/4);
    bar(g,0x762937,0,4.72,1.21,1.14,1.14,.1,Math.PI/4);
    bar(g,brass,0,4.72,1.3,.53,.53,.12,Math.PI/4);
    for (let i=-3;i<=3;i++) {
      const h = .52+((i+3)*7%5)*.2;
      bar(g,glow,i*w*.09,.4+h/2,.82,.23,h,.3,.13*i);
    }
    for (const y of [.36,.57]) bar(g,walnut,0,y,1.13,w*.71,.18,.24);
    for (let i=-2;i<=2;i++) bar(g,iron,i*w*.15,.54,1.31,.07,.83,.1);
  }
  // Cellar: a cooper's ledger, hooped barrels and elevated racks.
  bar(root,walnut,-10,6.7,-8,2.3,.14,1.3);
  candle(-9.17,6.77,-8.25);
  for (const x of [-10.9,-9.1]) bar(root,walnut,x,6.34,-8,.22,.68,1.04);
  for (const [x,z] of [[-14,-11],[-12.6,-11.4],[-13.4,-9.8],[4,-11],[6,-10.6],[10,6]]) {
    for (const h of [.19,1.2]) drum(root,iron,x,6+h,z,.616,.09);
    drum(root,0x966d3e,x,7.41,z,.53,.02);
  }
  for (const x of [7,11,15,-6,-12]) {
    const g = frame(x,6,9.44,Math.PI);
    for (const y of [.19,1.36,2.53]) bar(g,walnut,0,y,0,3.67,.13,1.06);
    for (const s of [-1,1]) bar(g,walnut,s*1.72,1.29,0,.17,2.58,1.12);
    for (const y of [.26,1.43]) for (let i=-3;i<4;i++) {
      const tint = i%2 ? 0x374b3f : 0x6b3827;
      drum(g,tint,i*.42,y+.28,.14,.156,.56);
      drum(g,tint,i*.42,y+.62,.14,.079,.21);
      drum(g,brass,i*.42,y+.76,.14,.065,.08);
    }
  }
  // Throne hall, library, bedroom and solar.
  for (const x of [-8,-4,4,8]) standard(x,24.75,-13.79,0,0x273f60);
  for (const x of [-1.22,1.22]) bar(root,brass,x,18.045,-3.16,.075,.022,13.48);
  for (const x of [-15,-4,3,9]) {
    const g = frame(x,18,9.4,Math.PI);
    for (let row=0; row<5; row++) {
      bar(g,walnut,-1.4,.16+row*.68,.17,2.82,.12,.42);
      for (let i=0; i<11; i++) {
        const h = .39+(i*3+row)%5*.042;
        bar(g,[0x473028,0x88663d,0x763129,0x22474b,0x45416a][(row+3*i)%5],
          -.19-i*.24,.22+row*.68+h/2,.16,.216,h,.31);
      }
    }
  }
  for (const x of [7.2,9.3]) bar(root,walnut,x,18.45,7,.19,.9,1.08);
  candle(9,19.1,7.3);
  for (const x of [-10.85,-5.15]) for (const z of [-12.82,-9.12]) {
    bar(root,walnut,x,27.62,z,.23,3.24,.23);
    drum(root,brass,x,29.48,z,.17,.2);
  }
  for (const x of [-9.6,-6.4]) bar(root,linen,x,27.26,-12.31,1.78,.24,.82);
  for (const x of [-1.92,1.92]) bar(root,walnut,x,26.23,4.2,.24,.46,1.9);
  bar(root,linen,0,26.66,4.2,2.5,.026,1.64);
  candle(1.68,26.65,3.7);
  for (const x of [-13.7,-11.3]) bar(root,walnut,x,10.4,5.8,.18,.8,1.45);
}
