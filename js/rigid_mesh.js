import * as THREE from 'three';

// Combine indexed, opaque triangles in their common parent's coordinates.
// Call only on rigid siblings that share a material and have no animated children.
export function combineRigidMeshes(meshes) {
  if (meshes.length === 1) return meshes[0];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const { parent, material } = meshes[0];
  for (const mesh of meshes) {
    mesh.updateMatrix();
    // Some siblings (such as ears) share a geometry.
    const shape = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    const offset = positions.length / 3;
    for (const index of shape.index.array) indices.push(index + offset);
    positions.push(...shape.attributes.position.array);
    normals.push(...shape.attributes.normal.array);
    uvs.push(...shape.attributes.uv.array);
    parent.remove(mesh);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const combined = new THREE.Mesh(geometry, material);
  combined.matrixAutoUpdate = false;
  parent.add(combined);
  return combined;
}
