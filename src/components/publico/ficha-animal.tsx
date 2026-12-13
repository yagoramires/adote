import { Check, Heart, MapPin, Minus, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { buttonVariants } from "@/components/ui/button";
import type { AnimalPublico } from "@/lib/publico";
import { resumo } from "@/lib/textos";
import { CONVIVIOS } from "@/lib/tipos";
import { Carrossel } from "./carrossel";
import { Compartilhar } from "./compartilhar";
import { FormInteresse } from "./form-interesse";

/** Conteúdo do animal, usado no card por cima da lista e na página própria. */
export function FichaAnimal({ animal: a }: { animal: AnimalPublico }) {
  const adotado = a.status === "adotado";
  const fotos = adotado && a.fotoFinalFeliz ? [a.fotoFinalFeliz, ...a.fotos.map((f) => f.url)] : a.fotos.map((f) => f.url);
  const saude = [
    { feito: a.castrado, rotulo: "Castração" },
    { feito: a.vacinado, rotulo: "Vacinas" },
    { feito: a.vermifugado, rotulo: "Vermífugo" },
    ...(a.especie === "gato" ? [{ feito: a.fivFelv, rotulo: "Teste FIV/FeLV" }] : []),
  ];

  return (
    // Container query: a ficha cabe no card da lista, na página e no quadro estreito do quintal.
    <div className="@container">
    <article className="grid gap-8 @3xl:grid-cols-[1.1fr_1fr] @3xl:gap-10">
      {fotos.length > 0 && (
        <Carrossel rotulo={`Fotos de ${a.nome}`}>
          {fotos.map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
            <img
              key={url}
              src={url}
              alt={i === 0 && adotado && a.fotoFinalFeliz ? `${a.nome} no novo lar` : `Foto ${i + 1} de ${a.nome}`}
              className="aspect-[4/5] w-full shrink-0 snap-center rounded-3xl object-cover"
            />
          ))}
        </Carrossel>
      )}

      <div>
        {adotado ? (
          <p className="inline-flex items-center gap-2 rounded-full bg-caramelo px-3 py-1 font-semibold">
            <Heart weight="fill" className="size-4" /> Encontrou um lar
          </p>
        ) : (
          a.status === "em_conversa" && (
            <p className="inline-block rounded-full bg-areia px-3 py-1 font-semibold text-[#7a3d0e] in-[.ludico]:bg-ceu in-[.ludico]:text-foreground">Em processo de adoção</p>
          )
        )}
        <h1 className="mt-3 text-5xl tracking-tight @lg:text-6xl">{a.nome}</h1>
        <p className="mt-2 text-lg">
          {resumo(a)}. {a.raca === "SRD" ? "Sem raça definida" : a.raca}, pelagem {a.pelagem.toLowerCase()}.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
          <MapPin weight="fill" className="size-4 text-caramelo-escuro" />
          {a.bairro}, {a.cidade}
        </p>

        {a.descricao && <p className="mt-6 max-w-[60ch] whitespace-pre-line">{a.descricao}</p>}

        {!adotado && (
          <>
            <h2 className="mt-8 border-t border-border pt-6 text-xl">Saúde</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {saude.map((s) => (
                <li
                  key={s.rotulo}
                  className={
                    s.feito
                      ? "inline-flex items-center gap-1.5 rounded-full bg-menta px-3 py-1 text-folha-escura"
                      : "inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-muted-foreground"
                  }
                >
                  {s.feito ? <Check weight="bold" className="size-4" /> : <Minus className="size-4" />}
                  {s.rotulo}
                  <span className="sr-only">{s.feito ? "feito" : "ainda não"}</span>
                </li>
              ))}
            </ul>

            <h2 className="mt-8 border-t border-border pt-6 text-xl">Convive bem com</h2>
            <dl className="mt-3 grid max-w-xs grid-cols-[auto_1fr] gap-x-6 gap-y-1">
              {(
                [
                  ["Crianças", a.convive.criancas],
                  ["Cães", a.convive.caes],
                  ["Gatos", a.convive.gatos],
                ] as const
              ).map(([quem, v]) => (
                <div key={quem} className="contents">
                  <dt className="text-muted-foreground">{quem}</dt>
                  <dd className="font-semibold">{CONVIVIOS[v]}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-10 flex flex-wrap gap-3">
              {a.whatsappLink && (
                <a href={a.whatsappLink} target="_blank" rel="noopener" className={buttonVariants({ size: "lg" })}>
                  <WhatsappLogo weight="fill" data-icon="inline-start" />
                  Chamar no WhatsApp
                </a>
              )}
              <Compartilhar nome={a.nome} caminho={`/animal/${a.slug}`} />
            </div>
            <FormInteresse slug={a.slug} nome={a.nome} />
          </>
        )}
      </div>
    </article>
    </div>
  );
}
