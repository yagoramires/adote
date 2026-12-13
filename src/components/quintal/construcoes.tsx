import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { criarGrao } from "./gramado";
import type { Pressao } from "./pressao";
import { geometriaFazenda, materialFazenda, materialVila } from "./textura";
import { FAZENDA, FAZENDA_MODELOS, PECAS, type Construcao } from "./vila";

const nomesVila = [...PECAS.keys()];
const urlsVila = nomesVila.map(nome => `/modelos/vila/${nome}.gltf`);
const urlFazenda = (nome: string) => `/modelos/fazenda/${nome}.fbx`;
// O carregador do catálogo converte as cores sRGB do FBX para o espaço linear.
useLoader.preload(GLTFLoader, urlsVila);
for (const nome of Object.keys(FAZENDA_MODELOS)) useLoader.preload(FBXLoader, urlFazenda(nome));

// Recorte só o trecho da parede ou cerca entre a câmera e o visitante.
// Assim dá para entrar nos dois vãos sem fazer o celeiro inteiro sumir.
function revelar(material: THREE.Material, pressao: Pressao) {
  const anterior = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    anterior.call(material, shader, renderer);
    shader.uniforms.uVisitante = pressao.visitante;
    shader.vertexShader = "varying vec3 vLugar;\n" + shader.vertexShader
      .replace("#include <project_vertex>", `#include <project_vertex>
        vLugar = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = "uniform vec3 uVisitante; varying vec3 vLugar;\n" + shader.fragmentShader
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        vec3 eixo = cameraPosition - uVisitante;
        vec3 delta = vLugar - uVisitante;
        float t = dot(delta, eixo) / max(.001, dot(eixo, eixo));
        float d = length(delta - t * eixo);
        float ocultar = smoothstep(.0, .09, t) * (1. - smoothstep(.65, 1.35, d)) * (1. - step(1., t));
        float trama = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
        if (trama < ocultar * .96) discard;`);
  };
}

const ATRIBUTOS = ["position", "normal", "uv"] as const;

// As peças estáticas compartilham uma chamada de desenho por material.
function Vila({ pressao }: { pressao: Pressao }) {
  const modelos = useLoader(GLTFLoader, urlsVila);
  const malhas = useMemo(() => {
    const grupos = new Map<string, { material: THREE.Material; partes: THREE.BufferGeometry[] }>();
    const local = new THREE.Matrix4();
    nomesVila.forEach((nome, k) => {
      const cena = modelos[k].scene;
      cena.updateMatrixWorld(true);
      cena.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const material = o.material as THREE.MeshStandardMaterial;
        let grupo = grupos.get(material.name);
        if (!grupo) grupos.set(material.name, (grupo = { material: materialVila(material), partes: [] }));
        for (const matriz of PECAS.get(nome)!) {
          const parte = new THREE.BufferGeometry();
          for (const a of ATRIBUTOS) {
            const atributo = o.geometry.attributes[a] ?? new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * (a === "uv" ? 2 : 3)), a === "uv" ? 2 : 3);
            parte.setAttribute(a, atributo.clone());
          }
          parte.setIndex(o.geometry.index!.clone());
          parte.applyMatrix4(local.multiplyMatrices(matriz, o.matrixWorld));
          grupo.partes.push(parte);
        }
      });
    });
    return [...grupos].map(([chave, { material, partes }]) => {
      const geometry = mergeGeometries(partes)!;
      partes.forEach((g) => g.dispose());
      if (!material.transparent) revelar(material, pressao);
      return { chave, geometry, material };
    });
  }, [modelos, pressao]);

  useEffect(() => () => malhas.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }), [malhas]);

  return malhas.map((m) => (
    <mesh key={m.chave} geometry={m.geometry} material={m.material}
      castShadow={!m.material.transparent} receiveShadow />
  ));
}

function Edificio({ nome, x, y, z, giro, escala, pressao, grao }: Construcao & { pressao: Pressao; grao: THREE.Texture }) {
  const fbx = useLoader(FBXLoader, urlFazenda(nome));
  const raiz = useRef<THREE.Group>(null);
  const copia = useMemo(() => {
    const c = fbx.clone(true);
    const material = materialFazenda(grao);
    revelar(material, pressao);
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      o.geometry = geometriaFazenda(o);
      o.material = material;
    });
    return c;
  }, [fbx, pressao, grao]);

  useEffect(() => () => copia.traverse((o) => {
    if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  }), [copia]);

  // O eixo das pás é o Y local da malha (o FBX vem girado -90° em X).
  useFrame((_, dt) => {
    if (nome === "TowerWindmill") raiz.current?.getObjectByName("TowerWindmill_Blades")?.rotateY(dt * 0.45);
  });

  return (
    <group ref={raiz} name={nome} position={[x, y, z]} rotation-y={giro} scale={escala}>
      <primitive object={copia} />
    </group>
  );
}

export function Construcoes({ pressao }: { pressao: Pressao }) {
  const grao = useMemo(() => criarGrao(), []);
  useEffect(() => () => grao.dispose(), [grao]);
  return (
    <>
      <Vila pressao={pressao} />
      {FAZENDA.map((c, i) => <Edificio key={i} {...c} pressao={pressao} grao={grao} />)}
    </>
  );
}
