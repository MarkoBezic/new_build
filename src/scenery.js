import * as THREE from 'three';

// Combine untextured, fixed geometry into a single vertex-coloured surface.
// Transform into the parent's space, retaining smooth normals and indexed faces.
// Interactive parts, glass and signs keep their own materials and transforms.
export function bakeScenery(root, include = () => true) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.visible || !include(mesh)) return;
    const m = mesh.material;
    if ((!m.isMeshLambertMaterial && !m.isMeshBasicMaterial) || m.map || m.transparent ||
        m.emissive?.getHex() || !mesh.geometry.attributes.normal) return;
    const key = [m.type, m.side, mesh.castShadow, mesh.receiveShadow, !!m.flatShading].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(mesh);
  });
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    const first = parts[0], material = first.material.clone();
    material.color.set(0xffffff);
    material.vertexColors = true;
    const geometry = combine(parts, inverse);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.matrixAutoUpdate = false;
    for (const part of parts) part.removeFromParent();
    root.add(mesh);
  }
  return root;
}

export function combine(parts, inverse = new THREE.Matrix4()) {
  let n = 0, count = 0;
  for (const { geometry: g } of parts) {
    n += g.attributes.position.count;
    count += g.index?.count ?? g.attributes.position.count;
  }
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3), indices = new (n > 65535 ? Uint32Array : Uint16Array)(count);
  const v = new THREE.Vector3(), c = new THREE.Color(), matrix = new THREE.Matrix4(), normal = new THREE.Matrix3();
  let offset = 0, j = 0;
  for (const mesh of parts) {
    const { attributes: a, index } = mesh.geometry;
    matrix.multiplyMatrices(inverse, mesh.matrixWorld);
    normal.getNormalMatrix(matrix);
    const length = index?.count ?? a.position.count;
    for (let i = 0; i < length; i++) indices[j++] = offset + (index ? index.getX(i) : i);
    for (let i = 0; i < a.position.count; i++, offset++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(matrix).toArray(positions, offset * 3);
      v.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal).toArray(normals, offset * 3);
      c.copy(mesh.material.color);
      if (a.color) {
        c.r *= a.color.getX(i); c.g *= a.color.getY(i); c.b *= a.color.getZ(i);
      }
      c.toArray(colors, offset * 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  for (const [key, data] of Object.entries({position: positions, normal: normals, color: colors}))
    geo.setAttribute(key, new THREE.BufferAttribute(data, 3));
  geo.computeBoundingSphere();
  return geo;
}

// The renderer specialises shaders for the number of lights. Keep that count
// fixed across zones and copy the closest active emitters into a small pool.
export function localLighting(scene, limit = 4) {
  const sources = [], slots = [], relevant = [];
  const capture = node => {
    if (!node.isPointLight || slots.includes(node)) return;
    node.layers.set(31);
    sources.push({ node, pos: new THREE.Vector3(), d: 0 });
  };
  scene.traverse(capture);
  for (let i = 0; i < limit; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 1);
    slots.push(light);
    scene.add(light);
  }
  // The tablet beacon can be unlocked after initial scene construction.
  scene.addEventListener('childadded', ({ child }) => { if (child.isPointLight) capture(child); });
  return position => {
    relevant.length = 0;
    for (const s of sources) {
      if (!s.node.visible || s.node.intensity <= 0) continue;
      let ancestor = s.node.parent;
      while (ancestor && ancestor !== scene && ancestor.visible) ancestor = ancestor.parent;
      if (ancestor !== scene) continue;
      s.node.getWorldPosition(s.pos);
      s.d = position.distanceToSquared(s.pos);
      if (s.d < (s.node.distance + 45) ** 2) relevant.push(s);
    }
    relevant.sort((a, b) => a.d - b.d);
    for (let i = 0; i < slots.length; i++) {
      const dest = slots[i], src = relevant[i];
      if (!src) { dest.intensity = 0; continue; }
      dest.position.copy(src.pos);
      dest.color.copy(src.node.color);
      dest.intensity = src.node.intensity;
      dest.distance = src.node.distance;
      dest.decay = src.node.decay;
    }
  };
}
