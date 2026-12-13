"use client";

import { Children, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Fotos lado a lado com snap e uma paginação de pontinhos no lugar da barra de rolagem. */
export function Carrossel({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const total = Children.count(children);

  // Distância real entre uma foto e a próxima (largura + espaço entre elas).
  const passo = (el: HTMLElement) => {
    const [a, b] = el.children as unknown as HTMLElement[];
    return b ? b.offsetLeft - a.offsetLeft : Math.max(1, el.clientWidth);
  };

  useEffect(() => {
    const el = trilho.current!;
    const aoRolar = () => setAtual(Math.round(el.scrollLeft / passo(el)));
    el.addEventListener("scroll", aoRolar, { passive: true });
    return () => el.removeEventListener("scroll", aoRolar);
  }, []);

  function irPara(i: number) {
    const el = trilho.current!;
    el.scrollTo({ left: i * passo(el), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  return (
    <div className="@3xl:max-h-[80vh]">
      <div ref={trilho} aria-label={rotulo} className="flex snap-x snap-mandatory gap-3 overflow-x-auto rounded-3xl">
        {children}
      </div>
      {total > 1 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => irPara(i)}
              aria-label={`Foto ${i + 1} de ${total}`}
              aria-current={i === atual}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                i === atual ? "w-5 bg-folha-escura" : "w-2 bg-folha-escura/25 hover:bg-folha-escura/45",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
