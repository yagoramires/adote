import { Horizonte } from "@/components/horizonte";
import { Marca } from "@/components/marca";
import { ListaAnimais } from "@/components/publico/lista-animais";
import { animaisPublicos } from "@/lib/publico";

export default async function Home() {
  const animais = await animaisPublicos();
  return (
    <main className="flex flex-1 flex-col">
      <div className="bg-gradient-to-b from-ceu to-capim">
        <div className="mx-auto w-full max-w-5xl px-6 pt-10">
          <Marca />
        </div>
        <section className="mx-auto w-full max-w-5xl px-6 pt-14 pb-12 sm:pt-20">
          <h1 className="max-w-[14ch] text-5xl sm:text-7xl">Tem bicho esperando por você no sítio.</h1>
          <p className="mt-6 max-w-[52ch] text-lg text-muted-foreground">
            Cães e gatos resgatados das ruas, cuidados em lares temporários, procurando uma família.
          </p>
        </section>
      </div>
      <section aria-label="Animais para adoção" className="mx-auto w-full max-w-5xl px-6 pb-16">
        <ListaAnimais animais={animais} />
      </section>
      <Horizonte />
    </main>
  );
}
