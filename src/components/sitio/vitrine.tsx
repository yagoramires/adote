"use client";

import { ContactShadows, Html, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import type { Acao } from "./comportamento";
import { Animal } from "./mundo";
import { PELAGENS } from "./pelagem";
import { VELOCIDADES } from "./escala";

// Vitrine de desenvolvimento: só os modelos, cada pelagem lado a lado, no clipe escolhido.
const CLIPES: Acao[] = ["Idle", "Andar", "Trote", "Correr", "Sentar", "Descansar", "Lamber", "Cocar", "Brincar", "Rolar", "Deitar", "Espreguicar", "Pular", "Patinha", "Farejar"];

export function Vitrine() {
  const [especie, setEspecie] = useState<"cao" | "gato">("cao");
  const [clipe, setClipe] = useState<Acao>("Sentar");
  const [tocando, setTocando] = useState<Acao>("Sentar");
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);
  const escolher = (a: Acao) => {
    clearTimeout(espera.current);
    setClipe(a);
    setTocando(a);
  };
  // Clipes de uma vez só: volta ao Idle e repete.
  const repetir = () => {
    setTocando("Idle");
    espera.current = setTimeout(() => setTocando(clipe), 900);
  };
  const lista = PELAGENS[especie];
  const colunas = 3, passo = especie === "cao" ? 1.1 : 0.7;

  return (
    <div className="relative h-dvh w-full bg-[#dfe7ec]">
      <Canvas shadows camera={{ position: [0, 1.6, 3.6], fov: 40 }}>
        <hemisphereLight args={["#f4f8ff", "#8a7a63", 1.6]} />
        <directionalLight castShadow position={[3, 6, 4]} intensity={3} shadow-mapSize={[2048, 2048]} />
        <Suspense fallback={null}>
          {lista.map((p, i) => {
            const x = ((i % colunas) - (colunas - 1) / 2) * passo;
            const z = -Math.floor(i / colunas) * passo;
            return (
              <group key={`${especie}-${p.nome}`} position={[x, 0, z]}>
                <Animal especie={especie} porte="M" pelagem={p} semente={i * 13} acao={tocando} velocidade={VELOCIDADES[especie][tocando === "Trote" || tocando === "Correr" ? tocando : "Walking"]}
                  aoTerminar={i === 0 ? repetir : undefined} />
                <Html position={[0, -0.05, 0.25]} center className="pointer-events-none whitespace-nowrap rounded bg-black/60 px-2 py-0.5 text-xs text-white">
                  {p.nome}
                </Html>
              </group>
            );
          })}
        </Suspense>
        <ContactShadows position={[0, 0.001, -0.6]} scale={8} opacity={0.45} blur={2} />
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#c9d3c0" />
        </mesh>
        <OrbitControls target={[0, 0.25, -0.6]} maxPolarAngle={Math.PI / 2 - 0.05} />
      </Canvas>
      <div className="absolute top-4 left-4 flex max-w-[16rem] flex-col gap-3 rounded-xl bg-white/90 p-3 text-sm shadow">
        <div className="flex gap-2">
          {(["cao", "gato"] as const).map((e) => (
            <button key={e} onClick={() => setEspecie(e)}
              className={`flex-1 rounded-lg px-3 py-1.5 font-medium ${especie === e ? "bg-black text-white" : "bg-black/5"}`}>
              {e === "cao" ? "Cachorro" : "Gato"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CLIPES.map((a) => (
            <button key={a} onClick={() => escolher(a)}
              className={`rounded-md px-2 py-1 ${clipe === a ? "bg-[#ed4626] text-white" : "bg-black/5"}`}>
              {a === "Cocar" ? "Coçar" : a === "Espreguicar" ? "Espreguiçar" : a}
            </button>
          ))}
        </div>
        <p className="text-xs text-black/50">Arraste para girar · role para aproximar</p>
      </div>
    </div>
  );
}
