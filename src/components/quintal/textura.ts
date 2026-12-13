import * as THREE from "three";

// O catálogo usa a luz da cena sem a curva de contraste ACES, que escurece
// os vermelhos da madeira. Preserve a luz e as sombras do próprio Quintal.
export function materialVila(original: THREE.MeshStandardMaterial) {
  const material = original.clone();
  material.toneMapped = false;
  material.side = THREE.DoubleSide;
  if (material.map) material.map.anisotropy = 4;
  else if (material.metalness > 0.5) material.metalness = 0.2;
  return material;
}

// Os FBX da fazenda usam uma cor por face. O catálogo suaviza somente
// o preto do telhado. Mantenha as demais cores do próprio arquivo.
const TELHADO = new THREE.Color("#73645e");

export function materialFazenda() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide, toneMapped: false,
  });
}

// Gravar as cores nos vértices permite desenhar todos os grupos de uma vez
// sem alterar o modelo compartilhado pelo carregador.
export function geometriaFazenda(malha: THREE.Mesh) {
  const original = malha.geometry;
  const geometria = original.index ? original.toNonIndexed() : original.clone();
  const materiais = Array.isArray(malha.material) ? malha.material : [malha.material];
  const total = geometria.attributes.position.count;
  const cores = new Float32Array(total * 3);
  const grupos = geometria.groups.length ? geometria.groups : [{ start: 0, count: total, materialIndex: 0 }];
  for (const { start, count, materialIndex = 0 } of grupos) {
    const material = materiais[materialIndex] as THREE.MeshPhongMaterial;
    const cor = material.name === "RoofBlack" ? TELHADO : material.color;
    for (let i = start; i < start + count; i++) cor.toArray(cores, i * 3);
  }
  geometria.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  geometria.clearGroups();
  return geometria;
}
