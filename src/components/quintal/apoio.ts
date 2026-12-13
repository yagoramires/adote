import { Matrix4, Vector3, type Object3D, type SkinnedMesh } from "three";

type Piso = (x: number, z: number) => number;

// Os clipes já têm contato no plano. Na mistura, porém, a ponta da pata
// descreve um arco enquanto o quadril segue uma reta. Meça a pele depois do mixer.
export function criarApoio(modelo: Object3D, piso?: Piso) {
  const malhas: { malha: SkinnedMesh; apoios: number[] }[] = [];
  modelo.traverse(obj => {
    const malha = obj as SkinnedMesh;
    if (!malha.isSkinnedMesh) return;
    const pontos = malha.geometry.getAttribute("_apoio");
    const apoios: number[] = [];
    if (piso && pontos) {
      // A mesma posição se repete onde o GLB separa as normais das faces.
      const vistos = new Set<string>();
      const pos = malha.geometry.attributes.position;
      for (let i = 0; i < pontos.count; i++) {
        if (!pontos.getX(i)) continue;
        const chave = `${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`;
        if (!vistos.has(chave)) apoios.push(i);
        vistos.add(chave);
      }
    }
    malhas.push({ malha, apoios });
  });
  const p = new Vector3();
  const local = new Matrix4();

  return (mistura: boolean, salto: boolean) => {
    modelo.position.y = 0;
    if (!mistura && !piso) return;

    modelo.parent?.updateWorldMatrix(true, false);
    modelo.updateMatrixWorld(true);
    if (modelo.parent) local.copy(modelo.parent.matrixWorld).invert();
    const e = local.elements;
    const margem = modelo.scale.y * 0.15;
    let ajuste = -Infinity;
    for (const { malha, apoios } of malhas) {
      // No quintal, fora das transições, só amostramos os vértices marcados pelo Blender.
      const total = mistura ? malha.geometry.attributes.position.count : apoios.length;
      for (let j = 0; j < total; j++) {
        malha.getVertexPosition(mistura ? j : apoios[j], p).applyMatrix4(malha.matrixWorld);
        if (!piso) {
          ajuste = Math.max(ajuste, -p.y);
          continue;
        }
        const altura = p.x * e[1] + p.y * e[5] + p.z * e[9] + e[13];
        if (altura > margem - Math.max(ajuste, 0)) continue;
        // O eixo Y do pai está alinhado à normal do terreno.
        ajuste = Math.max(ajuste, (piso(p.x, p.z) - p.y) * e[5]);
      }
    }
    if (!Number.isFinite(ajuste)) return;
    // Reserve 1 mm para mudanças de inclinação entre triângulos do terreno.
    if (piso) ajuste += 0.001;
    modelo.position.y = salto ? Math.max(0, ajuste) : ajuste;
  };
}
