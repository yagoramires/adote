"use client";

import { Cat, Dog, Plus } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { IDADES, STATUS, type Animal, type Lar, type Status } from "@/lib/tipos";
import { cn } from "@/lib/utils";
import { useColecao } from "./contexto";

const COR_STATUS: Record<Status, string> = {
  pausado: "bg-muted text-muted-foreground",
  disponivel: "bg-areia text-[#7a3d0e]",
  em_conversa: "bg-papel text-tinta",
  adotado: "bg-caramelo text-tinta",
};

export default function AnimaisPage() {
  const animais = useColecao<Animal>("animais");
  const lares = useColecao<Lar>("lares") ?? [];
  const [filtro, setFiltro] = useState<Status | "todos">("todos");

  const visiveis = (animais ?? [])
    .filter((a) => filtro === "todos" || a.status === filtro)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl tracking-tight">Animais</h1>
        <Link href="/admin/animais/novo" className={buttonVariants()}>
          <Plus weight="bold" data-icon="inline-start" />
          Cadastrar animal
        </Link>
      </div>

      <ToggleGroup
        variant="outline"
        aria-label="Filtrar por status"
        className="mt-8"
        value={[filtro]}
        onValueChange={(v) => v[0] && setFiltro(v[0] as Status | "todos")}
      >
        <ToggleGroupItem value="todos">Todos</ToggleGroupItem>
        {Object.entries(STATUS).map(([v, rotulo]) => (
          <ToggleGroupItem key={v} value={v}>
            {rotulo}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {animais?.length === 0 && (
        <p className="mt-8 max-w-[52ch] text-muted-foreground">
          Nenhum animal cadastrado ainda. Comece pelo primeiro: ele fica pausado, fora do site, até você marcar como
          disponível.
        </p>
      )}
      {animais && animais.length > 0 && visiveis.length === 0 && (
        <p className="mt-8 text-muted-foreground">Nenhum animal com esse status.</p>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {visiveis.map((a) => {
          const Icone = a.especie === "gato" ? Cat : Dog;
          const lar = lares.find((l) => l.id === a.larId);
          return (
            <li key={a.id}>
              <Link
                href={`/admin/animais/${a.id}`}
                className="group block overflow-hidden rounded-md border border-border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="relative aspect-square overflow-hidden bg-areia">
                  {a.fotos[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
                    <img src={a.fotos[0].url} alt="" className="size-full object-cover" />
                  ) : (
                    <Icone weight="duotone" className="absolute inset-0 m-auto size-16 text-folha" />
                  )}
                  <span
                    className={cn("absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-sm font-semibold", COR_STATUS[a.status])}
                  >
                    {STATUS[a.status]}
                  </span>
                </div>
                <div className="flex items-end justify-between gap-2 px-3 pt-2 pb-3">
                  <div className="min-w-0">
                    <p className="truncate font-heading text-xl tracking-tight">{a.nome}</p>
                    <p className="text-sm text-muted-foreground">
                      {IDADES[a.idade]}, {lar ? `com ${lar.nome}` : "sem lar"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-caramelo-escuro group-hover:underline">Editar</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
