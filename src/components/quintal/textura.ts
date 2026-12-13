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

// Desgaste em metros, sem UVs: tábuas com frestas e veio, fiadas de telha,
// manchas de tempo, escorridos de chuva e terra subindo da base. Usa o mesmo
// grão das árvores e pedras para a fazenda pertencer ao mesmo mundo.
const DESGASTE = `
  // Normal da face voltada para a câmera: o forro visto de baixo aponta para baixo.
  vec3 nObra = normalize(cross(dFdx(vObra), dFdy(vObra)));
  vec3 lado = abs(nObra);
  bool deitado = lado.y > .45;
  bool telhado = nObra.y > .45 && vAlturaObra > 1.5;
  vec2 face = lado.x > lado.z ? vObra.zy : vObra.xy;
  float corte = deitado ? vObra.y * 4. : face.x * 5.;
  float junta = smoothstep(0., .07, fract(corte)) * smoothstep(1., .93, fract(corte));
  float fio = texture2D(uGrao, deitado ? vObra.xz * .5 : vec2(face.x * 1.3, face.y * .06)).r - .5;
  float tabua = texture2D(uGrao, vec2(floor(corte) * .137, floor(corte) * .071)).g - .5;
  vec3 manchas = texture2D(uGrao, (vObra.xz + vObra.y * vec2(.7, .3)) * .035).rgb - .5;
  float chuva = texture2D(uGrao, vec2(face.x * .8, vObra.y * .015)).b - .5;
  // Terra e musgo sobem pelas paredes; pisos e forros só ganham manchas.
  float terra = deitado ? 0. : 1. - smoothstep(0., 1.2, vAlturaObra + manchas.r * .6);
  vec3 cor = diffuseColor.rgb * mix(.7, 1., junta) * (1. + fio * (deitado ? .12 : .24) + tabua * .2 + manchas.g * .3);
  if (telhado) cor = mix(cor, vec3(.36, .4, .27) * (1. + fio * .4), max(manchas.b, 0.) * .35);
  else if (!deitado) cor *= 1. - max(chuva, 0.) * .3 * smoothstep(.3, 2.5, vAlturaObra);
  cor = mix(cor, cor * vec3(.6, .52, .4), terra * .75);
  diffuseColor.rgb = mix(cor, vec3(.16, .22, .07), terra * max(manchas.b + .15, 0.) * .5);
`;

export function materialFazenda(grao: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide, toneMapped: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrao = { value: grao };
    shader.vertexShader = "varying vec3 vObra; varying float vAlturaObra;\n" + shader.vertexShader
      .replace("#include <project_vertex>", `#include <project_vertex>
        vObra = (modelMatrix * vec4(transformed, 1.)).xyz;
        vAlturaObra = vObra.y - modelMatrix[3].y;`);
    shader.fragmentShader = "uniform sampler2D uGrao; varying vec3 vObra; varying float vAlturaObra;\n" + shader.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + DESGASTE);
  };
  return material;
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
