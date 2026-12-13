import type { Metadata } from "next";
import { Horizonte } from "@/components/horizonte";
import { Cabecalho } from "@/components/publico/cabecalho";
import { FormVoluntario } from "@/components/publico/form-voluntario";
import { configPublica } from "@/lib/publico";

export const metadata: Metadata = { title: "Ser lar temporário · Adote" };

const TEXTO_PADRAO =
  "Lar temporário é uma casa que acolhe um bichinho resgatado até ele encontrar a família definitiva. Você dá carinho e espaço; a gente ajuda com o resto e combina tudo com você antes.";

export default async function LarTemporario() {
  const { textoLar } = await configPublica();
  return (
    <main className="flex flex-1 flex-col">
      <Cabecalho />
      <div className="mx-auto grid w-full max-w-5xl gap-12 px-6 pt-14 pb-16 md:grid-cols-[1fr_1.2fr]">
        <section>
          <h1 className="text-5xl sm:text-6xl">Abra sua casa por um tempo</h1>
          <p className="mt-6 max-w-[48ch] text-lg whitespace-pre-line text-muted-foreground">{textoLar || TEXTO_PADRAO}</p>
        </section>
        <section aria-label="Inscrição">
          <FormVoluntario />
        </section>
      </div>
      <Horizonte bicho="gato" />
    </main>
  );
}
