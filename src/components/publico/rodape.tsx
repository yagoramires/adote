import Link from "next/link";
import { animaisAdotados } from "@/lib/publico";

const LINKS = [
  { href: "/", rotulo: "Animais" },
  { href: "/lar-temporario", rotulo: "Lar temporário" },
  { href: "/doar", rotulo: "Doar" },
];

/** Rodapé das páginas públicas: mural com quem já foi adotado e os links. Em Finais felizes, só os links. */
export async function Rodape({ mural = true }: { mural?: boolean }) {
  const adotados = mural ? (await animaisAdotados()).slice(0, 5) : [];
  return (
    <footer className="mt-auto border-t-[1.5px] border-foreground">
      <div className="mx-auto w-full max-w-5xl px-6 pt-10 pb-8">
        {adotados.length > 0 && (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="font-heading text-3xl font-semibold tracking-tight">
                Eles já acharam <em className="text-caramelo">um lar</em>.
              </p>
              <Link href="/finais-felizes" className="font-semibold hover:underline">Ver finais felizes →</Link>
            </div>
            <ul className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {adotados.map((a, i) => {
                const foto = a.fotoFinalFeliz ?? a.fotos[0]?.url;
                return (
                  // Polaroids levemente tortas, alternando o lado.
                  <li key={a.slug} className={i % 2 ? "rotate-[1.3deg] translate-y-1.5" : "-rotate-[1.6deg]"}>
                    <Link href={`/animal/${a.slug}`} className="block bg-card p-2 pb-2.5 shadow-[0_6px_14px_rgb(30_26_22/0.13)] transition-transform hover:-translate-y-1">
                      {foto && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
                        <img src={foto} alt={`${a.nome} no novo lar`} className="aspect-square w-full object-cover" />
                      )}
                      <span className="mt-1.5 block font-heading text-sm">{a.nome}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className={`flex flex-wrap items-center justify-between gap-4 ${adotados.length > 0 ? "mt-8 border-t border-border pt-4" : ""}`}>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="hover:underline">{l.rotulo}</Link>
            ))}
          </nav>
          <p className="text-sm text-muted-foreground">Adote · feito por voluntários</p>
        </div>
      </div>
    </footer>
  );
}
