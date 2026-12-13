import type { Metadata } from "next";
import QRCode from "qrcode";
import { Horizonte } from "@/components/horizonte";
import { Cabecalho } from "@/components/publico/cabecalho";
import { CopiarPix } from "@/components/publico/copiar-pix";
import { configPublica } from "@/lib/publico";
import { pixCopiaECola } from "@/lib/pix";

export const metadata: Metadata = { title: "Doar · Adote" };

const TEXTO_PADRAO =
  "Toda doação vira ração, castração, vacina e consulta no veterinário para os bichinhos que estão esperando um lar. O Pix vai direto para quem cuida deles.";

export default async function Doar() {
  const { pixChave, pixNome, pixCidade, textoDoar } = await configPublica();
  const codigo = pixChave ? pixCopiaECola({ chave: pixChave, nome: pixNome, cidade: pixCidade }) : "";
  const qr = codigo ? await QRCode.toString(codigo, { type: "svg", margin: 0, color: { dark: "#1f4d38", light: "#00000000" } }) : "";

  return (
    <main className="flex flex-1 flex-col">
      <Cabecalho />
      <div className="mx-auto grid w-full max-w-5xl items-start gap-12 px-6 pt-14 pb-16 md:grid-cols-2">
        <section>
          <h1 className="text-5xl sm:text-6xl">Ajude com qualquer valor</h1>
          <p className="mt-6 max-w-[48ch] text-lg whitespace-pre-line text-muted-foreground">{textoDoar || TEXTO_PADRAO}</p>
        </section>
        {codigo ? (
          <section aria-label="Pix" className="rounded-[2rem] bg-card p-8 ring-1 ring-border">
            <div
              role="img"
              aria-label="QR code do Pix"
              className="mx-auto w-56 [&_svg]:h-auto [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <p className="mt-6 text-center text-sm text-muted-foreground">Chave Pix</p>
            <p className="text-center font-semibold break-all">{pixChave}</p>
            {pixNome && <p className="text-center text-sm text-muted-foreground">em nome de {pixNome}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <CopiarPix codigo={codigo} rotulo="Copiar Pix copia e cola" />
            </div>
          </section>
        ) : (
          <p className="text-muted-foreground">A chave Pix ainda não foi cadastrada. Volte em breve.</p>
        )}
      </div>
      <Horizonte />
    </main>
  );
}
