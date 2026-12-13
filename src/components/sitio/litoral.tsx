import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { ATMOSFERA, BRUMA, SOL } from "./atmosfera";
import type { Movimento } from "./gramado";
import { COR_ILHAS, criarIlhas, VERTICE_ILHAS } from "./ilhas";
import { COR_MAR, criarMar, criarOndas, VERTICE_MAR } from "./oceano";

type LitoralProps = Pick<Movimento, "tempo"> & { mapa: THREE.DataTexture; grao: THREE.DataTexture };

export function Litoral({ tempo, mapa, grao }: LitoralProps) {
  const nuvens = useLoader(THREE.TextureLoader, "/ambiente/cumulos.webp");
  const { ceu, ilhas, oceano, espelho, virtual, reflexo, ondas } = useMemo(() => {
    const comuns = { uTempo: tempo, uSol: { value: SOL }, uNuvens: { value: nuvens } };
    const ceu = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: comuns,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
        }`,
      fragmentShader: `
        ${ATMOSFERA}
        varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(ceu(normalize(vDir), 1.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const ilhas = new THREE.Mesh(criarIlhas(), new THREE.ShaderMaterial({
      uniforms: { uSol: comuns.uSol, uBruma: { value: BRUMA }, uGrao: { value: grao } },
      vertexShader: VERTICE_ILHAS,
      fragmentShader: COR_ILHAS,
    }));

    // Só as ilhas precisam de uma segunda vista. Uma faixa em torno do
    // horizonte é suficiente e não repete os animais nem as folhas de grama.
    const espelho = new THREE.WebGLRenderTarget(768, 160, {
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    const virtual = new THREE.PerspectiveCamera(32, espelho.width / espelho.height, 1, 700);
    const reflexo = new THREE.Scene();
    reflexo.add(ilhas.clone());
    const projecao = virtual.projectionMatrix.elements;
    const ondas = criarOndas();
    const oceano = new THREE.Mesh(criarMar(), new THREE.ShaderMaterial({
      uniforms: {
        ...comuns,
        uCampo: { value: mapa }, uOndas: { value: ondas }, uEspelho: { value: espelho.texture },
        uProjecao: { value: new THREE.Vector2(projecao[0] / 2, projecao[5] / 2) },
      },
      vertexShader: VERTICE_MAR,
      fragmentShader: COR_MAR,
    }));
    oceano.renderOrder = 1;
    return { ceu, ilhas, oceano, espelho, virtual, reflexo, ondas };
  }, [tempo, mapa, grao, nuvens]);

  useFrame(({ gl, camera }) => {
    const { x, y, z } = camera.position;
    if (Math.hypot(virtual.position.x - x, virtual.position.y + y, virtual.position.z - z) < .05) return;
    virtual.position.set(x, -y, z);
    const alvo = gl.getRenderTarget();
    gl.setRenderTarget(espelho);
    gl.render(reflexo, virtual);
    gl.setRenderTarget(alvo);
  });

  useEffect(() => () => {
    espelho.dispose();
    ondas.dispose();
    for (const mesh of [ilhas, oceano]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }, [espelho, ondas, ilhas, oceano]);

  return (
    <>
      <mesh material={ceu} renderOrder={2} frustumCulled={false}>
        <sphereGeometry args={[1, 48, 24]} />
      </mesh>
      <primitive object={ilhas} />
      <primitive object={oceano} />
    </>
  );
}
