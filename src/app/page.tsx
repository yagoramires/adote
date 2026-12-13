import Link from "next/link";
import { Rodape } from "@/components/publico/rodape";
import { buttonVariants } from "@/components/ui/button";
import { Cabecalho } from "@/components/publico/cabecalho";
import { ListaAnimais } from "@/components/publico/lista-animais";
import { animaisPublicos } from "@/lib/publico";

export default async function Home() {
  const animais = await animaisPublicos();
  const esperando = animais.filter((a) => a.status === "disponivel").length;
  return (
    <main className="flex flex-1 flex-col">
      <Cabecalho />
      <section className="mx-auto w-full max-w-5xl px-6 pt-14 pb-12 sm:pt-20">
        {esperando > 0 && (
          <p className="text-xs font-semibold tracking-[.14em] text-caramelo-escuro uppercase">
            {esperando === 1 ? "1 pet esperando agora" : `${esperando} pets esperando agora`}
          </p>
        )}
        <h1 className="mt-3 max-w-[14ch] text-5xl tracking-tight sm:text-7xl">
          Tem bicho esperando por <em className="font-semibold text-caramelo">você</em> no quintal.
        </h1>
        <p className="mt-6 max-w-[52ch] text-lg text-muted-foreground">
          Cães e gatos resgatados das ruas, cuidados em lares temporários, procurando uma família.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="#pets" className={buttonVariants({ size: "lg" })}>Conhecer os pets</Link>
          <Link href="/lar-temporario" className={buttonVariants({ size: "lg", variant: "outline" })}>Ser lar temporário</Link>
        </div>
      </section>
      <section id="pets" aria-label="Animais para adoção" className="mx-auto w-full max-w-5xl scroll-mt-6 px-6 pb-16">
        <ListaAnimais animais={animais} />
      </section>
      <Rodape />
    </main>
  );
}
