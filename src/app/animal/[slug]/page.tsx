import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Horizonte } from "@/components/horizonte";
import { Marca } from "@/components/marca";
import { FichaAnimal } from "@/components/publico/ficha-animal";
import { animalPorSlug } from "@/lib/publico";
import { resumo } from "@/lib/textos";


// Página por animal renderiza na hora (dados vêm do cache com tag "publico").
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/animal/[slug]">): Promise<Metadata> {
  const a = await animalPorSlug((await params).slug);
  if (!a) return {};
  const titulo = a.status === "adotado" ? `${a.nome} encontrou um lar` : `${a.nome} procura um lar`;
  const descricao = `${resumo(a)}, em ${a.bairro}, ${a.cidade}.`;
  const imagens = a.fotos[0] ? [{ url: a.fotos[0].og, width: 1200, height: 630 }] : [];
  return {
    title: `${titulo} · Adote`,
    description: descricao,
    openGraph: { title: titulo, description: descricao, images: imagens, type: "website", locale: "pt_BR" },
    twitter: { card: "summary_large_image", title: titulo, description: descricao, images: imagens },
  };
}

export default async function AnimalPagina({ params }: PageProps<"/animal/[slug]">) {
  const animal = await animalPorSlug((await params).slug);
  if (!animal) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 pt-8">
        <Link href="/">
          <Marca />
        </Link>
      </header>
      <div className="mx-auto w-full max-w-5xl px-6 pt-10 pb-12">
        <FichaAnimal animal={animal} />
        <Link href="/" className="mt-12 inline-flex items-center gap-2 font-semibold text-folha-escura hover:underline">
          <ArrowLeft /> Ver outros bichinhos
        </Link>
      </div>
      <Horizonte />
    </main>
  );
}
