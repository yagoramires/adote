"use client";

import { Cat, Dog, MapPin } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AnimalPublico } from "@/lib/publico";
import { resumo } from "@/lib/textos";
import { ESPECIES, IDADES, PORTES, SEXOS } from "@/lib/tipos";

type Filtro = "especie" | "idade" | "porte" | "sexo";
const FILTROS: { chave: Filtro; rotulo: string; opcoes: Record<string, string> }[] = [
  { chave: "especie", rotulo: "Espécie", opcoes: ESPECIES },
  { chave: "idade", rotulo: "Idade", opcoes: IDADES },
  { chave: "porte", rotulo: "Porte", opcoes: PORTES },
  { chave: "sexo", rotulo: "Sexo", opcoes: SEXOS },
];

export function ListaAnimais({ animais }: { animais: AnimalPublico[] }) {
  const [filtros, setFiltros] = useState<Partial<Record<Filtro, string>>>({});
  // Os galinheiros do quintal chegam com /?especie=gato. Lido no cliente para a página seguir estática.
  useEffect(() => {
    const especie = new URLSearchParams(location.search).get("especie");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só existe depois da hidratação
    if (especie && especie in ESPECIES) setFiltros({ especie });
  }, []);
  const visiveis = animais.filter((a) => FILTROS.every(({ chave }) => !filtros[chave] || a[chave] === filtros[chave]));

  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        {FILTROS.map(({ chave, rotulo, opcoes }) => (
          <div key={chave} className="space-y-2">
            <p className="text-sm font-medium">{rotulo}</p>
            <ToggleGroup
              variant="outline"
              aria-label={rotulo}
              value={filtros[chave] ? [filtros[chave]] : []}
              // Clicar de novo na opção marcada limpa o filtro
              onValueChange={(v) => setFiltros((f) => ({ ...f, [chave]: v[0] }))}
            >
              {Object.entries(opcoes).map(([v, r]) => (
                <ToggleGroupItem key={v} value={v}>
                  {r}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))}
      </div>

      {visiveis.length === 0 ? (
        <p className="mt-10 max-w-[52ch] text-muted-foreground">
          {animais.length === 0
            ? "Ninguém esperando por um lar neste momento. Volte em breve, ou ajude sendo lar temporário."
            : "Nenhum bichinho com essas características agora. Tente tirar algum filtro."}
        </p>
      ) : (
        <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {visiveis.map((a) => (
            <li key={a.slug}>
              <Cartao animal={a} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Cartao({ animal: a }: { animal: AnimalPublico }) {
  const Icone = a.especie === "gato" ? Cat : Dog;
  return (
    <Link
      href={`/animal/${a.slug}`}
      scroll={false}
      className="group block overflow-hidden rounded-md border border-border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-areia">
        {a.fotos[0] ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
          <img
            src={a.fotos[0].url}
            alt=""
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <Icone weight="duotone" className="absolute inset-0 m-auto size-20 text-folha" />
        )}
        {a.status === "em_conversa" && (
          <span className="absolute top-3 left-3 rounded-full bg-areia px-3 py-1 text-sm font-semibold text-[#7a3d0e]">
            Em processo de adoção
          </span>
        )}
      </div>
      <div className="px-4 pt-3 pb-4">
        <p className="font-heading text-2xl tracking-tight">{a.nome}</p>
        <p className="text-muted-foreground">{resumo(a)}</p>
        <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin weight="fill" className="size-4 text-caramelo-escuro" />
          {a.bairro}, {a.cidade}
        </p>
      </div>
    </Link>
  );
}
