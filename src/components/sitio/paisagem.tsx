import type { Pressao } from "./pressao";
import { abrirVisao } from "./acabamento";
import { FAROL, piso } from "./terreno";

export function Farol({ pressao }: { pressao: Pressao }) {
  return (
    <group position={[FAROL.x, piso(FAROL.x, FAROL.z) - 0.4, FAROL.z]}>
      {[0, 1, 2].map(i => (
        <mesh key={i} castShadow position-y={1 + i * 2}>
          <cylinderGeometry args={[1.45 - i * 0.2, FAROL.raio - i * 0.2, 2, 12]} />
          <meshStandardMaterial onBeforeCompile={shader => abrirVisao(shader, pressao.uniformes.uPisada, FAROL.raio)} color={i === 1 ? "#d54f32" : "#fff1cf"} />
        </mesh>
      ))}
      <mesh position-y={6.1}>
        <cylinderGeometry args={[1.5, 1.2, 0.3, 12]} />
        <meshStandardMaterial color="#354453" />
      </mesh>
      <mesh position-y={6.8}>
        <cylinderGeometry args={[0.85, 0.85, 1.2, 8]} />
        <meshBasicMaterial color="#fff3a3" toneMapped={false} />
      </mesh>
      <mesh position-y={7.85}>
        <coneGeometry args={[1.3, 1, 12]} />
        <meshStandardMaterial color="#cd432a" />
      </mesh>
    </group>
  );
}
