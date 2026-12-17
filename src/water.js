import * as THREE from 'three';
import { OCEAN } from './world.config.js';

// Animated ocean — a large tessellated plane whose vertex shader runs three
// directional sine waves (Gerstner-lite) with analytic normals; the fragment
// shader mixes deep/shallow colour by wave height, adds a fresnel sky tint,
// a sun glint, and the scene's exponential fog.
//
// The plane's near edge lies along the shoreline diagonal z − x = OCEAN.coast
// and it extends past the world rim to the horizon.
export function createWater(scene) {
  const uniforms = {
    uCoast:      { value: OCEAN.coast },
    uTime:       { value: 0 },
    uSunDir:     { value: new THREE.Vector3(0.3, 0.8, 0.2) },
    uSunColor:   { value: new THREE.Color(0xFFF4D6) },
    uDeep:       { value: new THREE.Color(0x0D3E63) },
    uShallow:    { value: new THREE.Color(0x259f98) },
    uSky:        { value: new THREE.Color(0xBFE3F2) },
    uDayFactor:  { value: 1 },
    uFogColor:   { value: new THREE.Color(0x5A7A48) },
    uFogDensity: { value: 0.006 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec3  vWorldPos;
      varying vec3  vNormal;
      varying float vWaveH;
      varying float vFogDepth;

      // sum of 3 directional sines; returns height, accumulates derivatives
      void wave(vec2 p, vec2 dir, float freq, float amp, float speed,
                inout float h, inout vec2 grad) {
        float ph = dot(p, dir) * freq + uTime * speed;
        h    += sin(ph) * amp;
        grad += dir * (cos(ph) * amp * freq);
      }

      void main() {
        vec3 pos = position;
        float h = 0.0;
        vec2 grad = vec2(0.0);
        wave(pos.xz, normalize(vec2( 0.7,  0.7)), 0.055, 0.075, 1.15, h, grad);
        wave(pos.xz, normalize(vec2(-0.4,  0.9)), 0.110, 0.045, 1.70, h, grad);
        wave(pos.xz, normalize(vec2( 0.9, -0.2)), 0.230, 0.022, 2.60, h, grad);
        pos.y += h;

        vWaveH    = h;
        vNormal   = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec4 wp   = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv   = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uCoast, uTime;
      uniform vec3  uSunDir;
      uniform vec3  uSunColor;
      uniform vec3  uDeep;
      uniform vec3  uShallow;
      uniform vec3  uSky;
      uniform float uDayFactor;
      uniform vec3  uFogColor;
      uniform float uFogDensity;
      varying vec3  vWorldPos;
      varying vec3  vNormal;
      varying float vWaveH;
      varying float vFogDepth;

      void main() {
        float beach = (vWorldPos.z - vWorldPos.x - uCoast) * .7071;
        float wave = sin(dot(vWorldPos.xz, vec2(.65,1.8)) + uTime*1.6);
        float crossWave = sin(dot(vWorldPos.xz, vec2(2.1,-1.4)) + uTime*2.3 + wave);
        float detail = 1. - smoothstep(8.,105.,vFogDepth);
        vec3 n = normalize(vNormal + .038*detail*vec3(wave,0.,crossWave));
        vec3 v = normalize(cameraPosition - vWorldPos);

        vec3 base = mix(uDeep, uShallow, clamp(.12 + .76*(1. - smoothstep(0.,39.,beach)) + vWaveH*1.25,0.,1.));
        float fresnel = pow(1.0 - max(dot(v, n), 0.0), 3.0);
        vec3 col = mix(base, uSky, fresnel * 0.65);

        // Sun glint — fades out as the sun sets
        vec3 r = reflect(-normalize(uSunDir), n);
        float spec = pow(max(dot(r, v), 0.0), 70.0);
        col += uSunColor * spec * 0.9 * clamp(uSunDir.y * 4.0, 0.0, 1.0);

        // Two broken lines of advancing surf in the shallows.
        float surf = sin(beach*2.7 + uTime*1.5 + wave*.6 + crossWave*.45);
        float foam = smoothstep(.58,1.,surf) * (1. - smoothstep(0.,6.,abs(beach)));
        col = mix(col,vec3(.89,.99,.99),foam*(.44+.21*wave));

        if (!gl_FrontFacing) {
          // Looking up from the city, a pool of light ripples overhead.
          float windowLight = smoothstep(.55,.83,-dot(n,v));
          col = mix(vec3(.018,.14,.18),vec3(.44,.77,.79),windowLight*.75 + .045*wave);
        }

        // Night dimming
        col *= 0.25 + 0.75 * uDayFactor;

        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  // Bake orientation into the geometry so local axes == world axes
  // Shared wave coordinates keep tile seams continuous. A camera inland
  // can discard the entire sea, and coastal views submit just the near tiles.
  const ocean = new THREE.Group();
  ocean.name = 'Sea';
  for (let i = -5; i < 5; i++) for (let j = 0; j < 5; j++) {
    const geo = new THREE.PlaneGeometry(320, 340, 20, 21);
    geo.rotateX(-Math.PI/2);
    geo.translate((i+.5)*320, 0, (j+.5)*340);
    geo.rotateY(-Math.PI/4);
    ocean.add(new THREE.Mesh(geo,mat));
  }
  const offset = OCEAN.coast / 2 - 4;
  ocean.position.set(-offset, .12, offset);
  scene.add(ocean);

  // Continue the bottom beyond the shore slope and the sunken city deck.
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(3200,1700),
    new THREE.MeshLambertMaterial({color:0x47595b}));
  bed.rotation.set(-Math.PI/2,-Math.PI/4,0,"YXZ");
  const middle = OCEAN.coast/2 + 850/Math.SQRT2;
  bed.position.set(-middle,-24.08,middle);
  bed.visible = false;
  scene.add(bed);

  function update(nowSec, sunDir, fog, dayFactor, diving=false) {
    bed.visible = diving;
    uniforms.uTime.value = nowSec;
    uniforms.uSunDir.value.copy(sunDir);
    uniforms.uDayFactor.value = dayFactor;
    if (fog) {
      uniforms.uFogColor.value.copy(fog.color);
      uniforms.uFogDensity.value = fog.density;
    }
  }

  return { update };
}
