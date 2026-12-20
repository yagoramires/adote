import { ArrowRight, ListBullets } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { Marca } from "@/components/marca";
import { cn } from "@/lib/utils";
import retratoCao from "../../../public/ambiente/companheiro-cao.webp";
import retratoGato from "../../../public/ambiente/companheiro-gato.webp";
import praia from "../../../public/ambiente/entrada.webp";

export type Especie = "cao" | "gato";

// Retratos e fundo renderizados do próprio vale.
const OPCOES = [
  { especie: "cao", nome: "Cachorro", foto: retratoCao },
  { especie: "gato", nome: "Gato", foto: retratoGato },
] as const;

// A entrada aparece antes do pacote 3D e cobre a cena até o primeiro quadro
// completo e a escolha do companheiro.
export function Entrada({
  especie,
  escolher,
  progresso,
  pronto,
}: {
  especie: Especie | null;
  escolher: (e: Especie) => void;
  progresso: number;
  pronto: boolean;
}) {
  const aberta = !(especie && pronto);
  const status = pronto
    ? "Tudo pronto! Escolha seu companheiro."
    : progresso >= 100
      ? "Quase lá…"
      : progresso > 0
        ? `Preparando o vale… ${Math.round(progresso)}%`
        : "Abrindo o vale…";

  return (
    <div
      data-entrada={aberta ? "aberta" : "fechada"}
      role={aberta ? "dialog" : undefined}
      aria-modal={aberta || undefined}
      aria-labelledby="entrada-titulo"
      aria-hidden={!aberta}
      className={cn(
        // O fundo vai até atrás das barras e o cartão fica centrado na área visível.
        "absolute inset-0 z-10 flex items-center justify-center overflow-hidden bg-[#8fcdf0] px-4",
        "transition-[opacity,visibility] duration-500 motion-reduce:transition-none",
        !aberta && "invisible opacity-0",
      )}
    >
      <Image
        src={praia}
        alt=""
        fill
        preload
        sizes="100vw"
        className="object-cover object-[50%_40%]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-black/25" />

      <div className="relative flex max-h-[96dvh] w-full max-w-lg flex-col items-center gap-6 overflow-y-auto rounded-[2rem] bg-white/75 px-6 py-8 text-center shadow-xl ring-1 ring-white/60 backdrop-blur-md sm:gap-7 sm:px-10">
        <Marca />
        <div className="space-y-2">
          <h1
            id="entrada-titulo"
            className="font-heading text-3xl text-folha-escura sm:text-4xl"
          >
            Quem vai passear com você?
          </h1>
          <p className="mx-auto max-w-md text-folha-escura/80">
            Escolha seu companheiro para explorar o vale e conhecer os pets que
            esperam um lar.
          </p>
        </div>

        <div className="flex w-full justify-center gap-4">
          {OPCOES.map(({ especie: opcao, nome, foto }) => (
            <button
              key={opcao}
              type="button"
              aria-pressed={especie === opcao}
              onClick={() => escolher(opcao)}
              className={cn(
                "flex w-32 flex-col items-center gap-1 rounded-3xl border-2 border-transparent bg-[#d9eef9] px-3 pt-3 pb-4 font-semibold text-folha-escura shadow-sm transition sm:w-40",
                "hover:-translate-y-1 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:hover:translate-y-0",
                especie === opcao && "border-caramelo bg-[#fdf1df]",
              )}
            >
              <Image
                src={foto}
                alt=""
                sizes="(min-width: 640px) 128px, 96px"
                loading="eager"
                className="size-24 object-contain sm:size-32"
              />
              {nome}
            </button>
          ))}
        </div>
        <Link
          href="/"
          className="group flex w-full max-w-xs items-center gap-3 rounded-2xl border-2 border-white/70 bg-white/45 px-3 py-2.5 text-left text-folha-escura shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/75 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:hover:translate-y-0"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#d9eef9]">
            <ListBullets weight="bold" className="size-5" />
          </span>
          <span className="flex-1 leading-tight">
            <span className="block font-semibold">Ver os pets em lista</span>
            <span className="block text-sm text-folha-escura/70">sem passear pelo quintal</span>
          </span>
          <ArrowRight weight="bold" className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>

        <div className="w-full max-w-xs space-y-2" aria-live="polite">
          <div
            role="progressbar"
            aria-label="Carregando o vale"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pronto ? 100 : Math.round(progresso)}
            className="h-2 overflow-hidden rounded-full bg-folha-escura/10"
          >
            <div
              className={cn(
                "h-full rounded-full bg-caramelo transition-[width] duration-300",
                !pronto && progresso === 0 && "animate-pulse",
              )}
              style={{
                width: `${pronto ? 100 : Math.max(6, progresso * 0.95)}%`,
              }}
            />
          </div>
          <p className="text-sm text-folha-escura/80">
            {especie && !pronto ? "Preparando o passeio…" : status}
          </p>
        </div>
      </div>
    </div>
  );
}
