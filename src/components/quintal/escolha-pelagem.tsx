"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import Image from "next/image";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { slugify } from "@/lib/medidas";
import type { Especie, Porte } from "@/lib/tipos";
import { medidasPet } from "./escala";
import { Animal } from "./mundo";
import { PELAGENS, pelagemDoCadastro, type Pelagem } from "./pelagem";

// Miniaturas renderizadas com o próprio modelo do quintal (public/pelagens).
const miniatura = (especie: Especie, p: Pelagem) => `/pelagens/${especie}-${slugify(p.nome)}.webp`;
const rotulo = (nome: string) => nome[0].toUpperCase() + nome.slice(1);

/** Escolha do visual 3D do pet: grade de pelagens com prévia girando. Grava o nome da pelagem. */
export function EscolhaPelagem({ especie, porte, valor, onChange }: {
  especie: Especie; porte: Porte; valor: string; onChange: (pelagem: string) => void;
}) {
  const atual = pelagemDoCadastro(especie, valor);
  // Enquadra pela altura real: do gato pequeno ao cão grande.
  const a = medidasPet(especie, porte).altura;
  return (
    <div className="space-y-3">
      <div className="relative h-56 overflow-hidden rounded-xl bg-gradient-to-b from-[#dbeef8] to-[#eef3e4]">
        {atual ? (
          <Canvas key={`${especie}-${porte}`} camera={{ position: [1.7 * a, 0.8 * a, 1.7 * a], fov: 32 }}>
            <hemisphereLight args={["#f4f8ff", "#8a7a63", 1.7]} />
            <directionalLight position={[2, 3, 3]} intensity={3.2} />
            <Suspense fallback={null}>
              <Animal key={`${especie}-${atual.nome}`} especie={especie} porte={porte} pelagem={atual} acao="Idle" velocidade={1} />
            </Suspense>
            <OrbitControls target={[0, 0.4 * a, 0]} enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={1.2} />
          </Canvas>
        ) : (
          <p className="grid h-full place-items-center px-6 text-center text-sm text-muted-foreground">
            Escolha a pelagem abaixo para ver como o pet aparece no quintal.
          </p>
        )}
        {atual && <span className="absolute bottom-2 left-3 text-sm font-medium">{rotulo(atual.nome)}</span>}
      </div>
      <div role="radiogroup" aria-label="Pelagem" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {PELAGENS[especie].map((p) => (
          <button
            key={p.nome}
            type="button"
            role="radio"
            aria-checked={p === atual}
            onClick={() => onChange(rotulo(p.nome))}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border-2 border-transparent bg-muted/60 p-2 text-xs transition hover:bg-muted",
              "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              p === atual && "border-caramelo bg-[#fdf1df]",
            )}
          >
            <Image src={miniatura(especie, p)} unoptimized alt="" width={96} height={96} className="size-16" />
            {rotulo(p.nome)}
          </button>
        ))}
      </div>
    </div>
  );
}
