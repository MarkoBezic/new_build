import * as THREE from 'three';
import { CLEARING_R, OCEAN } from './world.config.js';
import { terrainStep, vertexHeight, fbm, icyMask, ruinsMask, smoothstep } from './terrain.js';
import { paintPaths } from './paths.js';
import { growForest } from './forest.js';
import { noiseTile } from './noise.js';

export { CLEARING_R };

export function buildWorld() {
  const group = new THREE.Group();
  const paths = paintPaths();
  group.userData.paths = paths;
  const forest = growForest(group, paths);
  const material = groundMaterial(paths);
  const tiles = [];
  for (let x = -1024; x < 1024; x += 128) {
    for (let z = -1024; z < 1024; z += 128) {
      if (z - x > OCEAN.coast + 160) continue;
      const side = (x === -256 || x === -128) && (z === -640 || z === -512) ? 64 : 128;
      for (let i = 0; i < 128; i += side) for (let j = 0; j < 128; j += side) {
        const tile = groundTile(x+i, z+j, side, material);
        tiles.push(tile);
        group.add(tile);
      }
    }
  }
  group.userData.updateView = (position, quality, distance, time) => {
    forest.update(position, quality, distance, time);
    for (const tile of tiles) {
      const sphere = tile.geometry.boundingSphere;
      tile.visible = sphere.center.distanceToSquared(position) < (distance + sphere.radius) ** 2;
    }
  };
  return group;
}

// A repeatable fine-grain texture supplies grass, gravel and sand detail.
// Only the low-frequency trail and tree shade mask spans the whole island.
function groundMaterial(paths) {
  const size = 256, pixels = noiseTile(size,9247,.35);
  function texture(data, side, repeat) {
    const t = new THREE.DataTexture(data, side, side, THREE.RedFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  const mask = texture(paths.data, paths.size, false), grain = texture(pixels, size, true);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = shader => {
    shader.uniforms.islandMask = { value: mask };
    shader.uniforms.groundGrain = { value: grain };
    shader.vertexShader = 'varying vec2 vField;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvField = position.xz;');
    shader.fragmentShader = `varying vec2 vField;
      uniform sampler2D islandMask;
      uniform sampler2D groundGrain;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float fine = texture2D(groundGrain, vField / 10.0).r - 0.5;
      float broad = texture2D(groundGrain, vField.yx / 49.0).r - 0.5;
      float trail = texture2D(islandMask, (vField + vec2(fine, broad)*1.35)/${paths.size}.0 + .5).r;
      float worn = smoothstep(.43, .86, trail + fine*.23);
      vec3 dirt = mix(vec3(.32,.196,.095),vec3(.62,.443,.24),.5+broad);
      diffuseColor.rgb = mix(diffuseColor.rgb, dirt, worn * .94);
      diffuseColor.rgb *= (1. + fine*.82 + broad*.48) * (.48 + .52*smoothstep(.05,.396,trail));
    `);
  };
  return mat;
}

const moss = new THREE.Color(0x4b673e), meadow = new THREE.Color(0x9ba952);
const rock = new THREE.Color(0x837d72), snow = new THREE.Color(0xe4eff1);
const stone = new THREE.Color(0xada282), sand = new THREE.Color(0xe3c793);
const wet = new THREE.Color(0xae926c);
function groundTile(x0, z0, side, material) {
  const segments = side / terrainStep(x0,z0);
  const geo = new THREE.PlaneGeometry(side, side, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + side/2, 0, z0 + side/2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), coast = z - x;
    let h = vertexHeight(x,z);
    const shade = fbm(x*.025+7, z*.025-3, 3);
    col.copy(moss).lerp(meadow, smoothstep(.2,.85,shade))
      .lerp(rock, smoothstep(9,25,h)*.7)
      .lerp(snow, Math.min(1,icyMask(x,z)*1.55))
      .lerp(stone, Math.min(1,ruinsMask(x,z)*1.3))
      .lerp(rock, (1-smoothstep(10,32,Math.hypot(x-160,z+20)))*.86);
    if (coast > OCEAN.coast - OCEAN.beachWidth - 26) {
      const t = smoothstep(996,1020,coast + (shade-.5)*15);
      col.lerp(sand,t).lerp(wet,smoothstep(1086,1100,coast));
      h += t * .15;
      // Sink the seabed: a full ground plane at y=0 clipped wave troughs.
      h -= smoothstep(1100,1128,coast)*26;
    }
    pos.setY(i,h);
    col.toArray(colors, i*3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors,3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const tile = new THREE.Mesh(geo,material);
  tile.matrixAutoUpdate = false;
  tile.receiveShadow = true;
  tile.name = 'Terrain';
  return tile;
}
