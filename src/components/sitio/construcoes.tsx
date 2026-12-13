import { useFBX, useGLTF, useTexture } from "@react-three/drei";
import { TEXTURAS, TIPOS_MOINHO, prepararTexturas, texturizar } from "./textura";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { abrirVisao } from "./acabamento";
import type { Pressao } from "./pressao";
import { FAZENDA, FAZENDA_MODELOS, PECAS, type Construcao } from "./vila";

const urlVila = (nome: string) => `/modelos/vila/${nome}.gltf`;
const urlFazenda = (nome: string) => `/modelos/fazenda/${nome}.fbx`;
for (const nome of PECAS.keys()) useGLTF.preload(urlVila(nome));
for (const nome of Object.keys(FAZENDA_MODELOS)) useFBX.preload(urlFazenda(nome));

// Esconde o que fica entre a câmera e o pet, sem desligar a colisão.
function revelar(material: THREE.Material, pressao: Pressao, raio: number, porVertice = false) {
  const anterior = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    anterior.call(material, shader, renderer);
    abrirVisao(shader, pressao.uniformes.uPisada, raio, porVertice);
  };
  // O código do onBeforeCompile é igual nas duas variantes: separe os programas.
  const chave = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => chave() + (porVertice ? "|peca" : "|modelo");
}

const ATRIBUTOS = ["position", "normal", "uv"] as const;

// As 269 peças são estáticas: uma malha por material reduz centenas de
// chamadas de desenho a poucas dezenas. Cada vértice guarda a origem e o
// raio da sua peça para o efeito de revelar o pet continuar peça a peça.
function Vila({ pressao }: { pressao: Pressao }) {
  const nomes = useMemo(() => [...PECAS.keys()], []);
  const modelos = useGLTF(nomes.map(urlVila));
  const malhas = useMemo(() => {
    const grupos = new Map<string, { material: THREE.Material; partes: THREE.BufferGeometry[] }>();
    const local = new THREE.Matrix4(), origem = new THREE.Vector3();
    nomes.forEach((nome, k) => {
      const cena = modelos[k].scene;
      cena.updateMatrixWorld(true);
      const caixa = new THREE.Box3().setFromObject(cena);
      // Peças baixas (pisos, tijolos, caixotes) nunca escondem o pet.
      const raio = caixa.max.y > 1.6 ? Math.max(-caixa.min.x, caixa.max.x, -caixa.min.z, caixa.max.z) : -1;
      cena.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const material = o.material as THREE.Material;
        let grupo = grupos.get(material.name);
        if (!grupo) grupos.set(material.name, (grupo = { material: material.clone(), partes: [] }));
        for (const matriz of PECAS.get(nome)!) {
          const parte = new THREE.BufferGeometry();
          for (const a of ATRIBUTOS) {
            const atributo = o.geometry.attributes[a] ?? new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * (a === "uv" ? 2 : 3)), a === "uv" ? 2 : 3);
            parte.setAttribute(a, atributo.clone());
          }
          parte.setIndex(o.geometry.index!.clone());
          parte.applyMatrix4(local.multiplyMatrices(matriz, o.matrixWorld));
          origem.setFromMatrixPosition(matriz);
          const n = parte.attributes.position.count;
          const peca = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) peca.set([origem.x, origem.z, raio], i * 3);
          parte.setAttribute("peca", new THREE.BufferAttribute(peca, 3));
          grupo.partes.push(parte);
        }
      });
    });
    return [...grupos.values()].map(({ material, partes }) => {
      const geometry = mergeGeometries(partes)!;
      partes.forEach((g) => g.dispose());
      if (!material.transparent) revelar(material, pressao, 0, true);
      return { geometry, material };
    });
  }, [modelos, nomes, pressao]);

  useEffect(() => () => malhas.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }), [malhas]);

  return malhas.map((m) => (
    <mesh key={m.material.name} geometry={m.geometry} material={m.material}
      castShadow={!m.material.transparent} receiveShadow />
  ));
}

const TELHADO = new THREE.Color("#86705f");

function Edificio({ nome, x, y, z, giro, escala, pressao }: Construcao & { pressao: Pressao }) {
  const fbx = useFBX(urlFazenda(nome));
  const texturas = useTexture(Object.values(TEXTURAS));
  const raiz = useRef<THREE.Group>(null);
  const copia = useMemo(() => {
    const c = fbx.clone(true);
    const [largura, , fundo] = FAZENDA_MODELOS[nome].fbx;
    const raio = (Math.max(largura, fundo) / 2) * escala;
    // Os materiais do FBX são só cores, mas vêm em centenas de grupos de
    // faces. Gravar a cor em cada vértice deixa uma chamada por malha.
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const moinho = nome === "TowerWindmill";
    if (moinho) {
      prepararTexturas(texturas);
      // A malha guarda posições em ~1,14 m por unidade (o FBX escala 100× no nó):
      // pedra e reboco a cada ~1,4 m, tábuas e telhas a cada ~1 m.
      texturizar(material, texturas, new THREE.Vector4(0.8, 1.15, 1.1, 0.8), 0.02);
    }
    if (nome !== "Well" && nome !== "ChickenCoop") revelar(material, pressao, raio);
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      const geometria = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const materiais = (Array.isArray(o.material) ? o.material : [o.material]) as THREE.MeshPhongMaterial[];
      const cores = new Float32Array(geometria.attributes.position.count * 3);
      const tipos = new Float32Array(geometria.attributes.position.count);
      const grupos = geometria.groups.length ? geometria.groups : [{ start: 0, count: geometria.attributes.position.count, materialIndex: 0 }];
      for (const { start, count, materialIndex = 0 } of grupos) {
        const original = materiais[materialIndex];
        // O telhado quase preto esconderia as telhas: um cinza ardósia mantém o tom escuro.
        const cor = moinho && original?.name === "RoofBlack" ? TELHADO : original?.color ?? new THREE.Color("#888");
        const tipo = moinho ? TIPOS_MOINHO[original?.name] ?? 0 : 0;
        for (let i = start; i < start + count; i++) {
          cor.toArray(cores, i * 3);
          tipos[i] = tipo;
        }
      }
      geometria.setAttribute("color", new THREE.BufferAttribute(cores, 3));
      geometria.setAttribute("aTipo", new THREE.BufferAttribute(tipos, 1));
      geometria.clearGroups();
      o.geometry = geometria;
      o.material = material;
    });
    return c;
  }, [fbx, nome, escala, pressao, texturas]);

  useEffect(() => () => copia.traverse((o) => {
    if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  }), [copia]);

  // O eixo das pás é o Y local da malha (o FBX vem girado -90° em X).
  useFrame((_, dt) => {
    raiz.current?.getObjectByName("TowerWindmill_Blades")?.rotateY(dt * 0.45);
  });

  return (
    <group ref={raiz} position={[x, y, z]} rotation-y={giro} scale={escala}>
      <primitive object={copia} />
    </group>
  );
}

export function Construcoes({ pressao }: { pressao: Pressao }) {
  return (
    <>
      <Vila pressao={pressao} />
      {FAZENDA.map((c, i) => <Edificio key={i} {...c} pressao={pressao} />)}
    </>
  );
}
