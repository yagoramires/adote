import { Suspense } from "react";
import type { PetNoMapa } from "@/components/sitio/mundo";
import { Sitio } from "@/components/sitio/sitio";
import { adminDb } from "@/lib/firebase/admin";
import type { Animal } from "@/lib/tipos";

// shortcut: ordem dos documentos no Firestore (id), não a de cadastro; trocar quando o animal ganhar `criadoEm`.
async function PetsNoSitio() {
  const snap = await adminDb().collection("animais").where("status", "in", ["disponivel", "em_conversa"]).get();
  const pets: PetNoMapa[] = snap.docs.map((d) => {
    const a = d.data() as Animal;
    return { slug: a.slug, perfil: `/animal/${a.slug}`, nome: a.nome, especie: a.especie, porte: a.porte, foto: a.fotos[0]?.url ?? null };
  });
  return <Sitio pets={pets} />;
}

export default function SitioPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="h-dvh w-full bg-[#8fcdf0]" />}>
        <PetsNoSitio />
      </Suspense>
    </main>
  );
}
