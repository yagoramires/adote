"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useState } from "react";
import { Entrada, type Especie } from "./entrada";
import type { MundoProps } from "./mundo";

// O 3D só existe no navegador e carrega depois do resto da página (docs/spec.md → Desempenho).
// Enquanto isso, a tela de entrada já está visível por cima.
const Mundo = memo(dynamic(() => import("./mundo"), { ssr: false }));

export function Sitio(props: MundoProps) {
  const [especie, setEspecie] = useState<Especie | null>(null);
  const [progresso, setProgresso] = useState(0);
  const [pronto, setPronto] = useState(false);
  const aoPronto = useCallback(() => setPronto(true), []);
  return (
    <div className="relative h-dvh w-full bg-[#b3def4]">
      {/* A cena carrega por trás com um cão; ao escolher o gato, só o avatar é trocado. */}
      <Mundo key={props.vista} {...props} especie={especie ?? "cao"} aoProgresso={setProgresso} aoPronto={aoPronto} />
      <Entrada especie={especie} escolher={setEspecie} progresso={progresso} pronto={pronto} />
    </div>
  );
}
