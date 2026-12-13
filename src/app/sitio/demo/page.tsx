import { Suspense } from "react";
import { Sitio } from "@/components/sitio/sitio";

// temporário: só para capturar o sítio sem a conta de serviço do Firebase
async function Passeio({ searchParams }: PageProps<"/sitio/demo">) {
  const { vista } = await searchParams;
  const nomes = ["Thor", "Mel", "Paçoca", "Nina", "Bolt", "Luna", "Fred", "Amora", "Tigre", "Mia", "Simba", "Frida"];
  const pets = nomes.map((nome, i) => ({ slug: nome.toLowerCase(), nome, especie: (i % 2 ? "gato" : "cao") as "cao" | "gato", porte: (["P", "M", "G"] as const)[i % 3], foto: null }));
  return <Sitio pets={pets} vista={vista === "praia" || vista === "mirante" ? vista : "vale"} />;
}

export default function Demo(props: PageProps<"/sitio/demo">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="h-dvh w-full bg-[#8fcdf0]" />}>
        <Passeio {...props} />
      </Suspense>
    </main>
  );
}
