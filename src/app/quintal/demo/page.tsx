import type { Viewport } from "next";
import { Suspense } from "react";
import type { PetNoMapa } from "@/components/quintal/mundo";
import { Quintal } from "@/components/quintal/quintal";
import { animaisPublicos } from "@/lib/publico";

// Mesmos animais do /quintal. Em desenvolvimento sem chave de serviço, vêm da fixture (src/lib/fixtures.ts).
async function Passeio({ searchParams }: PageProps<"/quintal/demo">) {
  const { vista } = await searchParams;
  const pets: PetNoMapa[] = (await animaisPublicos()).map((a) => ({
    slug: a.slug,
    perfil: `/animal/${a.slug}`,
    nome: a.nome,
    especie: a.especie,
    porte: a.porte,
    foto: a.fotos[0]?.url ?? null,
    animal: a,
  }));
  return <Quintal pets={pets} vista={vista === "praia" || vista === "mirante" ? vista : "vale"} />;
}

// O quintal desenha atrás das barras translúcidas do Safari no iPhone.
export const viewport: Viewport = { viewportFit: "cover" };

export default function Demo(props: PageProps<"/quintal/demo">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="h-dvh w-full bg-[#8fcdf0]" />}>
        <Passeio {...props} />
      </Suspense>
    </main>
  );
}
