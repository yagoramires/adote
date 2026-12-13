import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ARVORES, GRAMAS, LOTES, ROCHAS, type Ponto } from "./distribuicao";
import { criarGrao, type Movimento } from "./gramado";
import { PISADA } from "./pressao";
import { fatorRaio } from "./colisao";
import { acabamento, abrirVisao } from "./acabamento";
import { orientarNoPiso, piso } from "./terreno";

const url = (nome: string) => `/modelos/natureza/${nome}.gltf`;
for (const nome of LOTES.keys()) useGLTF.preload(url(nome));

function Lote({ nome, pontos, tempo, pressao, grao }: Movimento & { grao: THREE.Texture; nome: string; pontos: Ponto[] }) {
  const { scene } = useGLTF(url(nome));
  const grupo = useRef<THREE.Group>(null);
  const grama = GRAMAS.includes(nome), arvore = ARVORES.includes(nome);
  const rocha = ROCHAS.includes(nome);
  const calcamento = nome.startsWith("RockPath_"), seixo = nome.startsWith("Pebble_");
  const { malhas, matrizes } = useMemo(() => {
    // Meça o conjunto inteiro para que folhas e tronco compartilhem a escala.
    const caixa = new THREE.Box3().setFromObject(scene);
    const largura = caixa.max.x - caixa.min.x;
    const medida = calcamento || seixo || rocha ? largura : caixa.max.y;
    const malhas: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] = [];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = (o.material as THREE.MeshStandardMaterial).clone();
      // COLOR_0 contém a máscara de vento do MegaKit.
      material.vertexColors = false;
      if (grama) {
        // A textura é uma paleta de faixas estreitas. Nos mipmaps mais
        // distantes o branco do espaço vazio acaba se misturando ao verde.
        if (material.map) material.map.minFilter = THREE.LinearFilter;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = tempo;
          Object.assign(shader.uniforms, pressao.uniformes);
          shader.uniforms.uAltura = { value: medida };
          shader.vertexShader = PISADA + "uniform float uTime, uAltura; varying float vPonta;\n" + shader.vertexShader
            .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(normal.x * .27, 1., normal.z * .27);")
            .replace("#include <begin_vertex>", `#include <begin_vertex>
             vPonta = clamp(position.y / uAltura, 0., 1.);
             vec3 base = instanceMatrix[3].xyz;
             float vento = sin(uTime * 1.6 + base.x * .25 + base.z * .18) * .5 + sin(uTime * 3.1 + base.x * .9) * .15;
             vec2 raiz = (instanceMatrix * vec4(position.x, 0., position.z, 1.)).xz;
             float peso = contato(raiz);
             transformed.x += mix(vento * .16, .62, peso) * max(0., position.y);
             transformed.y *= 1. - peso * .96;
             vPonta *= 1. - peso * .7;`);
          // Atenue as faixas escuras do verso das folhas e ilumine as pontas.
          shader.fragmentShader = "varying float vPonta;\n" + shader.fragmentShader
            .replace("#include <color_fragment>", `diffuseColor.rgb =
              mix(vec3(.18,.25,.038), diffuseColor.rgb, .45) * mix(.42, 1.4, vPonta);`)
            .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= .07;")
            .replace("#include <normal_fragment_maps>", "normal *= faceDirection;");
        };
      } else if (arvore || rocha || calcamento || seixo) {
        acabamento(material, caixa.max.y, grao, tempo);
      }
      const raio = fatorRaio(nome) * medida;
      if (raio || nome === "Mushroom_Laetiporus") {
        const aplicar = material.onBeforeCompile;
        material.onBeforeCompile = (shader, renderer) => {
          aplicar.call(material, shader, renderer);
          abrirVisao(shader, pressao.uniformes.uPisada, raio || 1.7 * medida);
        };
      }
      malhas.push({ geometry: o.geometry, material });
    });
    const objeto = new THREE.Object3D();
    // O pivô de Rock_Medium_3 fica quase um quarto da largura fora do centro.
    const centro = caixa.getCenter(new THREE.Vector3());
    const alinhar = new THREE.Matrix4().makeTranslation(-centro.x, 0, -centro.z);
    const matrizes = pontos.map(({ x, z, tamanho, giro, elevar }) => {
      const escala = tamanho / medida;
      objeto.position.set(x, piso(x, z) + elevar, z);
      objeto.scale.setScalar(escala);
      if (calcamento || seixo || rocha) {
        objeto.quaternion.copy(orientarNoPiso(x, z, tamanho / 2, giro));
        // Deixe no máximo 2,5 cm do calçamento acima da trilha.
        const espessura = escala * caixa.max.y;
        if (!rocha) objeto.position.y -= seixo ? espessura * 0.18 : Math.max(0, espessura - 0.025);
      } else {
        objeto.rotation.set(0, giro, 0);
      }
      objeto.updateMatrix();
      if (rocha) objeto.matrix.multiply(alinhar);
      return objeto.matrix.clone();
    });
    return { malhas, matrizes };
  }, [scene, nome, arvore, rocha, calcamento, seixo, grama, tempo, pressao, grao, pontos]);

  useEffect(() => () => malhas.forEach(m => m.material.dispose()), [malhas]);

  const balanco = useMemo(() => new THREE.Matrix4(), []);
  function posicionar(t: number) {
    for (const filho of grupo.current!.children) {
      if (!(filho instanceof THREE.InstancedMesh)) continue;
      matrizes.forEach((matriz, i) => {
        if (arvore) balanco.makeRotationZ(Math.sin(t * 0.8 + pontos[i].giro) * 0.005).premultiply(matriz);
        filho.setMatrixAt(i, arvore ? balanco : matriz);
      });
      filho.instanceMatrix.needsUpdate = true;
    }
  }
  useLayoutEffect(() => posicionar(0));
  useFrame(() => {
    if (arvore) posicionar(tempo.value);
  });
  return (
    <group ref={grupo} dispose={null}>
      {malhas.map(m => (
        <instancedMesh key={m.geometry.uuid} args={[m.geometry, m.material, pontos.length]}
          castShadow={!grama && !seixo && !calcamento} receiveShadow />
      ))}
    </group>
  );
}

export function Natureza({ tempo, pressao }: Movimento) {
  const grao = useMemo(() => criarGrao(), []);
  useEffect(() => () => grao.dispose(), [grao]);
  return Array.from(LOTES, ([nome, pontos]) => <Lote key={nome} nome={nome} pontos={pontos} tempo={tempo} pressao={pressao} grao={grao} />);
}
