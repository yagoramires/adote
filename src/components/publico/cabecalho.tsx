import Link from "next/link";
import { Marca } from "@/components/marca";

const LINKS = [
  { href: "/", rotulo: "Animais" },
  { href: "/quintal", rotulo: "Quintal" },
  { href: "/finais-felizes", rotulo: "Finais felizes" },
  { href: "/lar-temporario", rotulo: "Ser lar temporário" },
  { href: "/doar", rotulo: "Doar" },
];

export function Cabecalho() {
  return (
    <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b-[1.5px] border-foreground px-6 pt-8 pb-4">
      <Link href="/" aria-label="Adote, página inicial" className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <Marca />
      </Link>
      <nav aria-label="Menu" className="-mx-3 flex flex-wrap">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-full px-3 py-2 font-semibold text-folha-escura/80 transition-colors hover:text-folha-escura hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {l.rotulo}
          </Link>
        ))}
      </nav>
    </header>
  );
}
