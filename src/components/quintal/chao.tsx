import { type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Litoral } from "./litoral";
import { criarGrao, criarGrama, criarTerreno, LAMINAS, SOLO, type Movimento } from "./gramado";

export function Chao({ tempo, pressao, aoClicar }: Movimento & { aoClicar: (p: THREE.Vector3) => void }) {
  const { geo, mapa, grao, grama, solo, folhas } = useMemo(() => {
    const { geo, mapa } = criarTerreno();
    const grao = criarGrao();
    const grama = criarGrama();
    const comuns = { ...pressao.uniformes, uGrao: { value: grao } };
    const solo = new THREE.MeshStandardMaterial({ roughness: 1 });
    solo.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, comuns);
      shader.vertexShader = "attribute vec4 campo; varying vec4 vCampo; varying vec2 vSolo;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
          vCampo = campo;
          vSolo = position.xz;`);
      shader.fragmentShader = SOLO + shader.fragmentShader
        .replace("#include <color_fragment>", `vec2 relevo;
          diffuseColor.rgb = corDoSolo(relevo);`)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= .05;")
        .replace("#include <normal_fragment_maps>", `normal = normalize(normal + mat3(viewMatrix) * vec3(relevo.x, 0., relevo.y));`);
    };

    const folhas = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    folhas.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, comuns, { uTime: tempo, uCampo: { value: mapa } });
      shader.vertexShader = LAMINAS + shader.vertexShader
        .replace("#include <begin_vertex>", "vec3 transformed = lamina();");
      // A normal de cada folha aponta para cima em ambas as faces.
      shader.fragmentShader = "varying vec3 vFolha;\n" + shader.fragmentShader
        .replace("#include <color_fragment>", "diffuseColor.rgb = vFolha;")
        .replace("#include <normal_fragment_maps>", "normal *= faceDirection;");
    };
    return { geo, mapa, grao, grama, solo, folhas };
  }, [tempo, pressao]);

  useEffect(() => () => {
    mapa.dispose();
    grao.dispose();
  }, [mapa, grao]);

  return (
    <>
      <Litoral tempo={tempo} mapa={mapa} grao={grao} />
      <mesh geometry={geo} material={solo} receiveShadow
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); aoClicar(e.point); }} />
      <mesh geometry={grama} material={folhas} receiveShadow frustumCulled={false} />
    </>
  );
}
