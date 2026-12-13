"use client";

import dynamic from "next/dynamic";
import type { PetNoMapa } from "./mundo";

// O 3D só existe no navegador e carrega depois do resto da página (docs/spec.md → Desempenho).
const Mundo = dynamic(() => import("./mundo"), {
  ssr: false,
  loading: () => <div className="h-dvh w-full bg-[#3c3839]" />,
});

export function Sitio({ pets }: { pets: PetNoMapa[] }) {
  return <Mundo pets={pets} />;
}
