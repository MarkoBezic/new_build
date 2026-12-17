import * as THREE from 'three';
import { noiseTile } from './noise.js';

// A single far-depth sky pass. Clouds and ridgelines share one seamless
// noise tile, so even wide fields of view need no cloud meshes or raymarch.
export function createSky(scene) {
  const size=256, data=noiseTile(size,72010);
  const texture = new THREE.DataTexture(data,size,size,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  const u={
    field:{value:texture}, sunPosition:{value:new THREE.Vector3()},
    light:{value:1}, seconds:{value:0}, haze:{value:0}, horizon:{value:new THREE.Color()},
  };
  const sky=new THREE.Mesh(new THREE.SphereGeometry(120,32,16),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, uniforms:u,
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay=position;
        vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      uniform sampler2D field;
      uniform vec3 sunPosition, horizon;
      uniform float light, seconds, haze;
      varying vec3 vRay;
      void main() {
        vec3 d=normalize(vRay);
        float y=max(d.y,0.);
        float day=smoothstep(-.22,.19,light);
        float gold=1.-smoothstep(.02,.48,abs(light));
        vec3 high=mix(vec3(.005,.012,.049),vec3(.095,.365,.72),day);
        vec3 low=mix(vec3(.077,.134,.22),vec3(.91,.94,.88),day);
        low=mix(low,vec3(1.32,.49,.205),gold*.83);
        vec3 col=mix(low,high,pow(clamp(y*1.48,0.,1.),.58));
        vec3 dir=light<-.12 ? -sunPosition : sunPosition;
        float sun=max(dot(d,dir),0.);
        vec3 glow=mix(vec3(.22,.47,.92),vec3(1.,.73,.34),day);
        col+=glow*(.27*pow(sun,10.)+1.25*pow(sun,120.)+4.*smoothstep(.9989,.9995,sun));
        vec2 uv=d.xz/(y+.13)*.12+vec2(seconds*.001,0.);
        float n=texture2D(field,uv).r*.78+texture2D(field,uv*3.1).r*.22;
        float cloud=smoothstep(.52-haze*.14,.66-haze*.1,n)*smoothstep(.06,.28,y);
        vec3 vapour=mix(vec3(.063,.116,.205),vec3(1.12,1.15,1.12),day);
        vapour=mix(vapour,vec3(1.26,.65,.42),gold*.62);
        col=mix(col,vapour*(.38+n),cloud*.86);
        col=mix(col,horizon,clamp(haze*.55,0.,.55));
        // Distant peaks recede into the same colour as terrain fog.
        vec2 p=normalize(d.xz+vec2(.0001))*.63;
        float ridge=texture2D(field,p).r;
        float jag=texture2D(field,p*3.4).r;
        float height=.065+ridge*.24+(jag-.5)*.13;
        vec3 farRock=mix(horizon,high,.38)+day*vec3(.024,.034,.042);
        float snow=smoothstep(.213,.23,y+(jag-.5)*.1);
        farRock=mix(farRock,vapour,snow*.71);
        col=mix(col,farRock,1.-smoothstep(height-.002,height,y));
        float nearRidge=.02+.145*texture2D(field,p*1.83).r;
        col=mix(col,horizon*vec3(.67,.78,.86),1.-smoothstep(nearRidge-.002,nearRidge,y));
        col=mix(horizon,col,smoothstep(.0,.095,y));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder=1000;
  scene.add(sky);
  // ── Stars — random points on the upper sky dome ────────────────────────────
  const N = 1500, R = 225;
  const pts = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const t = Math.random() * Math.PI * 2;
    const y = 0.24 + Math.random() * 0.76;           // keep above the horizon
    const rr = Math.sqrt(1 - y * y) * R;
    pts[i * 3]     = Math.cos(t) * rr;
    pts[i * 3 + 1] = y * R;
    pts[i * 3 + 2] = Math.sin(t) * rr;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xEAF2FF, size: 2.0, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  scene.add(stars);

  // ── Constellations — star pictures that resolve in deep night ─────────────
  // Each is a list of [azimuth°, altitude°] vertices, drawn in order.
  const CONSTELLATIONS = [
    // The Warden — a stick figure with raised arm
    [[20, 52], [22, 46], [18, 40], [22, 46], [26, 42], [30, 47], [22, 46], [21, 34], [17, 27], [21, 34], [25, 27]],
    // The Goose — a long neck and wing
    [[135, 38], [140, 44], [147, 46], [153, 42], [147, 46], [150, 54]],
    // The Gate — an open ring, one star missing
    [[265, 45], [272, 52], [281, 52], [288, 45], [285, 36], [269, 36]],
  ];
  const toVec = ([az, alt]) => {
    const a = az * Math.PI / 180, e = alt * Math.PI / 180, r = 222;
    return new THREE.Vector3(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r);
  };
  const cGroup = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({
    fog: false, color: 0x9FC8E8, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const brightMat = new THREE.PointsMaterial({
    fog: false, color: 0xFFFFFF, size: 3.4, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  for (const c of CONSTELLATIONS) {
    const vecs = c.map(toVec);
    cGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(vecs), lineMat));
    const pGeo = new THREE.BufferGeometry().setFromPoints(vecs);
    cGroup.add(new THREE.Points(pGeo, brightMat));
  }
  cGroup.visible = false;
  scene.add(cGroup);

  // sunDir: normalized direction toward the sun; sunElev: −1..1 solar elevation
  function update(sunDir, sunElev, nowSec, camera, haze = 0) {
    u.light.value=sunElev;
    u.seconds.value=nowSec;
    u.haze.value=haze;
    u.horizon.value.copy(scene.fog.color);
    u.sunPosition.value.copy(sunDir);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);

    const night = Math.min(1, Math.max(0, (-sunElev - 0.03) * 5));
    starMat.opacity = night * 0.85;
    stars.visible   = night > 0.02;
    stars.rotation.y = nowSec * 0.004;   // slow celestial drift

    // Constellations only resolve in deep night, drifting with the stars
    cGroup.position.copy(stars.position);
    cGroup.rotation.y = stars.rotation.y;
    const deep = Math.max(0, (night - 0.55) / 0.45);
    brightMat.opacity = deep * 0.95;
    lineMat.opacity   = deep * 0.28;
    cGroup.visible    = deep > 0.02;
  }

  return { update };
}
