"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useState } from "react";
import { Entrada, type Especie } from "./entrada";
import type { MundoProps } from "./mundo";

// O 3D só existe no navegador e carrega depois do resto da página (docs/spec.md → Desempenho).
// Enquanto isso, a tela de entrada já está visível por cima.
const Mundo = memo(dynamic(() => import("./mundo"), { ssr: false }));

export function Quintal(props: MundoProps) {
  const [especie, setEspecie] = useState<Especie | null>(null);
  const [progresso, setProgresso] = useState(0);
  const [pronto, setPronto] = useState(false);
  const aoPronto = useCallback(() => setPronto(true), []);
  // No iPhone o Safari tinge as barras com o fundo da página: o céu em vez do verde do site.
  useEffect(() => {
    const anterior = document.body.style.backgroundColor;
    document.body.style.backgroundColor = "#b3def4";
    return () => void (document.body.style.backgroundColor = anterior);
  }, []);
  return (
    // 100dvh: só a área entre as barras do navegador. No Safari do iOS 26, desenhar
    // por baixo delas escondia o cabeçalho atrás da barra de endereço.
    <div className="ludico fixed inset-x-0 top-0 h-dvh w-full bg-[#b3def4]">
      {/* A cena carrega por trás com um cão; ao escolher o gato, só o avatar é trocado. */}
      <Mundo key={props.vista} {...props} especie={especie ?? "cao"} aoProgresso={setProgresso} aoPronto={aoPronto} trocarEspecie={especie ? setEspecie : undefined} boasVindas={!!especie && pronto} />
      <Entrada especie={especie} escolher={setEspecie} progresso={progresso} pronto={pronto} />
    </div>
  );
}
