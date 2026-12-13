import { Heart } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Rodape } from "@/components/publico/rodape";
import { Cabecalho } from "@/components/publico/cabecalho";
import { animaisAdotados } from "@/lib/publico";

export const metadata: Metadata = { title: "Finais felizes · Adote" };

export default async function FinaisFelizes() {
  const adotados = await animaisAdotados();
  return (
    <main className="flex flex-1 flex-col">
      <Cabecalho />
      <div className="mx-auto w-full max-w-5xl px-6 pt-14 pb-16">
        <h1 className="text-5xl sm:text-6xl">Finais felizes</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">Quem já saiu do quintal e encontrou uma família.</p>
        {adotados.length === 0 ? (
          <p className="mt-10 text-muted-foreground">Os primeiros finais felizes vão aparecer aqui.</p>
        ) : (
          <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3">
            {adotados.map((a) => {
              const foto = a.fotoFinalFeliz ?? a.fotos[0]?.url;
              return (
                <li key={a.slug}>
                  <Link href={`/animal/${a.slug}`} className="group block rounded-3xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                    <div className="relative aspect-square overflow-hidden rounded-3xl bg-caramelo/30">
                      {foto && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
                        <img src={foto} alt={`${a.nome} no novo lar`} className="size-full object-cover" />
                      )}
                      <Heart weight="fill" className="absolute right-3 bottom-3 size-7 text-caramelo drop-shadow" />
                    </div>
                    <p className="mt-3 font-heading text-2xl text-folha-escura group-hover:underline">{a.nome}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Rodape mural={false} />
    </main>
  );
}
