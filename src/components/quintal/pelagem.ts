import * as THREE from "three";
import type { Especie } from "@/lib/tipos";
import type { Acao } from "./comportamento.ts";
import { OLHOS, fecharOlhos } from "./olhos.ts";
import { PADRAO, PELAGEM_GLSL, texturaDeFios } from "./pelos.ts";

export type Pelagem = { nome: string; padrao: (typeof PADRAO)[keyof typeof PADRAO]; cores: [string, string, string] };

// Cores do pelo dominante, da segunda marcação e dos detalhes do rosto e peito.
const p = (nome: string, padrao: keyof typeof PADRAO, ...cores: Pelagem["cores"]): Pelagem =>
  ({ nome, padrao: PADRAO[padrao], cores });

export const PELAGEM_AVATAR = {
  cao: p("caramelo", "solido", "#cb7c39", "#85411f", "#ffdea4"),
  gato: p("tigrado cinza", "tigrado", "#a49a8b", "#393334", "#f6efe2"),
};

export const PELAGENS: Record<Especie, Pelagem[]> = {
  cao: [
    PELAGEM_AVATAR.cao,
    p("preto de peito branco", "bicolor", "#252329", "#121018", "#fff6e9"),
    p("preto e castanho", "sela", "#252126", "#b55e29", "#edb875"),
    p("malhado", "malhado", "#f8f3e9", "#252127", "#eee1c8"),
    p("tricolor", "tricolor", "#b7612e", "#302327", "#fff5e4"),
    p("chocolate", "solido", "#6c3927", "#371e1c", "#bc8053"),
    p("rajado", "tigrado", "#ae6933", "#3f2822", "#f6d5a4"),
    p("creme", "solido", "#efd4a1", "#c68b55", "#fffaea"),
    p("cinza e branco", "mascara", "#797f86", "#353942", "#f6f2ec"),
    p("preto", "solido", "#252429", "#121218", "#493d39"),
    p("branco", "solido", "#f7f4ec", "#d2bfaa", "#fffdf5"),
  ],
  gato: [
    PELAGEM_AVATAR.gato,
    p("laranja", "tigrado", "#f3a350", "#b6501c", "#fff1d4"),
    p("frajola", "bicolor", "#27272b", "#16161c", "#fff8ef"),
    p("siamês", "pontas", "#f4e4ca", "#39262a", "#ba8f70"),
    p("tricolor", "tricolor", "#d88036", "#27232a", "#fff7ed"),
    p("preto", "solido", "#232329", "#121319", "#413c40"),
    p("cinza azulado", "solido", "#81899a", "#525463", "#c3c9d2"),
    p("branco", "solido", "#f8f5f0", "#cfc5c0", "#fffdf8"),
    p("marrom", "solido", "#71412d", "#3d2721", "#af805e"),
    p("malhado", "malhado", "#f8f4ef", "#3d3432", "#f5e6dc"),
  ],
};

const nomes: Record<Especie, Record<string, string>> = {
  cao: { cinza: "cinza e branco", marrom: "chocolate", tigrado: "rajado", frajola: "preto de peito branco" },
  gato: { cinza: "cinza azulado", caramelo: "laranja", tigrado: "tigrado cinza", rajado: "tigrado cinza" },
};

// FNV-1a: slugs parecidos caem em pelagens diferentes.
export function hashTexto(texto: string) {
  let h = 2166136261;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Pelagem 3D escrita no cadastro (nome da pelagem ou um dos nomes antigos), se houver. */
export function pelagemDoCadastro(especie: Especie, cadastro?: string) {
  const tipo = cadastro?.trim().toLowerCase() ?? "";
  const nome = nomes[especie][tipo] ?? tipo;
  return PELAGENS[especie].find(c => c.nome === nome);
}

export const pelagemDe = (especie: Especie, slug: string, cadastro?: string) =>
  pelagemDoCadastro(especie, cadastro) ?? PELAGENS[especie][hashTexto(slug) % PELAGENS[especie].length];

const CAUDA = new Set(["Bone004", "Bone005", "Bone006", "Bone007"]);
const COXAS = new Set(["Bone008", "Bone011", "Bone014", "Bone017"]);
const PATAS = new Set([
  "Bone009", "TarsoE", "Bone010", "Bone012", "TarsoD", "Bone013",
  "Bone015", "CarpoD", "Bone016", "Bone018", "CarpoE", "Bone019",
]);

// A malha é compartilhada entre clones. Trabalhamos na pose de repouso da
// armadura (X para o focinho, Y para cima), para as marcas seguirem a pele.
export function prepararPelo(raiz: THREE.Object3D) {
  const armadura = raiz.getObjectByName("DogArmature") ?? raiz.getObjectByName("CatArmature");
  if (!armadura) throw new Error("Armadura do pet ausente no modelo");
  const local = armadura.matrix.clone().invert();
  const malhas: THREE.BufferGeometry[] = [];
  const normais = new Map<string, THREE.Vector3>();
  const posicao = new THREE.Vector3(), normal = new THREE.Vector3();
  const chave = (p: THREE.Vector3) => `${p.x},${p.y},${p.z}`;
  raiz.traverse(obj => {
    const m = obj as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || m.geometry.hasAttribute("aRegiao")) return;
    if (!["Dog", "Grey", "White"].includes((m.material as THREE.Material).name)) return;
    const g = m.geometry;
    const { position, skinIndex, skinWeight } = g.attributes;
    const pelo = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    const regiao = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
    const partes = m.skeleton.bones.map(({ name }) =>
      name === "Bone003" ? 0 : CAUDA.has(name) ? 1 : PATAS.has(name) ? 2 : COXAS.has(name) ? 3 : -1);
    for (let i = 0; i < position.count; i++) {
      posicao.fromBufferAttribute(position, i);
      const id = chave(posicao);
      normal.fromBufferAttribute(g.attributes.normal, i);
      if (!normais.has(id)) normais.set(id, new THREE.Vector3());
      normais.get(id)!.add(normal);
      posicao.applyMatrix4(local);
      pelo.setXYZ(i, posicao.x, posicao.y, posicao.z);
      for (let k = 0; k < 4; k++) {
        const parte = partes[skinIndex.getComponent(i, k)];
        if (parte >= 0) regiao.array[i * 4 + parte] += skinWeight.getComponent(i, k);
      }
    }
    g.setAttribute("aPelo", pelo);
    g.setAttribute("aRegiao", regiao);
    malhas.push(g);
  });

  // Une o sombreamento nas costuras do GLB, incluindo a barriga clara do gato.
  for (const g of malhas) {
    const { position, normal } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const n = normais.get(chave(posicao.fromBufferAttribute(position, i)))!.normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    normal.needsUpdate = true;
  }
}

export function materialPelagem(pelagem: Pelagem, semente: number, especie: Especie) {
  const gato = especie === "gato";
  const iris = gato ? ["#bf933f", "#92a366", "#b88645"] : ["#8e562c", "#764525", "#986038"];
  const corIris = pelagem.padrao === PADRAO.pontas ? "#73a4bc" : iris[semente % iris.length];
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  const [a, b, c] = pelagem.cores.map((cor) => new THREE.Color(cor));
  const uniforms = {
    uFechar: { value: 0 }, uGato: { value: gato }, uIris: { value: new THREE.Color(corIris) },
    uPadrao: { value: pelagem.padrao }, uCor0: { value: a }, uCor1: { value: b }, uCor2: { value: c },
    uFios: { value: texturaDeFios() }, uSemente: { value: (semente % 997) / 997 },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `
      attribute vec3 _olho, aPelo;
      attribute vec4 aRegiao;
      varying vec3 vPelo, vOlho, vNormalPelo;
      varying vec4 vRegiao;
    ` + s.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vPelo = aPelo;
      vNormalPelo = normal;
      vRegiao = aRegiao;
      vOlho = _olho;
    `);
    s.fragmentShader = OLHOS + PELAGEM_GLSL + s.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = pelagem();")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nolhar(diffuseColor.rgb, roughnessFactor, totalEmissiveRadiance);")
      .replace("#include <opaque_fragment>", "outgoingLight += penugem(normal, vViewPosition, diffuseColor.rgb);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "pelagem";
  return {
    material: m,
    atualizarOlhos(tempo: number, acao: Acao, tempoDoClipe: number) {
      uniforms.uFechar.value = fecharOlhos(tempo, semente, acao, tempoDoClipe, gato);
    },
  };
}
